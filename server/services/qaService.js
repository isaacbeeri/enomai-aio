import { generateGeminiQA } from './geminiService.js';
import { generateOpenAIQA } from './openaiService.js';
import { generateClaudeQA } from './claudeService.js';
import { formatAiError } from './aiClients.js';
import { detectAbsenceClaim, detectLanguageMatch, resolveLanguageMeta } from '../utils/qaAuditAnalyzer.js';

const SKIP_BOILERPLATE_RE = /(?:skip to (?:main |primary )?content|skip navigation|cookie policy|accept all cookies|all rights reserved|terms of use|privacy policy|accessibility statement|דלג לתוכן|מדיניות עוגיות|כל הזכויות שמורות|תנאי שימוש|מדיניות פרטיות)/i;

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

const WEBSITE_STRUCTURE_OR_TRIVIA_RE = /(?:website\s+structure|site\s+structure|navigation\s+menu|header\s+menu|footer\s+links?|sidebar\s+links?|links?\s+(?:are\s+)?in\s+the\s+(?:header|footer|sidebar|menu|navigation)|what\s+pages\s+(?:are|exist)\s+on|what\s+sections\s+(?:are|exist)\s+on|how\s+is\s+the\s+(?:web)?site\s+(?:organized|structured|laid\s+out)|page\s+layout|ui\s+elements?|sitemap|cookie\s+(?:banner|policy|settings)|accessibility\s+(?:widget|menu|statement)|copyright\s+notice|fonts?\s+(?:and|or)\s+colors?|מבנה\s+האתר|תפריט\s+הניווט|תפריט\s+האתר|אילו\s+עמודים\s+יש\s+באתר|איך\s+האתר\s+בנוי|מדיניות\s+עוגיות|קישורי\s+(?:כותרת|פוטר|תחתית))/i;

const WEBSITE_TRIVIA_ANSWER_RE = /(?:the\s+(?:website|site)\s+(?:uses|has)\s+(?:a\s+)?(?:top\s+)?navigation\s+(?:bar|menu)|footer\s+(?:links?\s+)?(?:contains?|includes?)\s+(?:links\s+to)?|the\s+homepage\s+(?:is\s+divided\s+into|consists\s+of\s+sections)|מבנה\s+האתר\s+כולל\s+(?:תפריט|עמודים))/i;

export function isWebsiteStructureOrTriviaQA(question, answer = '') {
  const q = String(question || '').trim();
  const a = String(answer || '').trim();
  if (!q) return false;
  if (WEBSITE_STRUCTURE_OR_TRIVIA_RE.test(q)) return true;
  if (a && WEBSITE_TRIVIA_ANSWER_RE.test(a)) return true;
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
      if (/\?\s*$/.test(String(p.text || '').trim())) return false;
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
    const isQuestionHeading = /\?\s*$/.test(String(p.text || '').trim());
    if (isQuestionHeading) {
      hits -= 1.5;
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

function matchesRequestedScript(text, language) {
  return detectLanguageMatch(text, language).ok;
}

function findPassageForQuestion(targetQ, evidencePassages, usedIndices) {
  const qTokens = new Set(tokenizeKeywords(targetQ));
  let bestIdx = -1;
  let bestScore = -1;
  for (let i = 0; i < evidencePassages.length; i++) {
    const p = evidencePassages[i];
    const pTokens = tokenizeKeywords(`${p.section || ''} ${p.url || ''} ${p.text || ''}`);
    let score = 0;
    for (const t of pTokens) {
      if (qTokens.has(t)) score += 1;
    }
    if (!usedIndices.has(i)) score += 0.25;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  if (bestIdx >= 0) return { passage: evidencePassages[bestIdx], idx: bestIdx, matched: bestScore >= 1 };
  return null;
}

function inferPassageLanguageKey(text, requestedLanguage = 'english') {
  if (matchesRequestedScript(text, requestedLanguage)) return requestedLanguage;
  const candidates = ['hebrew', 'arabic', 'japanese', 'mandarin', 'korean', 'russian', 'greek', 'hindi', 'thai', 'english'];
  for (const cand of candidates) {
    if (detectLanguageMatch(text, cand).ok) return cand;
  }
  return requestedLanguage || 'english';
}

function buildExtractiveDrafts({ url, companyName, count, language, evidencePassages, targetQuestions = [] }) {
  if (!evidencePassages.length) return [];
  const langMeta = resolveLanguageMeta(language);
  const isHebrew = langMeta.key === 'hebrew';
  const brand = companyName || url;
  const drafts = [];
  const usedIndices = new Set();
  const seenQuestions = new Set();

  const formatExtractiveAnswer = (p, targetMatched = true) => {
    if (isHebrew && !matchesRequestedScript(p.text, 'hebrew')) {
      return `טיוטת מקור באנגלית מאתר ${brand} (${p.url || url}) — נדרש תרגום ואישור אנושי לפני פרסום: "${p.text}"`;
    }
    if (!targetMatched) {
      return `Excerpt from ${brand} (${p.url || url}): ${p.text}`;
    }
    return p.text;
  };

  // 1. Honor custom targetQuestions first so user queries are never silently dropped
  for (const rawTargetQ of (Array.isArray(targetQuestions) ? targetQuestions : [])) {
    if (drafts.length >= count) break;
    const tq = String(rawTargetQ || '').trim();
    if (!tq || seenQuestions.has(tq.toLowerCase())) continue;
    const best = findPassageForQuestion(tq, evidencePassages, usedIndices);
    const p = best ? best.passage : evidencePassages[0];
    if (best) usedIndices.add(best.idx);
    seenQuestions.add(tq.toLowerCase());
    drafts.push({
      question: tq,
      answer: formatExtractiveAnswer(p, best?.matched ?? false),
      category: 'Custom Query Draft (Unverified)',
      search_intent: 'informational',
      keywords: tokenizeKeywords(`${tq} ${p.text}`).slice(0, 4).join(', ') || brand,
      language: inferPassageLanguageKey(p.text, language),
      requested_language: language || 'english',
      language_generation_failed: !matchesRequestedScript(p.text, language),
      ai_provider: p.sourceType === 'search' ? 'search_extractive_draft' : 'extractive_dom_draft',
      source_url: p.url || url,
      source_quote: p.text,
      grounding_status: p.sourceType === 'search' ? 'search_cited' : 'extractive_draft',
      validated: 0,
      validation_note: `Extractive source excerpt from ${p.url || url} (AI synthesis/verification unavailable — review before publishing).`,
    });
  }

  // 2. Fill remaining slots across unique crawled passages
  const sectionCounts = new Map();
  for (let idx = 0; idx < evidencePassages.length && drafts.length < count; idx++) {
    if (usedIndices.has(idx)) continue;
    const p = evidencePassages[idx];
    usedIndices.add(idx);
    const baseSection = p.section && p.section !== 'Domain Content' && p.section !== 'Page Body Excerpt'
      ? p.section
      : (isHebrew ? `מידע רשמי (${idx + 1})` : `${brand} Overview (${idx + 1})`);
    const seenNum = (sectionCounts.get(baseSection.toLowerCase()) || 0) + 1;
    sectionCounts.set(baseSection.toLowerCase(), seenNum);
    const topicHint = seenNum > 1
      ? ` — ${String(p.text || '').split(/\s+/).slice(0, 5).join(' ').replace(/[.,:;!?]+$/, '')}`
      : '';
    const cleanSection = `${baseSection}${topicHint}`;

    const question = isHebrew
      ? `מה מפרסמת ${brand} בנושא ${cleanSection}?`
      : `What does ${brand} state regarding ${cleanSection}?`;

    if (seenQuestions.has(question.toLowerCase())) continue;
    seenQuestions.add(question.toLowerCase());

    drafts.push({
      question,
      answer: formatExtractiveAnswer(p, true),
      category: p.sourceType === 'search' ? 'Search Citation Draft' : 'Site Evidence Draft',
      search_intent: 'informational',
      keywords: tokenizeKeywords(p.text).slice(0, 4).join(', ') || brand,
      language: inferPassageLanguageKey(p.text, language),
      requested_language: language || 'english',
      language_generation_failed: !matchesRequestedScript(p.text, language),
      ai_provider: p.sourceType === 'search' ? 'search_extractive_draft' : 'extractive_dom_draft',
      source_url: p.url || url,
      source_quote: p.text,
      grounding_status: p.sourceType === 'search' ? 'search_cited' : 'extractive_draft',
      validated: 0,
      validation_note: `Extractive DOM draft referencing ${p.url || url} — AI verification unavailable; review before deploying FAQPage JSON-LD.`,
    });
  }

  return drafts;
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

function rotatePassagesForBatch(passages, batchIdx) {
  if (!passages.length || batchIdx === 0) return passages;
  const shift = (batchIdx * 8) % passages.length;
  return [...passages.slice(shift), ...passages.slice(0, shift)];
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
  const fullCorpusText = evidencePassages.map((p) => p.text).join(' ') + ' ' + String(liveContext?.description || '');
  const groundedInstruction = evidencePassages.length > 0
    ? `STRICT GROUNDING: Answer ONLY using verified facts from crawled passages and search snippets for ${companyName || url}. Never invent SaaS boilerplate, Stripe references, or unverified pricing.`
    : `STRICT HONESTY: Do not fabricate unverified product claims for ${companyName || url}.`;
  const businessRelevanceInstruction = `BUSINESS RELEVANCE & ANTI-TRIVIA RULE: Prioritize substantive Q&As about ${companyName || url}'s core business, operations, management/leadership, products/solutions, target markets, customers, methodology, and differentiators. Avoid trivia, generic filler, or meta-questions about website structure, navigation menus, page layout, footer links, cookies, or sitemap organization unless explicitly requested in target questions.`;

  const exampleList = Array.isArray(targetQuestions) && targetQuestions.length > 0
    ? targetQuestions
    : (targetQuestion ? [targetQuestion] : []);

  const existingSet = new Set((existingQuestions || []).map((q) => String(q).toLowerCase().trim()));
  const cleanGrounded = [];
  const chosenProviders = new Set();
  const providerErrors = [];
  const disabledProviders = new Set();

  const BATCH_SIZE = 8;
  const maxWaves = Math.min(4, Math.ceil(count / BATCH_SIZE) + 1);
  const validEvidenceUrls = new Set(evidencePassages.map((ep) => String(ep?.url || '').trim()).filter(Boolean));
  let batchCounter = 0;

  const executeBatch = async (batchIdx, batchAskCount, focusSlice, targetsForBatch, avoidSnapshot) => {
    const rotatedPassages = rotatePassagesForBatch(evidencePassages, batchIdx);
    const enrichedBatchContext = enrichLiveContextWithPassages(liveContext, rotatedPassages);
    const avoidClause = avoidSnapshot.length > 0
      ? `AVOID REPEATING THESE ALREADY COVERED QUESTIONS: ${avoidSnapshot.join(' || ')}`
      : '';
    const passagesDigest = rotatedPassages
      .slice(0, 18)
      .map((p, idx) => `[${idx + 1}] (${p.url}) [${p.section || 'Section'}]: ${p.text}`)
      .join(' | ');
    const effectiveFocusAreas = [
      ...focusSlice,
      businessRelevanceInstruction,
      groundedInstruction,
      avoidClause,
      passagesDigest ? `SITE EVIDENCE EXCERPTS: ${passagesDigest.slice(0, 3600)}` : '',
    ].filter(Boolean);

    const runEngineAttempt = async (engineName) => {
      if (engineName === 'gemini') {
        const res = await generateGeminiQA(url, companyName, batchAskCount, effectiveFocusAreas, [language], targetsForBatch, enrichedBatchContext);
        const rawList = Array.isArray(res) ? res : (Array.isArray(res?.qa_pairs) ? res.qa_pairs : []);
        return { pairs: rawList.filter(p => p && typeof p === 'object'), modelLabel: res?.__modelUsed || 'gemini' };
      }
      if (engineName === 'openai') {
        const res = await generateOpenAIQA(url, companyName, batchAskCount, effectiveFocusAreas, [language], targetsForBatch, enrichedBatchContext);
        const rawList = Array.isArray(res) ? res : (Array.isArray(res?.qa_pairs) ? res.qa_pairs : []);
        return { pairs: rawList, modelLabel: res?.__modelUsed || 'openai' };
      }
      const res = await generateClaudeQA(url, companyName, batchAskCount, effectiveFocusAreas, [language], targetsForBatch, enrichedBatchContext);
      const rawList = Array.isArray(res) ? res : (Array.isArray(res?.qa_pairs) ? res.qa_pairs : []);
      return { pairs: rawList, modelLabel: res?.__modelUsed || 'claude' };
    };

    for (const engineName of ['gemini', 'openai', 'claude']) {
      if (disabledProviders.has(engineName)) continue;
      try {
        const { pairs, modelLabel } = await runEngineAttempt(engineName);
        if (Array.isArray(pairs) && pairs.length > 0) {
          const localizedPairs = pairs.filter(p => matchesRequestedScript(p?.question, language) && matchesRequestedScript(p?.answer, language));
          if (localizedPairs.length > 0) {
            return { batchPairs: localizedPairs, batchModel: modelLabel };
          }
          providerErrors.push(`${engineName}: output did not match requested ${language} script`);
        }
      } catch (err) {
        const errDetail = formatAiError(err);
        console.warn(`[QA SERVICE] ${engineName} batch ${batchIdx + 1} failed:`, errDetail);
        providerErrors.push(`${engineName}: ${errDetail}`);
        if (isProviderCreditOrAuthError(err)) {
          disabledProviders.add(engineName);
        }
      }
    }
    return { batchPairs: [], batchModel: null };
  };

  for (let waveIdx = 0; waveIdx < maxWaves && cleanGrounded.length < count; waveIdx++) {
    const remaining = count - cleanGrounded.length;
    const concurrency = remaining > BATCH_SIZE ? 2 : 1;
    const avoidSnapshot = [...existingSet].slice(-28);
    const baseFocus = Array.isArray(focusAreas) ? focusAreas : [];

    const waveSpecs = [];
    let planned = 0;
    for (let slot = 0; slot < concurrency && planned < remaining; slot++) {
      const bIdx = batchCounter++;
      const slotAsk = Math.min(BATCH_SIZE, remaining - planned);
      planned += slotAsk;
      const rotatedFocus = baseFocus.length > 1 && slot > 0
        ? [...baseFocus.slice(slot % baseFocus.length), ...baseFocus.slice(0, slot % baseFocus.length)]
        : baseFocus;
      const angleHint = slot > 0
        ? [`BATCH DIVERSITY ANGLE #${bIdx + 1}: Focus on distinct business operations, management/leadership, solutions/products, target markets, and customer use cases not covered in earlier questions.`]
        : [];
      waveSpecs.push({
        bIdx,
        slotAsk,
        focusSlice: [...rotatedFocus, ...angleHint],
        targetsForBatch: bIdx === 0 ? exampleList : [],
      });
    }

    const waveResults = await Promise.all(
      waveSpecs.map((spec) => executeBatch(spec.bIdx, spec.slotAsk, spec.focusSlice, spec.targetsForBatch, avoidSnapshot))
    );

    let addedInWave = 0;
    for (const { batchPairs, batchModel } of waveResults) {
      if (!batchPairs.length) continue;
      if (batchModel) chosenProviders.add(batchModel);
      for (const p of batchPairs) {
        if (cleanGrounded.length >= count) break;
        const q = String(p?.question || '').trim();
        const a = String(p?.answer || '').trim();
        if (!q || !a) continue;
        const qKey = q.toLowerCase();
        if (existingSet.has(qKey)) continue;
        if (isMenuBoilerplate(a) || isGenericSaaSHallucination(a, fullCorpusText) || isGenericSaaSHallucination(q, fullCorpusText)) {
          continue;
        }
        const isExplicitTargetQ = exampleList.some((tq) => {
          const cleanTq = String(tq || '').trim().toLowerCase();
          return cleanTq && (qKey === cleanTq || qKey.includes(cleanTq) || cleanTq.includes(qKey));
        });
        if (!isExplicitTargetQ && detectAbsenceClaim(a).isAbsenceClaim) {
          continue;
        }
        if (!isExplicitTargetQ && isWebsiteStructureOrTriviaQA(q, a)) {
          continue;
        }

        const match = findBestSupportingPassage(`${a} ${p.source_quote || ''}`, p.source_quote, evidencePassages, p.source_url);
        const groundingStatus = match
          ? (match.passage.sourceType === 'search' ? 'search_cited' : 'site_grounded')
          : 'unverified_draft';
        const verifiedSourceUrl = match
          ? match.passage.url
          : (p.source_url && validEvidenceUrls.has(String(p.source_url).trim()) ? p.source_url : url);

        existingSet.add(qKey);
        addedInWave++;
        cleanGrounded.push({
          ...p,
          question: q,
          answer: a,
          language: p.language || language,
          ai_provider: p.ai_provider || batchModel || 'ai_engine',
          source_url: verifiedSourceUrl || null,
          source_quote: match ? match.passage.text : (p.source_quote || null),
          grounding_status: groundingStatus,
          _overlap_score: match ? match.overlap : 0,
        });
      }
    }

    if (addedInWave === 0) break;
  }

  if (cleanGrounded.length > 0) {
    return {
      pairs: cleanGrounded,
      provider: Array.from(chosenProviders).join(', ') || 'ai_engine',
      passages_used: evidencePassages.length,
      errors: providerErrors.length ? providerErrors : undefined,
    };
  }

  // Fallback ONLY to strictly extractive DOM/search quotes (honoring custom targetQuestions first)
  const extractive = buildExtractiveDrafts({
    url,
    companyName,
    count,
    language,
    evidencePassages,
    targetQuestions: exampleList,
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
