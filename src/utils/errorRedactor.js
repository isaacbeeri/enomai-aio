export const SAFE_ENGINE_UNAVAILABLE_TEXT = 'Engine unavailable this run';

const RAW_PROVIDER_ERROR_RE = /\[GoogleGenerativeAI Error\]|generativelanguage\.googleapis\.com|api\s*key\s*(?:was\s+)?reported\s+as\s+leaked|API_KEY_INVALID|API_KEY_SERVICE_BLOCKED|invalid\s+x-api-key|AIza[0-9A-Za-z_-]{16,}|sk-[A-Za-z0-9_-]{16,}|credit balance is too low|insufficient_quota|403\s+Forbidden[^\n]{0,120}(?:api|key|gemini|generativelanguage|anthropic|openai)/i;

export function containsRawProviderError(input) {
  return RAW_PROVIDER_ERROR_RE.test(String(input || ''));
}

/**
 * Redacts raw LLM provider SDK errors, endpoints, and leaked/invalid API key notices
 * so internal diagnostics never render in customer-facing PDFs or UI cards.
 */
export function redactSensitiveProviderErrors(input, fallback = SAFE_ENGINE_UNAVAILABLE_TEXT) {
  if (input === null || input === undefined) return '';
  let str = String(input);
  if (!str) return '';

  // Scrub explicit API key tokens first
  str = str
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
    .replace(/sk-(?:proj-|ant-)?[A-Za-z0-9_-]{16,}/g, '[REDACTED_KEY]');

  if (!RAW_PROVIDER_ERROR_RE.test(str) && !str.includes('[REDACTED_KEY]')) {
    return str;
  }

  // Replace entire line/clause containing raw provider SDK error details with safe message
  const cleanedLines = str
    .split(/\r?\n/)
    .map((line) => (RAW_PROVIDER_ERROR_RE.test(line) || line.includes('[REDACTED_KEY]') ? fallback : line));
  return cleanedLines.join('\n');
}
