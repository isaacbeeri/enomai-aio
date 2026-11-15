import { GoogleGenerativeAI } from '@google/generative-ai';
import { cleanApiKey, createOpenAIClient } from './aiClients.js';
import { getCandidateClaudeModels } from './claudeService.js';
import { getCandidateGeminiModels, getCandidateOpenAIModels } from './modelRegistry.js';
import dotenv from 'dotenv';
dotenv.config();

/**
 * Validates and verifies that the model response is authentic, non-empty,
 * not an error or refusal message, and meets formatting requirements for social posts.
 */
export function validateAndVerifyDraft(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return { valid: false, reason: 'Empty or non-string response from model' };
  }

  // Strip markdown code fences if model wrapped response in ```
  let cleaned = rawText
    .replace(/^```(?:markdown|text|json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  // Strip outer quotes if enclosed
  if ((cleaned.startsWith('"') && cleaned.endsWith('"')) || (cleaned.startsWith("'") && cleaned.endsWith("'"))) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  if (cleaned.length < 30) {
    return { valid: false, reason: `Response too short (${cleaned.length} chars; minimum 30 required)` };
  }

  const lower = cleaned.toLowerCase();
  const refusalPatterns = [
    'i cannot fulfill',
    'i am unable to',
    'as an ai language model',
    'as an ai, i cannot',
    '[googlegenerativeai error]',
    'service unavailable',
    'error fetching from',
    'rate limit exceeded',
    'quota exceeded'
  ];

  for (const pattern of refusalPatterns) {
    if (lower.includes(pattern)) {
      return { valid: false, reason: `Response contains refusal or error pattern: "${pattern}"` };
    }
  }

  return { valid: true, text: cleaned };
}

/**
 * Helper to execute an async promise with a per-request timeout
 */
function withTimeout(promise, ms, modelName) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Model ${modelName} call timed out after ${Math.round(ms / 1000)}s`));
    }, ms);

    promise
      .then(res => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch(err => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Clean error message for user-friendly diagnostic reporting
 */
function cleanErrorMessage(err) {
  if (!err) return 'Unknown error';
  const msg = err.message || String(err);

  if (msg.includes('503') || msg.includes('Service Unavailable') || msg.includes('high demand')) {
    return '503 Service Unavailable (model experiencing high demand)';
  }
  if (msg.includes('429') || msg.includes('ResourceExhausted') || msg.includes('quota')) {
    return '429 Rate Limit / Quota Exceeded';
  }
  if (msg.includes('402') || msg.includes('Payment Required') || msg.includes('credits are depleted')) {
    return '402 Prepayment Credits Depleted';
  }
  if (msg.includes('404') || msg.includes('not found')) {
    return '404 Model Not Found / Deprecated';
  }
  if (msg.includes('400') && msg.includes('credit balance')) {
    return '400 Insufficient API credit balance';
  }
  if (msg.includes('timed out')) {
    return 'Timed out waiting for response';
  }
  // Shorten general errors
  return msg.replace(/https?:\/\/[^\s]+/g, '').replace(/\[GoogleGenerativeAI Error\]:\s*/gi, '').trim().slice(0, 120);
}

/**
 * Generate a validated and verified post draft with automatic multi-model fallback
 * and a strict 90-second overall timeout.
 */
export async function generateValidatedSocialDraft({
  userTopic,
  chosen = null,
  linkToShare,
  startTime = Date.now(),
  totalTimeoutMs = 90000
}) {
  const systemPrompt = `You are a professional social media manager.
Your mandate is to write a compelling, scroll-stopping LinkedIn post strictly focused on the following topic:

TOPIC / ADMIN INSTRUCTIONS:
"${userTopic}"

${chosen ? `Source Article to Feature & Link:
Title: ${chosen.title}
Link: ${linkToShare}
Snippet / Summary: ${chosen.snippet}` : `Feature Link: ${linkToShare}`}

Your task:
1. The commentary MUST be 100% focused on the topic: "${userTopic}". Do NOT write about unrelated topics (such as GEO or SEO) unless the topic specifically mentions them.
2. Write a short, scroll-stopping hook (1-2 sentences max) that introduces the key outcome or insight.
3. Keep the text brief and concise (maximum 60-80 words) to ensure high readability.
4. Do NOT output the URL inside the text commentary itself (the link is attached separately).
5. Append relevant hashtags at the very end of the post.
6. Output ONLY the commentary text. Do not include intros, outros, markdown block wrappers, or explanation.`;

  const attempts = [];
  const geminiKey = cleanApiKey(process.env.GEMINI_API_KEY);
  const openaiKey = cleanApiKey(process.env.OPENAI_API_KEY);
  const anthropicKey = cleanApiKey(process.env.ANTHROPIC_API_KEY);
  const [geminiModelIds, openaiModelIds, claudeModelIds] = await Promise.all([
    geminiKey ? getCandidateGeminiModels(geminiKey, 'fast').then(m => m.slice(0, 2)) : Promise.resolve([]),
    openaiKey ? getCandidateOpenAIModels(openaiKey, 'fast').then(m => m.slice(0, 2)) : Promise.resolve([]),
    anthropicKey ? getCandidateClaudeModels(anthropicKey).then(m => m.slice(0, 3)) : Promise.resolve([]),
  ]);

  // Candidate models across all configured providers using latest discovered versions
  const candidates = [
    ...geminiModelIds.map(id => ({ provider: 'gemini', model: id, label: `Google ${id}` })),
    ...openaiModelIds.map(id => ({ provider: 'openai', model: id, label: `OpenAI ${id}` })),
    ...claudeModelIds.map(id => ({ provider: 'anthropic', model: id, label: `Anthropic ${id}` })),
  ];

  let genAI = null;
  if (geminiKey) {
    try { genAI = new GoogleGenerativeAI(geminiKey); } catch (e) { /* ignore */ }
  }

  let openai = null;
  if (openaiKey) {
    try { openai = createOpenAIClient(openaiKey); } catch (e) { /* ignore */ }
  }

  let anthropic = null;
  if (anthropicKey) {
    try {
      const anthropicModule = await import('@anthropic-ai/sdk');
      const Anthropic = anthropicModule.default || anthropicModule.Anthropic || anthropicModule;
      anthropic = new Anthropic({ apiKey: anthropicKey });
    } catch (e) { /* ignore */ }
  }

  const skippedProviders = new Set();

  for (const candidate of candidates) {
    const elapsed = Date.now() - startTime;
    const remainingMs = totalTimeoutMs - elapsed;

    if (remainingMs <= 1000) {
      console.warn(`[MULTI-MODEL DRAFT] Overall timeout reached (${Math.round(elapsed / 1000)}s elapsed). Halting attempts.`);
      break;
    }

    // Skip candidate if provider credentials not configured or provider failed at billing/key level
    if (skippedProviders.has(candidate.provider)) continue;
    if (candidate.provider === 'gemini' && !genAI) continue;
    if (candidate.provider === 'openai' && !openai) continue;
    if (candidate.provider === 'anthropic' && !anthropic) continue;

    const perAttemptTimeout = Math.min(22000, remainingMs);
    console.log(`[MULTI-MODEL DRAFT] Attempting model: ${candidate.label} (${candidate.model}) with ${Math.round(perAttemptTimeout / 1000)}s timeout budget...`);

    try {
      let rawText = '';

      if (candidate.provider === 'gemini') {
        const modelInstance = genAI.getGenerativeModel({ model: candidate.model });
        const callPromise = modelInstance.generateContent(systemPrompt);
        const result = await withTimeout(callPromise, perAttemptTimeout, candidate.model);
        rawText = result?.response?.text() || '';
      } else if (candidate.provider === 'openai') {
        const callPromise = openai.chat.completions.create({
          model: candidate.model,
          messages: [{ role: 'user', content: systemPrompt }],
          max_tokens: 300,
          temperature: 0.7
        });
        const completion = await withTimeout(callPromise, perAttemptTimeout, candidate.model);
        rawText = completion?.choices?.[0]?.message?.content || '';
      } else if (candidate.provider === 'anthropic') {
        const callPromise = anthropic.messages.create({
          model: candidate.model,
          max_tokens: 300,
          messages: [{ role: 'user', content: systemPrompt }]
        });
        const msg = await withTimeout(callPromise, perAttemptTimeout, candidate.model);
        rawText = msg?.content?.[0]?.text || '';
      }

      // Verification & Validation check
      const validation = validateAndVerifyDraft(rawText);
      if (validation.valid) {
        console.log(`[MULTI-MODEL DRAFT] SUCCESS: Validated and verified response received from ${candidate.label}.`);
        return {
          success: true,
          suggestion: validation.text,
          modelUsed: candidate.model,
          modelLabel: candidate.label,
          provider: candidate.provider,
          attempts
        };
      } else {
        console.warn(`[MULTI-MODEL DRAFT] Model ${candidate.label} returned unvalidated output: ${validation.reason}. Falling back...`);
        attempts.push({
          model: candidate.model,
          label: candidate.label,
          provider: candidate.provider,
          reason: `Validation failed: ${validation.reason}`
        });
      }
    } catch (err) {
      const rawMsg = String(err?.message || '');
      const cleanReason = cleanErrorMessage(err);
      console.warn(`[MULTI-MODEL DRAFT] Model ${candidate.label} failed: ${cleanReason}. Automatically falling back to next model...`);
      attempts.push({
        model: candidate.model,
        label: candidate.label,
        provider: candidate.provider,
        reason: cleanReason
      });
      if (
        rawMsg.includes('402') ||
        rawMsg.includes('Payment Required') ||
        rawMsg.includes('credits are depleted') ||
        rawMsg.includes('API_KEY_INVALID') ||
        rawMsg.includes('insufficient_quota') ||
        rawMsg.includes('credit balance')
      ) {
        skippedProviders.add(candidate.provider);
      }
    }
  }

  // If we reach here, either the 90s timeout was hit or all models failed
  const totalElapsed = Date.now() - startTime;
  const isTimeout = totalElapsed >= totalTimeoutMs || (totalTimeoutMs - totalElapsed <= 1500);

  const formattedReasons = attempts.length > 0
    ? attempts.map(a => `${a.label}: ${a.reason}`).join('; ')
    : 'No AI model providers were reachable.';

  const timeoutNote = isTimeout ? `Timed out after ${Math.round(totalElapsed / 1000)} seconds (90s limit). ` : '';
  const finalReasonMessage = `There is currently no reply. Reason: ${timeoutNote}${formattedReasons}`;

  return {
    success: false,
    timeout: isTimeout,
    error: finalReasonMessage,
    reason: formattedReasons,
    attempts
  };
}
