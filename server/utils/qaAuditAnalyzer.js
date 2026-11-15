/**
 * Shared Q&A Audit Analyzer & Quality Gates
 * Used by both backend generation/validation and frontend/PDF reporting.
 */

export const SUPPORTED_LANGUAGES = [
  'english',
  'french',
  'german',
  'dutch',
  'japanese',
  'mandarin',
  'hebrew',
  'arabic',
  'spanish',
];

const KANA_RE = /[\u3040-\u309F\u30A0-\u30FF]/;
const CJK_RE = /[\u4E00-\u9FFF]/;
const HEBREW_RE = /[\u0590-\u05FF]/;
const ARABIC_RE = /[\u0600-\u06FF]/;
const LATIN_RE = /[A-Za-z\u00C0-\u024F]/;

function countMatches(text, reGlobal) {
  const m = String(text || '').match(reGlobal);
  return m ? m.length : 0;
}

export function detectLanguageMatch(text, targetLanguage) {
  const s = String(text || '').trim();
  const lang = String(targetLanguage || 'english').toLowerCase().trim();
  if (!s) {
    return { ok: false, detectedScript: 'empty', reason: 'Empty text' };
  }

  const hebCount = countMatches(s, /[\u0590-\u05FF]/g);
  const arbCount = countMatches(s, /[\u0600-\u06FF]/g);
  const kanaCount = countMatches(s, /[\u3040-\u309F\u30A0-\u30FF]/g);
  const cjkCount = countMatches(s, /[\u4E00-\u9FFF]/g);
  const latCount = countMatches(s, /[A-Za-z\u00C0-\u024F]/g);
  const totalLetters = hebCount + arbCount + kanaCount + cjkCount + latCount;

  if (totalLetters === 0) {
    return { ok: false, detectedScript: 'non_alphabetic', reason: 'No linguistic characters found' };
  }

  if (lang === 'japanese') {
    if (kanaCount >= 2) {
      return { ok: true, detectedScript: 'japanese_kana', reason: null };
    }
    if (cjkCount > 0 && kanaCount === 0) {
      return { ok: false, detectedScript: 'cjk_no_kana', reason: 'Japanese prose must contain Hiragana/Katakana, not CJK kanji alone' };
    }
    return { ok: false, detectedScript: hebCount > latCount ? 'hebrew' : 'latin', reason: 'Expected Japanese (with kana), got non-Japanese text' };
  }

  if (lang === 'mandarin' || lang === 'chinese') {
    if (kanaCount > 0) {
      return { ok: false, detectedScript: 'japanese_kana', reason: 'Contains Japanese kana instead of Mandarin' };
    }
    if (cjkCount >= 2 && (cjkCount / totalLetters) >= 0.35) {
      return { ok: true, detectedScript: 'cjk_hanzi', reason: null };
    }
    return { ok: false, detectedScript: 'non_cjk', reason: 'Expected Mandarin Chinese characters' };
  }

  if (lang === 'hebrew') {
    if (hebCount >= 2 && (hebCount / totalLetters) >= 0.3) {
      return { ok: true, detectedScript: 'hebrew', reason: null };
    }
    return { ok: false, detectedScript: latCount > 0 ? 'latin' : 'other', reason: 'Expected Hebrew script' };
  }

  if (lang === 'arabic') {
    if (arbCount >= 2 && (arbCount / totalLetters) >= 0.3) {
      return { ok: true, detectedScript: 'arabic', reason: null };
    }
    return { ok: false, detectedScript: latCount > 0 ? 'latin' : 'other', reason: 'Expected Arabic script' };
  }

  if (['english', 'french', 'german', 'dutch', 'spanish'].includes(lang)) {
    if (latCount >= 2 && (latCount / totalLetters) >= 0.65 && hebCount === 0 && arbCount === 0 && kanaCount === 0 && cjkCount === 0) {
      return { ok: true, detectedScript: 'latin', reason: null };
    }
    return {
      ok: false,
      detectedScript: hebCount > 0 ? 'hebrew' : (arbCount > 0 ? 'arabic' : (cjkCount > 0 || kanaCount > 0 ? 'cjk' : 'mixed')),
      reason: `Expected ${lang} (Latin script), got non-Latin or mixed script`,
    };
  }

  return { ok: LATIN_RE.test(s) || HEBREW_RE.test(s) || ARABIC_RE.test(s) || KANA_RE.test(s) || CJK_RE.test(s), detectedScript: 'unknown', reason: null };
}

const ABSENCE_PATTERNS = [
  /אין מידע זמין/i,
  /לא נמצא מידע/i,
  /אין אזכור/i,
  /לא צוין באתר/i,
  /no (?:available )?information (?:is )?(?:available|found|provided|indicates)/i,
  /not mentioned on (?:the )?(?:website|site)/i,
  /could not find information/i,
];

export function detectAbsenceClaim(answer) {
  const s = String(answer || '').trim();
  for (const re of ABSENCE_PATTERNS) {
    const m = s.match(re);
    if (m) {
      return { isAbsenceClaim: true, phrase: m[0] };
    }
  }
  return { isAbsenceClaim: false, phrase: null };
}

export function evaluateAnswerRelevance(question, answer, aiProvider = '') {
  const q = String(question || '').trim();
  const a = String(answer || '').trim();
  if (!q || !a) {
    return { relevant: false, reason: 'Empty question or answer' };
  }

  const normQ = q.toLowerCase().replace(/[?!.,:"'()[\]{}]/g, '').replace(/\s+/g, ' ').trim();
  const normA = a.toLowerCase().replace(/[?!.,:"'()[\]{}]/g, '').replace(/\s+/g, ' ').trim();

  if (normA.length >= 10 && normQ.includes(normA)) {
    return { relevant: false, reason: 'Answer repeats a heading fragment already inside the question without adding facts' };
  }

  const isExtractive = String(aiProvider || '').includes('extractive');
  const wordCount = normA.split(/\s+/).filter(Boolean).length;
  if (isExtractive && wordCount <= 7 && !/^(yes|no|כן|לא)\b/i.test(normA)) {
    return { relevant: false, reason: 'Extractive fragment is too short/slogan-like to answer the question' };
  }

  if (/(?:apart|outside|abroad|מחוץ ל)/i.test(q) && isExtractive && !/(?:abroad|outside|international|מחוץ|חו"ל|עולם|yes|no|כן|לא)/i.test(a)) {
    return { relevant: false, reason: 'Answer does not address availability outside the home market' };
  }

  return { relevant: true, reason: null };
}

const OWNERSHIP_Q_RE = /(?:מי הבעלים|בבעלות מי|מי הקים|who owns|owners?|parent company|shareholders?|founders?)/i;

function extractCandidateEntities(sourceQuote) {
  const s = String(sourceQuote || '');
  const entities = [];

  const engMatches = s.match(/\b[A-Z][A-Za-z0-9&.-]{2,}(?:\s+[A-Z][A-Za-z0-9&.-]{1,})*\b/g) || [];
  for (const m of engMatches) {
    if (!['The', 'And', 'For', 'With'].includes(m)) entities.push(m);
  }

  const hebQuoteMatches = s.match(/[\u0590-\u05FF]{2,}["״'][\u0590-\u05FF]{1,3}/g) || [];
  entities.push(...hebQuoteMatches);

  const hebNamedOrgMatches = s.match(/(?:חברת|קבוצת|קרן)\s+([\u0590-\u05FF"״']{2,20})/g) || [];
  for (const m of hebNamedOrgMatches) {
    const cleaned = m.replace(/^(?:חברת|קבוצת|קרן)\s+/, '').trim();
    if (cleaned.length >= 2 && !['התשתיות', 'מובילות', 'גדולה', 'פנגו'].includes(cleaned)) {
      entities.push(cleaned);
    }
  }

  const beforeParen = s.match(/([\u0590-\u05FF]{3,})\s*\([A-Za-z]/g) || [];
  for (const bp of beforeParen) {
    entities.push(bp.replace(/\s*\([A-Za-z].*$/, '').trim());
  }

  return [...new Set(entities)];
}

export function checkEntityPreservation(question, answer, sourceQuote) {
  if (!OWNERSHIP_Q_RE.test(String(question || ''))) {
    return { ok: true, missingEntities: [], reason: null };
  }
  const a = String(answer || '');
  const sourceEntities = extractCandidateEntities(sourceQuote);

  const missing = sourceEntities.filter((ent) => !a.toLowerCase().includes(ent.toLowerCase()));
  const hasSpecificNameInAnswer =
    /[A-Z][A-Za-z]{2,}/.test(a) ||
    /[\u0590-\u05FF]{2,}["״'][\u0590-\u05FF]{1,3}/.test(a) ||
    /מילגם/.test(a);

  if (missing.length > 0) {
    return {
      ok: false,
      missingEntities: missing,
      reason: `Ownership answer omits named entities from source (${missing.join(', ')})`,
    };
  }
  if (!hasSpecificNameInAnswer && /(?:שתי קבוצות|two (?:leading )?groups|קבוצה השנייה)/i.test(a)) {
    return {
      ok: false,
      missingEntities: ['Named owner entities'],
      reason: 'Ownership answer uses generic descriptors ("two leading groups") without naming the owners',
    };
  }
  return { ok: true, missingEntities: [], reason: null };
}

/**
 * Cross-lingual material condition preservation:
 * When the answer is in English/Latin while the source quote is in Hebrew,
 * check for the translated equivalent rather than literal Hebrew words.
 */
const MATERIAL_CONDITIONS = [
  {
    srcRe: /עלינו/i,
    sameLangRe: /עלינו/i,
    enEquivRe: /\b(?:on us|covered|covering|at our expense|we cover|waived)\b/i,
    label: '"עלינו" (on us / covered)',
  },
  {
    srcRe: /במידה ו[\u0590-\u05FF]+/i,
    sameLangRe: /במידה ו[\u0590-\u05FF]+/i,
    enEquivRe: /\b(?:if|in case|when|provided that)\b[\s\S]{0,40}\b(?:error|mistake|accident|wrong|incorrect)/i,
    label: 'conditional eligibility ("במידה ו..." / if an error occurs)',
  },
  {
    srcRe: /בתנאי/i,
    sameLangRe: /בתנאי/i,
    enEquivRe: /\b(?:provided that|on condition|subject to|only if)\b/i,
    label: 'conditional term ("בתנאי")',
  },
  {
    srcRe: /בכפוף ל/i,
    sameLangRe: /בכפוף ל/i,
    enEquivRe: /\b(?:subject to|under the terms|pursuant to)\b/i,
    label: 'subject-to clause ("בכפוף ל")',
  },
  {
    srcRe: /למעט/i,
    sameLangRe: /למעט/i,
    enEquivRe: /\b(?:except|excluding|other than)\b/i,
    label: 'exclusion ("למעט")',
  },
  {
    srcRe: /\bon us\b/i,
    sameLangRe: /\bon us\b/i,
    enEquivRe: /\bon us\b/i,
    label: '"on us" condition',
  },
  {
    srcRe: /\bif you\b/i,
    sameLangRe: /\bif you\b/i,
    enEquivRe: /\bif\b/i,
    label: '"if you" eligibility condition',
  },
  {
    srcRe: /\bsubject to\b/i,
    sameLangRe: /\bsubject to\b/i,
    enEquivRe: /\bsubject to\b/i,
    label: '"subject to" condition',
  },
];

export function checkMaterialConditionsPreservation(answer, sourceQuote, answerLang = '') {
  const src = String(sourceQuote || '');
  const ans = String(answer || '');
  if (!src || !ans) return { ok: true, droppedConditions: [], reason: null };

  const ansIsHebrew = HEBREW_RE.test(ans) && String(answerLang || '').toLowerCase() !== 'english';
  const dropped = [];
  for (const cond of MATERIAL_CONDITIONS) {
    if (!cond.srcRe.test(src)) continue;
    const satisfied = ansIsHebrew ? cond.sameLangRe.test(ans) : (cond.sameLangRe.test(ans) || cond.enEquivRe.test(ans));
    if (!satisfied) {
      dropped.push(cond.label);
    }
  }

  if (dropped.length > 0) {
    return {
      ok: false,
      droppedConditions: dropped,
      reason: `Answer omits material offer/policy condition(s) present in source: ${dropped.join(', ')}`,
    };
  }
  return { ok: true, droppedConditions: [], reason: null };
}

/**
 * Tighten publication approval for promotional / cashback / reward claims.
 */
const PROMO_CLAIM_RE = /\b(?:cash\s*back|cashback|rewards?|every refueling|every transaction|earn money|accrue money)\b|מגיע לכם\s*cash|קאש\s*בכל/i;
const PROMO_QUALIFIER_RE = /\b(?:subject to|terms|conditions|restrictions?|restricted|eligible|participating|cap|limit|up to|excluding|valid at)\b|בכפוף|תקנון|תנאים|מוגבל/i;

export function checkPromotionalClaimGate(answer, sourceQuote) {
  const ans = String(answer || '');
  const src = String(sourceQuote || '');
  if (!PROMO_CLAIM_RE.test(ans) && !PROMO_CLAIM_RE.test(src)) {
    return { ok: true, reason: null };
  }
  const srcWords = src.trim().split(/\s+/).filter(Boolean).length;
  const hasRestrictions = PROMO_QUALIFIER_RE.test(ans);
  if (srcWords < 12 || !hasRestrictions) {
    return {
      ok: false,
      reason: 'Promotional/cashback claim relies on a short headline or omits eligibility and reward-use restrictions — verify against official terms before publishing',
    };
  }
  return { ok: true, reason: null };
}

export function normalizeIntentKey(question, index = 0) {
  const q = String(question || '').toLowerCase();
  if (/מחוץ לישראל|outside israel|apart israel|abroad|beyond israel/i.test(q)) return 'intent_international_usage';
  if (/מהי אפליקציית|what is .* app|overview|primary focus|overall mission/i.test(q)) return 'intent_brand_overview';
  if (/שירותים עיקריים|main services|key services|additional vehicle-related/i.test(q)) return 'intent_core_services';
  if (/משלמים.*תחבורה ציבורית|pay.*public transport|israel railways/i.test(q)) return 'intent_transit_payment';
  if (/הנחות.*תחבורה ציבורית|discount.*public transport|optimize public transportation costs|monthly or daily passes/i.test(q)) return 'intent_transit_discounts';
  if (/בזמן אמת.*תחבורה|real.?time.*transit/i.test(q)) return 'intent_transit_realtime';
  if (/למשפחות|family|families/i.test(q)) return 'intent_family_plan';
  if (/חשמלי|electric|ev charging/i.test(q)) return 'intent_ev_charging';
  if (/בעלים|owns|owner/i.test(q)) return 'intent_company_ownership';
  if (/refuel|fuel|gas station|sonol|תדלוק|סונול/i.test(q) && !/reward|cash|smart/i.test(q)) return 'intent_refueling_process';
  if (/refuel.*reward|smart.*refuel|cash.*refuel|תדלוק.*cash/i.test(q)) return 'intent_refueling_rewards';
  if (/הפתרונות לתחבורה הציבורית/i.test(q)) return 'intent_transit_solutions_fragment';

  const slug = q
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .trim()
    .split(/\s+/)
    .slice(0, 5)
    .join('_');
  return slug ? `intent_${slug}` : `intent_${index + 1}`;
}

export function classifyJourneyStage(question, category = '') {
  const q = `${question || ''} ${category || ''}`.toLowerCase();
  if (/מי הבעלים|who owns|what is|מהי|מהם השירותים|overview|mission|general|כללי|about/i.test(q)) return 'Discover & Trust';
  if (/הנחות|יתרונות|מחיר|עלות|discount|price|cost|benefit|reward|cash|family|למשפחות/i.test(q)) return 'Evaluate & Compare';
  if (/איך|היכן|where|how to|how does|how can|מטעינים|משלמים|refuel|railways|בזמן אמת|service|שירות/i.test(q)) return 'Use & Transact';
  if (/דוח|ביטול|תמיכה|תקלה|fine|refund|cancel|support/i.test(q)) return 'Support & Policy';
  return 'Discover & Trust';
}

const NO_INFO_PROBE_RE = /\b(?:do not contain information|do not indicate|no information (?:about|available)|not mentioned in the (?:provided )?search results)\b/i;
const WRONG_COMPANY_RE = /\b(?:studio-pango\.com|pango\.ai|pango\.co\b|family sharing.*children aged 3\+|interactive stories.*children)\b/i;

export function parseEngineObservation(qa) {
  let raw = qa?.referral_check ?? qa?.engine_check_result ?? null;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      raw = null;
    }
  }
  if (!raw || typeof raw !== 'object') {
    return {
      status: 'not_run',
      probeMode: 'not_run',
      isSimulated: false,
      isEvaluated: false,
      correctCompany: false,
      usefulAnswer: false,
      domainCited: false,
      brandNamed: false,
      alertType: 'none',
      referredEntities: [],
      citedUrls: [],
      responseExcerpt: '',
      alertMessage: '',
      engine: '',
      promptUsed: '',
      probedAt: null,
    };
  }

  const isEvaluated = typeof raw.is_referring_target === 'boolean' || typeof raw.domain_cited === 'boolean';
  if (!isEvaluated) {
    return {
      status: 'not_run',
      probeMode: raw.probe_mode || 'not_run',
      isSimulated: Boolean(raw.is_simulated),
      isEvaluated: false,
      correctCompany: false,
      usefulAnswer: false,
      domainCited: false,
      brandNamed: false,
      alertType: 'none',
      referredEntities: Array.isArray(raw.referred_entities) ? raw.referred_entities : [],
      citedUrls: Array.isArray(raw.cited_urls) ? raw.cited_urls : [],
      responseExcerpt: raw.simulated_response || raw.response_excerpt || '',
      alertMessage: raw.alert_message || '',
      engine: raw.engine || '',
      promptUsed: raw.prompt_used || '',
      probedAt: raw.probed_at || null,
    };
  }

  const isSimulated = raw.is_simulated !== undefined
    ? Boolean(raw.is_simulated)
    : (raw.probe_mode !== 'live_search_grounded' && raw.probe_mode !== 'google_search_grounded');

  const responseExcerpt = raw.response_excerpt || raw.simulated_response || '';
  const citedUrls = Array.isArray(raw.cited_urls) ? raw.cited_urls : [];
  const referredEntities = Array.isArray(raw.referred_entities) ? raw.referred_entities : [];

  const domainCited = typeof raw.domain_cited === 'boolean' ? raw.domain_cited : false;
  const usefulAnswer = typeof raw.useful_answer === 'boolean'
    ? raw.useful_answer
    : !NO_INFO_PROBE_RE.test(responseExcerpt);

  const wrongCompanyDetected = WRONG_COMPANY_RE.test(`${responseExcerpt} ${referredEntities.join(' ')}`);
  const correctCompany = typeof raw.correct_company === 'boolean'
    ? (raw.correct_company && !wrongCompanyDetected)
    : !wrongCompanyDetected;

  const brandNamed = Boolean(
    correctCompany &&
    usefulAnswer &&
    (typeof raw.brand_named === 'boolean' ? raw.brand_named : Boolean(raw.is_referring_target))
  );

  let alertType = raw.alert_type || 'none';
  if (!['none', 'wrong_company', 'competitor_alert', 'information_gap'].includes(alertType)) {
    alertType = 'none';
  }
  if (alertType === 'none') {
    if (!correctCompany) alertType = 'wrong_company';
    else if (!usefulAnswer && !domainCited) alertType = 'information_gap';
    else if (!domainCited && !brandNamed && referredEntities.length > 0) alertType = 'competitor_alert';
  }

  let status = 'not_cited';
  if (isSimulated) {
    status = brandNamed ? 'simulated_cited' : 'simulated_not_cited';
  } else if (!correctCompany) {
    status = 'wrong_company';
  } else if (domainCited) {
    status = 'domain_cited';
  } else if (brandNamed) {
    status = 'brand_named_only';
  } else if (!usefulAnswer) {
    status = 'information_gap';
  } else {
    status = 'not_cited';
  }

  return {
    status,
    probeMode: raw.probe_mode || (isSimulated ? 'simulated' : 'live_search_grounded'),
    isSimulated,
    isEvaluated: true,
    correctCompany,
    usefulAnswer,
    domainCited,
    brandNamed,
    alertType,
    referredEntities,
    citedUrls,
    responseExcerpt,
    alertMessage: raw.alert_message || '',
    engine: raw.engine || (isSimulated ? 'Simulated LLM' : 'Google Search (Serper) + Gemini'),
    promptUsed: raw.prompt_used || qa?.question || '',
    probedAt: raw.probed_at || null,
  };
}


const CRIME_TRAGEDY_RE = /\b(?:killed|died|death|murder|rape|raped|arrested|police pursuit|crash|tragic|fatal|verdict|guilty|sentenced|assault|shooting|stabbing|tragischen vorfall|ums leben kamen|festgenommen|polizeiverfolgungsunfall|incident tragique|course-poursuite|décédés|arrêtées|overleden|dood van|neergestoken|aangehouden)\b|נהרג|נעצר|נרצח/i;
const PERSONAL_HEALTH_RE = /\b(?:cervical cancer|cancer diagnosis|cancer treatment|baarmoederhalskanker|hysterectomy|chemotherapy|tumor|diagnosed with)\b/i;
const LIVE_MATCH_RE = /\b(?:free-kick|freistoß|half-time|full-time|leads against|führte|scored against)\b/i;
const TEMPORAL_RE = /\b(?:recently|lately|latest|recent|currently|right now|today|this week|this month|kürzlich|neuesten|aktuell|récemment|dernières|actuellement|onlangs|recentelijk|laatste|לאחרונה|כיום|העדכני ביותר)\b/i;
const CONCRETE_DATE_RE = /\b20\d{2}\b|\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}\b/i;

export function checkEvidenceSufficiency(answer, sourceQuote) {
  const src = String(sourceQuote || '').trim();
  const ans = String(answer || '').trim();
  if (!src || !ans) return { ok: true, reason: null };
  const srcWords = src.split(/\s+/).filter(Boolean).length;
  const ansWords = ans.split(/\s+/).filter(Boolean).length;
  const isCjkNoSpace = /[\u3040-\u30FF\u4E00-\u9FFF]/.test(src) && srcWords <= 2;
  const isThin = isCjkNoSpace ? (src.length < 24 && ans.length > src.length * 2.5) : (srcWords < 8 && ansWords >= 18 && ansWords > srcWords * 2.5);
  if (isThin) {
    return {
      ok: false,
      reason: 'Evidence quote is a brief headline/teaser and does not substantiate all claims in the answer — anchor to a fuller passage',
    };
  }
  return { ok: true, reason: null };
}

export function checkEditorialSuitability(question, answer, sourceQuote) {
  const combined = `${question || ''} ${answer || ''} ${sourceQuote || ''}`;
  if (CRIME_TRAGEDY_RE.test(combined) || PERSONAL_HEALTH_RE.test(combined) || LIVE_MATCH_RE.test(combined)) {
    return {
      ok: false,
      reason: 'Ephemeral news, crime/tragedy, personal health, or live-event item — unsuitable for evergreen FAQPage schema without editorial approval',
    };
  }
  return { ok: true, reason: null };
}

export function checkTemporalCurrency(question, answer) {
  const q = String(question || '');
  const a = String(answer || '');
  if (TEMPORAL_RE.test(`${q} ${a}`) && !CONCRETE_DATE_RE.test(a)) {
    return {
      ok: false,
      reason: 'Contains undated time-sensitive phrasing (e.g. "recent/latest/currently") — add a concrete date or verify currency before publishing',
    };
  }
  return { ok: true, reason: null };
}

export function classifyQaItem(qa, index = 0) {
  const provider = String(qa?.ai_provider || '');
  const groundingStatus = qa?.grounding_status || (qa?.source_quote ? 'site_grounded' : 'draft');
  const isExtractive = groundingStatus === 'extractive_draft' || groundingStatus === 'fallback_template' || provider.includes('extractive');

  const sourceSupport =
    (qa?.validated === 1 || qa?.validated === true) && !isExtractive && Boolean(qa?.source_quote)
      ? 'grounded'
      : (qa?.source_quote ? 'draft' : 'none');

  const qLang = detectLanguageMatch(qa?.question, qa?.language);
  const aLang = detectLanguageMatch(qa?.answer, qa?.language);
  const languageOk = qLang.ok && aLang.ok;

  const relevance = evaluateAnswerRelevance(qa?.question, qa?.answer, provider);
  const absence = detectAbsenceClaim(qa?.answer);
  const entityCheck = checkEntityPreservation(qa?.question, qa?.answer, qa?.source_quote);
  const conditionCheck = checkMaterialConditionsPreservation(qa?.answer, qa?.source_quote, qa?.language);
  const promoCheck = checkPromotionalClaimGate(qa?.answer, qa?.source_quote);
  const evidenceCheck = checkEvidenceSufficiency(qa?.answer, qa?.source_quote);
  const editorialCheck = checkEditorialSuitability(qa?.question, qa?.answer, qa?.source_quote);
  const temporalCheck = checkTemporalCurrency(qa?.question, qa?.answer);
  const quoteIsQuestion = /\?\s*["”']?$/.test(String(qa?.source_quote || '').trim());
  const engineObs = parseEngineObservation(qa);

  const issues = [];
  if (!languageOk) {
    issues.push({
      code: 'LANGUAGE_MISMATCH',
      severity: 'reject',
      owner: 'Enomai Pipeline',
      message: `Declared "${qa?.language || 'unknown'}" but content failed script check (${!qLang.ok ? `Q: ${qLang.reason}` : `A: ${aLang.reason}`})`,
    });
  }
  if (sourceSupport !== 'grounded') {
    issues.push({
      code: 'UNGROUNDED_DRAFT',
      severity: 'reject',
      owner: 'Content',
      message: 'Unverified or extractive fallback draft — not anchored as a validated answer',
    });
  }
  if (!relevance.relevant) {
    issues.push({
      code: 'IRRELEVANT_ANSWER',
      severity: 'reject',
      owner: 'Content',
      message: relevance.reason,
    });
  }
  if (absence.isAbsenceClaim) {
    issues.push({
      code: 'ABSENCE_CLAIM',
      severity: 'edit',
      owner: 'Content',
      message: `Contains crawl-absence claim ("${absence.phrase}") — route to Content Gaps instead of public FAQ`,
    });
  }
  if (!entityCheck.ok) {
    issues.push({
      code: 'MISSING_ENTITY',
      severity: 'edit',
      owner: 'Brand / Content',
      message: entityCheck.reason,
    });
  }
  if (!conditionCheck.ok) {
    issues.push({
      code: 'DROPPED_CONDITIONS',
      severity: 'edit',
      owner: 'Brand & Legal',
      message: conditionCheck.reason,
    });
  }
  if (!promoCheck.ok) {
    issues.push({
      code: 'PROMO_TERMS_UNVERIFIED',
      severity: 'edit',
      owner: 'Brand & Legal',
      message: promoCheck.reason,
    });
  }
  if (quoteIsQuestion) {
    issues.push({
      code: 'QUOTE_IS_QUESTION',
      severity: 'edit',
      owner: 'Content',
      message: 'Evidence quote is a heading question rather than the answering passage — anchor to the actual answer text',
    });
  }
  if (!evidenceCheck.ok) {
    issues.push({
      code: 'THIN_EVIDENCE_QUOTE',
      severity: 'edit',
      owner: 'Content',
      message: evidenceCheck.reason,
    });
  }
  if (!editorialCheck.ok) {
    issues.push({
      code: 'EPHEMERAL_NEWS_OR_SENSITIVE',
      severity: 'edit',
      owner: 'Editorial / PR',
      message: editorialCheck.reason,
    });
  }
  if (!temporalCheck.ok) {
    issues.push({
      code: 'TIME_SENSITIVE_CLAIM',
      severity: 'edit',
      owner: 'Editorial',
      message: temporalCheck.reason,
    });
  }
  if (engineObs.isEvaluated && !engineObs.isSimulated && engineObs.alertType === 'wrong_company') {
    issues.push({
      code: 'PROBE_ENTITY_COLLISION',
      severity: 'edit',
      owner: 'SEO / Brand',
      message: 'Live search probe triggered a Wrong-Company collision — disambiguate the question with explicit brand/context before publishing',
    });
  }

  const hasReject = issues.some((i) => i.severity === 'reject');
  const hasEdit = issues.some((i) => i.severity === 'edit');

  const editorialApproval = hasReject ? 'rejected' : (hasEdit ? 'needs_edit' : 'ready');
  const statusChip = editorialApproval === 'ready' ? 'READY TO PUBLISH' : (editorialApproval === 'needs_edit' ? 'NEEDS EDIT' : 'REJECTED');

  return {
    ...qa,
    intentId: normalizeIntentKey(qa?.question, index),
    journeyStage: classifyJourneyStage(qa?.question, qa?.category),
    sourceSupport,
    engineObservation: engineObs,
    editorialApproval,
    statusChip,
    languageOk,
    languageFailureReason: !languageOk ? (!qLang.ok ? qLang.reason : aLang.reason) : null,
    isAbsenceClaim: absence.isAbsenceClaim,
    entityCheck,
    conditionCheck,
    promoCheck,
    quoteIsQuestion,
    issues,
  };
}

/**
 * Batch classifier that also flags same-language duplicate/overlapping intents
 * so only 1 canonical item per intent+language is exported to FAQPage JSON-LD.
 */
export function classifyQaBatch(qas = []) {
  const items = (Array.isArray(qas) ? qas : []).map((qa, idx) => classifyQaItem(qa, idx));
  const seenCanonical = new Map();

  return items.map((item) => {
    if (item.editorialApproval === 'rejected') return item;
    const key = `${String(item.language || 'auto').toLowerCase()}::${item.intentId}`;
    if (seenCanonical.has(key)) {
      const firstNum = seenCanonical.get(key);
      const updatedIssues = [
        ...item.issues,
        {
          code: 'DUPLICATE_INTENT',
          severity: 'edit',
          owner: 'Content',
          message: `Overlaps with Item #${firstNum} (${item.intentId}) — keep one canonical entry in FAQPage JSON-LD`,
        },
      ];
      return {
        ...item,
        issues: updatedIssues,
        editorialApproval: 'needs_edit',
        statusChip: 'NEEDS EDIT',
        isDuplicateIntent: true,
      };
    }
    seenCanonical.set(key, items.indexOf(item) + 1);
    return { ...item, isDuplicateIntent: false };
  });
}

export function buildAndValidateFaqJsonLd(readyQas = []) {
  if (!Array.isArray(readyQas) || readyQas.length === 0) {
    return { valid: false, schemaObject: null, jsonString: '', error: 'No publish-ready Q&A items' };
  }

  const schemaObject = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: readyQas.map((qa) => ({
      '@type': 'Question',
      name: String(qa.question || '').trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: String(qa.answer || '').trim(),
      },
    })),
  };

  try {
    const jsonString = JSON.stringify(schemaObject, null, 2);
    const reparsed = JSON.parse(jsonString);
    const valid =
      reparsed['@type'] === 'FAQPage' &&
      Array.isArray(reparsed.mainEntity) &&
      reparsed.mainEntity.length === readyQas.length &&
      reparsed.mainEntity.every((m) => m['@type'] === 'Question' && m.name && m.acceptedAnswer?.text);
    return {
      valid,
      schemaObject: reparsed,
      jsonString,
      error: valid ? null : 'Schema.org FAQPage structural check failed',
    };
  } catch (err) {
    return { valid: false, schemaObject: null, jsonString: '', error: err.message };
  }
}
