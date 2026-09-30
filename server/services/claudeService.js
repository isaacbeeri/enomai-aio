import Anthropic from '@anthropic-ai/sdk';
import dotenv from 'dotenv';
dotenv.config();

import { geoResponseSchema } from './geminiService.js';

const getClaude = () => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY environment variable is not configured');
  }
  return new Anthropic({ apiKey });
};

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

  const completion = await anthropic.messages.create({
    model: 'claude-3-5-sonnet-20241022',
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
  return JSON.parse(cleanJson);
}
