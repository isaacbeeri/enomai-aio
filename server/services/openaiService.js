import dotenv from 'dotenv';
dotenv.config();

import { createOpenAIClient } from './aiClients.js';
import { getCandidateOpenAIModels, chatCompletionWithOpenAIFallback } from './modelRegistry.js';

async function createDynamicCompletion(openai, params, tier = 'fast') {
  const { completion, modelUsed } = await chatCompletionWithOpenAIFallback(openai, params, tier);
  if (completion && !completion.model && modelUsed) {
    completion.model = modelUsed;
  }
  return completion;
}
import { geoResponseSchema, googleResponseSchema, qaResponseSchema, normalizeGoogleAuditResult, stampAuditDateOnSolution, formatPsiPromptBlock } from './geminiService.js';

const getOpenAI = () => createOpenAIClient(process.env.OPENAI_API_KEY);

// Helper to make schemas compliant with OpenAI structured output guidelines
function makeSchemaStrict(schema) {
  if (typeof schema !== 'object' || schema === null) return schema;
  const clone = Array.isArray(schema) ? [] : {};
  for (const k in schema) {
    clone[k] = makeSchemaStrict(schema[k]);
  }
  if (clone.type === 'object') {
    clone.additionalProperties = false;
    if (clone.properties) {
      clone.required = Object.keys(clone.properties);
    }
  }
  return clone;
}

export async function runOpenAIGeoAudit(url, companyName, crawlingIssues = [], liveSignals = {}) {
  const openai = getOpenAI();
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
  - Landmarks: ${JSON.stringify(liveSignals.landmarks || {})}
  - Site-Wide Crawl Summary: ${JSON.stringify(liveSignals.site_crawl_summary || { pages_audited: 1 })}
  - Robots.txt AI Crawler Policy: ${JSON.stringify(liveSignals.robots_policy || { found: false })}${formatPsiPromptBlock(liveSignals)}

  SCHEMA ONTOLOGY RULES:
  - If the site uses an Organization subtype (such as 'NGO', 'Corporation', 'LocalBusiness', 'MedicalOrganization', 'Hospital'), recognize it as a valid Organization schema. Do not report it missing.
  - Do NOT include any example URLs from ${url} in your recommendations. ONLY list working, well-known external URLs (e.g. schema.org, wikidata.org, google documentation) if examples are needed.
  `;

  const strictSchema = makeSchemaStrict(geoResponseSchema);

  let completion;
  try {
    completion = await createDynamicCompletion(openai, {
      messages: [
        { role: 'system', content: 'You are an expert GEO auditor applying the Gemini AI-Engine Evaluation Framework. Return strict JSON. Do NOT include example URLs from the analyzed website.' },
        { role: 'user', content: prompt }
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "geo_traits",
          schema: strictSchema,
          strict: true
        }
      },
      temperature: 0,
      seed: 42
    });
  } catch (strictErr) {
    completion = await createDynamicCompletion(openai, {
      messages: [
        { role: 'system', content: 'You are an expert GEO auditor. Return valid JSON with keys: scores (technical_accessibility, content_snippability, semantic_relevance, topical_authority, brand_mentions as 0-10 numbers), summary_insight, overall_recommendations, top_action_items (array), competitive_insights.' },
        { role: 'user', content: prompt }
      ],
      response_format: { type: "json_object" },
      temperature: 0,
      seed: 42
    });
  }

  const parsed = JSON.parse(completion.choices[0].message.content);
  if (parsed && typeof parsed === 'object') parsed.__modelUsed = completion.model || 'openai-latest';
  return parsed;
}

export async function validateQAPair(url, companyName, question, answer, evidence = {}) {
  const openai = getOpenAI();
  const host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname;
  const evidenceBlock = evidence?.sourceQuote
    ? `\n  VERIFIED CRAWLED PASSAGE (${evidence.sourceUrl || url}):\n  "${evidence.sourceQuote}"\n  Cross-Lingual Rule: The Q&A may be translated into another language (such as Hebrew) while the crawled quote is in English/original language. Set is_valid=true and sources_found=true if the answer accurately conveys the facts in the crawled passage for "${companyName}" without invented numbers or competitor confusion.`
    : (evidence?.evidenceDigest ? `\n  CRAWLED SITE CONTEXT:\n  ${String(evidence.evidenceDigest).slice(0, 1200)}` : '');

  const prompt = `Validate this Q&A about the company "${companyName}" at domain ${host}.
  Strict domain rule: Only evaluate against https://${host}/ and the supplied crawled evidence. Ignore similarly named unrelated entities.
  Requirements:
  - Question must be clear and unique.
  - STRICT CLAIM-LEVEL GROUNDING RULE: Verify EVERY factual claim, capability, and qualifier/adjective in the Answer (e.g., "automated", "real-time", "live", "24/7", numbers, pricing, guarantees, superlatives).
  - ABSENCE-CLAIM RULE: If the Answer claims the brand "does not list", "does not publish", "does not disclose", or "does not provide" something (such as pricing) OR states information was "not found in the crawled pages", you MUST set "is_valid": false and include it in "unsupported_claims" unless the supplied crawled evidence explicitly states that policy verbatim.
  - If ANY detail in the Answer is NOT explicitly supported by the supplied crawled evidence, list those exact phrases in "unsupported_claims", set "is_valid": false, and provide a "sanitized_answer" that removes ONLY the unsupported detail(s) while preserving all source-supported facts.
  - If every claim in the Answer is supported, set "unsupported_claims": [] and "sanitized_answer": "".
  - Answer should be 1-4 concise, factual sentences.
  - Company reference must match "${companyName}".${evidenceBlock}

  Question: ${question}
  Answer: ${answer}
  `;

  const validationSchema = {
    type: "object",
    properties: {
      is_valid: { type: "boolean" },
      reasoning: { type: "string" },
      sources_found: { type: "boolean" },
      domain_match: { type: "boolean" },
      company_match: { type: "boolean" },
      extracted_company: { type: "string" },
      sources: { type: "array", items: { type: "string" } },
      unsupported_claims: { type: "array", items: { type: "string" } },
      sanitized_answer: { type: "string" }
    }
  };

  const strictValidationSchema = makeSchemaStrict(validationSchema);

  const completion = await createDynamicCompletion(openai, {
    messages: [
      { role: 'system', content: 'You are an expert Q&A validator. Evaluate the factual truth and domain correctness of the given Q&A.' },
      { role: 'user', content: prompt }
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "qa_validation",
        schema: strictValidationSchema,
        strict: true
      }
    },
    temperature: 0.1
  });

  return JSON.parse(completion.choices[0].message.content);
}

export async function validateQAPairBatch(url, companyName, items = []) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const openai = getOpenAI();
  const host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname;

  const itemsBlock = items.map((it) => {
    const ev = it.sourceQuote
      ? `VERIFIED PASSAGE (${it.sourceUrl || url}): "${String(it.sourceQuote).slice(0, 450)}"`
      : (it.evidenceDigest ? `CRAWLED CONTEXT: ${String(it.evidenceDigest).slice(0, 450)}` : 'No crawled passage supplied.');
    return `[Item ${it.index}]
Question: ${it.question}
Answer: ${it.answer}
Evidence: ${ev}`;
  }).join('\n\n');

  const prompt = `Validate each Q&A item below about "${companyName}" at domain ${host}.
Strict domain rule: Evaluate ONLY against https://${host}/ and each item's supplied crawled evidence.
Cross-Lingual Rule: Questions/answers may be translated (e.g., Mandarin, Hebrew, Arabic) while the crawled quote is in English/original language. Set is_valid=true if the answer accurately conveys facts in the evidence for "${companyName}" without invented numbers or competitor confusion.
ABSENCE-CLAIM RULE: If an Answer asserts the brand "does not list", "does not publish", "has no pricing", or says info was "not found in the crawled pages", set is_valid=false and include it in unsupported_claims unless the supplied evidence explicitly states that policy verbatim.
CLAIM-LEVEL RULE: If any detail in an Answer is NOT supported by its evidence, list exact unsupported phrases in unsupported_claims, set is_valid=false, and provide sanitized_answer removing ONLY unsupported details. Otherwise set unsupported_claims: [] and sanitized_answer: "".

Return strict JSON with "results" containing ONE entry per input Item matching its exact integer "index":
${itemsBlock}`;

  const batchSchema = makeSchemaStrict({
    type: 'object',
    properties: {
      results: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            index: { type: 'integer' },
            is_valid: { type: 'boolean' },
            reasoning: { type: 'string' },
            sources_found: { type: 'boolean' },
            domain_match: { type: 'boolean' },
            company_match: { type: 'boolean' },
            unsupported_claims: { type: 'array', items: { type: 'string' } },
            sanitized_answer: { type: 'string' }
          }
        }
      }
    }
  });

  const completion = await createDynamicCompletion(openai, {
    messages: [
      { role: 'system', content: 'You are an expert batch Q&A fact-checker. Validate every item accurately against its supplied evidence and return strict JSON.' },
      { role: 'user', content: prompt }
    ],
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'qa_validation_batch',
        schema: batchSchema,
        strict: true
      }
    },
    temperature: 0.1
  });

  const parsed = JSON.parse(completion.choices[0].message.content);
  return Array.isArray(parsed?.results) ? parsed.results : [];
}

export async function checkOpenAIEngineReferral(url, companyName, question) {
  const openai = getOpenAI();
  const host = url.replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0];
  const prompt = `Act as a simulated generative search engine answering the query: "${question}".
Generate a short response to the query.
Analyze if your answer directly mentions or references the brand "${companyName}" or the domain "${host}".
If it references other companies/sites and ignores "${companyName}", set is_referring_target to false, list the referred entities, and generate an alert message explaining why the engine refers to competitors instead of "${companyName}".`;

  const schema = {
    type: "object",
    properties: {
      simulated_response: { type: "string" },
      is_referring_target: { type: "boolean" },
      referred_entities: { type: "array", items: { type: "string" } },
      alert_message: { type: "string" }
    }
  };

  const strictSchema = makeSchemaStrict(schema);

  const completion = await createDynamicCompletion(openai, {
    messages: [
      { role: 'system', content: 'You are a simulated AI search engine providing realistic citations and referrals.' },
      { role: 'user', content: prompt }
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "referral_check",
        schema: strictSchema,
        strict: true
      }
    },
    temperature: 0.2
  });

  const parsedSim = JSON.parse(completion.choices[0].message.content);
  return {
    ...parsedSim,
    probe_mode: 'simulated',
    is_simulated: true,
    engine: 'OpenAI (Simulated - Not Live)',
    probed_at: new Date().toISOString(),
    prompt_used: question,
    response_excerpt: parsedSim?.simulated_response || '',
    cited_urls: [],
    domain_cited: false,
    brand_named: Boolean(parsedSim?.is_referring_target),
  };
}

export async function runOpenAIGoogleAudit(url, companyName, liveSignals = {}, crawlingIssues = []) {
  const openai = getOpenAI();
  const prompt = `Perform a comprehensive modern Google algorithm and AI Overview (AIO) audit for ${url} (Brand Name: ${companyName}) across these EXACT 10 modernized Google parameters (each scored 0-10):
  1. Google AI Overview (AIO) Extractability (Evaluates answer velocity, 45-word definition blocks, structured comparison tables, and <ol> list sequences for Gemini AIO citations)
  2. Information Gain & Original Data (Evaluates whether content contains proprietary statistics, original survey data, and firsthand experience, or if it regurgitates standard SERP copy)
  3. E-E-A-T & Knowledge Graph Grounding (Evaluates author credentials, Wikidata entity QIDs, sameAs external profiles, and official company registration taxID)
  4. Search Intent & Conversational Depth (Evaluates coverage of primary and secondary natural-language queries, sub-questions, and semantic depth)
  5. Core Web Vitals & INP Responsiveness (Evaluates Interaction to Next Paint latency, main-thread script execution, and visual layout stability)
  6. Technical Crawlability & Indexation (Evaluates semantic HTML5 landmarks, clean canonical integrity, robots directives, and rendering speed)
  7. Internal Architecture & Link Equity (Evaluates contextual internal links, hub-and-spoke topic clusters, and anchor text relevance)
  8. Keyword Optimization & Entity Vectors (Evaluates natural topical entity vectors, heading hierarchy alignment, and absence of keyword stuffing)
  9. Mobile Usability & Layout Stability (Evaluates touch-target ergonomics, viewport responsiveness, and zero layout shifting on mobile screens)
  10. Structured Schema & Rich Results (Evaluates FAQPage, Organization/LocalBusiness subtypes, BreadcrumbList, and rich snippet eligibility)

  LIVE PAGE SIGNALS EXTRACTED:
  - Detected Schemas: ${JSON.stringify(liveSignals.schemas || [])}
  - Entity Grounding: ${JSON.stringify(liveSignals.entity_grounding || {})}
  - Headings: ${JSON.stringify(liveSignals.headings || {})}
  - Semantic Landmarks: ${JSON.stringify(liveSignals.landmarks || {})}
  - AIO Structural Signals: ${JSON.stringify(liveSignals.aio_signals || {})}
  - Site-Wide Crawl Summary: ${JSON.stringify(liveSignals.site_crawl_summary || { pages_audited: 1 })}
  - Robots.txt AI Policy: ${JSON.stringify(liveSignals.robots_policy || { found: false })}
  - Sitemap Discovery: ${JSON.stringify(liveSignals.sitemap_discovery || { found: false })}
  - Crawling Issues: ${Array.isArray(crawlingIssues) && crawlingIssues.length ? crawlingIssues.join(', ') : 'None'}${formatPsiPromptBlock(liveSignals)}
  - Page Content Snippet: ${liveSignals.content_snippet ? liveSignals.content_snippet.substring(0, 600) : ''}...

  SCORING CALIBRATION RULES (DO NOT COLLAPSE ALL PARAMETERS TO ONE FLOOR SCORE):
  - Evaluate each of the 10 parameters INDEPENDENTLY based on its specific observed evidence:
    * Technical Crawlability (#6): Award 7.0-9.0 if HTTP 200 + canonical tag + sitemap_discovery.found + Googlebot allowed; deduct only for actual crawl/robots blocks.
    * Internal Architecture (#7): Award 6.5-8.5 if descriptive internal links > 10 and <nav> landmark is present, even if BreadcrumbList schema is missing.
    * Mobile Usability & Viewport (#9): Award 7.0-9.0 if has_viewport is true and most images have alt text; deduct proportionally for missing alt attributes.
    * Structured Schema (#10): Award 6.0-8.5 if valid Organization/WebSite/WebPage schemas exist across pages_with_schema; deduct for missing FAQPage/BreadcrumbList.
    * AIO Extractability (#1) & Information Gain (#2): Evaluate across BOTH homepage and site_crawl_summary (avg_word_count, tables, lists across audited pages).
  - Never return identical placeholder scores across unrelated technical parameters.

  CRITICAL SCORING & REMEDY RULES:
  - You MUST return all 10 parameters in the "parameters" array in the exact order above.
  - For each of the 10 parameters, provide:
    * name: the exact parameter name
    * score: realistic score (0.0 to 10.0)
    * explanation: concrete diagnosis of why points were awarded or deducted for ${url}
    * recommendation: concise actionable technical advice for ${companyName}
    * remedy_title: a specific, compelling solution title (e.g. "Inject 45-Word AIO Direct Answer Definition Block", "Add Proprietary Benchmark Data Table", "Enrich Schema with Wikidata QID")
  - Provide an overall_google_score (0-100).
  - Provide an aio_readiness_score (0-100) specifically measuring readiness to capture Google's top AI Overview citation.
  - Provide an information_gain_score (0-100) measuring content uniqueness and original data value.
  - Provide a summary_insight summarizing the domain's standing in Google's modern algorithm.
  `;

  const strictSchema = makeSchemaStrict(googleResponseSchema);

  const completion = await createDynamicCompletion(openai, {
    messages: [
      { role: 'system', content: 'You are an expert Google Search & AI Overview (AIO) ranking auditor. Evaluate all 10 Google parameters accurately based on the live crawled DOM signals and brand knowledge graph. Return strict JSON.' },
      { role: 'user', content: prompt }
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "google_strength_audit",
        schema: strictSchema,
        strict: true
      }
    },
    temperature: 0,
    seed: 42
  });

  const parsed = JSON.parse(completion.choices[0].message.content);
  return normalizeGoogleAuditResult(parsed, url, companyName, liveSignals, crawlingIssues);
}

export async function runOpenAICrossEngineAudit(engineName, url, companyName, crawlingIssues = [], liveSignals = {}) {
  const openai = getOpenAI();
  const prompt = `Evaluate the Generative Engine Optimization (GEO) 5 core traits AND the 10 modern Google Strength Parameters for ${url} (${companyName}) specifically under the retrieval, citation, and ranking lens of "${engineName}".

  LIVE CRAWLED DOM SIGNALS:
  - Crawl Issues: ${Array.isArray(crawlingIssues) && crawlingIssues.length > 0 ? crawlingIssues.join(', ') : 'None (clean crawl)'}
  - Schemas: ${JSON.stringify(liveSignals?.schemas || [])}
  - Entity Grounding & Knowledge Graph: ${JSON.stringify(liveSignals?.entity_grounding || {})}
  - Headings Structure: ${JSON.stringify(liveSignals?.headings || {})}
  - Semantic Landmarks: ${JSON.stringify(liveSignals?.landmarks || {})}
  - AIO Signals: ${JSON.stringify(liveSignals?.aio_signals || {})}${formatPsiPromptBlock(liveSignals)}
  - Text Snippet: ${(liveSignals?.content_snippet || '').slice(0, 450)}

  Score each metric independently from 1.0 to 9.8 out of 10 based strictly on its specific observed signals (including site-wide crawl coverage, robots.txt, and sitemap) and ${engineName}'s retrieval weighting.`;

  const crossSchema = makeSchemaStrict({
    type: "object",
    properties: {
      trait_scores: {
        type: "object",
        properties: {
          technical_accessibility: { type: "number" },
          content_snippability: { type: "number" },
          semantic_relevance: { type: "number" },
          topical_authority: { type: "number" },
          brand_mentions: { type: "number" }
        }
      },
      google_parameter_scores: {
        type: "object",
        properties: {
          aio_extractability: { type: "number" },
          information_gain: { type: "number" },
          eeat_knowledge_graph: { type: "number" },
          search_intent_depth: { type: "number" },
          core_web_vitals: { type: "number" },
          technical_crawlability: { type: "number" },
          internal_architecture: { type: "number" },
          keyword_entity_vectors: { type: "number" },
          mobile_usability: { type: "number" },
          structured_schema: { type: "number" }
        }
      }
    }
  });

  const completion = await createDynamicCompletion(openai, {
    messages: [
      { role: 'system', content: `You are simulating the exact retrieval and ranking scoring weights of ${engineName}. Return strict JSON.` },
      { role: 'user', content: prompt }
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "cross_engine_audit",
        schema: crossSchema,
        strict: true
      }
    },
    temperature: 0.25
  });

  return JSON.parse(completion.choices[0].message.content);
}

export async function generateOpenAIActionSolution(actionItem, url, companyName, context = {}) {
  const openai = getOpenAI();
  const canonicalUrl = context.canonicalUrl || url;
  const logoUrl = context.logoUrl || '';
  const entityGrounding = context.entityGrounding || {};
  const detectedEntities = context.detectedEntities || [];
  const auditDateObj = context.auditDate ? new Date(context.auditDate) : new Date();
  const validAuditDate = Number.isNaN(auditDateObj.getTime()) ? new Date() : auditDateObj;
  const isoAuditDate = validAuditDate.toISOString().slice(0, 10);
  const humanAuditDate = validAuditDate.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

  const prompt = `You are a world-class Generative Engine Optimization (GEO) and technical SEO engineer.
Generate a verified, production-ready, non-destructive solution for this Action Item: "${actionItem}".

TARGET BRAND PROFILE:
- Target Website URL: ${url}
- Canonical Domain: ${canonicalUrl}
- Brand Name: ${companyName}
- Verified Brand Logo: ${logoUrl || 'None detected'}
- Audit Date: ${humanAuditDate} (${isoAuditDate})
- Existing Entity Grounding Signals: ${JSON.stringify(entityGrounding)}
- Detected Schema Snippets: ${JSON.stringify(detectedEntities)}

MANDATORY ACCURACY & DEPLOYABILITY RULES:
1. CANONICAL DOMAIN INTEGRITY: Always use the exact canonical domain (${canonicalUrl}). If Brand Name looks like a long page title/tagline (e.g. contains ":" or "|"), use the concise short brand name rather than the full title string.
2. ZERO DUMMY PLACEHOLDERS & ZERO UNVERIFIED CLAIMS (CRITICAL): NEVER output placeholders like "YOUR_LOGO_PATH.png", "YOUR_PHONE", "YOUR_NAME", or "YOUR_CITY". Use verified logo "${logoUrl}" (omit from JSON-LD if empty, or use "[YOUR-VERIFIED-IMAGE-URL]" in HTML draft templates). NEVER invent founding dates, street addresses, telephone numbers, contact emails, customer/office/employee counts, SLA/uptime percentages, pricing/free trials, certifications (ISO 27001, SOC 2, HIPAA, PCI-DSS), unverified sameAs/LinkedIn/Wikidata URLs, knowsAbout topics, or fabricated script/image paths (like "/assets/analytics-bundle.js" or "/logo.png") that are not literally present in Existing Entity Grounding Signals or Detected Schema Snippets. Omit unverified optional fields cleanly.
3. CLEAN FORMATTING, PUBLIC COPY & NON-DESTRUCTIVE ADDITIVE ENRICHMENT: Format HTML and JSON-LD with clean multi-line indentation (never single-line minified HTML), avoid hardcoded inline style="..." colors/borders so the host website's CSS applies cleanly, and NEVER write internal meta-phrases like "as stated in official schema" or "per GEO audit" inside visible public HTML text. Output complete, copy-pasteable JSON-LD or HTML/CSS snippet ready for production deployment.
   - If the item relates to "AI Overview" or "Extractability": generate an exact HTML <section class="aio-answer-block"> containing a 45-word direct answer definition for ${companyName} followed by a structured HTML comparison <table> or <ol> list.
   - If the item relates to "Information Gain" or "Original Data": NEVER invent statistics, office counts, customer counts, trial terms, SLA numbers, or "Source: ... official data" / "Last Verified:" claims. Only emit facts explicitly present in Existing Entity Grounding Signals with their exact URL; otherwise emit a clean HTML <aside> draft template with explicit empty placeholders ([ADD YOUR VERIFIED METRIC], [ADD YOUR FIGURE], [ADD OFFICIAL SOURCE URL & DATE]) and NO "Verified" wording in the heading, aria-label, title, or source line.
   - If the item relates to "Internal Architecture", "Link Equity", "BreadcrumbList", or "Hub-and-Spoke": generate BOTH (1) a crawlable semantic <nav> HTML block with 4-5 descriptive, entity-rich anchor links (with a comment showing ❌ Generic anchor text to avoid vs ✅ Entity-rich anchor text to use), AND (2) a valid <script type="application/ld+json"> BreadcrumbList schema block.
   - If the item relates to "Schema" or "E-E-A-T" or "Wikidata": generate a complete, valid <script type="application/ld+json"> block with Organization, WebSite, BreadcrumbList, sameAs, and knowsAbout.
4. Provide exact, simple numbered step-by-step instructions (Step 1, Step 2, Step 3) in 'placement_instructions'.
5. AUDIT DATE STAMPING: Today's audit date is ${humanAuditDate} (${isoAuditDate}). If you include any verification date stamp (such as "Last Verified:"), you MUST use "${humanAuditDate}" — NEVER invent outdated dates like "May 2025".`;

  const solutionSchema = {
    type: "object",
    properties: {
      title: { type: "string" },
      description: { type: "string" },
      solution_type: { type: "string", enum: ["code", "markdown", "steps"] },
      code_content: { type: "string" },
      placement_instructions: { type: "string" }
    },
    required: ["title", "description", "solution_type", "code_content", "placement_instructions"]
  };

  const strictSchema = makeSchemaStrict(solutionSchema);

  const completion = await createDynamicCompletion(openai, {
    messages: [
      { role: 'system', content: 'You are an expert GEO/SEO engineer providing verified, zero-placeholder code remedies.' },
      { role: 'user', content: prompt }
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "action_solution",
        schema: strictSchema,
        strict: true
      }
    },
    temperature: 0.2
  });

  return stampAuditDateOnSolution(JSON.parse(completion.choices[0].message.content), validAuditDate);
}


export async function generateOpenAIQA(url, companyName, numQuestions, focusAreas = [], languages = ['english'], exampleQuestions = [], liveContext = {}) {
  const openai = getOpenAI();
  const langList = Array.isArray(languages) ? languages : [languages].filter(Boolean);
  const language = langList[0] || 'english';
  const targetList = Array.isArray(exampleQuestions) ? exampleQuestions : [];
  const hasExample = targetList.length > 0;
  const searchSnippets = Array.isArray(liveContext?.search_snippets) ? liveContext.search_snippets : [];

  const targetQuestionsBlock = hasExample ? `
  MANDATORY TARGET QUESTIONS:
  The user wants their site cited when users ask these custom queries:
  ${targetList.map((q, i) => `  ${i + 1}. "${q}"`).join('\n')}

  You MUST explicitly include Q&A pairs that directly answer EVERY target question above (naturally translating the question into ${language} when ${language} is non-English!), PLUS generate additional distinct domain-grounded Q&A pairs until the total array contains EXACTLY ${numQuestions} unique pairs.
  ` : '';

  const focusBlock = `Focus Areas & Rules: ${focusAreas.join(' | ') || 'general'}`;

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

  const prompt = `Generate EXACTLY ${numQuestions} distinct, high-quality, GEO-optimized Q&A pairs for "${companyName}" (${url}) in target language "${language}".
  ${targetQuestionsBlock}
  ${focusBlock}
  ${contextLines ? `\n  VERIFIED WEBSITE EVIDENCE:\n  ${contextLines}` : ''}

  Strict Rules:
  - Output EXACTLY ${numQuestions} unique items in qa_pairs.
  - Answers must be direct, factual, citable (2-3 sentences), grounded ONLY in the verified evidence above for "${companyName}". Never invent unverified prices, features, or competitor claims.
  - NEVER GENERATE UNPROMPTED PRICING OR ABSENCE Q&AS: Do NOT invent questions about pricing, fees, plans, or discounts unless verified pricing passages explicitly appear in VERIFIED WEBSITE EVIDENCE (or the user explicitly requested it in MANDATORY TARGET QUESTIONS). NEVER claim "${companyName} has no pricing", "does not list/publish/disclose pricing", or lacks a service. If a mandatory target question asks about details absent from the sampled excerpts, do NOT claim absence—state neutrally in ${language} that current details should be confirmed directly on ${url}.
  - BUSINESS RELEVANCE RULE (NO TRIVIA OR WEBSITE STRUCTURE): Focus strictly on substantive topics relevant to "${companyName}"'s business, operations, management/leadership, products/solutions, target markets, customers, and value proposition. NEVER generate trivia or meta-questions about the website's structure, navigation menus, page layout, header/footer links, cookie banners, accessibility widgets, or "what pages/sections exist on the website" (unless explicitly requested in MANDATORY TARGET QUESTIONS).
  - CRITICAL LANGUAGE RULE: Write "question", "answer", and "category" 100% in natural ${language} (if ${language} is Hebrew, write fluent Hebrew—NEVER leave English sentences inside "answer"). Copy "source_quote" verbatim in its original source language from VERIFIED WEBSITE EVIDENCE and set "source_url" to the matching passage URL.
  - Return strict JSON matching the schema.`;

  const strictSchema = makeSchemaStrict(qaResponseSchema);

  const completion = await createDynamicCompletion(openai, {
    messages: [
      { role: 'system', content: 'You are an expert GEO (Generative Engine Optimization) strategist generating citable Q&A pairs. Return strict JSON.' },
      { role: 'user', content: prompt }
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "qa_pairs_response",
        schema: strictSchema,
        strict: true
      }
    },
    temperature: 0.7
  });

  const parsed = JSON.parse(completion.choices[0].message.content);
  return parsed.qa_pairs || [];
}
