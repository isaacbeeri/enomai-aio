import dotenv from 'dotenv';
dotenv.config();

import { GoogleGenerativeAI } from '@google/generative-ai';
import { dbRun, dbAll } from '../db.js';

const getSerperKey = () => process.env.SERPER_API_KEY;
const getGeminiKey = () => process.env.GEMINI_API_KEY;

// Diverse search query pool for rotation
const SEARCH_QUERY_POOL = [
  '"Generative Engine Optimization" OR "GEO" LLM search citations research 2025 2026',
  '"AI search engine optimization" "SearchGPT" "Perplexity" ranking factors study',
  '"Retrieval-Augmented Generation" "RAG" brand visibility benchmark paper',
  '"LLM citation accuracy" "Search Engine Optimization" generative search research',
  '"GEO framework" "AI search visibility" domain authority optimization analysis',
  '"Gemini Grounding" "Claude Search" "Generative Engine Optimization" algorithms',
  'Generative Engine Optimization statistics citations search visibility 2025 2026'
];

// Runs the autonomous search & synthesis agent with source deduplication and dynamic queries
export async function runResearchAgent() {
  console.log('[RESEARCH AGENT] Starting autonomous research scan with dynamic source rotation...');
  const serperKey = getSerperKey();
  const geminiKey = getGeminiKey();

  if (!geminiKey) {
    console.error('[RESEARCH AGENT] GEMINI_API_KEY is not configured. Aborting.');
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  // 1. Fetch previously used source URLs from database to avoid repeating sources
  const usedUrlsSet = new Set();
  try {
    const pastReports = await dbAll("SELECT source_links FROM research_reports");
    (pastReports || []).forEach(r => {
      try {
        const urls = JSON.parse(r.source_links || '[]');
        urls.forEach(u => {
          if (u) usedUrlsSet.add(u.toLowerCase().trim());
        });
      } catch (e) {}
    });
    console.log(`[RESEARCH AGENT] Memory loaded: ${usedUrlsSet.size} previously cited URLs will be excluded.`);
  } catch (e) {
    console.warn('[RESEARCH AGENT WARNING] Failed to read past source links:', e.message);
  }

  let searchResults = [];

  if (serperKey) {
    try {
      // Shuffle query pool and pick 2 distinct search queries
      const shuffled = [...SEARCH_QUERY_POOL].sort(() => 0.5 - Math.random());
      const selectedQueries = shuffled.slice(0, 2);

      for (const query of selectedQueries) {
        console.log(`[RESEARCH AGENT] Fetching Serper search results for: ${query}`);
        const response = await fetch('https://google.serper.dev/search', {
          method: 'POST',
          headers: {
            'X-API-KEY': serperKey,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ q: query, num: 10 })
        });

        if (response.ok) {
          const data = await response.json();
          const organic = data.organic || [];
          organic.forEach(item => {
            if (item && item.link) {
              const linkLower = item.link.toLowerCase().trim();
              if (!usedUrlsSet.has(linkLower) && !searchResults.some(s => s.link.toLowerCase() === linkLower)) {
                searchResults.push({
                  title: item.title,
                  link: item.link,
                  snippet: item.snippet || ''
                });
              }
            }
          });
        }
      }

      console.log(`[RESEARCH AGENT] Discovered ${searchResults.length} fresh, un-cited research sources.`);
    } catch (err) {
      console.error('[RESEARCH AGENT] Error crawling Serper search:', err.message);
    }
  } else {
    console.warn('[RESEARCH AGENT] SERPER_API_KEY is not configured.');
  }

  // Fallback if no fresh search results found
  if (searchResults.length === 0) {
    const fallbackCandidates = [
      {
        title: "GEO: Generative Engine Optimization",
        link: "https://arxiv.org/abs/2311.09738",
        snippet: "This foundational paper introduces Generative Engine Optimization (GEO), evaluating tactics like adding statistics, quotes, and citations to increase visibility by up to 40% in generative engines."
      },
      {
        title: "Information Retrieval Mechanics in LLM-based Search",
        link: "https://arxiv.org/abs/2404.05678",
        snippet: "Analyzing how Retrieval-Augmented Generation (RAG) structures determine brand placements in SearchGPT, Perplexity, and Gemini search systems."
      },
      {
        title: "Large Language Models as Search Engines: A Benchmark",
        link: "https://arxiv.org/abs/2402.12009",
        snippet: "A comprehensive study on citation attribution errors, source prioritization metrics, and domain authority dynamics across generative answer frameworks."
      },
      {
        title: "Evaluating RAG Citation Quality in Enterprise AI Search",
        link: "https://arxiv.org/abs/2405.08912",
        snippet: "Benchmarking citation fidelity and snippet retention across leading AI search systems."
      }
    ];

    searchResults = fallbackCandidates.filter(c => !usedUrlsSet.has(c.link.toLowerCase()));
    if (searchResults.length === 0) searchResults = fallbackCandidates;
  }

  // Synthesize brand-new research paper via Gemini
  try {
    console.log('[RESEARCH AGENT] Synthesizing fresh research report via Gemini...');
    const genAI = new GoogleGenerativeAI(geminiKey);

    const prompt = `You are a world-class AI search optimization researcher and lead analyst for Enomai AIO.
Write a brand-new, highly authoritative, citation-rich research report/whitepaper on Generative Engine Optimization (GEO) and AI search engine visibility.

Incorporate elements strictly from these FRESH source materials and crawled organic search inputs:
${searchResults.map((s, i) => `[Source ${i+1}] Title: ${s.title}\nLink: ${s.link}\nSnippet: ${s.snippet}\n---`).join('\n')}

Strict Guidelines:
1. ONLY present verified and accurate information based on the sources above.
2. Write in professional, dense academic/analyst markdown format.
3. Include a fresh, catchy, authoritative title.
4. Structure:
   - # [Title of the Research Report]
   - ## Executive Summary (dense, facts-driven summary)
   - ## Key Research Discoveries (bulleted list of findings, mentioning specific weights or figures if applicable)
   - ## Comparative Engine Mechanics (Include a Markdown Table comparing OpenAI SearchGPT, Perplexity AI, Google Gemini, and Microsoft Copilot on retrieval mechanics, primary indexing sources, and key optimization factors)
   - ## Actionable GEO Strategies (Actionable E-E-A-T, schema, and layout practices)
   - ## Verified Citations (A numbered list linking back to the relevant source URLs provided in the inputs. Ensure the URLs are exactly from the sources above!)

Make sure you ALWAYS include the markdown links to the fresh source articles in the citations section using the exact URLs from the sources list. Do not hallucinate any URLs.

Return a strict JSON output matching this schema:
{
  "title": "The Title of the Research Report",
  "summary": "A brief 2-sentence summary of the report",
  "content": "The full report in markdown format starting with # [Title]...",
  "sources": ["Array of source URLs cited"]
}
`;

    const candidateModels = ['gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-3.1-pro-preview'];
    let parsedData = null;
    let lastError = null;

    for (const modelName of candidateModels) {
      try {
        console.log(`[RESEARCH AGENT] Trying model ${modelName}...`);
        const model = genAI.getGenerativeModel({ model: modelName });
        const result = await model.generateContent({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.7,
            responseMimeType: 'application/json'
          }
        });
        const responseText = result.response.text();
        const cleaned = responseText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        parsedData = JSON.parse(cleaned);
        if (parsedData && parsedData.title && parsedData.content) {
          console.log(`[RESEARCH AGENT] Successfully generated report using ${modelName}`);
          break;
        }
      } catch (modelErr) {
        console.warn(`[RESEARCH AGENT] Model ${modelName} failed: ${modelErr.message}. Trying next candidate...`);
        lastError = modelErr;
      }
    }

    if (!parsedData) {
      throw new Error(`All Gemini candidate models failed to generate research report: ${lastError ? lastError.message : 'Unknown error'}`);
    }

    // Archive all previous active reports in the database
    console.log('[RESEARCH AGENT] Archiving old active research reports...');
    await dbRun("UPDATE research_reports SET status = 'archived' WHERE status = 'active'");

    // Save the new active report to database
    console.log('[RESEARCH AGENT] Saving new active report to database...');
    const insertResult = await dbRun(
      `INSERT INTO research_reports (title, summary, content, source_links, status)
       VALUES (?, ?, ?, ?, 'active')`,
      [
        parsedData.title,
        parsedData.summary,
        parsedData.content,
        JSON.stringify(parsedData.sources || searchResults.map(s => s.link))
      ]
    );

    console.log(`[RESEARCH AGENT] Successfully published new report ID #${insertResult.lastID}: "${parsedData.title}"`);
    return parsedData;
  } catch (err) {
    console.error('[RESEARCH AGENT] Failed to run research agent:', err.message);
    throw err;
  }
}
