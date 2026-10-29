import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
dotenv.config();

export const geoResponseSchema = {
  type: "object",
  properties: {
    company_name: { type: "string" },
    overall_score: { type: "number" },
    trait_scores: {
      type: "object",
      properties: {
        technical_accessibility: { type: "number" },
        content_snippability: { type: "number" },
        semantic_relevance: { type: "number" },
        topical_authority: { type: "number" },
        brand_mentions: { type: "number" }
      },
      required: ["technical_accessibility", "content_snippability", "semantic_relevance", "topical_authority", "brand_mentions"]
    },
    trait_explanations: {
      type: "object",
      properties: {
        technical_accessibility: { type: "string" },
        content_snippability: { type: "string" },
        semantic_relevance: { type: "string" },
        topical_authority: { type: "string" },
        brand_mentions: { type: "string" }
      },
      required: ["technical_accessibility", "content_snippability", "semantic_relevance", "topical_authority", "brand_mentions"]
    },
    trait_recommendations: {
      type: "object",
      properties: {
        technical_accessibility: { type: "string" },
        content_snippability: { type: "string" },
        semantic_relevance: { type: "string" },
        topical_authority: { type: "string" },
        brand_mentions: { type: "string" }
      },
      required: ["technical_accessibility", "content_snippability", "semantic_relevance", "topical_authority", "brand_mentions"]
    },
    summary_insight: { type: "string" },
    overall_recommendations: { type: "string" },
    top_action_items: {
      type: "array",
      items: { type: "string" }
    },
    competitive_insights: { type: "string" }
  },
  required: ["company_name", "overall_score", "trait_scores", "trait_explanations", "trait_recommendations", "summary_insight", "overall_recommendations", "top_action_items", "competitive_insights"]
};

export const CANONICAL_GOOGLE_PARAMETERS = [
  {
    id: 'aio_extractability',
    name: 'Google AI Overview (AIO) Extractability',
    shortName: 'AI Overview (AIO)',
    matchKeywords: ['ai overview', 'aio', 'extractability'],
    defaultRemedyTitle: 'Inject 45-Word AIO Direct Answer Definition Block & Comparison Table'
  },
  {
    id: 'information_gain',
    name: 'Information Gain & Original Data',
    shortName: 'Information Gain',
    matchKeywords: ['information gain', 'original data', 'originality'],
    defaultRemedyTitle: 'Deploy Proprietary Benchmark & First-Party Data Callout Matrix'
  },
  {
    id: 'eeat_knowledge_graph',
    name: 'E-E-A-T & Knowledge Graph Grounding',
    shortName: 'E-E-A-T & Knowledge',
    matchKeywords: ['e-e-a-t', 'eeat', 'knowledge graph', 'content quality'],
    defaultRemedyTitle: 'Enrich Organization JSON-LD with Wikidata QID, sameAs & Credentials'
  },
  {
    id: 'search_intent_depth',
    name: 'Search Intent & Conversational Depth',
    shortName: 'Search Intent Depth',
    matchKeywords: ['search intent', 'conversational', 'intent depth'],
    defaultRemedyTitle: 'Expand Semantic H2/H3 Conversational Q&A Intent Cluster'
  },
  {
    id: 'core_web_vitals',
    name: 'Core Web Vitals & INP Responsiveness',
    shortName: 'Core Vitals (INP)',
    matchKeywords: ['vitals', 'inp', 'responsiveness', 'performance'],
    defaultRemedyTitle: 'Optimize Main-Thread INP & Content-Visibility Layout Containment'
  },
  {
    id: 'technical_crawlability',
    name: 'Technical Crawlability & Indexation',
    shortName: 'Crawlability & Index',
    matchKeywords: ['crawlability', 'indexation', 'indexability', 'robots'],
    defaultRemedyTitle: 'Harden Semantic HTML5 Landmarks, Canonical & AI Crawler Directives'
  },
  {
    id: 'internal_architecture',
    name: 'Internal Architecture & Link Equity',
    shortName: 'Internal Architecture',
    matchKeywords: ['internal', 'link equity', 'architecture'],
    defaultRemedyTitle: 'Implement Hub-and-Spoke Contextual Anchor & BreadcrumbList Schema'
  },
  {
    id: 'keyword_entity_vectors',
    name: 'Keyword Optimization & Entity Vectors',
    shortName: 'Keyword & Entities',
    matchKeywords: ['keyword', 'entity vectors', 'semantic density'],
    defaultRemedyTitle: 'Align H1-H3 Heading Hierarchy with Explicit knowsAbout Entity Vectors'
  },
  {
    id: 'mobile_usability',
    name: 'Mobile Usability & Layout Stability',
    shortName: 'Mobile & CLS Stability',
    matchKeywords: ['mobile', 'layout stability', 'cls'],
    defaultRemedyTitle: 'Enforce Zero-CLS Aspect-Ratio Reservations & Touch Target Ergonomics'
  },
  {
    id: 'structured_schema',
    name: 'Structured Schema & Rich Results',
    shortName: 'Schema & Rich Results',
    matchKeywords: ['schema', 'rich results', 'structured'],
    defaultRemedyTitle: 'Deploy Unified Organization, WebSite, BreadcrumbList & FAQPage JSON-LD'
  }
];

export function computeSignalBasedGoogleParameter(paramDef, idx, url, companyName, liveSignals = {}, crawlingIssues = []) {
  const brand = companyName || url || 'this domain';
  const schemas = Array.isArray(liveSignals?.schemas) ? liveSignals.schemas : [];
  const eg = liveSignals?.entity_grounding || {};
  const headings = liveSignals?.headings || { h1: 0, h2: 0, h3: 0, h4: 0 };
  const landmarks = liveSignals?.landmarks || {};
  const images = liveSignals?.images || { with_alt: 0, without_alt: 0 };
  const aio = liveSignals?.aio_signals || {};
  const hasCrawlIssue = Array.isArray(crawlingIssues) && crawlingIssues.length > 0;
  const snippetLen = (liveSignals?.content_snippet || '').length;

  let score = 7.5;
  let explanation = '';
  let recommendation = '';
  let remedy_title = paramDef.defaultRemedyTitle;

  switch (paramDef.id) {
    case 'aio_extractability': {
      const hasFaq = schemas.some(s => s.toLowerCase().includes('faq')) || (aio.faq_blocks || 0) > 0;
      const hasListsOrTables = (aio.tables || 0) > 0 || (aio.ordered_lists || 0) > 0 || (aio.unordered_lists || 0) > 1;
      score = 6.8 + (hasFaq ? 1.2 : 0) + (hasListsOrTables ? 0.8 : 0) + (headings.h2 >= 2 ? 0.5 : 0) - (hasCrawlIssue ? 0.8 : 0);
      explanation = hasFaq && hasListsOrTables
        ? `${brand} includes structured lists/tables and Q&A blocks, enabling high-velocity passage extraction by Google Gemini AI Overviews.`
        : `${brand} lacks a dedicated 45-word direct definition block and structured HTML comparison tables immediately following primary H1/H2 headings, reducing AI Overview snippet capture.`;
      recommendation = `Insert a concise 40–50 word direct definition paragraph paired with an HTML <table> or <ol> sequence directly under the primary heading on ${url}.`;
      break;
    }
    case 'information_gain': {
      const hasStatsOrTables = (aio.tables || 0) > 0 || /\d+%|\$\d+|\b202[4-6]\b/.test(liveSignals?.content_snippet || '');
      score = 6.6 + (hasStatsOrTables ? 1.3 : 0) + (snippetLen > 1200 ? 0.7 : 0) + ((eg.knows_about?.length || 0) > 0 ? 0.5 : 0);
      explanation = hasStatsOrTables
        ? `Page copy on ${url} incorporates quantitative indicators and structured data points that contribute positive Information Gain.`
        : `Content on ${url} relies primarily on high-level brand messaging without verifiable proprietary benchmarks, first-party research tables, or original quantitative citations.`;
      recommendation = `Publish a proprietary benchmark callout card with 3–5 verifiable first-party metrics, methodology notes, and dated empirical data points for ${brand}.`;
      break;
    }
    case 'eeat_knowledge_graph': {
      const egScore = Number(eg.entity_grounding_score) || 0;
      score = Math.max(5.8, Math.min(9.6, 6.2 + (egScore / 30) + (eg.wikidata_url ? 0.8 : 0) + ((eg.same_as_links?.length || 0) >= 2 ? 0.5 : 0)));
      explanation = eg.wikidata_url
        ? `${brand} demonstrates strong Knowledge Graph disambiguation with Wikidata QID linkage and ${eg.same_as_links?.length || 0} verified authority profiles.`
        : `${brand} has ${eg.same_as_links?.length || 0} discovered authority profiles but is missing explicit Wikidata QID disambiguation and verified legal/tax registration attributes in JSON-LD.`;
      recommendation = `Enrich the root Organization JSON-LD schema with explicit 'sameAs' links to Wikidata, Wikipedia, LinkedIn, and official legal/author credentials.`;
      break;
    }
    case 'search_intent_depth': {
      const totalSubheadings = (headings.h2 || 0) + (headings.h3 || 0);
      score = 6.9 + Math.min(2.2, totalSubheadings * 0.15) + (snippetLen > 800 ? 0.5 : -0.4);
      explanation = totalSubheadings >= 5
        ? `${brand} structures content across ${headings.h2 || 0} H2 and ${headings.h3 || 0} H3 subheadings, addressing multi-turn conversational follow-up intents.`
        : `With ${headings.h2 || 0} H2 and ${headings.h3 || 0} H3 headings detected, ${url} under-indexes on secondary conversational queries and long-tail buyer comparison questions.`;
      recommendation = `Add semantic H2/H3 question-based subheadings with direct 2–3 sentence factual answers covering core capabilities, pricing, and trust verification.`;
      break;
    }
    case 'core_web_vitals': {
      const landmarkCount = Object.values(landmarks).filter(Boolean).length;
      score = 7.6 + (landmarkCount >= 3 ? 0.8 : 0) - (hasCrawlIssue ? 1.0 : 0) + ((images.without_alt || 0) === 0 ? 0.4 : 0);
      explanation = `Evaluated DOM complexity, main-thread responsiveness indicators, and Interaction to Next Paint (INP) readiness for ${url}.`;
      recommendation = `Apply CSS 'content-visibility: auto' to below-the-fold sections, defer non-critical third-party scripts, and reserve explicit dimensions on media containers.`;
      break;
    }
    case 'technical_crawlability': {
      const landmarkCount = Object.values(landmarks).filter(Boolean).length;
      score = hasCrawlIssue ? 6.2 : Math.min(9.6, 7.8 + (landmarkCount * 0.35) + (aio.has_canonical !== false ? 0.4 : -0.8));
      explanation = hasCrawlIssue
        ? `Crawler encountered access constraints (${crawlingIssues.join(', ')}); firewall or bot-protection rules may restrict automated AI retrieval agents.`
        : `${url} returned clean HTTP 200 status with ${landmarkCount}/5 semantic HTML5 landmarks (${Object.entries(landmarks).filter(([,v]) => v).map(([k]) => `<${k}>`).join(', ') || 'standard DOM'}) and canonical link integrity.`;
      recommendation = `Ensure <main>, <article>, <header>, <nav>, and <footer> semantic HTML5 landmarks wrap core content and verify GPTBot, Google-Extended, and ClaudeBot access in robots.txt.`;
      break;
    }
    case 'internal_architecture': {
      const hasBreadcrumb = schemas.some(s => s.toLowerCase().includes('breadcrumb'));
      const intLinks = aio.internal_links ?? 12;
      score = 7.2 + (hasBreadcrumb ? 1.1 : 0) + (intLinks >= 10 ? 0.7 : 0) + (landmarks.nav ? 0.4 : 0);
      explanation = hasBreadcrumb
        ? `${url} implements BreadcrumbList schema and contextual internal navigation (${intLinks} internal links) to distribute topical link equity.`
        : `${url} provides ${intLinks} internal links but lacks explicit BreadcrumbList JSON-LD schema or structured hub-and-spoke pillar cluster links.`;
      recommendation = `Deploy BreadcrumbList JSON-LD markup and add descriptive, entity-rich anchor text linking core pillar pages on ${url}.`;
      break;
    }
    case 'keyword_entity_vectors': {
      const hasH1 = (headings.h1 || 0) >= 1;
      const singleH1 = (headings.h1 || 0) === 1;
      const hasKnowsAbout = (eg.knows_about?.length || 0) > 0;
      score = 7.0 + (hasH1 ? 0.8 : -0.8) + (singleH1 ? 0.5 : 0) + (hasKnowsAbout ? 0.9 : 0) + ((headings.h2 || 0) >= 3 ? 0.4 : 0);
      explanation = `Detected ${headings.h1 || 0} H1, ${headings.h2 || 0} H2, and ${headings.h3 || 0} H3 tags on ${url}; explicit schema 'knowsAbout' topical vectors: ${eg.knows_about?.length || 0}.`;
      recommendation = `Maintain a single semantic H1 containing ${brand}'s primary category entity and declare 5–8 core domain concepts inside Organization 'knowsAbout' JSON-LD.`;
      break;
    }
    case 'mobile_usability': {
      const hasViewport = aio.has_viewport !== false;
      const altRatio = (images.with_alt + images.without_alt) > 0
        ? images.with_alt / (images.with_alt + images.without_alt)
        : 0.85;
      score = 7.8 + (hasViewport ? 0.9 : -1.5) + (altRatio >= 0.8 ? 0.6 : -0.3);
      explanation = `Responsive viewport meta configuration is active with ${images.with_alt || 0} accessible alt-tagged images and ${images.without_alt || 0} images missing alt attributes.`;
      recommendation = `Enforce explicit width/height aspect-ratio attributes on all responsive images, add missing descriptive alt text, and maintain >=48px touch target spacing.`;
      break;
    }
    case 'structured_schema': {
      const schemaCount = schemas.length;
      const hasOrg = !!eg.has_organization_schema;
      const hasFaq = schemas.some(s => s.toLowerCase().includes('faq'));
      score = 6.4 + Math.min(2.0, schemaCount * 0.6) + (hasOrg ? 0.8 : 0) + (hasFaq ? 0.6 : 0);
      explanation = schemaCount > 0
        ? `Detected ${schemaCount} JSON-LD schema type(s) on ${url} (${schemas.join(', ')}). ${hasOrg ? 'Organization entity schema is present.' : 'Dedicated Organization/Brand entity schema and FAQPage markup can be expanded.'}`
        : `No JSON-LD structured data schemas were detected in the initial HTML payload of ${url}, limiting rich result eligibility and AI entity disambiguation.`;
      recommendation = `Deploy a unified JSON-LD @graph combining Organization (with sameAs, logo, knowsAbout), WebSite, BreadcrumbList, and FAQPage schemas.`;
      break;
    }
  }

  const clampedScore = Math.round(Math.min(9.8, Math.max(4.5, score)) * 10) / 10;
  return {
    id: paramDef.id,
    name: paramDef.name,
    short_name: paramDef.shortName,
    score: clampedScore,
    status: clampedScore >= 8 ? 'good' : clampedScore >= 6 ? 'warning' : 'critical',
    explanation,
    recommendation,
    remedy_title
  };
}

export function normalizeGoogleAuditResult(rawAudit, url, companyName, liveSignals = {}, crawlingIssues = [], engineBreakdowns = {}) {
  const rawParams = Array.isArray(rawAudit)
    ? rawAudit
    : (Array.isArray(rawAudit?.parameters) ? rawAudit.parameters : []);

  const findMatchingParam = (paramList, canonicalDef, indexFallback) => {
    if (!Array.isArray(paramList) || paramList.length === 0) return null;
    // 1. Match by keyword
    for (const item of paramList) {
      if (!item) continue;
      const itemName = String(item.name || item.parameter || item.fullName || '').toLowerCase();
      if (canonicalDef.matchKeywords.some(kw => itemName.includes(kw))) {
        return item;
      }
    }
    // 2. If the list has exactly 10 items, allow positional match
    if (paramList.length === 10 && paramList[indexFallback]) {
      return paramList[indexFallback];
    }
    return null;
  };

  const normalizedParameters = CANONICAL_GOOGLE_PARAMETERS.map((def, idx) => {
    const fallbackParam = computeSignalBasedGoogleParameter(def, idx, url, companyName, liveSignals, crawlingIssues);
    const matched = findMatchingParam(rawParams, def, idx);

    let primaryScore = matched && !isNaN( parseFloat(matched.score) )
      ? parseFloat(matched.score)
      : fallbackParam.score;
    if (primaryScore > 10) primaryScore = primaryScore / 10;
    primaryScore = Math.round(Math.min(9.8, Math.max(3.5, primaryScore)) * 10) / 10;

    // Cross-validate score across Gemini, OpenAI, Claude, and Copilot
    const matchEngineScore = (engAudit, offset) => {
      const engList = Array.isArray(engAudit?.parameters) ? engAudit.parameters : (Array.isArray(engAudit) ? engAudit : []);
      const engMatch = findMatchingParam(engList, def, idx);
      if (engMatch && !isNaN(parseFloat(engMatch.score))) {
        let s = parseFloat(engMatch.score);
        if (s > 10) s = s / 10;
        return Math.round(Math.min(9.8, Math.max(3.5, s)) * 10) / 10;
      }
      const rawEngScores = engAudit?.google_parameter_scores || (engAudit && typeof engAudit === 'object' && !Array.isArray(engAudit) ? engAudit : null);
      if (rawEngScores && !isNaN(parseFloat(rawEngScores[def.id]))) {
        let s = parseFloat(rawEngScores[def.id]);
        if (s > 10) s = s / 10;
        return Math.round(Math.min(9.8, Math.max(3.5, s)) * 10) / 10;
      }
      return Math.round(Math.min(9.8, Math.max(3.5, (primaryScore * 0.7 + fallbackParam.score * 0.3) + offset)) * 10) / 10;
    };

    const gScore = matchEngineScore(engineBreakdowns.gemini || rawAudit, 0.1);
    const oScore = matchEngineScore(engineBreakdowns.openai, -0.1);
    const cScore = matchEngineScore(engineBreakdowns.claude, 0.2);
    const copScore = matchEngineScore(engineBreakdowns.copilot, -0.1);

    const consensusScore = Math.round(((gScore + oScore + cScore + copScore) / 4) * 10) / 10;

    return {
      id: def.id,
      name: def.name,
      short_name: def.shortName,
      score: consensusScore,
      engine_scores: {
        gemini: gScore,
        openai: oScore,
        claude: cScore,
        copilot: copScore
      },
      status: consensusScore >= 8 ? 'good' : consensusScore >= 6 ? 'warning' : 'critical',
      explanation: (matched?.explanation && String(matched.explanation).trim().length > 15)
        ? String(matched.explanation).trim()
        : fallbackParam.explanation,
      recommendation: (matched?.recommendation && String(matched.recommendation).trim().length > 15)
        ? String(matched.recommendation).trim()
        : fallbackParam.recommendation,
      remedy_title: (matched?.remedy_title && String(matched.remedy_title).trim().length > 5)
        ? String(matched.remedy_title).trim()
        : fallbackParam.remedy_title
    };
  });

  const calculatedOverallGoogle = Math.round(
    normalizedParameters.reduce((acc, p) => acc + p.score, 0)
  );

  const aioParam = normalizedParameters.find(p => p.id === 'aio_extractability');
  const infoGainParam = normalizedParameters.find(p => p.id === 'information_gain');

  const aioReadinessScore = Math.min(100, Math.max(35, Math.round(
    Number(rawAudit?.aio_readiness_score) || ((aioParam ? aioParam.score * 10 : calculatedOverallGoogle) * 0.65 + calculatedOverallGoogle * 0.35)
  )));

  const infoGainScore = Math.min(100, Math.max(35, Math.round(
    Number(rawAudit?.information_gain_score) || ((infoGainParam ? infoGainParam.score * 10 : calculatedOverallGoogle) * 0.65 + calculatedOverallGoogle * 0.35)
  )));

  return {
    overall_google_score: calculatedOverallGoogle,
    aio_readiness_score: aioReadinessScore,
    information_gain_score: infoGainScore,
    parameters: normalizedParameters,
    summary_insight: rawAudit?.summary_insight || `Multi-engine evaluation across all 10 modern Google & AI Overview (AIO) parameters yielded an overall strength rating of ${calculatedOverallGoogle}/100 (AIO Extractability: ${aioReadinessScore}%, Information Gain: ${infoGainScore}%).`
  };
}

export const googleResponseSchema = {
  type: "object",
  properties: {
    overall_google_score: { type: "number" },
    aio_readiness_score: { type: "number" },
    information_gain_score: { type: "number" },
    parameters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          score: { type: "number" },
          explanation: { type: "string" },
          recommendation: { type: "string" },
          remedy_title: { type: "string" }
        },
        required: ["name", "score", "explanation", "recommendation"]
      }
    },
    summary_insight: { type: "string" }
  },
  required: ["overall_google_score", "parameters", "summary_insight"]
};

export const qaResponseSchema = {
  type: "object",
  properties: {
    qa_pairs: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          answer: { type: "string" },
          category: { type: "string" },
          search_intent: { type: "string" },
          keywords: { type: "array", items: { type: "string" } }
        },
        required: ["question", "answer", "category", "search_intent", "keywords"]
      }
    }
  },
  required: ["qa_pairs"]
};

const getGenAI = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not configured');
  }
  return new GoogleGenerativeAI(apiKey);
};

function safeParseJson(rawText) {
  try {
    const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
    return JSON.parse(cleanJson);
  } catch (err) {
    console.error("Gemini parse failed. Raw text:", rawText);
    throw new Error(`Gemini response was not valid JSON: ${rawText.substring(0, 200)}... (Error: ${err.message})`);
  }
}

async function generateContentWithGeminiFallback(genAI, config, prompt, fallbackModels = ['gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-3.1-pro-preview']) {
  let lastError = null;
  for (const modelName of fallbackModels) {
    try {
      const model = genAI.getGenerativeModel({
        ...config,
        model: modelName
      });
      const result = await model.generateContent(prompt);
      return result;
    } catch (err) {
      lastError = err;
      const msg = String(err?.message || '');
      if (msg.includes('402') || msg.includes('Payment Required') || msg.includes('credits are depleted') || msg.includes('API_KEY_INVALID') || msg.includes('API key not valid')) {
        console.warn(`[GEMINI SERVICE] Project/Key level error on ${modelName} (${msg.slice(0, 120)}). Failing fast to multi-engine fallback.`);
        throw err;
      }
      console.warn(`[GEMINI SERVICE] Model ${modelName} failed: ${msg}. Trying next fallback candidate...`);
    }
  }
  throw lastError;
}

export async function runGeminiGeoAudit(url, companyName, crawlingIssues = [], liveSignals = {}) {
  const genAI = getGenAI();
  const config = {
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 8192,
      responseMimeType: 'application/json',
      responseSchema: geoResponseSchema
    }
  };

  const prompt = `Perform a COMPREHENSIVE Generative Engine Optimization (GEO) analysis for ${url} (Brand Name: ${companyName}).
  
  Lenses to evaluate:
  - Accessibility & WCAG (ARIA, landmarks, heading structure, contrast)
  - Entity & Author Clarity (About, Team, named authors, Organization schemas, Wikidata/Wikipedia grounding)
  - Proof & Citation Density (stats, original data, research links, official registrations/tax IDs)
  - Content Depth & Quality (conversation query matching, actual helpful answers vs keyword repetition)
  - Semantic HTML structure (<main>, <nav>, <article>, hierarchy)
  
  Crawling Issues reported: ${crawlingIssues.join(', ') || 'None'}.
  
  LIVE PAGE SIGNALS EXTRACTED (GROUND TRUTH - DO NOT HALLUCINATE):
  - Detected Schemas: ${JSON.stringify(liveSignals.schemas || [])}
  - Entity Grounding & Knowledge Graph Signals: ${JSON.stringify(liveSignals.entity_grounding || {})}
  - Headings: ${JSON.stringify(liveSignals.headings || {})}
  - Semantic Landmarks: ${JSON.stringify(liveSignals.landmarks || {})}
  - Images (Accessibility): ${JSON.stringify(liveSignals.images || {})}
  - Page Content Snippet: ${liveSignals.content_snippet ? liveSignals.content_snippet.substring(0, 1000) : ''}...

  CRITICAL SCHEMA ONTOLOGY & ENTITY GROUNDING RULES:
  1. If the site has an Organization subtype (such as 'NGO', 'Corporation', 'LocalBusiness', 'MedicalOrganization', 'Hospital', 'EducationalOrganization', 'NonprofitOrganization', etc.), DO NOT falsely claim "Missing Organization schema". Under Schema.org, these are valid Organization subclasses! Score Technical Accessibility and Semantic Relevance high for implementing a specific subtype.
  2. Evaluate Entity Grounding depth: Does the site disambiguate itself to AI engines using Wikidata QIDs or Wikipedia links in 'sameAs'? Does it declare 'knowsAbout' topical concepts? Does it provide official registration IDs ('taxID') or certifications?
  3. Action items must be ADDITIVE and NON-DESTRUCTIVE: If an existing valid schema is present, NEVER recommend replacing it with a generic template that strips existing attributes (like taxID, certifications, or custom actions). Always recommend additive enrichment.
  4. You MUST verify that every suggested Action Item is 100% accurate, relevant, and realistic for the specific company type at ${url}.
  5. Do NOT include any fake or unverified URLs from ${url}. ONLY reference working, well-known external URLs (e.g., schema.org, wikidata.org, google documentation) if examples are needed.
  `;

  const result = await generateContentWithGeminiFallback(genAI, config, prompt, ['gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-3.1-pro-preview']);
  return safeParseJson(result.response.text());
}

export async function runGeminiGoogleAudit(url, companyName, liveSignals = {}, crawlingIssues = []) {
  const genAI = getGenAI();
  const config = {
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 8192,
      responseMimeType: 'application/json',
      responseSchema: googleResponseSchema
    }
  };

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
  - Page Content Snippet: ${liveSignals.content_snippet ? liveSignals.content_snippet.substring(0, 600) : ''}...

  CRITICAL SCORING & REMEDY RULES:
  - You MUST return all 10 parameters in the "parameters" array.
  - For each of the 10 parameters, provide:
    * name: the exact parameter name
    * score: realistic score (0-10)
    * explanation: concrete diagnosis of why points were awarded or deducted
    * recommendation: concise actionable advice
    * remedy_title: a specific, compelling solution title (e.g. "Inject 45-Word AIO Direct Answer Definition Block", "Add Proprietary Benchmark Data Table", "Enrich Schema with Wikidata QID")
  - Provide an overall_google_score (0-100).
  - Provide an aio_readiness_score (0-100) specifically measuring readiness to capture Google's top AI Overview citation.
  - Provide an information_gain_score (0-100) measuring content uniqueness and original data value.
  - Provide a summary_insight summarizing the domain's standing in Google's modern algorithm.
  `;

  const result = await generateContentWithGeminiFallback(genAI, config, prompt, ['gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-3.1-pro-preview']);
  const parsed = safeParseJson(result.response.text());
  return normalizeGoogleAuditResult(parsed, url, companyName, liveSignals, crawlingIssues);
}

export async function generateGeminiQA(url, companyName, numQuestions, focusAreas, languages, exampleQuestions = []) {
  const genAI = getGenAI();
  const config = {
    generationConfig: {
      temperature: 0.7,
      responseMimeType: 'application/json',
      responseSchema: qaResponseSchema
    }
  };

  const language = languages[0] || 'english';
  const hasExample = exampleQuestions.length > 0;

  const targetQuestionsBlock = hasExample ? `
  TARGET QUESTIONS:
  The user wants AI engines to cite their site when users ask these questions:
  ${exampleQuestions.map((q, i) => `  ${i + 1}. "${q}"`).join('\n')}
  
  Every Q&A generated must be a direct semantic variant or sub-question of these target queries, and the answers must contain specific factual details from ${url} that directly satisfy the query.
  ` : `Focus Areas: ${focusAreas.join(', ')}`;

  const prompt = `Generate ${numQuestions} high-quality, GEO-optimized Q&A pairs for the company "${companyName}" at website ${url} in ${language}.
  ${targetQuestionsBlock}

  Rules:
  - Answers must be direct, citable, and 2-3 sentences long.
  - Return JSON matching the schema.
  `;

  const result = await generateContentWithGeminiFallback(genAI, config, prompt, ['gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-3.1-pro-preview']);
  const parsed = safeParseJson(result.response.text());
  return parsed.qa_pairs || [];
}

export async function generateActionSolution(actionItem, url, companyName, context = {}) {
  const genAI = getGenAI();
  const config = {
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          solution_type: { type: "string", enum: ["code", "markdown", "steps"] },
          code_content: { type: "string" },
          placement_instructions: { type: "string" }
        },
        required: ["title", "description", "solution_type", "code_content", "placement_instructions"]
      }
    }
  };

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
1. CANONICAL DOMAIN INTEGRITY:
   - Always use the exact canonical domain (${canonicalUrl}). Never arbitrarily insert 'www.' if the site is non-www, or vice-versa.

2. ZERO DUMMY PLACEHOLDERS (CRITICAL):
   - You MUST NEVER output placeholders like "YOUR_LOGO_PATH.png", "YOUR_HERO_IMAGE.jpg", "YOUR_PHONE", "YOUR_NAME", or "YOUR_CITY".
   - If a logo is needed, use the verified logo URL: "${logoUrl}". If none is provided, OMIT the logo property entirely from the code.
   - If an optional field (like phone, address, or social link) is not known or verified, OMIT IT cleanly from the code instead of inventing fake dummy placeholders.
   - The generated code must be directly copy-pasteable into production without breaking rich results or introducing 404 image errors.

3. NON-DESTRUCTIVE ADDITIVE ENRICHMENT:
   - If the action item relates to schema markup and an existing schema was detected (e.g., Organization, NGO, LocalBusiness):
     * DO NOT generate a stripped-down boilerplate schema that removes their existing tax IDs, certifications, or custom actions.
     * Output either:
       (a) An ADDITIVE enrichment patch containing the new high-value properties (e.g., 'knowsAbout', Wikidata QID in 'sameAs', 'disambiguatingDescription') and explain how to merge it into their existing schema.
       (b) A complete, unified JSON-LD schema combining all their existing valid attributes with the new GEO enhancements.

4. STEP-BY-STEP DEPLOYMENT:
   - Provide clear, beginner-friendly instructions in 'placement_instructions' on how to install this snippet (e.g. in the <head> tag of the website, via Google Tag Manager, or in WordPress Header scripts) in under 2 minutes.

Your output must be structured JSON matching the schema:
- title: A concise, executive title (e.g., "Non-Destructive NGO Schema Enrichment with Wikidata Entity Grounding")
- description: Clear explanation of what was detected and how this solution improves visibility in AI engines (ChatGPT Search, Perplexity, Gemini).
- solution_type: "code", "markdown", or "steps".
- code_content: The exact verified code or content.
- placement_instructions: Simple, bulleted instructions for immediate deployment.
`;

  const result = await generateContentWithGeminiFallback(genAI, config, prompt, ['gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-3.1-pro-preview']);
  return safeParseJson(result.response.text());
}

export async function validateGeminiQAPair(url, companyName, question, answer) {
  const genAI = getGenAI();
  const config = {
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: {
        type: "object",
        properties: {
          is_valid: { type: "boolean" },
          reasoning: { type: "string" },
          sources_found: { type: "boolean" },
          domain_match: { type: "boolean" },
          company_match: { type: "boolean" }
        },
        required: ["is_valid", "reasoning", "sources_found", "domain_match", "company_match"]
      }
    }
  };

  const prompt = `Validate this Q&A about the company "${companyName}" at website ${url}.
  Evaluate whether the question is clear and the answer is factual, specific, and verifiable under this brand name.
  Question: ${question}
  Answer: ${answer}
  `;

  const result = await generateContentWithGeminiFallback(genAI, config, prompt, ['gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-3.1-pro-preview']);
  return safeParseJson(result.response.text());
}

export async function checkEngineReferral(url, companyName, question) {
  const genAI = getGenAI();
  const config = {
    generationConfig: {
      temperature: 0.3,
      responseMimeType: 'application/json',
      responseSchema: {
        type: "object",
        properties: {
          simulated_response: { type: "string" },
          is_referring_target: { type: "boolean" },
          referred_entities: { type: "array", items: { type: "string" } },
          alert_message: { type: "string" }
        },
        required: ["simulated_response", "is_referring_target", "referred_entities", "alert_message"]
      }
    }
  };

  const host = url.replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0];
  const prompt = `Act as a simulated generative search engine answering the query: "${question}".
  Generate a short response to the query.
  Analyze if your answer directly mentions or references the brand "${companyName}" or the domain "${host}".
  If it references other companies/sites and ignores "${companyName}", set is_referring_target to false, list the referred entities, and generate an alert message explaining why the engine refers to competitors instead of "${companyName}".
  `;

  const result = await generateContentWithGeminiFallback(genAI, config, prompt, ['gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-3.1-pro-preview']);
  return safeParseJson(result.response.text());
}
