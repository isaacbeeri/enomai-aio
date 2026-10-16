import OpenAI from 'openai';
import dotenv from 'dotenv';
dotenv.config();

import { geoResponseSchema } from './geminiService.js';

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

  return JSON.parse(completion.choices[0].message.content);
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

export async function generateOpenAIActionSolution(actionItem, url, companyName, context = {}) {
  const openai = getOpenAI();
  const canonicalUrl = context.canonicalUrl || url;
  const logoUrl = context.logoUrl || '';

  const prompt = `You are an expert Generative Engine Optimization (GEO) engineer.
Generate a verified, production-ready, non-destructive solution for this Action Item: "${actionItem}".
Website: ${url}
Canonical Domain: ${canonicalUrl}
Brand Name: ${companyName}
Logo: ${logoUrl}

Rules:
1. Zero dummy placeholders (NEVER use YOUR_NAME, YOUR_LOGO, etc.).
2. Use verified brand name and canonical URL.
3. If schema: output valid, additive JSON-LD.
4. If AI Overview: output 45-word direct answer HTML + table/list.
5. If Information Gain: output proprietary benchmark callout card.
6. Return JSON with title, description, solution_type ("code", "markdown", or "steps"), code_content, placement_instructions.`;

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
