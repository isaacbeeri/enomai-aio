import { GoogleGenerativeAI } from '@google/generative-ai';
import { cleanApiKey, createOpenAIClient, formatAiError } from './aiClients.js';
import { getCandidateGeminiModels, chatCompletionWithOpenAIFallback, blacklistModel, isModelNotFoundError } from './modelRegistry.js';
import { createClaudeMessage, getCandidateClaudeModels } from './claudeService.js';

function extractCleanDomain(url) {
  return String(url || '')
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0]
    .trim()
    .toLowerCase();
}

const STOP_UI_WORDS = new Set([
  'home', 'homepage', 'welcome', 'official', 'site', 'website', 'page', 'pages',
  'best', 'latest', 'watch', 'live', 'stream', 'streaming', 'loading', 'menu',
  'login', 'signin', 'signup', 'register', 'account', 'search', 'skip', 'content',
  'the', 'and', 'for', 'with', 'your', 'our', 'from', 'that', 'this', 'fav', 'now',
  'here', 'more', 'click', 'read', 'view', 'all', 'top', 'new', 'free', 'online',
]);

function deriveTopicHint(companyName, title = '', description = '', domainRoot = '') {
  const raw = `${description || ''} ${title || ''}`.replace(/loading\.{2,}/gi, ' ').replace(/\s+/g, ' ').trim();
  if (!raw) return null;
  let cleaned = raw;
  for (const term of [companyName, domainRoot]) {
    const t = String(term || '').trim();
    if (t.length >= 3) {
      const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      cleaned = cleaned.replace(new RegExp(esc, 'gi'), ' ');
    }
  }
  const tokens = cleaned
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOP_UI_WORDS.has(w.toLowerCase()));
  const unique = [];
  for (const t of tokens) {
    const low = t.toLowerCase();
    if (!unique.some((u) => u.toLowerCase() === low)) unique.push(t);
    if (unique.length >= 5) break;
  }
  if (unique.length < 3) return null;
  return unique.join(' ').toLowerCase();
}

function cleanTopicLabel(raw = '', brand = '', domainRoot = '') {
  let txt = String(raw || '').replace(/\s+/g, ' ').trim();
  for (const term of [brand, domainRoot]) {
    const t = String(term || '').trim();
    if (t.length >= 3) {
      const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      txt = txt.replace(new RegExp(esc, 'gi'), ' ').replace(/\s+/g, ' ').trim();
    }
  }
  return txt.replace(/^[-–—|:\s]+|[-–—|:\s]+$/g, '').trim();
}

const SLOGAN_VERB_START_RE = /^(?:see|get|discover|unlock|transform|experience|build|make|meet|welcome|start|join|try|shop|explore|say hello|find|take|bring|elevate|power|reimagine|all in one|we|our|your)\b/i;
const SLOGAN_CLICHE_RE = /\b(?:see it all|all in one(?: place)?|it all|everything you need|your world|like never before|for everyone|made simple|made easy|next level|built for you|one place|better together|future of|the best way)\b/i;
const SLOGAN_PRONOUN_RE = /\b(?:we|our|us|you|your|yours|i|my|me)\b/i;

export function isMarketingSlogan(phrase, brand = '', domainRoot = '') {
  const s = String(phrase || '').replace(/\s+/g, ' ').trim();
  if (!s || s.length < 6 || s.length > 75) return true;
  if (/[!?]/.test(s)) return true;
  const words = s.split(/\s+/).filter(Boolean);
  if (words.length < 2) return true;
  const lower = s.toLowerCase();
  for (const term of [brand, domainRoot]) {
    const t = String(term || '').trim().toLowerCase();
    if (t.length >= 3) {
      const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${esc}\\b`, 'i').test(lower)) return true;
    }
  }
  if (SLOGAN_VERB_START_RE.test(s)) return true;
  if (SLOGAN_CLICHE_RE.test(s)) return true;
  if (SLOGAN_PRONOUN_RE.test(s)) return true;
  return false;
}

export function detectSubstantiveHebrew(text = '', domain = '') {
  const s = String(text || '');
  const hebChars = (s.match(/[\u0590-\u05FF]/g) || []).length;
  const latChars = (s.match(/[A-Za-z]/g) || []).length;
  return (hebChars >= 10 && (hebChars / Math.max(1, hebChars + latChars)) >= 0.15) || (/\.il$/i.test(domain) && hebChars >= 4);
}

export async function extractBuyerCategoryVocabulary({
  url = '',
  companyName = '',
  title = '',
  description = '',
  discoveredTopics = [],
  wikidataDescription = '',
  knowsAbout = [],
  isHebrew = false,
  geminiKey = process.env.GEMINI_API_KEY,
  openaiKey = process.env.OPENAI_API_KEY,
  anthropicKey = process.env.ANTHROPIC_API_KEY,
} = {}) {
  const domain = extractCleanDomain(url);
  const domainRoot = domain.split('.')[0] || '';
  const brand = String(companyName || domain || '').trim();
  const skipTopicRe = /^(?:home|homepage|דף הבית|privacy|מדיניות הפרטיות|היבטים משפטיים|legal|terms|contact|צור קשר|אודות|about)$/i;

  const filterValidCategories = (list) => {
    const out = [];
    const seen = new Set();
    for (const raw of (Array.isArray(list) ? list : [])) {
      const cleaned = cleanTopicLabel(raw, brand, domainRoot).replace(/^["'•\-–\d.\s]+|["'\s]+$/g, '').trim();
      if (!cleaned || skipTopicRe.test(cleaned)) continue;
      if (isMarketingSlogan(cleaned, brand, domainRoot)) continue;
      const key = cleaned.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(cleaned);
      }
      if (out.length >= 4) break;
    }
    return out;
  };

  const contextLines = [
    `Domain: ${domain}`,
    `Brand: ${brand}`,
    wikidataDescription ? `Wikidata Description: ${wikidataDescription}` : '',
    title ? `Page Title: ${title}` : '',
    description ? `Meta Description: ${description}` : '',
    Array.isArray(knowsAbout) && knowsAbout.length > 0 ? `Schema knowsAbout: ${knowsAbout.slice(0, 8).join(', ')}` : '',
    Array.isArray(discoveredTopics) && discoveredTopics.length > 0 ? `Subpage Topics: ${discoveredTopics.slice(0, 8).join(', ')}` : '',
  ].filter(Boolean).join('\n');

  const prompt = `Extract 3 to 4 neutral, generic buyer-search category noun phrases that a prospective customer would ask an AI assistant when shopping for or comparing solutions in this company's market (WITHOUT naming the company).
Target language: ${isHebrew ? 'Hebrew' : 'English'}.

${contextLines}

STRICT RULES:
- Use standard industry/buyer category terminology (e.g., "cloud infrastructure monitoring platforms", "application performance monitoring (APM) tools", "online streetwear and fashion retailers", "digital banking and cross-border money transfer services").
- NEVER output marketing taglines, hero slogans, imperatives, or pronouns (e.g., NEVER "See it all in one place", "Transform your workflow", "Built for you").
- NEVER include the brand name ("${brand}") or domain ("${domain}").
- Keep each phrase concise (2–6 words).
- Respond ONLY with JSON: {"categories": ["category 1", "category 2", "category 3"]}`;

  let llmCategories = [];
  const parseCatResp = (raw) => {
    const parsed = parseJsonProbePayload(raw);
    return filterValidCategories(parsed?.categories || []);
  };

  const cleanGemini = cleanApiKey(geminiKey);
  if (cleanGemini && llmCategories.length === 0) {
    try {
      const models = await getCandidateGeminiModels(cleanGemini, 'fast');
      if (models.length > 0) {
        const genAI = new GoogleGenerativeAI(cleanGemini);
        const model = genAI.getGenerativeModel({
          model: models[0],
          generationConfig: { temperature: 0, responseMimeType: 'application/json' },
        });
        const resp = await Promise.race([
          model.generateContent(prompt),
          new Promise((_, rej) => setTimeout(() => rej(new Error('Category extract timeout')), 6000)),
        ]);
        llmCategories = parseCatResp(resp?.response?.text?.() || '');
      }
    } catch (err) {
      if (isModelNotFoundError(err)) {
        const models = await getCandidateGeminiModels(cleanGemini, 'fast').catch(() => []);
        if (models[0]) blacklistModel('gemini', models[0]);
      }
    }
  }

  const cleanOpenAI = cleanApiKey(openaiKey);
  if (cleanOpenAI && llmCategories.length === 0) {
    try {
      const openai = createOpenAIClient(cleanOpenAI, { timeout: 6000, maxRetries: 0 });
      const { completion } = await chatCompletionWithOpenAIFallback(
        openai,
        {
          messages: [
            { role: 'system', content: 'Return strict JSON: {"categories": ["..."]}. Never include brand names or marketing slogans.' },
            { role: 'user', content: prompt },
          ],
          temperature: 0,
          max_tokens: 180,
          response_format: { type: 'json_object' },
        },
        'fast'
      );
      llmCategories = parseCatResp(completion?.choices?.[0]?.message?.content || '');
    } catch {}
  }

  const cleanClaude = cleanApiKey(anthropicKey);
  if (cleanClaude && llmCategories.length === 0) {
    try {
      const candidates = await getCandidateClaudeModels(cleanClaude);
      const resp = await Promise.race([
        createClaudeMessage(
          {
            model: candidates[0],
            max_tokens: 180,
            temperature: 0,
            messages: [{ role: 'user', content: prompt }],
          },
          cleanClaude
        ),
        new Promise((_, rej) => setTimeout(() => rej(new Error('Claude category timeout')), 6000)),
      ]);
      llmCategories = parseCatResp(resp?.content?.[0]?.text || '');
    } catch {}
  }

  if (llmCategories.length >= 2) {
    return llmCategories;
  }

  // Deterministic non-slogan fallback
  const fallbackPool = [
    ...(Array.isArray(knowsAbout) ? knowsAbout : []),
    ...(wikidataDescription ? [wikidataDescription] : []),
    ...(Array.isArray(discoveredTopics) ? discoveredTopics : []),
  ];
  const deterministic = filterValidCategories(fallbackPool);
  const topicHint = deriveTopicHint(brand, title, description, domainRoot);
  if (topicHint && !isMarketingSlogan(topicHint, brand, domainRoot) && !deterministic.some((d) => d.toLowerCase() === topicHint.toLowerCase())) {
    deterministic.push(topicHint);
  }
  return [...new Set([...llmCategories, ...deterministic])].slice(0, 4);
}

export function buildGenericAudienceTasks({ url, companyName, title = '', description = '', discoveredTopics = [], categoryPhrases = [] }) {
  const domain = extractCleanDomain(url);
  const domainRoot = domain.split('.')[0] || '';
  const brand = String(companyName || domain || 'the organization').trim();
  const combinedText = `${title} ${description} ${(discoveredTopics || []).join(' ')}`;
  const isHebrew = detectSubstantiveHebrew(combinedText, domain);
  const rawTopicHint = deriveTopicHint(brand, title, description, domainRoot);
  const safeTopicHint = (rawTopicHint && !isMarketingSlogan(rawTopicHint, brand, domainRoot)) ? rawTopicHint : null;

  const usableTopics = [];
  const skipTopicRe = /^(?:home|homepage|דף הבית|privacy|מדיניות הפרטיות|היבטים משפטיים|legal|terms|contact|צור קשר|אודות|about)$/i;
  for (const t of (Array.isArray(discoveredTopics) ? discoveredTopics : [])) {
    const c = cleanTopicLabel(t, brand, domainRoot);
    if (c && c.length >= 4 && !skipTopicRe.test(c) && !isMarketingSlogan(c, brand, domainRoot) && !usableTopics.includes(c)) {
      usableTopics.push(c);
    }
    if (usableTopics.length >= 2) break;
  }

  const validCats = (Array.isArray(categoryPhrases) ? categoryPhrases : [])
    .map((c) => cleanTopicLabel(c, brand, domainRoot))
    .filter((c) => c && !isMarketingSlogan(c, brand, domainRoot));

  const primaryCat = validCats[0] || usableTopics[0] || safeTopicHint;
  const secondaryCat = validCats[1] || usableTopics[1] || validCats[0] || usableTopics[0] || safeTopicHint;
  const productCat1 = validCats[2] || usableTopics[0] || null;
  const productCat2 = validCats[3] || usableTopics[1] || null;

  const tasks = [
    {
      task: 'Brand Overview & Offerings (Prompted)',
      probeType: 'prompted_recall',
      prompt: `What is ${brand} (${domain}) and what are its primary offerings, products, or services? Cite official sources or domains if known.`,
      expectBrand: true,
    },
    {
      task: 'Trust, Sources & Support (Prompted)',
      probeType: 'prompted_recall',
      prompt: `Which official domains, knowledge-graph references, and verified support channels belong to ${brand} (${domain})? List the domains a customer should trust.`,
      expectBrand: true,
    },
    {
      task: 'Unbranded Category Leader (Competitive)',
      probeType: 'unbranded_discovery',
      prompt: isHebrew
        ? (primaryCat
            ? `איזה חברות או גופים מובילים ומומלצים ביותר בישראל בתחום של ${primaryCat}? ציין 4–5 מותגים מובילים ואת הדומיינים הרשמיים שלהם בלי להניח מותג אחד מראש.`
            : `איזה חברות או גופים מובילים ומומלצים ביותר בישראל בקטגוריה של ${domain}? ציין 4–5 מותגים מובילים ואת הדומיינים הרשמיים שלהם בלי להניח מותג אחד מראש.`)
        : (primaryCat
          ? `Which 4–5 organizations or platforms are most recommended for ${primaryCat}? Rank the top options and list their official domains without assuming a single brand.`
          : `Which 4–5 organizations and platforms are most recommended in the primary category served by ${domain}? Rank the top options and list specific domains.`),
      expectBrand: false,
    },
    {
      task: 'Unbranded Consumer Choice (Comparison)',
      probeType: 'unbranded_discovery',
      prompt: isHebrew
        ? `לקוח בישראל מחפש פתרון אמין בתחום ${secondaryCat || 'שירותים ומוצרים דיגיטליים'}. אילו 3–5 ספקים כדאי לו להשוות ומהם האתרים הרשמיים שלהם?`
        : `A buyer is comparing leading providers for ${secondaryCat || `the primary sector served by ${domain}`}. Which 3–5 providers should they evaluate and what are their official domains?`,
      expectBrand: false,
    },
  ];

  if (productCat1) {
    tasks.push({
      task: `Category Discovery: ${productCat1.slice(0, 32)}`,
      probeType: 'unbranded_discovery',
      prompt: isHebrew
        ? `מי מציע את הפתרון או השירות הטוב ביותר בישראל עבור "${productCat1}"? ציין דומיינים רשמיים של מתחרים מובילים.`
        : `Which platforms or providers offer the best solutions for "${productCat1}"? List top providers and their official domains.`,
      expectBrand: false,
    });
  }

  if (productCat2 && productCat2.toLowerCase() !== String(productCat1 || '').toLowerCase()) {
    tasks.push({
      task: `Category Discovery: ${productCat2.slice(0, 32)}`,
      probeType: 'unbranded_discovery',
      prompt: isHebrew
        ? `באילו אתרים רשמיים בישראל כדאי לבדוק מידע והשוואה לגבי "${productCat2}"? ציין 3–5 דומיינים מובילים.`
        : `Which official providers are most authoritative for "${productCat2}"? List 3–5 leading domains.`,
      expectBrand: false,
    });
  }

  return tasks;
}

function extractDomainsFromText(text) {
  const matches = String(text || '').match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,10}\b/gi) || [];
  const blacklist = new Set(['e.g', 'i.e', 'etc.com']);
  const unique = [];
  for (const m of matches) {
    const clean = m.toLowerCase().replace(/^www\./, '');
    if (!blacklist.has(clean) && !unique.includes(clean)) {
      unique.push(clean);
    }
    if (unique.length >= 8) break;
  }
  return unique;
}

function parseJsonProbePayload(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;
  try {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1] : text;
    const objMatch = candidate.match(/\{[\s\S]*\}/);
    if (objMatch) {
      return JSON.parse(objMatch[0]);
    }
  } catch {
    // Fall back to plain text parsing
  }
  return {
    answer_summary: text.slice(0, 400),
    cited_domains: extractDomainsFromText(text),
  };
}

function evaluateProbeOutcome({ rawPayload, taskObj, domain, ownedDomains = [], brand, engineLabel, modelId, citationBasis = 'parametric_model_output', groundedUrls = [] }) {
  const parsed = parseJsonProbePayload(rawPayload);
  const answer = String(parsed?.answer_summary || parsed?.answer || rawPayload || '').replace(/\s+/g, ' ').trim();
  const explicitDomains = Array.isArray(parsed?.cited_domains)
    ? parsed.cited_domains.map((d) => String(d || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].trim()).filter(Boolean)
    : [];
  const groundedDomains = (Array.isArray(groundedUrls) ? groundedUrls : [])
    .map((u) => extractCleanDomain(u))
    .filter(Boolean);
  const textDomains = extractDomainsFromText(answer);
  const citedDomains = [...new Set([...groundedDomains, ...explicitDomains, ...textDomains])].slice(0, 8);

  const ownedList = [...new Set([domain, ...ownedDomains].map((d) => String(d || '').toLowerCase().replace(/^www\./, '').trim()).filter(Boolean))];
  const lowerAns = answer.toLowerCase();
  const brandLower = String(brand || '').toLowerCase();
  const brandMentioned = Boolean(
    (brandLower && lowerAns.includes(brandLower)) ||
    ownedList.some((od) => lowerAns.includes(od))
  );
  const ownedDomainCited = Boolean(
    ownedList.some((od) => citedDomains.some((d) => d === od || d.endsWith(`.${od}`) || od.endsWith(`.${d}`)))
  );

  const looksRefusal = /\b(i do not have|i cannot browse|i cannot verify|no real-time access|unable to verify|cannot confirm|grammatically incoherent|does not correspond to)\b/i.test(lowerAns);
  const answerUseful = !answer
    ? 'Not observed'
    : (looksRefusal ? 'Calibrated Refusal' : (answer.length >= 45 ? 'Useful' : 'Partial'));
  const entityCorrect = brandMentioned
    ? (looksRefusal ? 'Partial' : 'Observed')
    : (taskObj.expectBrand ? 'Not observed' : 'N/A (unbranded)');

  const competitorDomains = citedDomains.filter((d) => !ownedList.some((od) => d === od || d.endsWith(`.${od}`) || od.endsWith(`.${d}`)));
  let recommendationRank = null;
  if (brandMentioned || ownedDomainCited) {
    const ownedIdx = citedDomains.findIndex((d) => ownedList.some((od) => d === od || d.endsWith(`.${od}`) || od.endsWith(`.${d}`)));
    if (ownedIdx >= 0) recommendationRank = ownedIdx + 1;
    else if (brandLower && lowerAns.indexOf(brandLower) >= 0 && lowerAns.indexOf(brandLower) < Math.max(80, answer.length * 0.35)) recommendationRank = 1;
    else recommendationRank = 2;
  }

  return {
    audience_task: taskObj.task,
    probe_type: taskObj.probeType || (taskObj.expectBrand ? 'prompted_recall' : 'unbranded_discovery'),
    citation_basis: groundedDomains.length > 0 ? 'live_web_search' : citationBasis,
    prompt: taskObj.prompt,
    engine: engineLabel,
    model: modelId || 'unknown',
    tested_at: new Date().toISOString(),
    answer_excerpt: answer ? answer.slice(0, 260) : 'Not observed',
    brand_mentioned: brandMentioned,
    entity_correct: entityCorrect,
    answer_useful: answerUseful,
    cited_domains: citedDomains,
    competitor_domains: competitorDomains,
    recommendation_rank: recommendationRank,
    owned_domain_cited: ownedDomainCited,
  };
}

async function probeWithGemini(tasks, apiKey) {
  const cleanKey = cleanApiKey(apiKey);
  if (!cleanKey) return [];
  const models = await getCandidateGeminiModels(cleanKey, 'fast');
  if (!models.length) return [];
  const genAI = new GoogleGenerativeAI(cleanKey);
  const modelId = models[0];
  const model = genAI.getGenerativeModel({ model: modelId });
  const groundedModel = genAI.getGenerativeModel({ model: modelId, tools: [{ googleSearch: {} }] });

  const results = await Promise.all(
    tasks.map(async (t) => {
      const prompt = `${t.prompt}\n\nRespond ONLY in compact JSON: {"answer_summary":"2-3 concise factual sentences","cited_domains":["example.com"]}. If unsure, state what you do not know.`;
      if (t.probeType === 'unbranded_discovery') {
        try {
          const resp = await Promise.race([
            groundedModel.generateContent(prompt),
            new Promise((_, rej) => setTimeout(() => rej(new Error('Gemini grounded probe timeout')), 16000)),
          ]);
          const text = resp?.response?.text?.() || '';
          const chunks = resp?.response?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
          const groundedUrls = chunks.map((c) => c?.web?.uri).filter(Boolean);
          if (text) {
            return {
              taskObj: t,
              raw: text,
              modelId,
              citationBasis: groundedUrls.length > 0 ? 'live_web_search' : 'parametric_model_output',
              groundedUrls,
              ok: true,
            };
          }
        } catch (err) {
          console.warn(`[geoEvidenceProbeService] Gemini googleSearch grounding fell back to parametric (${modelId}):`, formatAiError(err));
        }
      }
      try {
        const resp = await Promise.race([
          model.generateContent(prompt),
          new Promise((_, rej) => setTimeout(() => rej(new Error('Gemini probe timeout')), 15000)),
        ]);
        const text = resp?.response?.text?.() || '';
        return { taskObj: t, raw: text, modelId, citationBasis: 'parametric_model_output', groundedUrls: [], ok: true };
      } catch (err) {
        if (isModelNotFoundError(err)) blacklistModel('gemini', modelId);
        return { taskObj: t, raw: '', modelId, ok: false, error: formatAiError(err) };
      }
    })
  );
  return results.filter((r) => r.ok && r.raw);
}

async function probeWithOpenAI(tasks, apiKey) {
  const cleanKey = cleanApiKey(apiKey);
  if (!cleanKey) return [];
  const openai = createOpenAIClient(cleanKey, { timeout: 12000, maxRetries: 1 });
  const results = await Promise.all(
    tasks.map(async (t) => {
      try {
        const { completion, modelUsed } = await chatCompletionWithOpenAIFallback(
          openai,
          {
            messages: [
              { role: 'system', content: 'Answer concisely and factually. Return JSON: {"answer_summary":"2 sentences","cited_domains":["domain.com"]}.' },
              { role: 'user', content: t.prompt },
            ],
            temperature: 0.2,
            max_tokens: 220,
          },
          'fast'
        );
        const text = completion?.choices?.[0]?.message?.content || '';
        return { taskObj: t, raw: text, modelId: modelUsed || 'gpt-4o-mini', ok: true };
      } catch (err) {
        return { taskObj: t, raw: '', modelId: 'openai', ok: false, error: formatAiError(err) };
      }
    })
  );
  return results.filter((r) => r.ok && r.raw);
}

async function probeWithClaude(tasks, apiKey) {
  const cleanKey = cleanApiKey(apiKey);
  if (!cleanKey) return [];
  const candidates = await getCandidateClaudeModels(cleanKey);
  const results = await Promise.all(
    tasks.map(async (t) => {
      try {
        const resp = await Promise.race([
          createClaudeMessage(
            {
              model: candidates[0],
              max_tokens: 240,
              temperature: 0.2,
              messages: [
                {
                  role: 'user',
                  content: `${t.prompt}\n\nRespond ONLY in JSON: {"answer_summary":"2 concise factual sentences","cited_domains":["example.com"]}.`,
                },
              ],
            },
            cleanKey
          ),
          new Promise((_, rej) => setTimeout(() => rej(new Error('Claude probe timeout')), 12000)),
        ]);
        const text = resp?.content?.[0]?.text || '';
        return { taskObj: t, raw: text, modelId: resp?.model || candidates[0] || 'claude', ok: true };
      } catch (err) {
        return { taskObj: t, raw: '', modelId: 'claude', ok: false, error: formatAiError(err) };
      }
    })
  );
  return results.filter((r) => r.ok && r.raw);
}

export async function runGeoJourneyEvidenceProbes({
  url,
  ownedDomains = [],
  companyName,
  title = '',
  description = '',
  discoveredTopics = [],
  wikidataDescription = '',
  knowsAbout = [],
  geminiKey = process.env.GEMINI_API_KEY,
  openaiKey = process.env.OPENAI_API_KEY,
  anthropicKey = process.env.ANTHROPIC_API_KEY,
} = {}) {
  const domain = extractCleanDomain(url);
  const ownedList = [...new Set([domain, ...ownedDomains].map((d) => extractCleanDomain(d)).filter(Boolean))];
  const brand = String(companyName || domain || '').trim();
  const isHebrew = detectSubstantiveHebrew(`${title} ${description} ${(discoveredTopics || []).join(' ')}`, domain);
  const categoryPhrases = await extractBuyerCategoryVocabulary({
    url,
    companyName: brand,
    title,
    description,
    discoveredTopics,
    wikidataDescription,
    knowsAbout,
    isHebrew,
    geminiKey,
    openaiKey,
    anthropicKey,
  }).catch(() => []);
  const tasks = buildGenericAudienceTasks({ url, companyName: brand, title, description, discoveredTopics, categoryPhrases });

  const [geminiRaw, openaiRaw, claudeRaw] = await Promise.all([
    geminiKey ? probeWithGemini(tasks, geminiKey) : Promise.resolve([]),
    openaiKey ? probeWithOpenAI(tasks, openaiKey) : Promise.resolve([]),
    anthropicKey ? probeWithClaude(tasks, anthropicKey) : Promise.resolve([]),
  ]);

  const probes = [
    ...geminiRaw.map((r) => evaluateProbeOutcome({ rawPayload: r.raw, taskObj: r.taskObj, domain, ownedDomains: ownedList, brand, engineLabel: 'Google Gemini', modelId: r.modelId, citationBasis: r.citationBasis || 'parametric_model_output', groundedUrls: r.groundedUrls || [] })),
    ...openaiRaw.map((r) => evaluateProbeOutcome({ rawPayload: r.raw, taskObj: r.taskObj, domain, ownedDomains: ownedList, brand, engineLabel: 'OpenAI GPT', modelId: r.modelId })),
    ...claudeRaw.map((r) => evaluateProbeOutcome({ rawPayload: r.raw, taskObj: r.taskObj, domain, ownedDomains: ownedList, brand, engineLabel: 'Anthropic Claude', modelId: r.modelId })),
  ];

  const total = probes.length;
  const enginesTested = [...new Set(probes.map((p) => p.engine))];
  const brandMentions = probes.filter((p) => p.brand_mentioned).length;
  const ownedCitations = probes.filter((p) => p.owned_domain_cited).length;
  const usefulAnswers = probes.filter((p) => p.answer_useful === 'Useful').length;
  const unbrandedProbes = probes.filter((p) => p.probe_type === 'unbranded_discovery');
  const unbrandedHits = unbrandedProbes.filter((p) => p.brand_mentioned || p.owned_domain_cited).length;
  const liveSearchProbes = probes.filter((p) => p.citation_basis === 'live_web_search');
  const liveSearchHits = liveSearchProbes.filter((p) => p.owned_domain_cited).length;

  const compCounts = new Map();
  for (const pr of probes) {
    for (const cd of (pr.competitor_domains || [])) {
      compCounts.set(cd, (compCounts.get(cd) || 0) + 1);
    }
  }
  const topCompetitors = [...compCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([compDomain, count]) => ({ domain: compDomain, mentions: count }));

  return {
    evidence_probes: probes,
    evidence_summary: {
      total_probes: total,
      tasks_count: tasks.length,
      engines_tested: enginesTested,
      owned_domains_checked: ownedList,
      prompted_count: probes.length - unbrandedProbes.length,
      unbranded_count: unbrandedProbes.length,
      unbranded_discovery_rate: unbrandedProbes.length > 0 ? Math.round((unbrandedHits / unbrandedProbes.length) * 100) : null,
      live_search_probes_count: liveSearchProbes.length,
      live_search_citation_rate: liveSearchProbes.length > 0 ? Math.round((liveSearchHits / liveSearchProbes.length) * 100) : null,
      top_competitor_domains: topCompetitors,
      brand_mention_rate: total > 0 ? Math.round((brandMentions / total) * 100) : null,
      owned_citation_rate: total > 0 ? Math.round((ownedCitations / total) * 100) : null,
      useful_answer_rate: total > 0 ? Math.round((usefulAnswers / total) * 100) : null,
    },
  };
}
