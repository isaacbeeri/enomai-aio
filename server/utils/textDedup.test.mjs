import test from 'node:test';
import assert from 'node:assert/strict';
import { getJaccardSimilarity, tokenizeForDedup } from './textDedup.js';

test('1. Distinct Mandarin questions sharing the same English brand name are NOT duplicates', () => {
  const q1 = 'NVIDIA 的核心人工智能服务是什么？';
  const q2 = '关于 NVIDIA 公司的发展历史和全球业务有哪些信息？';
  const q3 = 'NVIDIA 如何为企业级数据中心提供加速计算解决方案？';

  const sim12 = getJaccardSimilarity(q1, q2);
  const sim13 = getJaccardSimilarity(q1, q3);
  const sim23 = getJaccardSimilarity(q2, q3);

  assert.ok(sim12 < 0.35, `Expected distinct Mandarin questions to have low similarity, got ${sim12}`);
  assert.ok(sim13 < 0.35, `Expected distinct Mandarin questions to have low similarity, got ${sim13}`);
  assert.ok(sim23 < 0.35, `Expected distinct Mandarin questions to have low similarity, got ${sim23}`);
});

test('2. Identical and punctuation/whitespace-variant Mandarin questions ARE detected as duplicates', () => {
  const q1 = 'NVIDIA 的核心人工智能服务是什么？';
  const q2 = 'NVIDIA的核心人工智能服务是什么';
  const sim = getJaccardSimilarity(q1, q2);
  assert.ok(sim >= 0.85, `Expected near-identical Mandarin questions >= 0.85, got ${sim}`);
});

test('3. Distinct Hebrew questions sharing the same English brand name are NOT duplicates', () => {
  const q1 = 'מהם השירותים המרכזיים שמספקת NVIDIA ללקוחות ארגוניים?';
  const q2 = 'מי הקים את חברת NVIDIA ומהו תחום הפעילות שלה?';
  const sim = getJaccardSimilarity(q1, q2);
  assert.ok(sim < 0.35, `Expected distinct Hebrew questions to have low similarity, got ${sim}`);
});

test('4. Identical and niqqud-variant Hebrew questions ARE detected as duplicates', () => {
  const q1 = 'מהם השירותים המרכזיים של NVIDIA?';
  const q2 = 'מָהֵם הַשֵּׁירוּתִים הַמֶּרְכָּזִיִּים שֶׁל NVIDIA';
  const sim = getJaccardSimilarity(q1, q2);
  assert.ok(sim >= 0.85, `Expected Hebrew niqqud variant >= 0.85, got ${sim}`);
});

test('5. English deduplication distinguishes distinct vs near-duplicate questions', () => {
  const distinct = getJaccardSimilarity(
    'What GPU architectures does NVIDIA offer for data centers?',
    'Where is NVIDIA headquartered and when was it founded?'
  );
  const dup = getJaccardSimilarity(
    'What GPU architectures does NVIDIA offer for data centers?',
    'What GPU architectures does NVIDIA offer for data centers'
  );
  assert.ok(distinct < 0.35, `Expected distinct English < 0.35, got ${distinct}`);
  assert.equal(dup, 1);
  assert.ok(tokenizeForDedup('NVIDIA的核心服务').includes('nvidia'));
  assert.ok(tokenizeForDedup('NVIDIA的核心服务').includes('核心'));
});
