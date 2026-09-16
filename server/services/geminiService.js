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
    parameters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          score: { type: "number" },
          explanation: { type: "string" },
          recommendation: { type: "string" }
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

export async function runGeminiGeoAudit(url, companyName, crawlingIssues = [], liveSignals = {}) {
  const genAI = getGenAI();
  const model = genAI.getGenerativeModel({
    model: 'gemini-3.1-pro-preview',
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 8192,
      responseMimeType: 'application/json',
      responseSchema: geoResponseSchema
    }
  });

  const prompt = `Perform a COMPREHENSIVE Generative Engine Optimization (GEO) analysis for ${url} (Brand Name: ${companyName}).
  
  Lenses to evaluate:
  - Accessibility & WCAG (ARIA, landmarks, heading structure, contrast)
  - Entity & Author Clarity (About, Team, named authors, Organization schemas)
  - Proof & Citation Density (stats, Original data, research links)
  - Content Depth & Quality (conversation query matching, actual helpful answers vs keyword repetition)
  - Semantic HTML structure (<main>, <nav>, <article>, hierarchy)
  
  Crawling Issues reported: ${crawlingIssues.join(', ') || 'None'}.
  
  LIVE PAGE SIGNALS EXTRACTED (DO NOT HALLUCINATE):
  - Detected Schemas: ${JSON.stringify(liveSignals.schemas)}
  - Headings: ${JSON.stringify(liveSignals.headings)}
  - Semantic Landmarks: ${JSON.stringify(liveSignals.landmarks)}
  - Images (Accessibility): ${JSON.stringify(liveSignals.images)}
  - Page Content Snippet: ${liveSignals.content_snippet ? liveSignals.content_snippet.substring(0, 1000) : ''}...

  If the schema exists in the live signals, score it high. If H2/H3 headings exist, score structure high.
  
  CRITICAL ACCURACY REQUIREMENT:
  - You MUST verify that every suggested Action Item is 100% accurate, relevant, and realistic for the specific company type at ${url}.
  * For example, if ${url} is a personal blog, professional portfolio, or consulting site (like a consultant portfolio), DO NOT suggest enterprise-level studies, large-scale data pipelines, or irrelevant consumer industry reports unless they are directly relevant. 
  - Do NOT include any unverified or fake URLs from ${url} in your recommendations. ONLY list working, well-known external URLs (e.g., schema.org, google documentation) if examples are needed.
  `;

  const result = await model.generateContent(prompt);
  return safeParseJson(result.response.text());
}

export async function runGeminiGoogleAudit(url, companyName, liveSignals = {}) {
  const genAI = getGenAI();
  const model = genAI.getGenerativeModel({
    model: 'gemini-3.1-pro-preview',
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: googleResponseSchema
    }
  });

  const prompt = `Perform a Google website strength audit for ${url} (Brand Name: ${companyName}) across these 10 parameters (each scored 0-10):
  1. Content Quality & E-E-A-T
  2. Backlink Authority
  3. Search Intent Alignment
  4. Mobile Friendliness
  5. Core Web Vitals
  6. Technical Crawlability
  7. Internal Linking Structure
  8. Keyword Optimization
  9. User Engagement signals
  10. Schema Markup (FAQPage, Organization, etc.)

  LIVE PAGE SIGNALS EXTRACTED:
  - Detected Schemas: ${JSON.stringify(liveSignals.schemas)}
  - Headings: ${JSON.stringify(liveSignals.headings)}
  - Semantic Landmarks: ${JSON.stringify(liveSignals.landmarks)}
  - Page Content Snippet: ${liveSignals.content_snippet ? liveSignals.content_snippet.substring(0, 500) : ''}...

  Use these live signals to accurately score Schema Markup, Technical Crawlability, and Content Quality.

  For each parameter, provide a name, score (0-10), direct explanation of findings, and custom actionable recommendation.
  Also provide an overall_google_score (0-100) and a brief summary_insight.
  `;

  const result = await model.generateContent(prompt);
  return safeParseJson(result.response.text());
}

export async function generateGeminiQA(url, companyName, numQuestions, focusAreas, languages, exampleQuestions = []) {
  const genAI = getGenAI();
  const model = genAI.getGenerativeModel({
    model: 'gemini-3.5-flash',
    generationConfig: {
      temperature: 0.7,
      responseMimeType: 'application/json',
      responseSchema: qaResponseSchema
    }
  });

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

  const result = await model.generateContent(prompt);
  const parsed = safeParseJson(result.response.text());
  return parsed.qa_pairs || [];
}

export async function generateActionSolution(actionItem, url, companyName) {
  const genAI = getGenAI();
  const model = genAI.getGenerativeModel({
    model: 'gemini-3.5-flash',
    generationConfig: {
      temperature: 0.3,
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
  });

  const prompt = `You are a GEO and SEO technical expert. Generate a verified, working solution for this Action Item: "${actionItem}".
  Website: ${url}
  Company/Brand Name: ${companyName}

  Your output must be structured JSON matching the schema:
  - title: A concise title (e.g. "Google-Compliant Organization Schema", "WCAG 2.1 Header Correction")
  - description: Explicitly state the target site status. 
    * If the solution/component is already partially present on the site but suboptimal (e.g. basic schema exists but lacks entity references or EEAT markers), write: "Status: Existing [component] detected on the site, but not optimized because [brief explanation of why it is suboptimal]. Here is the fully optimized replacement."
    * If the solution/component is completely missing, write: "Status: Missing [component] on the site. This implementation will [brief explanation of how it fixes it]."
  - solution_type: "code" (if providing JSON-LD, HTML, CSS, JavaScript snippets), "markdown" (if providing articles, copy, or markdown documents), or "steps" (if providing simple instruction lists).
  - code_content: The actual verified solution. 
    * If solution_type is "code" (such as a JSON-LD schema or HTML tag markup), ensure every key, property, and link is valid, syntactically correct, and follows schema.org specifications exactly.
    * If any link or URL (like social links or images) cannot be programmatically verified, use a clear placeholder format (e.g., "https://www.linkedin.com/in/YOUR_NAME") so the user knows to replace it.
  - placement_instructions: Precise, actionable guidance on where to place this file or snippet. 
    * CRITICAL: If the code suggestion contains any placeholder links/URLs, you MUST explicitly state in the placement_instructions: "Disclaimer: The following links in the schema are placeholders: [list them]. Please replace them with your actual live profile URLs before publishing."
  
  Make sure all generated data is valid, highly realistic, custom-tailored to the brand, and conforms to industry best practices (e.g., Schema.org guidelines, WCAG 2.1 AA specifications).
  `;

  const result = await model.generateContent(prompt);
  return safeParseJson(result.response.text());
}

export async function validateGeminiQAPair(url, companyName, question, answer) {
  const genAI = getGenAI();
  const model = genAI.getGenerativeModel({
    model: 'gemini-3.5-flash',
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
  });

  const prompt = `Validate this Q&A about the company "${companyName}" at website ${url}.
  Evaluate whether the question is clear and the answer is factual, specific, and verifiable under this brand name.
  Question: ${question}
  Answer: ${answer}
  `;

  const result = await model.generateContent(prompt);
  return safeParseJson(result.response.text());
}

export async function checkEngineReferral(url, companyName, question) {
  const genAI = getGenAI();
  const model = genAI.getGenerativeModel({
    model: 'gemini-3.5-flash',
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
  });

  const host = url.replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0];
  const prompt = `Act as a simulated generative search engine answering the query: "${question}".
  Generate a short response to the query.
  Analyze if your answer directly mentions or references the brand "${companyName}" or the domain "${host}".
  If it references other companies/sites and ignores "${companyName}", set is_referring_target to false, list the referred entities, and generate an alert message explaining why the engine refers to competitors instead of "${companyName}".
  `;

  const result = await model.generateContent(prompt);
  return safeParseJson(result.response.text());
}
