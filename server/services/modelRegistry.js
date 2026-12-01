import crypto from 'node:crypto';
import { cleanApiKey } from './aiClients.js';

const CACHE_TTL_MS = 15 * 60 * 1000;
const MODEL_BLACKLIST_TTL_MS = 60 * 60 * 1000;

const geminiModelsCache = new Map();
const geminiLastKnownGood = new Map();
const openaiModelsCache = new Map();
const openaiLastKnownGood = new Map();
const modelBlacklist = new Map();

export function blacklistModel(provider, modelId, ttlMs = MODEL_BLACKLIST_TTL_MS) {
  const prov = String(provider || '').trim().toLowerCase();
  const id = String(modelId || '').replace(/^models\//, '').trim();
  if (!prov || !id) return;
  modelBlacklist.set(`${prov}:${id}`, Date.now() + Math.max(1000, Number(ttlMs) || MODEL_BLACKLIST_TTL_MS));
}

export function isModelBlacklisted(provider, modelId) {
  const prov = String(provider || '').trim().toLowerCase();
  const id = String(modelId || '').replace(/^models\//, '').trim();
  if (!prov || !id) return false;
  const key = `${prov}:${id}`;
  const expiresAt = modelBlacklist.get(key);
  if (!expiresAt) return false;
  if (Date.now() >= expiresAt) {
    modelBlacklist.delete(key);
    return false;
  }
  return true;
}

export function isModelNotFoundError(err) {
  const status = err?.status ?? err?.statusCode ?? err?.response?.status;
  if (status === 404) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('404') ||
    msg.includes('not_found_error') ||
    msg.includes('model_not_found') ||
    msg.includes('no longer available') ||
    msg.includes('does not exist') ||
    (msg.includes('not found') && msg.includes('model'))
  );
}

export function clearModelRegistryCaches() {
  geminiModelsCache.clear();
  geminiLastKnownGood.clear();
  openaiModelsCache.clear();
  openaiLastKnownGood.clear();
  modelBlacklist.clear();
}

function parseVersionTuple(id) {
  const m = String(id || '').match(/(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  if (!m) return [0, 0, 0];
  return [Number(m[1] || 0), Number(m[2] || 0), Number(m[3] || 0)];
}

const PUBLIC_GA_GEMINI_RE = /^gemini-\d+(?:\.\d+)?-(?:flash|pro|flash-lite)(?:-\d{3})?$/i;
const EXCLUDED_GEMINI_RE = /argon|bison|gecko|unicorn|preview|exp|custom|tuned|thinking|audio|live|tts|imagen|veo|embedding|aqa|robotics|computer-use|latest/i;
const NON_TEXT_GEMINI_RE = /argon|bison|gecko|unicorn|audio|live|tts|imagen|veo|embedding|aqa|robotics|computer-use/i;

export function isRecognizedPublicGeminiModelId(id) {
  const clean = String(id || '').replace(/^models\//, '').trim();
  return PUBLIC_GA_GEMINI_RE.test(clean) && !EXCLUDED_GEMINI_RE.test(clean);
}

function scoreGeminiModel(id, tier = 'fast') {
  const s = String(id || '').toLowerCase();
  const [maj, min] = parseVersionTuple(s.replace(/^gemini-/, ''));
  let score = maj * 1000 + min * 100;
  if (tier === 'pro') {
    if (s.includes('pro')) score += 40;
    else if (s.includes('flash') && !s.includes('lite')) score += 20;
  } else {
    if (s.includes('flash') && !s.includes('lite')) score += 40;
    else if (s.includes('pro')) score += 20;
  }
  if (s.includes('lite')) score -= 15;
  if (/preview|exp/i.test(s)) score -= 50;
  return score;
}

export function selectPublicGeminiModels(rawModelEntries = [], tier = 'fast') {
  const preferred = [];
  const secondary = [];

  for (const entry of (Array.isArray(rawModelEntries) ? rawModelEntries : [])) {
    const id = typeof entry === 'string'
      ? entry.replace(/^models\//, '').trim()
      : String(entry?.name || '').replace(/^models\//, '').trim();
    if (!id || isModelBlacklisted('gemini', id)) continue;
    const methods = typeof entry === 'string'
      ? ['generateContent']
      : (Array.isArray(entry?.supportedGenerationMethods) ? entry.supportedGenerationMethods : []);
    if (!methods.includes('generateContent')) continue;

    if (isRecognizedPublicGeminiModelId(id)) {
      preferred.push(id);
    } else if (/^gemini-/i.test(id) && !NON_TEXT_GEMINI_RE.test(id)) {
      secondary.push(id);
    }
  }

  const pool = preferred.length > 0 ? [...new Set(preferred)] : [...new Set(secondary)];
  return pool
    .sort((a, b) => scoreGeminiModel(b, tier) - scoreGeminiModel(a, tier))
    .slice(0, 5);
}

export async function getCandidateGeminiModels(rawKey = process.env.GEMINI_API_KEY, tier = 'fast', opts = {}) {
  const apiKey = cleanApiKey(rawKey);
  if (!apiKey) return [];

  const fetchFn = typeof opts.fetchFn === 'function' ? opts.fetchFn : globalThis.fetch;
  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 12);
  const cached = geminiModelsCache.get(keyHash);
  if (cached && Date.now() < cached.expiresAt) {
    return selectPublicGeminiModels(cached.entries, tier);
  }

  try {
    const res = await fetchFn(
      `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (res.ok) {
      const body = await res.json();
      const entries = Array.isArray(body?.models) ? body.models : [];
      const selected = selectPublicGeminiModels(entries, tier);
      if (selected.length > 0) {
        geminiModelsCache.set(keyHash, { entries, expiresAt: Date.now() + CACHE_TTL_MS });
        geminiLastKnownGood.set(keyHash, entries);
        return selected;
      }
    }
  } catch {
    // Fall through to lastKnownGood if available
  }

  const lastEntries = geminiLastKnownGood.get(keyHash);
  if (Array.isArray(lastEntries) && lastEntries.length > 0) {
    return selectPublicGeminiModels(lastEntries, tier);
  }
  return [];
}

function scoreOpenAIModel(id, tier = 'fast') {
  const s = String(id || '').toLowerCase();
  const [maj, min] = parseVersionTuple(s.replace(/^gpt-/, ''));
  let score = maj * 1000 + min * 100;
  if (s.includes('4o') && maj === 4 && min === 0) score = 4050;
  if (tier === 'pro') {
    if (!s.includes('mini') && !s.includes('nano')) score += 40;
    else if (s.includes('mini')) score += 15;
  } else {
    if (s.includes('mini')) score += 40;
    else if (!s.includes('nano')) score += 20;
  }
  if (s.includes('nano')) score -= 15;
  if (/-\d{4}-\d{2}-\d{2}$/.test(s)) score -= 5;
  return score;
}

function filterAndSortOpenAIModels(ids = [], tier = 'fast') {
  const eligible = (Array.isArray(ids) ? ids : []).filter((id) =>
    /^gpt-(?:4o|4\.[1-9]|5)/i.test(id) &&
    !/realtime|audio|transcribe|tts|image|search|codex|instruct|preview|chat-latest/i.test(id) &&
    !isModelBlacklisted('openai', id)
  );
  return [...new Set(eligible)]
    .sort((a, b) => scoreOpenAIModel(b, tier) - scoreOpenAIModel(a, tier))
    .slice(0, 4);
}

export async function getCandidateOpenAIModels(rawKey = process.env.OPENAI_API_KEY, tier = 'fast', opts = {}) {
  const apiKey = cleanApiKey(rawKey);
  if (!apiKey) return [];

  const fetchFn = typeof opts.fetchFn === 'function' ? opts.fetchFn : globalThis.fetch;
  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 12);
  const cached = openaiModelsCache.get(keyHash);
  if (cached && Date.now() < cached.expiresAt) {
    return filterAndSortOpenAIModels(cached.ids, tier);
  }

  try {
    const res = await fetchFn('https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const body = await res.json();
      const ids = Array.isArray(body?.data) ? body.data.map((m) => m?.id).filter(Boolean) : [];
      const selected = filterAndSortOpenAIModels(ids, tier);
      if (selected.length > 0) {
        openaiModelsCache.set(keyHash, { ids, expiresAt: Date.now() + CACHE_TTL_MS });
        openaiLastKnownGood.set(keyHash, ids);
        return selected;
      }
    }
  } catch {
    // Fall through to lastKnownGood if available
  }

  const lastIds = openaiLastKnownGood.get(keyHash);
  if (Array.isArray(lastIds) && lastIds.length > 0) {
    return filterAndSortOpenAIModels(lastIds, tier);
  }
  return [];
}

export async function chatCompletionWithOpenAIFallback(openai, params, tier = 'fast', opts = {}) {
  const candidates = await getCandidateOpenAIModels(opts.apiKey ?? openai?.apiKey, tier, opts);
  if (candidates.length === 0) {
    throw new Error('No live OpenAI models available');
  }
  let lastErr = null;
  for (const modelId of candidates) {
    try {
      const completion = await openai.chat.completions.create({ ...params, model: modelId });
      return { completion, modelUsed: modelId };
    } catch (err) {
      lastErr = err;
      if (isModelNotFoundError(err)) {
        blacklistModel('openai', modelId);
        continue;
      }
      const msg = String(err?.message || '').toLowerCase();
      if (msg.includes('model')) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('All live OpenAI models failed');
}
