const NO_SPACE_SCRIPT_RE = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u0E00-\u0E7F\u0E80-\u0EFF\u1000-\u109F\u1780-\u17FF]/;
const NO_SPACE_RUN_RE = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u0E00-\u0E7F\u0E80-\u0EFF\u1000-\u109F\u1780-\u17FF]+|[^\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u0E00-\u0E7F\u0E80-\u0EFF\u1000-\u109F\u1780-\u17FF]+/g;
const DIACRITICS_RE = /[\u0591-\u05C7\u064B-\u065F\u0670\p{Mn}]/gu;
const WORD_OR_NUM_RUN_RE = /[\p{L}\p{N}]+/gu;

/**
 * Tokenizes Unicode text for deduplication:
 * - NFKC-normalizes, lowercases, and strips combining diacritics/niqqud.
 * - Emits word tokens for spaced scripts (Latin, Hebrew, Arabic, Cyrillic, etc.).
 * - Emits character bigrams for contiguous no-space script segments (Mandarin/CJK, Japanese kana, Thai, etc.).
 */
export function tokenizeForDedup(str) {
  const normalized = String(str || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(DIACRITICS_RE, '');

  const runs = normalized.match(WORD_OR_NUM_RUN_RE);
  if (!runs) return [];

  const tokens = [];
  for (const run of runs) {
    if (!NO_SPACE_SCRIPT_RE.test(run)) {
      tokens.push(run);
      continue;
    }
    const segments = run.match(NO_SPACE_RUN_RE) || [];
    for (const seg of segments) {
      if (NO_SPACE_SCRIPT_RE.test(seg)) {
        const chars = Array.from(seg);
        if (chars.length <= 1) {
          if (chars[0]) tokens.push(chars[0]);
        } else {
          for (let i = 0; i < chars.length - 1; i++) {
            tokens.push(chars[i] + chars[i + 1]);
          }
        }
      } else if (seg) {
        tokens.push(seg);
      }
    }
  }
  return tokens;
}

/**
 * Computes Unicode-aware Jaccard similarity (0..1) between two strings.
 */
export function getJaccardSimilarity(str1, str2) {
  const words1 = new Set(tokenizeForDedup(str1));
  const words2 = new Set(tokenizeForDedup(str2));

  const union = new Set([...words1, ...words2]);
  if (union.size === 0) return 0;

  let intersectionCount = 0;
  for (const tok of words1) {
    if (words2.has(tok)) intersectionCount++;
  }
  return intersectionCount / union.size;
}
