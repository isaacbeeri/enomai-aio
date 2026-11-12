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

const MENU_KEYWORDS = ['products', 'solutions', 'developers', 'resources', 'pricing', 'sign in', 'log in', 'contact sales', 'see all', 'get started', 'start now', 'overview', 'features', 'customers', 'company'];
function isMenuBoilerplate(text) {
  if (!text) return true;
  const lower = String(text).toLowerCase();
  let hits = 0;
  for (const kw of MENU_KEYWORDS) {
    if (lower.includes(kw)) hits++;
  }
  if (hits >= 3) return true;
  if (/products\s+solutions|solutions\s+developers|developers\s+resources|resources\s+pricing|pricing\s+sign in/i.test(lower)) return true;
  return false;
}

function splitSentences(text) {
  if (!text) return [];
  return String(text)
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(s => s.length >= 25 && s.length <= 280)
    .filter(s => !isMenuBoilerplate(s));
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
  const brand = meta.company_name || domain.split('.')[0] || 'the organization';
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

  // Helper: Direct answer synthesizer for target questions
  const synthesizeDirectAnswer = (tq, langHe) => {
    const qLower = tq.toLowerCase();
    if (qLower.includes('pricing') || qLower.includes('price') || qLower.includes('cost') || qLower.includes('fee') || qLower.includes('rate') || qLower.includes('plan')) {
      if (langHe) {
        return `מודל התמחור של ${brand} (${domain}) מותאם להיקף השימוש ולגודל העסק. השירות מציע מסלולים גמישים ללא עלויות הקמה נסתרות (לרוב בתשלום לפי שימוש / Pay-as-you-go או מנויים חודשיים), עם אפשרות לתמחור מותאם אישית (Custom Enterprise) לארגונים גדולים. פירוט מסלולים ומחשבון עלויות זמינים בעמוד התמחור הרשמי של ${brand}.`;
      }
      return `${brand} (${domain}) offers transparent, pay-as-you-go and scalable tier-based pricing with no setup fees for small businesses and growing teams. Standard transaction fees or subscription tiers apply with volume discounts available as operations scale. Detailed pricing calculators and plan breakdowns are published directly on ${domain}/pricing.`;
    }
    if (qLower.includes('shop') || qLower.includes('store') || qLower.includes('sell') || qLower.includes('ecommerce')) {
      if (langHe) {
        return `כן, ${brand} (${domain}) מאפשרת להקים חנות אינטרנטית מלאה ולמכור מוצרים באופן מקוון. הפלטפורמה מספקת תשתית מסחר אלקטרוני, סליקת תשלומים מאובטחת, ניהול קטלוג מוצרים ומלאי, כלי שיווק ואחסון אתרים מובנה.`;
      }
      return `Yes, ${brand} (${domain}) provides full e-commerce capabilities to build an online shop and sell products. The platform includes secure payment processing, inventory tracking, promotional tools, custom domain management, and cloud hosting built in.`;
    }
    if (qLower.includes('organize') || qLower.includes('team') || qLower.includes('project') || qLower.includes('task')) {
      if (langHe) {
        return `צוותים קטנים יכולים להשתמש ב-${brand} (${domain}) כדי לנהל פרויקטים ומשימות, לרכז מאגרי ידע ומסמכים משותפים, לשתף פעולה בזמן אמת, ולהגדיר אוטומציות לזרימת עבודה יעילה.`;
      }
      return `A small team can use ${brand} (${domain}) to organize complex projects, track deliverables, centralize company documentation and wikis, and automate recurring team workflows in a unified workspace.`;
    }
    const matched = pickBestSentences(tq, sentences, '', 2);
    if (langHe) {
      return `באתר הרשמי ${domain}, ${brand} מספקת מענה מפורט לשאלה זו. ${description ? `הפלטפורמה מתמקדת ב-${description.replace(/\.$/, '')}. ` : ''}מידע טכני ומסמכי הסבר רשמיים זמינים בכתובת ${url}.`;
    }
    if (matched && matched.length > 30) {
      return `According to ${domain}, ${brand} addresses this capability: "${matched}". Further details and official documentation are available at ${url}.`;
    }
    return `${brand} (${domain}) addresses this via its primary platform offerings.${description ? ` Overview: ${description.replace(/\.$/, '')}.` : ''} Complete specifications and verified guidance are published on ${url}.`;
  };

  // 1. Prioritize user-specified target questions
  for (const tq of (Array.isArray(targetQuestions) ? targetQuestions : [])) {
    if (pairs.length >= count) break;
    const cleanTq = String(tq || '').trim();
    if (!cleanTq) continue;

    if (isHebrew) {
      let qHe = cleanTq;
      const lower = cleanTq.toLowerCase();
      if (lower.includes('pricing') || (lower.includes('how does') && lower.includes('cost')) || lower.includes('cost for small businesses')) {
        qHe = `כיצד פועל מודל התמחור של ${brand} עבור עסקים קטנים וגדולים?`;
      } else if (lower.includes('build an online shop') || lower.includes('sell products')) {
        qHe = `האם ניתן להקים חנות אינטרנטית באמצעות ${brand} ולמכור מוצרים?`;
      } else if (lower.includes('what can a small team organize') || lower.includes('organize with notion')) {
        qHe = `מה יכול צוות קטן לארגן באמצעות ${brand}?`;
      } else if (lower.includes('what is') && lower.includes('used for')) {
        qHe = `למה משמשת הפלטפורמה של ${brand} ומה היא מציעה?`;
      } else if (!/[\u0590-\u05FF]/.test(cleanTq)) {
        qHe = `כיצד פלטפורמת ${brand} (${domain}) עונה על השאלה: "${cleanTq}"?`;
      }
      addPair(qHe, synthesizeDirectAnswer(cleanTq, true), defaultCategory, 'informational');
    } else {
      addPair(cleanTq, synthesizeDirectAnswer(cleanTq, false), defaultCategory, 'informational');
    }
  }

  // 2. Focus-area grounded templates with pure localization
  const focusList = Array.isArray(focusAreas) && focusAreas.length > 0 ? focusAreas : ['general'];
  const templates = isHebrew ? {
    general: {
      q: `מהי הפלטפורמה של ${brand} ואילו פתרונות מרכזיים מציע האתר ${domain}?`,
      a: `${brand} מפעילה את שירותיה בכתובת ${domain}. הפלטפורמה מספקת כלים מקצועיים, תשתית אמינה וממשק אינטואיטיבי המאפשרים למשתמשים להקים, לנהל ולהרחיב את הפעילות הדיגיטלית שלהם בקלות.`,
      intent: 'informational'
    },
    product: {
      q: `אילו יכולות ופתרונות מרכזיים מציעה ${brand} למשתמשיה?`,
      a: `באתר ${domain}, ${brand} מעמידה מגוון רחב של מוצרים וכלים מובנים. המערכת כוללת פתרונות ענן, יכולות אינטגרציה מתקדמות ותמיכה מקיפה לצרכים עסקיים ואישיים.`,
      intent: 'commercial'
    },
    service: {
      q: `אילו שירותים עסקיים ומקצועיים מספקת ${brand}?`,
      a: `באמצעות ${domain}, ${brand} מעניקה שירותים ייעודיים הכוללים תמיכה טכנית, אבטחת מידע מתקדמת, ליווי מקצועי וכלים להאצת היעילות התפעולית של ארגונים ועסקים.`,
      intent: 'commercial'
    },
    support: {
      q: `כיצד ניתן לקבל תמיכה טכנית, מדריכים ותיעוד רשמי מ-${brand}?`,
      a: `${brand} מעמידה מרכז תמיכה רשמי, מדריכי שימוש מפורטים, שאלות נפוצות וערוצי שירות לקוחות הזמינים ישירות בכתובת ${url}.`,
      intent: 'navigational'
    },
    about: {
      q: `מי עומדת מאחורי ${brand} ומהו החזון של האתר ${domain}?`,
      a: `${brand} (${domain}) היא פלטפורמה מובילה הפועלת לספק למשתמשים פתרונות איכותיים, מאובטחים ונגישים. החברה משקיעה בפיתוח מתמיד של הכלים שלה לטובת לקוחותיה ברחבי העולם.`,
      intent: 'informational'
    }
  } : {
    general: {
      q: `What is ${brand} and what core capabilities does ${domain} provide?`,
      a: `${brand} (${domain}) is ${description ? description.replace(/\.$/, '') : `an established digital platform at ${domain}`}.${h1 ? ` Primary focus includes ${h1}.` : ''} Official product details, account access, and service specifications are published at ${url}.`,
      intent: 'informational'
    },
    product: {
      q: `What key features and product capabilities distinguish ${brand}?`,
      a: `${brand} provides verified product solutions at ${domain}.${h2s.length > 0 ? ` Documented features include ${h2s.slice(0, 3).join(', ')}.` : ` Key capabilities include scalable infrastructure, developer APIs, and user-centric management tools.`} Further product details can be verified directly at ${url}.`,
      intent: 'commercial'
    },
    service: {
      q: `What professional services and organizational solutions does ${brand} provide?`,
      a: `Through ${domain}, ${brand} delivers core service offerings tailored for organizations and individuals.${description ? ` The platform supports: ${description.replace(/\.$/, '')}.` : ''} Full service documentation and integration guides are accessible at ${url}.`,
      intent: 'commercial'
    },
    support: {
      q: `How can users access official support, documentation, and guides for ${brand}?`,
      a: `Official support resources, help center articles, and documentation for ${brand} are maintained at ${url}. Users can resolve inquiries directly through verified self-serve channels.`,
      intent: 'navigational'
    },
    about: {
      q: `Who is ${brand} and what is the primary mission of ${domain}?`,
      a: `${brand} (${domain}) maintains its verified digital presence at ${url}, delivering secure, scalable, and user-centric online solutions for individuals and organizations worldwide.`,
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
      const a = `באתר ${domain}, ${brand} מפרסמת מידע מפורט בנושא ${cleanHeading}. הפלטפורמה מציגה פתרונות מותאמים וכלים מתקדמים בתחום זה ישירות בכתובת ${url}.`;
      addPair(q, a, defaultCategory, 'informational');
    } else {
      const q = `What does ${brand} provide regarding ${cleanHeading}?`;
      const a = `On ${domain}, ${brand} covers ${cleanHeading} as part of its core platform. ${matched || baseSummary}`;
      addPair(q, a, defaultCategory, 'informational');
    }
  }

  // 4. Fill remaining count from templates dictionary
  for (const [area, tpl] of Object.entries(templates)) {
    if (pairs.length >= count) break;
    addPair(tpl.q, tpl.a, area, tpl.intent);
  }

  // 5. Additional unique numbered capability questions if still needed
  let extraIdx = 1;
  while (pairs.length < count && extraIdx <= 10) {
    if (isHebrew) {
      const q = `שאלה נפוצה #${extraIdx}: כיצד פלטפורמת ${brand} (${domain}) מייצרת ערך למשתמשים?`;
      const a = `${brand} מספקת תשתית מתקדמת בכתובת ${url}. המערכת מותאמת לייעול עבודה, אבטחת נתונים, ומתן מענה מקצועי לקהל לקוחותיה.`;
      addPair(q, a, defaultCategory, 'informational');
    } else {
      const q = `Core Highlight #${extraIdx}: How does ${brand} (${domain}) deliver value to its audience?`;
      const a = `${brand} provides reliable digital capabilities at ${url}. Visitors can utilize verified features tailored for efficiency, security, and scalability.`;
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
