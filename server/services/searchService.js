import dotenv from 'dotenv';
dotenv.config();

import { GoogleGenerativeAI } from '@google/generative-ai';
import { getCandidateGeminiModels, getCandidateOpenAIModels } from './modelRegistry.js';
import { cleanApiKey, createOpenAIClient } from './aiClients.js';

const getSerperKey = () => cleanApiKey(process.env.SERPER_API_KEY);

export async function fetchSearchSnippet(query, tbsParam = null) {
  const apiKey = getSerperKey();
  if (!apiKey) {
    console.warn('SERPER_API_KEY is not configured. Returning dummy search results.');
    const dummy = [
      { title: "Example Authority Site", link: "https://example.com/authority", snippet: "Organic authority guidelines for SEO and GEO." },
      { title: "Standard Blog Post", link: "https://sampleblog.org/seo-tips", snippet: "Simple SEO strategies for modern creators." }
    ];
    dummy.__serperError = 'SERPER_API_KEY not configured';
    return dummy;
  }

  try {
    const payload = { q: query, num: 10 };
    if (tbsParam) {
      payload.tbs = tbsParam;
    }

    const response = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000)
    });
    
    if (!response.ok) {
      throw new Error(`Serper API error: HTTP ${response.status}`);
    }

    const data = await response.json();
    const organic = data.organic || [];
    return organic.map(item => ({
      title: item.title,
      link: item.link,
      snippet: item.snippet || item.snippetHover || ''
    }));
  } catch (err) {
    console.error('Error fetching Serper search:', err.message);
    const empty = [];
    empty.__serperError = err.message || 'Serper request failed';
    return empty;
  }
}

export async function fetchWikipediaSummary(wikipediaUrl) {
  if (!wikipediaUrl || typeof wikipediaUrl !== 'string') return null;
  try {
    const u = new URL(wikipediaUrl);
    if (!/^(?:[a-z0-9-]+\.)?wikipedia\.org$/i.test(u.hostname)) return null;
    const parts = u.pathname.split('/wiki/');
    if (parts.length < 2 || !parts[1]) return null;
    const pageTitle = decodeURIComponent(parts[1]);
    const apiUrl = `https://${u.hostname}/api/rest_v1/page/summary/${encodeURIComponent(pageTitle)}`;
    const res = await fetch(apiUrl, {
      headers: { 'User-Agent': 'Enomai-GEO-Audit/1.0 (https://enomai.com)' },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const extract = String(data?.extract || '').trim();
    if (!extract) return null;
    return {
      title: data.title || pageTitle.replace(/_/g, ' '),
      link: data.content_urls?.desktop?.page || wikipediaUrl,
      snippet: extract.slice(0, 1200),
    };
  } catch {
    return null;
  }
}

export async function simulateEngineSearch(engineName, query, snippets, targetUrl, competitorUrls = []) {
  const geminiKey = cleanApiKey(process.env.GEMINI_API_KEY);
  const openaiKey = cleanApiKey(process.env.OPENAI_API_KEY);
  const apiKey = geminiKey || openaiKey;
  if (!apiKey) {
    throw new Error('Neither GEMINI_API_KEY nor OPENAI_API_KEY is configured.');
  }

  const prompt = `Simulate how the AI search engine "${engineName}" will answer the user's query.
  
  Query: "${query}"
  
  Organic Search Snippets:
  ${snippets.map((s, i) => `[Result ${i+1}] Title: ${s.title}\nLink: ${s.link}\nSnippet: ${s.snippet}\n---`).join('\n')}

  Target Site URL: ${targetUrl}
  Competitor URLs: ${competitorUrls.join(', ')}

  Simulation Guidelines for ${engineName}:
  - Gemini: Technical, structured, EEAT focused, clear headings, provides citations.
  - ChatGPT: Professional, conversational, bullets, direct answers, uses bracketed citations [1].
  - Copilot (Bing): Integrates Bing search results, links inline words directly to source domains, structured.
  - Grok: Casual, sarcastic/witty, mentions real-time context if available, bulleted summaries.

  Rules for Evaluation:
  1. Determine if the Target Site and Competitors are cited, and compute citation probabilities (0-100).
  2. Perform a FACTUAL VERIFICATION: Check the simulated response against the provided Organic Search Snippets to ensure it doesn't contain hallucinated facts about the target or competitor brands. Note your validation checks in "verification_details".
  3. Determine the MENTION SENTIMENT for the Target Site and Competitors:
     - "positive": Recommends the brand, calls it a top option, or praises its features.
     - "neutral": Mentions the brand objectively without explicit praise/critique.
     - "negative": Criticizes the brand, warns users about it, or expresses limitations.
     - "omitted": Does not mention or cite the brand at all.
  4. Generate a specific, highly targeted "improvement_recommendation" for the Target Brand (at ${targetUrl}) to optimize its ranking, sentiment, or citation probability in this specific engine ("${engineName}") for this specific query ("${query}"). Focus on engine-specific factors (e.g. Gemini looks for structured schema, ChatGPT looks for conversational QA patterns, Copilot looks for Bing organic indexes, Grok looks for recent posts and X authority).
  
  Return a strict JSON output matching this schema:
  {
    "simulated_response": "The actual full text answer simulated for this search engine...",
    "citations_list": ["list of URLs or domains cited in the response"],
    "target_site_citation_probability": 85,
    "competitors_citation_probabilities": [
      { "url": "competitor1.com", "probability": 40 }
    ],
    "is_target_cited": true,
    "target_brand_mention_sentiment": "positive",
    "competitors_brand_mention_sentiments": [
      { "url": "competitor1.com", "sentiment": "neutral" }
    ],
    "verification_details": "Verification reasoning comparing the answer facts with search snippets...",
    "improvement_recommendation": "Engine-specific actionable advice to improve GEO visibility for this query..."
  }
  `;

  if (geminiKey) {
    const genAI = new GoogleGenerativeAI(geminiKey);
    const candidateModels = await getCandidateGeminiModels();

    for (const modelName of candidateModels) {
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json',
            responseSchema: {
              type: "object",
              properties: {
                simulated_response: { type: "string" },
                citations_list: { type: "array", items: { type: "string" } },
                target_site_citation_probability: { type: "number" },
                competitors_citation_probabilities: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      url: { type: "string" },
                      probability: { type: "number" }
                    },
                    required: ["url", "probability"]
                  }
                },
                is_target_cited: { type: "boolean" },
                target_brand_mention_sentiment: { type: "string", enum: ["positive", "neutral", "negative", "omitted"] },
                competitors_brand_mention_sentiments: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      url: { type: "string" },
                      sentiment: { type: "string", enum: ["positive", "neutral", "negative", "omitted"] }
                    },
                    required: ["url", "sentiment"]
                  }
                },
                verification_details: { type: "string" },
                improvement_recommendation: { type: "string" }
              },
              required: [
                "simulated_response", 
                "citations_list", 
                "target_site_citation_probability", 
                "competitors_citation_probabilities", 
                "is_target_cited",
                "target_brand_mention_sentiment",
                "competitors_brand_mention_sentiments",
                "verification_details",
                "improvement_recommendation"
              ]
            }
          }
        });

        const result = await model.generateContent(prompt);
        return JSON.parse(result.response.text());
      } catch (err) {
        console.warn(`[SEARCH SERVICE] Gemini model ${modelName} failed: ${err.message}. Trying next candidate...`);
      }
    }
  }

  // Fallback to OpenAI if Gemini was unavailable or threw 503
  if (openaiKey) {
    const openai = createOpenAIClient(openaiKey);
    const completion = await openai.chat.completions.create({
      model: (await getCandidateOpenAIModels(undefined, 'fast'))[0],
      messages: [
        { role: 'system', content: 'You are an expert AI search simulator.' },
        { role: 'user', content: prompt }
      ],
      response_format: { type: "json_object" },
      temperature: 0.4
    });
    return JSON.parse(completion.choices[0].message.content);
  }

  throw new Error('All search simulation AI models were unavailable.');
}
