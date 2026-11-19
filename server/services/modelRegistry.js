import crypto from 'node:crypto';
import { cleanApiKey } from './aiClients.js';

const CACHE_TTL_MS = 15 * 60 * 1000;
const geminiModelsCache = new Map();
const openaiModelsCache = new Map();

export const GEMINI_FALLBACK_FAST = ['gemini-2.5-flash', 'gemini-2.5-pro'];
export const GEMINI_FALLBACK_PRO = ['gemini-2.5-pro', 'gemini-2.5-flash'];
export const OPENAI_FALLBACK_FAST = ['gpt-4.1-mini', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4o'];
export const OPENAI_FALLBACK_PRO = ['gpt-4.1', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4o-mini'];

function parseVersionTuple(id) {
  const m = String(id || '').match(/(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  if (!m) return [0, 0, 0];
  return [Number(m[1] || 0), Number(m[2] || 0), Number(m[3] || 0)];
}

const PUBLIC_GA_GEMINI_RE = /^gemini-\d+(?:\.\d+)?-(?:flash|pro|flash-lite)(?:-\d{3})?$/i;
const EXCLUDED_GEMINI_RE = /argon|bison|gecko|unicorn|preview|exp|custom|tuned|thinking|audio|live|tts|imagen|veo|embedding|aqa|robotics|computer-use|latest/i;

export function isRecognizedPublicGeminiModelId(id) {
  const clean = String(id || '').replace(/^models\//, '').trim();
  return PUBLIC_GA_GEMINI_RE.test(clean) && !EXCLUDED_GEMINI_RE.test(clean);
}

function scoreGeminiModel(id, tier = 'fast') {
  const s = String(id || '').toLowerCase();
  if (!isRecognizedPublicGeminiModelId(s)) return -10000;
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
  return score;
}

export function selectPublicGeminiModels(rawModelEntries = [], tier = 'fast') {
  const fallback = tier === 'pro' ? [...GEMINI_FALLBACK_PRO] : [...GEMINI_FALLBACK_FAST];
  const eligible = [];
  for (const entry of rawModelEntries) {
    const id = typeof entry === 'string'
      ? entry.replace(/^models\//, '').trim()
      : String(entry?.name || '').replace(/^models\//, '').trim();
    const methods = typeof entry === 'string'
      ? ['generateContent']
      : (Array.isArray(entry?.supportedGenerationMethods) ? entry.supportedGenerationMethods : []);
    if (methods.includes('generateContent') && isRecognizedPublicGeminiModelId(id)) {
      eligible.push(id);
    }
  }
  if (eligible.length === 0) return fallback;
  const eligibleSet = new Set(eligible);
  const preferredCurated = fallback.filter((id) => eligibleSet.has(id));
  const sortedOther = [...eligibleSet]
    .filter((id) => !preferredCurated.includes(id))
    .sort((a, b) => scoreGeminiModel(b, tier) - scoreGeminiModel(a, tier));
  return [...new Set([...preferredCurated, ...sortedOther.slice(0, 3), ...fallback])];
}

export async function getCandidateGeminiModels(rawKey = process.env.GEMINI_API_KEY, tier = 'fast') {
  const fallback = tier === 'pro' ? [...GEMINI_FALLBACK_PRO] : [...GEMINI_FALLBACK_FAST];
  const apiKey = cleanApiKey(rawKey);
  if (!apiKey) return fallback;

  const keyHash = `${tier}:${crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 12)}`;
  const cached = geminiModelsCache.get(keyHash);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.models;
  }

  try {
    const res = await globalThis.fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (res.ok) {
      const body = await res.json();
      const models = Array.isArray(body?.models) ? body.models : [];
      const merged = selectPublicGeminiModels(models, tier);
      if (merged.length > 0) {
        geminiModelsCache.set(keyHash, { models: merged, expiresAt: Date.now() + CACHE_TTL_MS });
        return merged;
      }
    }
  } catch {
    // Fall back to curated defaults
  }

  geminiModelsCache.set(keyHash, { models: fallback, expiresAt: Date.now() + 60_000 });
  return fallback;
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

export async function getCandidateOpenAIModels(rawKey = process.env.OPENAI_API_KEY, tier = 'fast') {
  const fallback = tier === 'pro' ? [...OPENAI_FALLBACK_PRO] : [...OPENAI_FALLBACK_FAST];
  const apiKey = cleanApiKey(rawKey);
  if (!apiKey) return fallback;

  const keyHash = `${tier}:${crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 12)}`;
  const cached = openaiModelsCache.get(keyHash);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.models;
  }

  try {
    const res = await globalThis.fetch('https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const body = await res.json();
      const ids = Array.isArray(body?.data) ? body.data.map((m) => m?.id).filter(Boolean) : [];
      const eligible = ids.filter((id) =>
        /^gpt-(?:4o|4\.[1-9]|5)/i.test(id) &&
        !/realtime|audio|transcribe|tts|image|search|codex|instruct|preview|chat-latest/i.test(id)
      );
      if (eligible.length > 0) {
        const sorted = [...new Set(eligible)].sort((a, b) => scoreOpenAIModel(b, tier) - scoreOpenAIModel(a, tier));
        const merged = [...new Set([...sorted.slice(0, 4), ...fallback])];
        openaiModelsCache.set(keyHash, { models: merged, expiresAt: Date.now() + CACHE_TTL_MS });
        return merged;
      }
    }
  } catch {
    // Fall back to curated defaults
  }

  openaiModelsCache.set(keyHash, { models: fallback, expiresAt: Date.now() + 60_000 });
  return fallback;
}

export async function chatCompletionWithOpenAIFallback(openai, params, tier = 'fast') {
  const candidates = await getCandidateOpenAIModels(undefined, tier);
  let lastErr = null;
  for (const modelId of candidates) {
    try {
      const completion = await openai.chat.completions.create({ ...params, model: modelId });
      return { completion, modelUsed: modelId };
    } catch (err) {
      lastErr = err;
      const msg = String(err?.message || '').toLowerCase();
      if (err?.status === 404 || msg.includes('model') || msg.includes('does not exist') || msg.includes('not found')) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('All OpenAI candidate models failed');
}
