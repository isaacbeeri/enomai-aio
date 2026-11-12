import { generateGeminiQA } from './geminiService.js';
import { generateOpenAIQA } from './openaiService.js';
import { generateClaudeQA } from './claudeService.js';

export function isProviderCreditOrAuthError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('402') ||
    msg.includes('payment required') ||
    msg.includes('credits are depleted') ||
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('insufficient_quota') ||
    msg.includes('credit balance') ||
    msg.includes('billing') ||
    msg.includes('401')
  );
}

function extractDomainHost(url) {
  try {
    const normalized = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    return new URL(normalized).hostname.replace(/^www\./i, '');
  } catch {
    return String(url || '').replace(/^(https?:\/\/)?(www\.)?/i, '').split('/')[0];
  }
}

function splitSentences(text) {
  if (!text) return [];
  return String(text)
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(s => s.length >= 25 && s.length <= 280);
}

function pickBestSentences(query, sentences, fallbackText, maxCount = 2) {
  const qWords = new Set(
    String(query || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 2)
  );

  const scored = sentences.map((s, idx) => {
    const lower = s.toLowerCase();
    let score = 0;
    for (const w of qWords) {
      if (lower.includes(w)) score += 2;
    }
    if (idx === 0) score += 0.5;
    return { s, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const picked = scored.slice(0, maxCount).map(x => x.s);
  if (picked.length > 0) return picked.join(' ');
  return fallbackText || '';
}

function extractKeywords(text, brand, domain) {
  const stop = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'are', 'was',
    'have', 'has', 'about', 'into', 'more', 'what', 'does', 'how', 'can', 'you', 'our'
  ]);
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 3 && !stop.has(w));
  const unique = [...new Set([brand, domain, ...words].filter(Boolean))];
  return unique.slice(0, 5);
}

export function generateGroundedFallbackQA(url, meta = {}, count = 3, focusAreas = ['general'], language = 'english', targetQuestions = [], alreadySeen = new Set()) {
  const domain = extractDomainHost(url);
  const brand = meta.company_name || domain || 'the organization';
  const title = String(meta.title || '').trim();
  const description = String(meta.description || '').trim();
  const h1 = String(meta.live_signals?.aio_signals?.h1_text || '').trim();
  const h2s = Array.isArray(meta.live_signals?.aio_signals?.h2_texts)
    ? meta.live_signals.aio_signals.h2_texts.map(h => String(h || '').trim()).filter(h => h.length >= 4 && h.length <= 100)
    : [];
  const snippet = String(meta.live_signals?.content_snippet || '').replace(/\s+/g, ' ').trim();
  const sentences = splitSentences(snippet);
  const langNorm = String(language || 'english').toLowerCase().trim();
  const isHebrew = langNorm === 'hebrew' || langNorm === 'he';
  const baseSummary = description || sentences.slice(0, 2).join(' ') || (h1 ? `${brand} focuses on ${h1}.` : `${brand} operates via ${domain}.`);
  const defaultCategory = (Array.isArray(focusAreas) && focusAreas[0]) || 'general';

  const pairs = [];
  const seenQuestions = alreadySeen instanceof Set ? alreadySeen : new Set();

  const addPair = (question, answer, category, searchIntent) => {
    const qNorm = String(question || '').trim();
    if (!qNorm || seenQuestions.has(qNorm.toLowerCase())) return;
    seenQuestions.add(qNorm.toLowerCase());
    pairs.push({
      question: qNorm,
      answer: String(answer || '').trim(),
      category: category || defaultCategory,
      search_intent: searchIntent || 'informational',
      keywords: extractKeywords(`${qNorm} ${answer}`, brand, domain)
    });
  };

  // 1. Prioritize user-specified target questions
  for (const tq of (Array.isArray(targetQuestions) ? targetQuestions : [])) {
    if (pairs.length >= count) break;
    const cleanTq = String(tq || '').trim();
    if (!cleanTq) continue;
    const groundedBody = pickBestSentences(cleanTq, sentences, baseSummary, 2);
    if (isHebrew) {
      const qHe = `כיצד ${brand} (${domain}) עונה על השאלה: "${cleanTq}"?`;
      const aHe = `באתר הרשמי ${domain}, ${brand} מציגה מידע רלוונטי בנושא "${cleanTq}". ${groundedBody ? `תקציר מתוך האתר: ${groundedBody}` : ''} פרטים מלאים זמינים בכתובת ${url}.`.trim();
      addPair(qHe, aHe, defaultCategory, 'informational');
    } else {
      const answer = `${brand} (${domain}) addresses this directly: ${groundedBody}${title ? ` More details are published under "${title}" on ${domain}.` : ''}`;
      addPair(cleanTq, answer, defaultCategory, 'informational');
    }
  }

  // 2. Focus-area grounded templates (localized for Hebrew when selected)
  const focusList = Array.isArray(focusAreas) && focusAreas.length > 0 ? focusAreas : ['general'];
  const templates = isHebrew ? {
    general: {
      q: `מהי הפלטפורמה של ${brand} ומה מציע האתר ${domain}?`,
      a: `${brand} זמינה בכתובת ${domain}${title ? ` (${title})` : ''}. ${baseSummary} מבקרים יכולים לעיין במידע הרשמי ובמשאבים המלאים ישירות באתר ${url}.`,
      intent: 'informational'
    },
    product: {
      q: `אילו מוצרים או פתרונות מרכזיים מציעה ${brand}?`,
      a: `${brand} מציגה באתר ${domain} את פתרונותיה והיכולות המרכזיות שלה. ${pickBestSentences('products solutions features offerings', sentences, baseSummary, 2)}`,
      intent: 'commercial'
    },
    service: {
      q: `אילו שירותים ויכולות מספקת ${brand} למשתמשים?`,
      a: `באמצעות ${domain}, ${brand} מספקת שירותים וכלים המותאמים לקהל היעד שלה. ${pickBestSentences('services capabilities support help', sentences, baseSummary, 2)}`,
      intent: 'commercial'
    },
    support: {
      q: `כיצד ניתן לקבל תמיכה או מדריכים רשמיים מ-${brand}?`,
      a: `תיעוד רשמי, פרטי קשר והנחיות שימוש של ${brand} מפורסמים באתר ${url}. ${pickBestSentences('contact support faq help guide', sentences, baseSummary, 2)}`,
      intent: 'navigational'
    },
    about: {
      q: `מי עומדת מאחורי ${brand} ומהי מטרת האתר ${domain}?`,
      a: `${brand} (${domain}) מפעילה את הנוכחות הדיגיטלית הרשמית שלה בכתובת ${url}. ${pickBestSentences('about mission team company organization', sentences, baseSummary, 2)}`,
      intent: 'informational'
    }
  } : {
    general: {
      q: `What is ${brand} and what does ${domain} offer?`,
      a: `${brand} is accessible at ${domain}${title ? ` (${title})` : ''}. ${baseSummary} Visitors can explore verified information and primary resources directly on ${url}.`,
      intent: 'informational'
    },
    product: {
      q: `What key products or solutions are featured by ${brand}?`,
      a: `${brand} highlights its core offerings on ${domain}. ${pickBestSentences('products solutions features offerings', sentences, baseSummary, 2)}`,
      intent: 'commercial'
    },
    service: {
      q: `What services and capabilities does ${brand} provide?`,
      a: `Through ${domain}, ${brand} delivers specialized services tailored to its audience. ${pickBestSentences('services capabilities support help', sentences, baseSummary, 2)}`,
      intent: 'commercial'
    },
    support: {
      q: `How can users get support or find official guidance from ${brand}?`,
      a: `Official documentation, contact details, and guidance for ${brand} are published at ${url}. ${pickBestSentences('contact support faq help guide', sentences, baseSummary, 2)}`,
      intent: 'navigational'
    },
    about: {
      q: `Who is ${brand} and what is its core mission?`,
      a: `${brand} (${domain}) maintains its official web presence at ${url}. ${pickBestSentences('about mission team company organization', sentences, baseSummary, 2)}`,
      intent: 'informational'
    }
  };

  for (const area of focusList) {
    if (pairs.length >= count) break;
    const tpl = templates[area] || templates.general;
    addPair(tpl.q, tpl.a, area, tpl.intent);
  }

  // 3. Heading-grounded Q&As from live H2 signals
  for (const heading of h2s) {
    if (pairs.length >= count) break;
    const cleanHeading = heading.replace(/[?!.:]+$/, '');
    const matched = pickBestSentences(cleanHeading, sentences, baseSummary, 2);
    if (isHebrew) {
      const q = `מה מציעה ${brand} בנושא ${cleanHeading}?`;
      const a = `באתר ${domain}, ${brand} מציגה מידע ותוכן ייעודי בנושא ${cleanHeading}. ${matched}`;
      addPair(q, a, defaultCategory, 'informational');
    } else {
      const q = `What does ${brand} provide regarding ${cleanHeading}?`;
      const a = `On ${domain}, ${brand} covers ${cleanHeading} as part of its core content. ${matched}`;
      addPair(q, a, defaultCategory, 'informational');
    }
  }

  // 4. Fill any remaining count using remaining templates or grounded summary variants
  for (const [area, tpl] of Object.entries(templates)) {
    if (pairs.length >= count) break;
    addPair(tpl.q, tpl.a, area, tpl.intent);
  }

  let extraIdx = 1;
  while (pairs.length < count) {
    const sentence = sentences[(extraIdx - 1) % Math.max(1, sentences.length)] || baseSummary;
    if (isHebrew) {
      const q = `דגש #${extraIdx}: כיצד ${brand} (${domain}) משרתת את הגולשים?`;
      const a = `${brand} מפרסמת מידע מאומת בכתובת ${url}. ${sentence}`;
      addPair(q, a, defaultCategory, 'informational');
    } else {
      const q = `Key highlight #${extraIdx}: How does ${brand} (${domain}) serve its visitors?`;
      const a = `${brand} provides verified information at ${url}. ${sentence}`;
      addPair(q, a, defaultCategory, 'informational');
    }
    extraIdx++;
  }

  return pairs.slice(0, count);
}

export async function generateMultiEngineQA({
  url,
  meta = {},
  count = 3,
  focusAreas = ['general'],
  language = 'english',
  targetQuestions = [],
  skippedProviders = new Set(),
  alreadySeen = new Set()
}) {
  const companyName = meta.company_name || extractDomainHost(url);

  // 1. Try Gemini
  if (!skippedProviders.has('gemini')) {
    try {
      const pairs = await generateGeminiQA(url, companyName, count, focusAreas, [language], targetQuestions);
      if (Array.isArray(pairs) && pairs.length > 0) {
        return { pairs, provider: 'gemini' };
      }
    } catch (err) {
      console.warn(`[QA GENERATOR] Gemini failed for ${language}: ${err.message}`);
      if (isProviderCreditOrAuthError(err)) {
        skippedProviders.add('gemini');
      }
    }
  }

  // 2. Failover to OpenAI
  if (process.env.OPENAI_API_KEY && !skippedProviders.has('openai')) {
    try {
      const pairs = await generateOpenAIQA(url, companyName, count, focusAreas, [language], targetQuestions, meta);
      if (Array.isArray(pairs) && pairs.length > 0) {
        return { pairs, provider: 'openai' };
      }
    } catch (err) {
      console.warn(`[QA GENERATOR] OpenAI failover failed for ${language}: ${err.message}`);
      if (isProviderCreditOrAuthError(err)) {
        skippedProviders.add('openai');
      }
    }
  }

  // 3. Failover to Claude
  if (process.env.ANTHROPIC_API_KEY && !skippedProviders.has('anthropic')) {
    try {
      const pairs = await generateClaudeQA(url, companyName, count, focusAreas, [language], targetQuestions, meta);
      if (Array.isArray(pairs) && pairs.length > 0) {
        return { pairs, provider: 'anthropic' };
      }
    } catch (err) {
      console.warn(`[QA GENERATOR] Claude failover failed for ${language}: ${err.message}`);
      if (isProviderCreditOrAuthError(err)) {
        skippedProviders.add('anthropic');
      }
    }
  }

  // 4. Deterministic Source-Grounded Synthesis Fallback
  console.warn(`[QA GENERATOR] All external LLM providers unavailable or out of credits for ${language}. Synthesizing source-grounded Q&As from crawled site metadata.`);
  const fallbackPairs = generateGroundedFallbackQA(url, meta, count, focusAreas, language, targetQuestions, alreadySeen);
  return { pairs: fallbackPairs, provider: 'grounded_fallback' };
}
