import { generateGeminiQA } from './geminiService.js';
import { generateOpenAIQA } from './openaiService.js';
import { generateClaudeQA } from './claudeService.js';

const SKIP_BOILERPLATE_RE = /(?:skip to (?:main |primary )?content|skip navigation|cookie policy|accept all cookies|דלג לתוכן|מדיניות עוגיות)/i;

const GENERIC_SAAS_HALLUCINATION_RES = [
  /\bstripe\.com\b/i,
  /payment processing (?:api|infrastructure)/i,
  /14-day free trial/i,
  /lorem ipsum/i,
  /\[insert\s+[^\]]+\]/i,
  /\[placeholder[^\]]*\]/i,
];

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'are', 'was', 'were', 'have', 'has', 'had',
  'your', 'you', 'our', 'about', 'what', 'how', 'when', 'where', 'which', 'who', 'why', 'can', 'does',
  'will', 'into', 'more', 'most', 'also', 'than', 'their', 'there', 'they', 'been', 'being', 'such',
  'את', 'של', 'על', 'עם', 'הוא', 'היא', 'הם', 'הן', 'לא', 'גם', 'או', 'כי', 'אל', 'מן', 'עד', 'כדי',
  'מה', 'איך', 'האם', 'למה', 'מתי', 'איפה', 'אשר', 'כל', 'זה', 'זאת', 'אלה', 'בין', 'אצל', 'לפי'
]);

export function isProviderCreditOrAuthError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('401') ||
    msg.includes('402') ||
    msg.includes('403') ||
    msg.includes('404') ||
    msg.includes('credit balance is too low') ||
    msg.includes('insufficient_quota') ||
    msg.includes('quota') ||
    msg.includes('billing') ||
    msg.includes('payment required') ||
    msg.includes('api_key_invalid') ||
    msg.includes('invalid x-api-key') ||
    msg.includes('not_found_error')
  );
}

function isMenuBoilerplate(text) {
  const s = String(text || '').trim();
  if (!s || s.length < 15) return true;
  if (SKIP_BOILERPLATE_RE.test(s)) return true;
  const words = s.split(/\s+/);
  if (words.length <= 4 && !/[.?!]/.test(s)) return true;
  return false;
}

function tokenizeKeywords(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

function cleanEvidencePassages(liveContext = {}, fallbackUrl = '') {
  const rawPassages = [];
  const ls = liveContext?.live_signals || liveContext || {};

  if (Array.isArray(ls.passages)) {
    for (const p of ls.passages) {
      if (p?.text && !isMenuBoilerplate(p.text)) {
        rawPassages.push({
          url: p.url || fallbackUrl,
          section: p.section || 'Domain Content',
          text: String(p.text).trim(),
          sourceType: 'site',
        });
      }
    }
  }

  if (ls.description && !isMenuBoilerplate(ls.description)) {
    rawPassages.push({
      url: fallbackUrl,
      section: 'Meta Description',
      text: String(ls.description).trim(),
      sourceType: 'site',
    });
  }

  if (ls.content_snippet && rawPassages.length < 4) {
    const sentences = String(ls.content_snippet)
      .split(/(?<=[.?!])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 30 && s.length <= 500 && !isMenuBoilerplate(s));
    for (const sent of sentences.slice(0, 6)) {
      rawPassages.push({
        url: fallbackUrl,
        section: 'Page Body Excerpt',
        text: sent,
        sourceType: 'site',
      });
    }
  }

  if (Array.isArray(liveContext?.search_snippets)) {
    for (const sn of liveContext.search_snippets) {
      if (sn?.snippet && !isMenuBoilerplate(sn.snippet)) {
        rawPassages.push({
          url: sn.link || sn.url || fallbackUrl,
          section: sn.title || 'Public Search Result',
          text: String(sn.snippet).trim(),
          sourceType: 'search',
        });
      }
    }
  }

  const deduped = [];
  const seen = new Set();
  for (const p of rawPassages) {
    const key = p.text.toLowerCase().slice(0, 110);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(p);
  }
  return deduped;
}

function isGenericSaaSHallucination(text, corpusText) {
  const corpusLower = corpusText.toLowerCase();
  for (const re of GENERIC_SAAS_HALLUCINATION_RES) {
    if (re.test(text)) {
      // Allow only if the site's actual corpus legitimately contains that term (e.g., auditing stripe.com itself)
      if (!re.test(corpusLower)) {
        return true;
      }
    }
  }
  return false;
}

function findBestSupportingPassage(answerText, llmSourceQuote, evidencePassages, llmSourceUrl) {
  if (!evidencePassages.length) return null;

  if (llmSourceQuote && llmSourceQuote.length >= 20) {
    const normQuote = llmSourceQuote.toLowerCase().replace(/\s+/g, ' ');
    const exactMatch = evidencePassages.find((p) => {
      const np = p.text.toLowerCase().replace(/\s+/g, ' ');
      return np.includes(normQuote.slice(0, 45)) || normQuote.includes(np.slice(0, 45));
    });
    if (exactMatch) {
      return {
        passage: exactMatch,
        overlap: 5,
      };
    }
  }

  const answerTokens = new Set(tokenizeKeywords(answerText));
  if (answerTokens.size === 0) return null;

  let best = null;
  let bestScore = 0;

  for (const p of evidencePassages) {
    const pTokens = tokenizeKeywords(p.text);
    let hits = 0;
    const matchedTokens = new Set();
    for (const t of pTokens) {
      if (answerTokens.has(t) && !matchedTokens.has(t)) {
        matchedTokens.add(t);
        hits += 1;
      }
    }
    if (llmSourceUrl && p.url === llmSourceUrl) {
      hits += 0.5;
    }
    if (hits > bestScore) {
      bestScore = hits;
      best = p;
    }
  }

  if (best && bestScore >= 2) {
    return { passage: best, overlap: bestScore };
  }
  return null;
}

function buildExtractiveDrafts({ url, companyName, count, language, evidencePassages }) {
  if (!evidencePassages.length) return [];
  const isHebrew = /he|עבר/i.test(String(language || ''));
  const brand = companyName || url;

  return evidencePassages.slice(0, count).map((p, idx) => {
    const cleanSection = p.section && p.section !== 'Domain Content' && p.section !== 'Page Body Excerpt'
      ? p.section
      : (isHebrew ? `פעילות ומידע רשמי (${idx + 1})` : `${brand} Overview`);

    const question = isHebrew
      ? `מה מציג האתר הרשמי של ${brand} בנושא ${cleanSection}?`
      : `What does ${brand} state regarding ${cleanSection}?`;

    return {
      question,
      answer: p.text,
      category: 'Verified Entity Information',
      search_intent: 'informational',
      keywords: tokenizeKeywords(p.text).slice(0, 4).join(', ') || brand,
      language: language || 'english',
      ai_provider: p.sourceType === 'search' ? 'search_extractive_draft' : 'extractive_dom_draft',
      source_url: p.url || url,
      source_quote: p.text,
      grounding_status: p.sourceType === 'search' ? 'search_cited' : 'extractive_draft',
      validated: 0,
      validation_note: 'Extractive DOM draft — review and approve before deploying FAQPage JSON-LD',
    };
  });
}

function enrichLiveContextWithPassages(liveContext = {}, passages = []) {
  const ls = liveContext?.live_signals ? { ...liveContext.live_signals } : {};
  const digestLines = passages
    .slice(0, 14)
    .map((p, idx) => `[${idx + 1}] (${p.url}) [${p.section}]: ${p.text}`);
  const existingSnippet = ls.content_snippet ? String(ls.content_snippet).slice(0, 900) : '';
  const combinedSnippet = [
    existingSnippet,
    digestLines.length ? `VERIFIED GROUNDING PASSAGES:\n${digestLines.join('\n')}` : ''
  ].filter(Boolean).join('\n\n');

  ls.passages = passages;
  ls.content_snippet = combinedSnippet;
  return {
    ...liveContext,
    live_signals: ls,
  };
}

export async function generateMultiEngineQA({
  url,
  companyName,
  count = 5,
  focusAreas = [],
  language = 'english',
  targetQuestion = null,
  targetQuestions = [],
  existingQuestions = [],
  liveContext = {},
}) {
  const evidencePassages = cleanEvidencePassages(liveContext, url);
  const enrichedContext = enrichLiveContextWithPassages(liveContext, evidencePassages);
  const fullCorpusText = evidencePassages.map((p) => p.text).join(' ') + ' ' + String(liveContext?.description || '');

  const groundedInstruction = evidencePassages.length > 0
    ? `STRICT GROUNDING: Answer ONLY using verified facts from crawled passages for ${companyName || url}. Never invent SaaS boilerplate, Stripe references, or unverified pricing.`
    : `STRICT HONESTY: Do not fabricate unverified product claims for ${companyName || url}.`;

  const passagesDigest = evidencePassages
    .slice(0, 10)
    .map((p, idx) => `[${idx + 1}] (${p.url}): ${p.text}`)
    .join(' | ');

  const effectiveFocusAreas = [
    ...(Array.isArray(focusAreas) ? focusAreas : []),
    groundedInstruction,
    passagesDigest ? `SITE EVIDENCE EXCERPTS: ${passagesDigest.slice(0, 2200)}` : '',
  ].filter(Boolean);
  const exampleList = Array.isArray(targetQuestions) && targetQuestions.length > 0
    ? targetQuestions
    : (targetQuestion ? [targetQuestion] : []);

  const attempts = [
    {
      name: 'gemini',
      run: async () => {
        const res = await generateGeminiQA(url, companyName, count, effectiveFocusAreas, [language], exampleList, enrichedContext);
        const rawList = Array.isArray(res) ? res : (Array.isArray(res?.qa_pairs) ? res.qa_pairs : []);
        const enrichedList = rawList.map((pair) => (typeof pair === 'object' && pair ? pair : null)).filter(Boolean);
        return { pairs: enrichedList, modelLabel: res?.__modelUsed || 'gemini-2.5-flash' };
      },
    },
    {
      name: 'openai',
      run: async () => {
        const res = await generateOpenAIQA(url, companyName, count, effectiveFocusAreas, [language], exampleList, enrichedContext);
        const rawList = Array.isArray(res) ? res : (Array.isArray(res?.qa_pairs) ? res.qa_pairs : []);
        return { pairs: rawList, modelLabel: res?.__modelUsed || 'gpt-4o-mini' };
      },
    },
    {
      name: 'claude',
      run: async () => {
        const res = await generateClaudeQA(url, companyName, count, effectiveFocusAreas, [language], exampleList, enrichedContext);
        const rawList = Array.isArray(res) ? res : (Array.isArray(res?.qa_pairs) ? res.qa_pairs : []);
        return { pairs: rawList, modelLabel: res?.__modelUsed || 'claude-sonnet-5-5' };
      },
    },
  ];

  const existingSet = new Set((existingQuestions || []).map((q) => String(q).toLowerCase().trim()));
  let rawPairs = [];
  let chosenProvider = null;
  const providerErrors = [];

  for (const engine of attempts) {
    try {
      const { pairs, modelLabel } = await engine.run();
      if (Array.isArray(pairs) && pairs.length > 0) {
        rawPairs = pairs;
        chosenProvider = modelLabel;
        break;
      }
    } catch (err) {
      console.warn(`[QA SERVICE] ${engine.name} failed:`, err?.message);
      providerErrors.push(`${engine.name}: ${err?.message || 'failed'}`);
    }
  }

  // Filter hallucinations/boilerplate & ground every pair against retrieved evidence
  const cleanGrounded = [];
  for (const p of rawPairs) {
    const q = String(p?.question || '').trim();
    const a = String(p?.answer || '').trim();
    if (!q || !a) continue;
    if (existingSet.has(q.toLowerCase())) continue;
    if (isMenuBoilerplate(a) || isGenericSaaSHallucination(a, fullCorpusText) || isGenericSaaSHallucination(q, fullCorpusText)) {
      continue;
    }

    const match = findBestSupportingPassage(a, p.source_quote, evidencePassages, p.source_url);
    const groundingStatus = match
      ? (match.passage.sourceType === 'search' ? 'search_cited' : 'site_grounded')
      : 'unverified_draft';

    cleanGrounded.push({
      ...p,
      question: q,
      answer: a,
      language: p.language || language,
      ai_provider: p.ai_provider || chosenProvider || 'ai_engine',
      source_url: match ? match.passage.url : (p.source_url || null),
      source_quote: match ? match.passage.text : null,
      grounding_status: groundingStatus,
      _overlap_score: match ? match.overlap : 0,
    });
  }

  if (cleanGrounded.length > 0) {
    return {
      pairs: cleanGrounded,
      provider: chosenProvider,
      passages_used: evidencePassages.length,
    };
  }

  // Fallback ONLY to strictly extractive DOM/search quotes — NEVER invent Stripe/SaaS prose
  const extractive = buildExtractiveDrafts({
    url,
    companyName,
    count,
    language,
    evidencePassages,
  });

  if (extractive.length > 0) {
    return {
      pairs: extractive,
      provider: extractive[0].ai_provider,
      passages_used: evidencePassages.length,
      fallback_mode: 'extractive_only',
      errors: providerErrors,
    };
  }

  return {
    pairs: [],
    provider: 'unavailable',
    unavailable: true,
    error: 'Unable to generate grounded Q&As: no verified site passages or search citations matched and AI generation failed.',
    errors: providerErrors,
  };
}
