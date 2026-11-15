import { GoogleGenerativeAI } from '@google/generative-ai';
import { cleanApiKey, createOpenAIClient, formatAiError } from './aiClients.js';
import { getCandidateGeminiModels, chatCompletionWithOpenAIFallback } from './modelRegistry.js';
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

function deriveTopicHint(companyName, title = '', description = '') {
  const raw = `${description || ''} ${title || ''}`.replace(/loading\.{2,}/gi, ' ').replace(/\s+/g, ' ').trim();
  if (!raw) return null;
  const brandEscaped = String(companyName || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const cleaned = brandEscaped
    ? raw.replace(new RegExp(brandEscaped, 'gi'), ' ')
    : raw;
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

export function buildGenericAudienceTasks({ url, companyName, title = '', description = '' }) {
  const domain = extractCleanDomain(url);
  const brand = String(companyName || domain || 'the organization').trim();
  const topicHint = deriveTopicHint(brand, title, description);

  return [
    {
      task: 'Brand Overview (Prompted)',
      probeType: 'prompted_recall',
      prompt: `What is ${brand} (${domain}) and what are its primary offerings, content, or services? Cite official sources or domains if known.`,
      expectBrand: true,
    },
    {
      task: 'Trust & Primary Sources (Prompted)',
      probeType: 'prompted_recall',
      prompt: `Which primary sources, official domains, or knowledge-graph references verify ${brand} (${domain})? List the domains a user should trust.`,
      expectBrand: true,
    },
    {
      task: 'Official Support & Channels (Prompted)',
      probeType: 'prompted_recall',
      prompt: `Where can a user find official documentation, support, or verified contact channels for ${brand} (${domain})?`,
      expectBrand: true,
    },
    {
      task: 'Unbranded Category Discovery',
      probeType: 'unbranded_discovery',
      prompt: topicHint
        ? `Which independent or official websites are most authoritative for ${topicHint}? List specific domains without assuming a single brand.`
        : `Which official organizations and websites are most authoritative in the primary sector served by ${domain}, and why? List specific domains.`,
      expectBrand: false,
    },
  ];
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

function evaluateProbeOutcome({ rawPayload, taskObj, domain, ownedDomains = [], brand, engineLabel, modelId }) {
  const parsed = parseJsonProbePayload(rawPayload);
  const answer = String(parsed?.answer_summary || parsed?.answer || rawPayload || '').replace(/\s+/g, ' ').trim();
  const explicitDomains = Array.isArray(parsed?.cited_domains)
    ? parsed.cited_domains.map((d) => String(d || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].trim()).filter(Boolean)
    : [];
  const textDomains = extractDomainsFromText(answer);
  const citedDomains = [...new Set([...explicitDomains, ...textDomains])].slice(0, 6);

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

  return {
    audience_task: taskObj.task,
    probe_type: taskObj.probeType || (taskObj.expectBrand ? 'prompted_recall' : 'unbranded_discovery'),
    citation_basis: 'parametric_model_output',
    prompt: taskObj.prompt,
    engine: engineLabel,
    model: modelId || 'unknown',
    tested_at: new Date().toISOString(),
    answer_excerpt: answer ? answer.slice(0, 260) : 'Not observed',
    brand_mentioned: brandMentioned,
    entity_correct: entityCorrect,
    answer_useful: answerUseful,
    cited_domains: citedDomains,
    owned_domain_cited: ownedDomainCited,
  };
}

async function probeWithGemini(tasks, apiKey) {
  const cleanKey = cleanApiKey(apiKey);
  if (!cleanKey) return [];
  const models = await getCandidateGeminiModels(cleanKey, 'fast');
  const genAI = new GoogleGenerativeAI(cleanKey);
  const modelId = models[0] || 'gemini-2.5-flash';
  const model = genAI.getGenerativeModel({ model: modelId });

  const results = await Promise.all(
    tasks.map(async (t) => {
      try {
        const prompt = `${t.prompt}\n\nRespond ONLY in compact JSON: {"answer_summary":"2 concise factual sentences","cited_domains":["example.com"]}. If unsure, state what you do not know.`;
        const resp = await Promise.race([
          model.generateContent(prompt),
          new Promise((_, rej) => setTimeout(() => rej(new Error('Gemini probe timeout')), 12000)),
        ]);
        const text = resp?.response?.text?.() || '';
        return { taskObj: t, raw: text, modelId, ok: true };
      } catch (err) {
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
        const { response, modelUsed } = await chatCompletionWithOpenAIFallback(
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
        const text = response?.choices?.[0]?.message?.content || '';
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
  geminiKey = process.env.GEMINI_API_KEY,
  openaiKey = process.env.OPENAI_API_KEY,
  anthropicKey = process.env.ANTHROPIC_API_KEY,
} = {}) {
  const domain = extractCleanDomain(url);
  const ownedList = [...new Set([domain, ...ownedDomains].map((d) => extractCleanDomain(d)).filter(Boolean))];
  const brand = String(companyName || domain || '').trim();
  const tasks = buildGenericAudienceTasks({ url, companyName: brand, title, description });

  const [geminiRaw, openaiRaw, claudeRaw] = await Promise.all([
    geminiKey ? probeWithGemini(tasks, geminiKey) : Promise.resolve([]),
    openaiKey ? probeWithOpenAI(tasks, openaiKey) : Promise.resolve([]),
    anthropicKey ? probeWithClaude(tasks, anthropicKey) : Promise.resolve([]),
  ]);

  const probes = [
    ...geminiRaw.map((r) => evaluateProbeOutcome({ rawPayload: r.raw, taskObj: r.taskObj, domain, ownedDomains: ownedList, brand, engineLabel: 'Google Gemini', modelId: r.modelId })),
    ...openaiRaw.map((r) => evaluateProbeOutcome({ rawPayload: r.raw, taskObj: r.taskObj, domain, ownedDomains: ownedList, brand, engineLabel: 'OpenAI GPT', modelId: r.modelId })),
    ...claudeRaw.map((r) => evaluateProbeOutcome({ rawPayload: r.raw, taskObj: r.taskObj, domain, ownedDomains: ownedList, brand, engineLabel: 'Anthropic Claude', modelId: r.modelId })),
  ];

  const total = probes.length;
  const enginesTested = [...new Set(probes.map((p) => p.engine))];
  const brandMentions = probes.filter((p) => p.brand_mentioned).length;
  const ownedCitations = probes.filter((p) => p.owned_domain_cited).length;
  const usefulAnswers = probes.filter((p) => p.answer_useful === 'Useful').length;

  return {
    evidence_probes: probes,
    evidence_summary: {
      total_probes: total,
      tasks_count: tasks.length,
      engines_tested: enginesTested,
      owned_domains_checked: ownedList,
      brand_mention_rate: total > 0 ? Math.round((brandMentions / total) * 100) : null,
      owned_citation_rate: total > 0 ? Math.round((ownedCitations / total) * 100) : null,
      useful_answer_rate: total > 0 ? Math.round((usefulAnswers / total) * 100) : null,
    },
  };
}
