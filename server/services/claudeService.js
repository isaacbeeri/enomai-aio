import Anthropic from '@anthropic-ai/sdk';
import crypto from 'node:crypto';
import { cleanApiKey } from './aiClients.js';
import { blacklistModel, isModelBlacklisted, isModelNotFoundError } from './modelRegistry.js';
import dotenv from 'dotenv';
dotenv.config();

import { geoResponseSchema, normalizeGoogleAuditResult, formatPsiPromptBlock } from './geminiService.js';

const MODEL_CACHE_TTL_MS = 15 * 60 * 1000;
const discoveredModelsCache = new Map();
const lastKnownGoodClaude = new Map();

function scoreModelPriority(id) {
  const s = String(id || '').toLowerCase();
  let tier = 50;
  if (s.includes('sonnet')) tier = 0;
  else if (s.includes('haiku')) tier = 10;
  else if (s.includes('opus')) tier = 20;
  const legacyPenalty = /claude-3/.test(s) ? 30 : 0;
  return tier + legacyPenalty;
}

/**
 * Discovers active Claude model IDs from Anthropic /v1/models (cached for 15 min)
 * so audits never fail solely on retired hardcoded model snapshots.
 */
export async function getCandidateClaudeModels(rawKey = process.env.ANTHROPIC_API_KEY, opts = {}) {
  const apiKey = cleanApiKey(rawKey);
  if (!apiKey) return [];

  const fetchFn = typeof opts.fetchFn === 'function' ? opts.fetchFn : globalThis.fetch;
  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 16);
  const cached = discoveredModelsCache.get(keyHash);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.models.filter((id) => !isModelBlacklisted('claude', id));
  }

  let liveIds = [];
  for (const apiVer of ['2023-06-01', '2026-10-21']) {
    try {
      const res = await fetchFn('https://api.anthropic.com/v1/models?limit=30', {
        headers: { 'x-api-key': apiKey, 'anthropic-version': apiVer },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;
      const body = await res.json();
      const ids = Array.isArray(body?.data) ? body.data.map(m => m?.id).filter(Boolean) : [];
      if (ids.length > 0) {
        liveIds = ids;
        break;
      }
    } catch {
      // Try next header version or cached lastKnownGood
    }
  }

  const sourceIds = liveIds.length > 0 ? liveIds : (lastKnownGoodClaude.get(keyHash) || []);
  const sorted = [...new Set(sourceIds)]
    .filter((id) => !isModelBlacklisted('claude', id))
    .sort((a, b) => scoreModelPriority(a) - scoreModelPriority(b));

  if (liveIds.length > 0) {
    discoveredModelsCache.set(keyHash, { models: sorted, expiresAt: Date.now() + MODEL_CACHE_TTL_MS });
    lastKnownGoodClaude.set(keyHash, liveIds);
  }
  return sorted;
}

const getClaude = (rawKey = process.env.ANTHROPIC_API_KEY) => {
  const apiKey = cleanApiKey(rawKey);
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY environment variable is not configured');
  }
  return { client: new Anthropic({ apiKey }), apiKey };
};

function isFatalAuthOrBillingError(err) {
  const msg = String(err?.message || '').toLowerCase();
  const status = err?.status;
  return (
    status === 401 ||
    status === 403 ||
    msg.includes('credit balance is too low') ||
    msg.includes('invalid x-api-key') ||
    msg.includes('authentication_error') ||
    msg.includes('permission_error') ||
    msg.includes('billing')
  );
}

function withClaudeFallback(client, apiKey) {
  return {
    create: async (params) => {
      const candidates = await getCandidateClaudeModels(apiKey);
      if (candidates.length === 0) {
        throw new Error('No live Anthropic Claude models available');
      }
      let lastErr;
      for (const modelId of candidates) {
        try {
          const res = await client.messages.create({ ...params, model: modelId });
          if (res && typeof res === 'object') {
            res.__modelUsed = modelId;
          }
          return res;
        } catch (err) {
          lastErr = err;
          console.warn(`[CLAUDE SERVICE] Model ${modelId} failed: ${err?.message}`);
          if (isModelNotFoundError(err)) {
            blacklistModel('claude', modelId);
            continue;
          }
          if (isFatalAuthOrBillingError(err)) {
            throw err;
          }
        }
      }
      throw lastErr || new Error('All live Claude models failed');
    },
  };
}

/**
 * Shared Anthropic Messages API caller using dynamic active-model fallback.
 */
export async function createClaudeMessage(params, rawKey = process.env.ANTHROPIC_API_KEY) {
  const { client, apiKey } = getClaude(rawKey);
  return withClaudeFallback(client, apiKey).create(params);
}

function parseClaudeJson(rawText) {
  const stripped = String(rawText || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const firstBrace = stripped.indexOf('{');
  const lastBrace = stripped.lastIndexOf('}');
  const candidate = (firstBrace !== -1 && lastBrace > firstBrace) ? stripped.slice(firstBrace, lastBrace + 1) : stripped;
  return JSON.parse(candidate);
}

export async function runClaudeGeoAudit(url, companyName, crawlingIssues = [], liveSignals = {}) {
  const prompt = `Perform a COMPREHENSIVE Generative Engine Optimization (GEO) analysis for ${url} (Brand Name: ${companyName}).
  
  Lenses to evaluate:
  - Accessibility & WCAG (ARIA, landmarks, heading structure, contrast)
  - Entity & Author Clarity (About, Team, named authors, Organization schemas)
  - Proof & Citation Density (stats, Original data, research links)
  - Content Depth & Quality (conversation query matching, actual helpful answers vs keyword repetition)
  - Semantic HTML structure (<main>, <nav>, <article>, hierarchy)

  Crawling Issues reported: ${crawlingIssues.join(', ') || 'None'}.

  LIVE SIGNALS EXTRACTED FROM PAGE:
  - Schemas: ${JSON.stringify(liveSignals.schemas || [])}
  - Entity Grounding & Knowledge Graph Signals: ${JSON.stringify(liveSignals.entity_grounding || {})}
  - Headings: ${JSON.stringify(liveSignals.headings || {})}
  - Landmarks: ${JSON.stringify(liveSignals.landmarks || {})}${formatPsiPromptBlock(liveSignals)}

  SCHEMA ONTOLOGY RULES:
  - If the site uses an Organization subtype (such as 'NGO', 'Corporation', 'LocalBusiness', 'MedicalOrganization', 'Hospital'), recognize it as a valid Organization schema. Do not report it missing.
  - Do NOT include any example URLs from ${url} in your recommendations. ONLY list working, well-known external URLs (e.g. schema.org, wikidata.org, google documentation) if examples are needed.
  `;

  const completion = await createClaudeMessage({
    max_tokens: 4000,
    system: `You are an expert GEO auditor. Evaluate the website GEO metrics. 
    You must output a single, raw JSON object matching the following structure. Do NOT include markdown blocks, backticks, or preamble. Just return the raw JSON text.
    Schema keys to output:
    {
      "company_name": "string",
      "overall_score": 0,
      "trait_scores": {
        "technical_accessibility": 0,
        "content_snippability": 0,
        "semantic_relevance": 0,
        "topical_authority": 0,
        "brand_mentions": 0
      },
      "trait_explanations": {
        "technical_accessibility": "string",
        "content_snippability": "string",
        "semantic_relevance": "string",
        "topical_authority": "string",
        "brand_mentions": "string"
      },
      "trait_recommendations": {
        "technical_accessibility": "string",
        "content_snippability": "string",
        "semantic_relevance": "string",
        "topical_authority": "string",
        "brand_mentions": "string"
      },
      "summary_insight": "string",
      "overall_recommendations": "string",
      "top_action_items": ["string"],
      "competitive_insights": "string"
    }`,
    messages: [
      { role: 'user', content: prompt }
    ],
    temperature: 0
  });

  const parsed = parseClaudeJson(completion.content[0].text);
  if (parsed && typeof parsed === 'object' && completion.__modelUsed) {
    parsed.__modelUsed = completion.__modelUsed;
  }
  return parsed;
}

export async function runClaudeGoogleAudit(url, companyName, liveSignals = {}, crawlingIssues = []) {
  const prompt = `Perform a comprehensive modern Google algorithm and AI Overview (AIO) audit for ${url} (Brand Name: ${companyName}) across these EXACT 10 modernized Google parameters (each scored 0-10):
  1. Google AI Overview (AIO) Extractability
  2. Information Gain & Original Data
  3. E-E-A-T & Knowledge Graph Grounding
  4. Search Intent & Conversational Depth
  5. Core Web Vitals & INP Responsiveness
  6. Technical Crawlability & Indexation
  7. Internal Architecture & Link Equity
  8. Keyword Optimization & Entity Vectors
  9. Mobile Usability & Layout Stability
  10. Structured Schema & Rich Results

  LIVE PAGE SIGNALS EXTRACTED:
  - Schemas: ${JSON.stringify(liveSignals.schemas || [])}
  - Entity Grounding: ${JSON.stringify(liveSignals.entity_grounding || {})}
  - Headings: ${JSON.stringify(liveSignals.headings || {})}
  - Landmarks: ${JSON.stringify(liveSignals.landmarks || {})}
  - AIO Signals: ${JSON.stringify(liveSignals.aio_signals || {})}
  - Site-Wide Crawl Summary: ${JSON.stringify(liveSignals.site_crawl_summary || { pages_audited: 1 })}
  - Robots.txt AI Policy: ${JSON.stringify(liveSignals.robots_policy || { found: false })}
  - Sitemap Discovery: ${JSON.stringify(liveSignals.sitemap_discovery || { found: false })}${formatPsiPromptBlock(liveSignals)}

  SCORING CALIBRATION RULES (DO NOT COLLAPSE ALL PARAMETERS TO ONE FLOOR SCORE):
  - Evaluate each of the 10 parameters INDEPENDENTLY based on its specific observed evidence:
    * Technical Crawlability (#6): Award 7.0-9.0 if HTTP 200 + canonical tag + sitemap_discovery.found + Googlebot allowed; deduct only for actual crawl/robots blocks.
    * Internal Architecture (#7): Award 6.5-8.5 if descriptive internal links > 10 and <nav> landmark is present, even if BreadcrumbList schema is missing.
    * Mobile Usability & Viewport (#9): Award 7.0-9.0 if has_viewport is true and most images have alt text; deduct proportionally for missing alt attributes.
    * Structured Schema (#10): Award 6.0-8.5 if valid Organization/WebSite/WebPage schemas exist across pages_with_schema; deduct for missing FAQPage/BreadcrumbList.
    * AIO Extractability (#1) & Information Gain (#2): Evaluate across BOTH homepage and site_crawl_summary (avg_word_count, tables, lists across audited pages).
  - Never return identical placeholder scores across unrelated technical parameters.
  `;

  const completion = await createClaudeMessage({
    max_tokens: 4000,
    system: `You are an expert Google & AI Overview ranking auditor. Return ONLY a raw JSON object (no markdown formatting) with keys: overall_google_score (0-100), aio_readiness_score (0-100), information_gain_score (0-100), summary_insight (string), and parameters (array of 10 objects with name, score (0-10), explanation, recommendation, remedy_title).`,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0
  });

  const parsed = parseClaudeJson(completion.content[0].text);
  return normalizeGoogleAuditResult(parsed, url, companyName, liveSignals, crawlingIssues);
}


export async function generateClaudeQA(url, companyName, numQuestions, focusAreas = [], languages = ['english'], exampleQuestions = [], liveContext = {}) {
  const language = languages[0] || 'english';
  const hasExample = exampleQuestions.length > 0;
  const searchSnippets = Array.isArray(liveContext?.search_snippets) ? liveContext.search_snippets : [];

  const targetQuestionsBlock = hasExample ? `
  MANDATORY TARGET QUESTIONS:
  ${exampleQuestions.map((q, i) => `  ${i + 1}. "${q}"`).join('\n')}
  You MUST include explicit Q&A pairs directly answering each target query above (translated naturally to ${language} if non-English), plus additional unique Q&As up to ${numQuestions} total.
  ` : '';

  const crawledPagesList = Array.isArray(liveContext.live_signals?.crawled_pages)
    ? liveContext.live_signals.crawled_pages.map((p) => p.url).filter(Boolean)
    : [];
  const contextLines = [
    liveContext.title ? `Page Title: ${liveContext.title}` : '',
    liveContext.description ? `Meta Description: ${liveContext.description}` : '',
    liveContext.live_signals?.aio_signals?.h1_text ? `Main H1: ${liveContext.live_signals.aio_signals.h1_text}` : '',
    crawledPagesList.length > 0 ? `Crawled Pages Inspected: ${crawledPagesList.join(', ')}` : '',
    Array.isArray(liveContext.live_signals?.passages) && liveContext.live_signals.passages.length > 0
      ? `Verified Domain Passages:\n${liveContext.live_signals.passages.slice(0, 32).map((p, i) => `[${i + 1}] (${p.url}) [${p.section || 'Section'}]: ${p.text}`).join('\n')}`
      : '',
    searchSnippets.length > 0
      ? `Public Search Snippets:\n${searchSnippets.slice(0, 10).map((sn, i) => `[S${i + 1}] (${sn.link || url}): ${sn.snippet}`).join('\n')}`
      : '',
    liveContext.live_signals?.content_snippet ? `Page Content Snippet: ${String(liveContext.live_signals.content_snippet).slice(0, 1600)}` : ''
  ].filter(Boolean).join('\n  ');

  const prompt = `Generate EXACTLY ${numQuestions} unique, GEO-optimized Q&A pairs for "${companyName}" (${url}) in target language "${language}".
  ${targetQuestionsBlock}
  Focus Areas & Grounding: ${focusAreas.join(' | ') || 'general'}
  ${contextLines ? `\n  VERIFIED WEBSITE EVIDENCE:\n  ${contextLines}` : ''}

  Rules:
  - Answers must be direct, factual, and 2-3 sentences grounded in the evidence above.
  - NEVER GENERATE UNPROMPTED PRICING OR ABSENCE Q&AS: Do NOT invent questions about pricing, fees, plans, or discounts unless verified pricing passages explicitly appear in VERIFIED WEBSITE EVIDENCE (or the user explicitly requested it in MANDATORY TARGET QUESTIONS). NEVER claim "${companyName} has no pricing", "does not list/publish/disclose pricing", or lacks a service. If a mandatory target question asks about details absent from the sampled excerpts, do NOT claim absence—state neutrally in ${language} that current details should be confirmed directly on ${url}.
  - BUSINESS RELEVANCE RULE (NO TRIVIA OR WEBSITE STRUCTURE): Focus strictly on substantive topics relevant to "${companyName}"'s business, operations, management/leadership, products/solutions, target markets, customers, and value proposition. NEVER generate trivia or meta-questions about the website's structure, navigation menus, page layout, header/footer links, cookie banners, accessibility widgets, or "what pages/sections exist on the website" (unless explicitly requested in MANDATORY TARGET QUESTIONS).
  - CRITICAL LANGUAGE RULE: Write "question", "answer", and "category" 100% in natural ${language}, while copying "source_quote" verbatim in its original language + matching "source_url".`;

  const completion = await createClaudeMessage({
    max_tokens: 4500,
    system: `You are an expert GEO strategist generating citable Q&A pairs. Return ONLY a raw JSON object (no markdown formatting) with key "qa_pairs" containing an array of objects with keys: question (string), answer (string), category (string), search_intent (string), keywords (array of strings), source_url (string), source_quote (string).`,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.7
  });

  const parsed = parseClaudeJson(completion.content[0].text);
  const pairs = parsed.qa_pairs || [];
  if (completion.__modelUsed) pairs.__modelUsed = completion.__modelUsed;
  return pairs;
}


export async function validateClaudeQAPair(url, companyName, question, answer, evidence = {}) {
  const evidenceBlock = evidence?.sourceQuote
    ? `\n  VERIFIED CRAWLED PASSAGE (${evidence.sourceUrl || url}):\n  "${evidence.sourceQuote}"\n  Cross-Lingual Rule: The Q&A may be localized/translated while the crawled quote is in its original language. Set is_valid=true and sources_found=true if the answer accurately conveys the facts in the crawled passage for "${companyName}" without invented numbers or competitor confusion.`
    : (evidence?.evidenceDigest ? `\n  CRAWLED SITE CONTEXT:\n  ${String(evidence.evidenceDigest).slice(0, 1200)}` : '');

  const prompt = `Validate this Q&A about the company "${companyName}" at website ${url}.
  STRICT CLAIM-LEVEL GROUNDING RULE: Verify EVERY factual claim, capability, and qualifier/adjective in the Answer (e.g., "automated", "real-time", "live", "24/7", numbers, pricing). If ANY detail is not explicitly supported by the supplied evidence, list it in "unsupported_claims", set "is_valid": false, and provide a "sanitized_answer" with unsupported detail(s) removed.
  ABSENCE-CLAIM RULE: If the Answer asserts the brand does not list/publish/disclose/provide something (such as pricing) or says information was not found in the crawled pages, set "is_valid": false and record it in "unsupported_claims" unless a verbatim crawled quote explicitly states that policy.${evidenceBlock}

  Question: ${question}
  Answer: ${answer}`;

  const completion = await createClaudeMessage({
    max_tokens: 700,
    system: 'You are an expert Q&A validator. Return ONLY a raw JSON object (no markdown formatting) with keys: is_valid (boolean), reasoning (string), sources_found (boolean), domain_match (boolean), company_match (boolean), unsupported_claims (string[]), sanitized_answer (string).',
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.1
  });

  return parseClaudeJson(completion.content[0].text);
}

export async function validateClaudeQAPairBatch(url, companyName, items = []) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const itemsBlock = items.map((it) => {
    const ev = it.sourceQuote
      ? `VERIFIED PASSAGE (${it.sourceUrl || url}): "${String(it.sourceQuote).slice(0, 450)}"`
      : (it.evidenceDigest ? `CRAWLED CONTEXT: ${String(it.evidenceDigest).slice(0, 450)}` : 'No crawled passage supplied.');
    return `[Item ${it.index}]
Question: ${it.question}
Answer: ${it.answer}
Evidence: ${ev}`;
  }).join('\n\n');

  const prompt = `Validate each Q&A item below about "${companyName}" at website ${url}.
Cross-Lingual Rule: Q&As may be translated while the crawled quote is in its original language.
ABSENCE-CLAIM RULE: If an Answer asserts the brand has no pricing, does not list/publish/disclose something, or says info was not found in crawled pages, set is_valid=false and include it in unsupported_claims unless stated verbatim in Evidence.
CLAIM-LEVEL RULE: List any unsupported detail in unsupported_claims, set is_valid=false, and provide sanitized_answer removing unsupported details.
${itemsBlock}`;

  const completion = await createClaudeMessage({
    max_tokens: 2200,
    system: 'You are an expert batch Q&A validator. Return ONLY raw JSON (no markdown) with key "results": array of { index (integer), is_valid (boolean), reasoning (string), sources_found (boolean), domain_match (boolean), company_match (boolean), unsupported_claims (string[]), sanitized_answer (string) }.',
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.1
  });

  const parsed = parseClaudeJson(completion.content[0].text);
  return Array.isArray(parsed?.results) ? parsed.results : [];
}