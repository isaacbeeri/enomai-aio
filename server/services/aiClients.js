import dns from 'node:dns';
import OpenAI from 'openai';

try {
  dns.setDefaultResultOrder?.('ipv4first');
} catch {
  // Ignore on runtimes without setDefaultResultOrder
}

/**
 * Strips whitespace, literal escaped newlines, quotes, BOM, and non-printable
 * bytes from Secret Manager / env API keys so HTTP Headers never throw ERR_INVALID_CHAR.
 */
export function cleanApiKey(raw) {
  return String(raw || '')
    .replace(/\\r|\\n/g, '')
    .replace(/["'\s\r\n]+/g, '')
    .replace(/[^\x21-\x7E]/g, '');
}

/**
 * Uses Node 20 native Web fetch while stripping legacy node-fetch hints and
 * manual content-length headers that cause undici UND_ERR_INVALID_ARG.
 */
function cleanFetch(url, init = {}) {
  const { agent: _ignoredAgent, headers, ...rest } = init || {};
  const cleanedHeaders = {};
  if (headers && typeof headers === 'object') {
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() !== 'content-length') {
        cleanedHeaders[k] = v;
      }
    }
  }
  return globalThis.fetch(url, { ...rest, headers: cleanedHeaders });
}

/**
 * Creates a sanitized OpenAI SDK client backed by Node's native Web fetch.
 */
export function createOpenAIClient(rawKey = process.env.OPENAI_API_KEY, opts = {}) {
  const apiKey = cleanApiKey(rawKey);
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY environment variable is not configured');
  }
  return new OpenAI({
    apiKey,
    fetch: cleanFetch,
    timeout: opts.timeout ?? 45000,
    maxRetries: opts.maxRetries ?? 2,
  });
}

/**
 * Formats an AI SDK error with the deep cause chain when present.
 */
export function formatAiError(err) {
  const parts = [];
  let cur = err;
  for (let i = 0; i < 4 && cur; i++) {
    const msg = cur.message ? String(cur.message) : '';
    const code = cur.code ? String(cur.code) : '';
    const piece = msg && code && !msg.includes(code) ? `${msg} (${code})` : (msg || code);
    if (piece && !parts.includes(piece)) {
      parts.push(piece);
    }
    cur = cur.cause;
  }
  return parts.join(' -> ') || 'Unknown AI provider error';
}
