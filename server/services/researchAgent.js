import dotenv from 'dotenv';
dotenv.config();

import { GoogleGenerativeAI } from '@google/generative-ai';
import { dbRun, dbAll } from '../db.js';

const getSerperKey = () => process.env.SERPER_API_KEY;
const getGeminiKey = () => process.env.GEMINI_API_KEY;

// Runs the autonomous search & synthesis agent
export async function runResearchAgent() {
  console.log('[RESEARCH AGENT] Starting autonomous research scan...');
  const serperKey = getSerperKey();
  const geminiKey = getGeminiKey();

  if (!geminiKey) {
    console.error('[RESEARCH AGENT] GEMINI_API_KEY is not configured. Aborting.');
    return null;
  }

  let searchResults = [];
  const query = '"Generative Engine Optimization" OR "GEO" OR "AI search engine optimization" research paper 2025 OR 2026';

  if (serperKey) {
    try {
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
        searchResults = organic.map(item => ({
          title: item.title,
          link: item.link,
          snippet: item.snippet || ''
        }));
        console.log(`[RESEARCH AGENT] Successfully crawled ${searchResults.length} organic links.`);
      } else {
        console.warn(`[RESEARCH AGENT] Serper API error: ${response.status}. Using fallback sources.`);
      }
    } catch (err) {
      console.error('[RESEARCH AGENT] Error crawling Serper search:', err.message);
    }
  } else {
    console.warn('[RESEARCH AGENT] SERPER_API_KEY is not configured. Using fallback sources.');
  }

  // Fallback high-quality research references if live crawl yields nothing
  if (searchResults.length === 0) {
    searchResults = [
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
      }
    ];
  }

  // Synthesize research paper via Gemini
  try {
    console.log('[RESEARCH AGENT] Synthesizing research report via Gemini...');
    const genAI = new GoogleGenerativeAI(geminiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash' });

    const prompt = `You are a world-class AI search optimization researcher and lead analyst for Enomai AIO.
    Write a brand-new, highly authoritative, citation-rich research report/whitepaper on Generative Engine Optimization (GEO) and AI search engine visibility.
    
    Incorporate elements from these source materials and crawled organic search inputs:
    ${searchResults.map((s, i) => `[Source ${i+1}] Title: ${s.title}\nLink: ${s.link}\nSnippet: ${s.snippet}\n---`).join('\n')}
    
    Strict Guidelines:
    1. ONLY present verified and accurate information.
    2. Write in professional, dense academic/analyst markdown format.
    3. Include a catchy, authoritative title.
    4. Structure:
       - # [Title of the Research Report]
       - ## Executive Summary (dense, facts-driven summary)
       - ## Key Research Discoveries (bulleted list of findings, mentioning specific weights or figures if applicable)
       - ## Comparative Engine Mechanics (Include a Markdown Table comparing OpenAI SearchGPT, Perplexity AI, Google Gemini, and Microsoft Copilot on retrieval mechanics, primary indexing sources, and key optimization factors)
       - ## Actionable GEO Strategies (Actionable E-E-A-T, schema, and layout practices)
       - ## Verified Citations (A numbered list linking back to the relevant source URLs provided in the inputs. Ensure the URLs are exactly from the sources above!)
    
    Make sure you ALWAYS include the markdown links to the source articles in the citations section using the exact URLs from the sources list. Do not hallucinate any URLs.
    
    Return a strict JSON output matching this schema:
    {
      "title": "The Title of the Research Report",
      "summary": "A brief 2-sentence summary of the report",
      "content": "The full report in markdown format starting with # [Title]...",
      "sources": ["Array of source URLs cited"]
    }
    `;

    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.5,
        responseMimeType: 'application/json'
      }
    });

    const responseText = result.response.text();
    const parsedData = JSON.parse(responseText);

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
        JSON.stringify(parsedData.sources || [])
      ]
    );

    console.log(`[RESEARCH AGENT] Successfully published new report ID #${insertResult.lastID}: "${parsedData.title}"`);
    return parsedData;
  } catch (err) {
    console.error('[RESEARCH AGENT] Failed to run research agent:', err.message);
    return null;
  }
}
