import Anthropic from '@anthropic-ai/sdk';
import dotenv from 'dotenv';
dotenv.config();

import { geoResponseSchema, normalizeGoogleAuditResult } from './geminiService.js';

const getClaude = () => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY environment variable is not configured');
  }
  return new Anthropic({ apiKey });
};

const CLAUDE_FALLBACK_MODELS = ['claude-sonnet-5-5', 'claude-sonnet-4-6', 'claude-haiku-5-5'];

function withClaudeFallback(client) {
  return {
    create: async (params) => {
      let lastErr;
      for (const modelId of CLAUDE_FALLBACK_MODELS) {
        try {
          const res = await client.messages.create({ ...params, model: modelId });
          if (res && typeof res === 'object') {
            res.__modelUsed = modelId;
          }
          return res;
        } catch (err) {
          lastErr = err;
          console.warn(`[CLAUDE SERVICE] Model ${modelId} failed: ${err?.message}`);
        }
      }
      throw lastErr;
    },
  };
}

export async function runClaudeGeoAudit(url, companyName, crawlingIssues = [], liveSignals = {}) {
  const anthropic = getClaude();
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

  SCHEMA ONTOLOGY RULES:
  - If the site uses an Organization subtype (such as 'NGO', 'Corporation', 'LocalBusiness', 'MedicalOrganization', 'Hospital'), recognize it as a valid Organization schema. Do not report it missing.
  - Do NOT include any example URLs from ${url} in your recommendations. ONLY list working, well-known external URLs (e.g. schema.org, wikidata.org, google documentation) if examples are needed.
  `;

  const completion = await withClaudeFallback(anthropic).create({
    model: CLAUDE_FALLBACK_MODELS[0],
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
    temperature: 0.2
  });

  const rawText = completion.content[0].text.trim();
  const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
  const parsed = JSON.parse(cleanJson);
  if (parsed && typeof parsed === 'object' && completion.__modelUsed) {
    parsed.__modelUsed = completion.__modelUsed;
  }
  return parsed;
}

export async function runClaudeGoogleAudit(url, companyName, liveSignals = {}, crawlingIssues = []) {
  const anthropic = getClaude();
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
  `;

  const completion = await withClaudeFallback(anthropic).create({
    model: CLAUDE_FALLBACK_MODELS[0],
    max_tokens: 4000,
    system: `You are an expert Google & AI Overview ranking auditor. Return ONLY a raw JSON object (no markdown formatting) with keys: overall_google_score (0-100), aio_readiness_score (0-100), information_gain_score (0-100), summary_insight (string), and parameters (array of 10 objects with name, score (0-10), explanation, recommendation, remedy_title).`,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.2
  });

  const rawText = completion.content[0].text.trim();
  const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
  const parsed = JSON.parse(cleanJson);
  return normalizeGoogleAuditResult(parsed, url, companyName, liveSignals, crawlingIssues);
}


export async function generateClaudeQA(url, companyName, numQuestions, focusAreas = [], languages = ['english'], exampleQuestions = [], liveContext = {}) {
  const anthropic = getClaude();
  const language = languages[0] || 'english';
  const hasExample = exampleQuestions.length > 0;

  const targetQuestionsBlock = hasExample ? `
  TARGET QUESTIONS:
  The user wants AI engines to cite their site when users ask these questions:
  ${exampleQuestions.map((q, i) => `  ${i + 1}. "${q}"`).join('\n')}
  
  Every Q&A generated must be a direct semantic variant or sub-question of these target queries, and the answers must contain specific factual details from ${url} that directly satisfy the query.
  ` : `Focus Areas: ${focusAreas.join(', ') || 'general'}`;

  const contextLines = [
    liveContext.title ? `Page Title: ${liveContext.title}` : '',
    liveContext.description ? `Meta Description: ${liveContext.description}` : '',
    liveContext.live_signals?.aio_signals?.h1_text ? `Main H1: ${liveContext.live_signals.aio_signals.h1_text}` : '',
    liveContext.live_signals?.content_snippet ? `Page Content Snippet: ${String(liveContext.live_signals.content_snippet).slice(0, 1600)}` : '',
    Array.isArray(liveContext.live_signals?.passages) && liveContext.live_signals.passages.length > 0
      ? `Verified Domain Passages:\n${liveContext.live_signals.passages.slice(0, 12).map((p, i) => `[${i + 1}] (${p.url}): ${p.text}`).join('\n')}`
      : ''
  ].filter(Boolean).join('\n  ');

  const prompt = `Generate ${numQuestions} high-quality, GEO-optimized Q&A pairs for the company "${companyName}" at website ${url} in ${language}.
  ${targetQuestionsBlock}
  ${contextLines ? `\n  LIVE WEBSITE CONTEXT:\n  ${contextLines}` : ''}

  Rules:
  - Answers must be direct, citable, and 2-3 sentences long.
  - Ground answers in the target brand "${companyName}" and domain ${url}.`;

  const completion = await withClaudeFallback(anthropic).create({
    model: CLAUDE_FALLBACK_MODELS[0],
    max_tokens: 4000,
    system: `You are an expert GEO strategist generating citable Q&A pairs. Return ONLY a raw JSON object (no markdown formatting) with key "qa_pairs" containing an array of objects with keys: question (string), answer (string), category (string), search_intent (string), keywords (array of strings).`,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.7
  });

  const rawText = completion.content[0].text.trim();
  const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
  const parsed = JSON.parse(cleanJson);
  const pairs = parsed.qa_pairs || [];
  if (completion.__modelUsed) pairs.__modelUsed = completion.__modelUsed;
  return pairs;
}
