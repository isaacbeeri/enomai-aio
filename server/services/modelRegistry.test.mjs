import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCandidateGeminiModels,
  getCandidateOpenAIModels,
  selectPublicGeminiModels,
  blacklistModel,
  isModelBlacklisted,
  isModelNotFoundError,
  clearModelRegistryCaches,
} from './modelRegistry.js';

test('1. getCandidateGeminiModels reads from live /v1beta/models list and ranks newest GA flash first without hardcoded 2.5 models', async () => {
  clearModelRegistryCaches();
  const mockFetch = async () => ({
    ok: true,
    json: async () => ({
      models: [
        { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.6-flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.7-flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/embedding-001', supportedGenerationMethods: ['embedContent'] },
      ],
    }),
  });

  const models = await getCandidateGeminiModels('synthetic-gemini-key-1', 'fast', { fetchFn: mockFetch });
  assert.deepEqual(models, ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-2.5-flash']);
});

test('2. blacklistModel immediately excludes 404/retired models from cached candidate lists', async () => {
  clearModelRegistryCaches();
  const mockFetch = async () => ({
    ok: true,
    json: async () => ({
      models: [
        { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.7-flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
      ],
    }),
  });

  const initial = await getCandidateGeminiModels('synthetic-gemini-key-2', 'fast', { fetchFn: mockFetch });
  assert.equal(initial[0], 'gemini-3.8-flash');

  blacklistModel('gemini', 'gemini-3.8-flash');
  blacklistModel('gemini', 'models/gemini-2.5-flash');
  assert.equal(isModelBlacklisted('gemini', 'gemini-3.8-flash'), true);
  assert.equal(isModelBlacklisted('gemini', 'gemini-2.5-flash'), true);

  const afterBlacklist = await getCandidateGeminiModels('synthetic-gemini-key-2', 'fast', { fetchFn: mockFetch });
  assert.deepEqual(afterBlacklist, ['gemini-3.7-flash']);
});

test('3. Returns empty array (never hardcoded retired model names) when live list fails or all models are blacklisted', async () => {
  clearModelRegistryCaches();
  const failingFetch = async () => ({ ok: false, status: 503, json: async () => ({}) });

  const geminiEmpty = await getCandidateGeminiModels('synthetic-gemini-key-3', 'fast', { fetchFn: failingFetch });
  const openaiEmpty = await getCandidateOpenAIModels('synthetic-openai-key-3', 'fast', { fetchFn: failingFetch });
  assert.deepEqual(geminiEmpty, []);
  assert.deepEqual(openaiEmpty, []);

  blacklistModel('gemini', 'gemini-3.8-flash');
  assert.deepEqual(selectPublicGeminiModels([{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }]), []);
});

test('4. isModelNotFoundError detects 404 and retired-model responses', () => {
  assert.equal(isModelNotFoundError({ status: 404, message: 'Not Found' }), true);
  assert.equal(isModelNotFoundError(new Error('[404 Not Found] This model models/gemini-2.5-flash is no longer available to new users')), true);
  assert.equal(isModelNotFoundError(new Error('Gemini request timed out after 28000ms')), false);
});
