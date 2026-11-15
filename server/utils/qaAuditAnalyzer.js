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

const MATERIAL_CONDITIONS = [
  { re: /עלינו/i, label: '"עלינו" (on us / goodwill cap)' },
  { re: /במידה ו[\u0590-\u05FF]+/i, label: 'conditional eligibility ("במידה ו...")' },
  { re: /בתנאי/i, label: 'conditional term ("בתנאי")' },
  { re: /בכפוף ל/i, label: 'subject-to clause ("בכפוף ל")' },
  { re: /למעט/i, label: 'exclusion ("למעט")' },
  { re: /\bon us\b/i, label: '"on us" condition' },
  { re: /\bif you\b/i, label: '"if you" eligibility condition' },
  { re: /\bsubject to\b/i, label: '"subject to" condition' },
  { re: /\bonly if\b/i, label: '"only if" condition' },
  { re: /\bexcluding\b/i, label: '"excluding" condition' },
];

export function checkMaterialConditionsPreservation(answer, sourceQuote) {
  const src = String(sourceQuote || '');
  const ans = String(answer || '');
  if (!src || !ans) return { ok: true, droppedConditions: [], reason: null };

  const dropped = [];
  for (const cond of MATERIAL_CONDITIONS) {
    if (cond.re.test(src) && !cond.re.test(ans)) {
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

export function normalizeIntentKey(question, index = 0) {
  const q = String(question || '').toLowerCase();
  if (/מחוץ לישראל|outside israel|apart israel|abroad/i.test(q)) return 'intent_international_usage';
  if (/מהי אפליקציית|what is .* app|overview/i.test(q)) return 'intent_brand_overview';
  if (/שירותים עיקריים|main services|key services/i.test(q)) return 'intent_core_services';
  if (/משלמים.*תחבורה ציבורית|pay.*public transport/i.test(q)) return 'intent_transit_payment';
  if (/הנחות.*תחבורה ציבורית|discount.*public transport/i.test(q)) return 'intent_transit_discounts';
  if (/בזמן אמת.*תחבורה|real.?time.*transit/i.test(q)) return 'intent_transit_realtime';
  if (/למשפחות|family|families/i.test(q)) return 'intent_family_plan';
  if (/חשמלי|electric|ev charging/i.test(q)) return 'intent_ev_charging';
  if (/בעלים|owns|owner/i.test(q)) return 'intent_company_ownership';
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
  if (/מי הבעלים|who owns|what is|מהי|מהם השירותים|overview|general|כללי|about/i.test(q)) return 'Discover & Trust';
  if (/הנחות|יתרונות|מחיר|עלות|discount|price|cost|benefit|family|למשפחות/i.test(q)) return 'Evaluate & Compare';
  if (/איך|היכן|where|how to|מטעינים|משלמים|בזמן אמת|service|שירות/i.test(q)) return 'Use & Transact';
  if (/דוח|ביטול|תמיכה|תקלה|fine|refund|cancel|support/i.test(q)) return 'Support & Policy';
  return 'Discover & Trust';
}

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
      domainCited: false,
      brandNamed: false,
      referredEntities: [],
      citedUrls: [],
      responseExcerpt: '',
      alertMessage: '',
      engine: '',
      probedAt: null,
    };
  }

  const isEvaluated = typeof raw.is_referring_target === 'boolean';
  if (!isEvaluated) {
    return {
      status: 'not_run',
      probeMode: raw.probe_mode || 'not_run',
      isSimulated: Boolean(raw.is_simulated),
      isEvaluated: false,
      domainCited: false,
      brandNamed: false,
      referredEntities: Array.isArray(raw.referred_entities) ? raw.referred_entities : [],
      citedUrls: Array.isArray(raw.cited_urls) ? raw.cited_urls : [],
      responseExcerpt: raw.simulated_response || raw.response_excerpt || '',
      alertMessage: raw.alert_message || '',
      engine: raw.engine || '',
      probedAt: raw.probed_at || null,
    };
  }

  const isSimulated = raw.is_simulated !== undefined
    ? Boolean(raw.is_simulated)
    : (raw.probe_mode !== 'live_search_grounded' && raw.probe_mode !== 'google_search_grounded');

  const domainCited = typeof raw.domain_cited === 'boolean' ? raw.domain_cited : Boolean(raw.is_referring_target);
  const brandNamed = typeof raw.brand_named === 'boolean' ? raw.brand_named : Boolean(raw.is_referring_target);

  let status = 'not_cited';
  if (isSimulated) {
    status = (domainCited || brandNamed) ? 'simulated_cited' : 'simulated_not_cited';
  } else if (domainCited) {
    status = 'domain_cited';
  } else if (brandNamed) {
    status = 'brand_named_only';
  } else {
    status = 'not_cited';
  }

  return {
    status,
    probeMode: raw.probe_mode || (isSimulated ? 'simulated' : 'live_search_grounded'),
    isSimulated,
    isEvaluated: true,
    domainCited,
    brandNamed,
    referredEntities: Array.isArray(raw.referred_entities) ? raw.referred_entities : [],
    citedUrls: Array.isArray(raw.cited_urls) ? raw.cited_urls : [],
    responseExcerpt: raw.response_excerpt || raw.simulated_response || '',
    alertMessage: raw.alert_message || '',
    engine: raw.engine || (isSimulated ? 'Simulated LLM' : 'Google Search + Gemini'),
    probedAt: raw.probed_at || null,
  };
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
  const conditionCheck = checkMaterialConditionsPreservation(qa?.answer, qa?.source_quote);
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
    issues,
  };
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
