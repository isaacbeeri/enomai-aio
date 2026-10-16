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

async function generateContentWithGeminiFallback(genAI, config, prompt, fallbackModels = ['gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-3.1-pro-preview']) {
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
      console.warn(`[GEMINI SERVICE] Model ${modelName} failed: ${err.message}. Trying next fallback candidate...`);
      lastError = err;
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

  const result = await generateContentWithGeminiFallback(genAI, config, prompt, ['gemini-3.1-pro-preview', 'gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-2.5-flash']);
  return safeParseJson(result.response.text());
}

export async function runGeminiGoogleAudit(url, companyName, liveSignals = {}) {
  const genAI = getGenAI();
  const config = {
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: googleResponseSchema
    }
  };

  const prompt = `Perform a comprehensive modern Google algorithm and AI Overview (AIO) audit for ${url} (Brand Name: ${companyName}) across these 10 modernized Google parameters (each scored 0-10):
  1. Google AI Overview (AIO) Extractability (Evaluates answer velocity, 45-word definition blocks, structured comparison tables, and <ol> list sequences for Gemini AIO citations)
  2. Information Gain & Original Data (Evaluates whether content contains proprietary statistics, original survey data, and firsthand experience, or if it regurgitates standard SERP copy)
  3. E-E-A-T & Knowledge Graph Grounding (Evaluates author credentials, Wikidata entity QIDs, sameAs external profiles, and official company registration taxID)
  4. Search Intent & Conversational Depth (Evaluates coverage of primary and secondary natural-language queries, sub-questions, and semantic depth)
  5. Core Web Vitals & INP Responsiveness (Evaluates Interaction to Next Paint latency, main-thread script execution, and visual layout stability)
  6. Technical Crawlability & Indexation (Evaluates semantic HTML5 landmarks, clean canonical integrity, robots directives, and rendering speed)
  7. Internal Architecture & Link Equity (Evaluates contextual internal links, hub-and-spoke topic clusters, and anchor text relevance)
  8. Keyword Optimization & Semantic Density (Evaluates natural topical entity vectors, heading hierarchy alignment, and absence of keyword stuffing)
  9. Mobile Usability & Layout Stability (Evaluates touch-target ergonomics, viewport responsiveness, and zero layout shifting on mobile screens)
  10. Structured Schema & Rich Results (Evaluates FAQPage, Organization/LocalBusiness subtypes, BreadcrumbList, and rich snippet eligibility)

  LIVE PAGE SIGNALS EXTRACTED:
  - Detected Schemas: ${JSON.stringify(liveSignals.schemas || [])}
  - Entity Grounding: ${JSON.stringify(liveSignals.entity_grounding || {})}
  - Headings: ${JSON.stringify(liveSignals.headings || {})}
  - Semantic Landmarks: ${JSON.stringify(liveSignals.landmarks || {})}
  - Page Content Snippet: ${liveSignals.content_snippet ? liveSignals.content_snippet.substring(0, 500) : ''}...

  CRITICAL SCORING & REMEDY RULES:
  - For each parameter, provide:
    * name: the parameter name
    * score: realistic score (0-10)
    * explanation: concrete diagnosis of why points were awarded or deducted
    * recommendation: concise actionable advice
    * remedy_title: a specific, compelling solution title (e.g. "Inject 45-Word AIO Direct Answer Definition Block", "Add Proprietary Benchmark Data Table", "Enrich Schema with Wikidata QID")
  - Provide an overall_google_score (0-100).
  - Provide an aio_readiness_score (0-100) specifically measuring readiness to capture Google's top AI Overview citation.
  - Provide an information_gain_score (0-100) measuring content uniqueness and original data value.
  - Provide a summary_insight summarizing the domain's standing in Google's modern algorithm.
  `;

  const result = await generateContentWithGeminiFallback(genAI, config, prompt, ['gemini-3.1-pro-preview', 'gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-2.5-flash']);
  return safeParseJson(result.response.text());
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
