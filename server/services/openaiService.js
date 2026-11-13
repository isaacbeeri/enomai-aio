import OpenAI from 'openai';
import dotenv from 'dotenv';
dotenv.config();

import { geoResponseSchema, googleResponseSchema, qaResponseSchema, normalizeGoogleAuditResult } from './geminiService.js';

const getOpenAI = () => {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY environment variable is not configured');
  }
  return new OpenAI({ apiKey });
};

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

  SCHEMA ONTOLOGY RULES:
  - If the site uses an Organization subtype (such as 'NGO', 'Corporation', 'LocalBusiness', 'MedicalOrganization', 'Hospital'), recognize it as a valid Organization schema. Do not report it missing.
  - Do NOT include any example URLs from ${url} in your recommendations. ONLY list working, well-known external URLs (e.g. schema.org, wikidata.org, google documentation) if examples are needed.
  `;

  const strictSchema = makeSchemaStrict(geoResponseSchema);

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o',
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
    temperature: 0.2
  });

  const parsed = JSON.parse(completion.choices[0].message.content);
  if (parsed && typeof parsed === 'object') parsed.__modelUsed = 'gpt-4o';
  return parsed;
}

export async function validateQAPair(url, companyName, question, answer) {
  const openai = getOpenAI();
  const host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname;

  const prompt = `Validate this Q&A about the company "${companyName}" at domain ${host}.
  Strict domain rule: Only consider information from pages under https://${host}/. Ignore similarly named companies or other domains.
  Requirements:
  - Question must be clear and unique.
  - Answer must be factual, specific, and verifiable.
  - Answer length: 2-3 sentences.
  - Company reference must match "${companyName}" (not any other brand name).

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
      sources: { type: "array", items: { type: "string" } }
    }
  };

  const strictValidationSchema = makeSchemaStrict(validationSchema);

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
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

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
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

  return JSON.parse(completion.choices[0].message.content);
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
  - Crawling Issues: ${Array.isArray(crawlingIssues) && crawlingIssues.length ? crawlingIssues.join(', ') : 'None'}
  - Page Content Snippet: ${liveSignals.content_snippet ? liveSignals.content_snippet.substring(0, 600) : ''}...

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

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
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
    temperature: 0.2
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
  - AIO Signals: ${JSON.stringify(liveSignals?.aio_signals || {})}
  - Text Snippet: ${(liveSignals?.content_snippet || '').slice(0, 450)}

  Score each metric realistically from 3.5 to 9.8 out of 10 based strictly on these signals and ${engineName}'s retrieval weighting.`;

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

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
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

  const prompt = `You are a world-class Generative Engine Optimization (GEO) and technical SEO engineer.
Generate a verified, production-ready, non-destructive solution for this Action Item: "${actionItem}".

TARGET BRAND PROFILE:
- Target Website URL: ${url}
- Canonical Domain: ${canonicalUrl}
- Brand Name: ${companyName}
- Verified Brand Logo: ${logoUrl || 'None detected'}
- Existing Entity Grounding Signals: ${JSON.stringify(entityGrounding)}
- Detected Schema Snippets: ${JSON.stringify(detectedEntities)}

MANDATORY ACCURACY & DEPLOYABILITY RULES:
1. CANONICAL DOMAIN INTEGRITY: Always use the exact canonical domain (${canonicalUrl}).
2. ZERO DUMMY PLACEHOLDERS (CRITICAL): NEVER output placeholders like "YOUR_LOGO_PATH.png", "YOUR_PHONE", "YOUR_NAME", or "YOUR_CITY". Use verified brand name "${companyName}" and logo "${logoUrl}". Omit unknown optional fields cleanly.
3. NON-DESTRUCTIVE ADDITIVE ENRICHMENT: Output complete, copy-pasteable JSON-LD or HTML/CSS snippet ready for production deployment.
   - If the item relates to "AI Overview" or "Extractability": generate an exact HTML <section class="aio-answer-block"> containing a 45-word direct answer definition for ${companyName} followed by a structured HTML comparison <table> or <ol> list.
   - If the item relates to "Information Gain" or "Original Data": generate 3-4 verifiable industry benchmark stats/metrics for ${companyName} formatted in an elegant HTML/CSS callout box.
   - If the item relates to "Internal Architecture", "Link Equity", "BreadcrumbList", or "Hub-and-Spoke": generate BOTH (1) a crawlable semantic <nav> HTML block with 4-5 descriptive, entity-rich anchor links (with a comment showing ❌ Generic anchor text to avoid vs ✅ Entity-rich anchor text to use), AND (2) a valid <script type="application/ld+json"> BreadcrumbList schema block.
   - If the item relates to "Schema" or "E-E-A-T" or "Wikidata": generate a complete, valid <script type="application/ld+json"> block with Organization, WebSite, BreadcrumbList, sameAs, and knowsAbout.
4. Provide exact, simple numbered step-by-step instructions (Step 1, Step 2, Step 3) in 'placement_instructions'.`;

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

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o',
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

  return JSON.parse(completion.choices[0].message.content);
}


export async function generateOpenAIQA(url, companyName, numQuestions, focusAreas = [], languages = ['english'], exampleQuestions = [], liveContext = {}) {
  const openai = getOpenAI();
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
  - Ground answers in the target brand "${companyName}" and domain ${url}.
  - Return strict JSON matching the schema.`;

  const strictSchema = makeSchemaStrict(qaResponseSchema);

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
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
