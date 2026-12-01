import test from 'node:test';
import assert from 'node:assert/strict';
import { redactSensitiveProviderErrors, SAFE_ENGINE_UNAVAILABLE_TEXT } from '../../src/utils/errorRedactor.js';
import { validateAndVerifyActionSolution } from './solutionValidator.js';
import { detectAbsenceClaim } from './qaAuditAnalyzer.js';

test('1. Exec Brief PDF redactor strips raw Gemini API-key-leak errors and key tokens', () => {
  const rawLeak = '[GoogleGenerativeAI Error]: Error fetching from https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent: [403 Forbidden] Your API key was reported as leaked. Please use another API key.';
  const cleaned = redactSensitiveProviderErrors(rawLeak);
  assert.equal(cleaned, SAFE_ENGINE_UNAVAILABLE_TEXT);
  assert.ok(!cleaned.includes('leaked'));
  assert.ok(!cleaned.includes('generativelanguage.googleapis.com'));

  const withSyntheticKey = 'Upstream failure with ' + ['AIza', 'SySyntheticTestKey', '000000000000000'].join('') + ' detected';
  const cleanedKey = redactSensitiveProviderErrors(withSyntheticKey);
  assert.equal(cleanedKey, SAFE_ENGINE_UNAVAILABLE_TEXT);
  assert.ok(!cleanedKey.includes('AIzaSy'));

  const normalText = 'Observed in Static HTML: 3 JSON-LD blocks detected on nvidia.com.';
  assert.equal(redactSensitiveProviderErrors(normalText), normalText);
});

test('2. Code-fix validator rejects invented facts across parameter types and accepts grounded facts', () => {
  // Ungrounded LinkedIn sameAs in eeat_knowledge_graph
  const fakeSameAs = validateAndVerifyActionSolution(
    {
      code_content: `<script type="application/ld+json">
{"@context":"https://schema.org","@type":"Organization","name":"Acme","url":"https://acme.test/","sameAs":["https://www.linkedin.com/company/acme-fabricated"]}
</script>`,
    },
    {
      paramId: 'eeat_knowledge_graph',
      url: 'https://acme.test',
      companyName: 'Acme',
      canonicalUrl: 'https://acme.test',
      entityGrounding: { same_as_links: [] },
    }
  );
  assert.equal(fakeSameAs.valid, false);
  assert.ok(fakeSameAs.errors.some((e) => e.includes('sameAs')));

  // Grounded LinkedIn sameAs passes
  const groundedSameAs = validateAndVerifyActionSolution(
    {
      code_content: `<script type="application/ld+json">
{"@context":"https://schema.org","@type":"Organization","name":"Acme","url":"https://acme.test/","sameAs":["https://www.linkedin.com/company/acme-official"]}
</script>`,
    },
    {
      paramId: 'eeat_knowledge_graph',
      url: 'https://acme.test',
      companyName: 'Acme',
      canonicalUrl: 'https://acme.test',
      entityGrounding: { same_as_links: ['https://www.linkedin.com/company/acme-official'] },
    }
  );
  assert.equal(groundedSameAs.valid, true, `Expected grounded schema to pass, got: ${groundedSameAs.errors.join('; ')}`);

  // Invented founding year & pricing in aio_extractability
  const fakeAio = validateAndVerifyActionSolution(
    {
      code_content: '<section><h2>What is Acme?</h2><p>Acme was founded in 2012 on acme.test and starts at $49/month.</p></section>',
    },
    {
      paramId: 'aio_extractability',
      url: 'https://acme.test',
      companyName: 'Acme',
      canonicalUrl: 'https://acme.test',
      entityGrounding: {},
    }
  );
  assert.equal(fakeAio.valid, false);

  // Fabricated /assets/analytics-bundle.js in core_web_vitals
  const fakeBundle = validateAndVerifyActionSolution(
    {
      code_content: '<script src="https://acme.test/assets/analytics-bundle.js" defer></script>',
    },
    {
      paramId: 'core_web_vitals',
      url: 'https://acme.test',
      companyName: 'Acme',
      canonicalUrl: 'https://acme.test',
      entityGrounding: {},
    }
  );
  assert.equal(fakeBundle.valid, false);
  assert.ok(fakeBundle.errors.some((e) => e.includes('analytics-bundle.js')));
});

test('3. detectAbsenceClaim catches false no-pricing statements in English, Hebrew, and Mandarin without false positives', () => {
  assert.equal(detectAbsenceClaim('Acme has no public pricing on its website.').isAbsenceClaim, true);
  assert.equal(detectAbsenceClaim('NVIDIA does not publicly disclose pricing for enterprise plans.').isAbsenceClaim, true);
  assert.equal(detectAbsenceClaim('Pricing is unavailable on the crawled pages.').isAbsenceClaim, true);
  assert.equal(detectAbsenceClaim('החברה אינה מפרסמת מחירים באתר.').isAbsenceClaim, true);
  assert.equal(detectAbsenceClaim('מחירים אינם זמינים בעמודים שנסרקו.').isAbsenceClaim, true);
  assert.equal(detectAbsenceClaim('该网站未公开具体价格信息。').isAbsenceClaim, true);
  assert.equal(detectAbsenceClaim('价格未列出，请联系销售团队。').isAbsenceClaim, true);

  // Valid grounded pricing answers should NOT trigger absence claim
  assert.equal(detectAbsenceClaim('Starter plans begin at $29 per month and include 5 seats.').isAbsenceClaim, false);
  assert.equal(detectAbsenceClaim('NVIDIA 提供面向数据中心与企业客户的 AI 计算平台和软件套件。').isAbsenceClaim, false);
});
