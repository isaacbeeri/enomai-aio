import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePageSpeedResponse, fetchPageSpeedInsights } from './psiService.js';
import { computeSignalBasedGoogleParameter, normalizeGoogleAuditResult, CANONICAL_GOOGLE_PARAMETERS } from './geminiService.js';

function buildRealisticPsiPayload({ includeCrux = true, runtimeError = null, httpStatusScore = 1 } = {}) {
  return {
    ...(includeCrux
      ? {
          loadingExperience: {
            overall_category: 'AVERAGE',
            metrics: {
              INTERACTION_TO_NEXT_PAINT: { percentile: 185, category: 'FAST' },
              CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 8, category: 'FAST' },
              LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2400, category: 'FAST' },
              FIRST_CONTENTFUL_PAINT_MS: { percentile: 1350, category: 'FAST' },
              EXPERIMENTAL_TIME_TO_FIRST_BYTE: { percentile: 420, category: 'FAST' },
            },
          },
        }
      : {}),
    lighthouseResult: {
      requestedUrl: 'https://www.airfrance.fr/',
      finalUrl: 'https://wwws.airfrance.fr/',
      finalDisplayedUrl: 'https://wwws.airfrance.fr/',
      fetchTime: '2026-11-22T08:00:00.000Z',
      lighthouseVersion: '12.2.0',
      ...(runtimeError ? { runtimeError } : {}),
      categories: {
        performance: { score: 0.78 },
        seo: { score: 0.92 },
        accessibility: { score: 0.88 },
      },
      audits: {
        'http-status-code': { id: 'http-status-code', title: 'Page has successful HTTP status code', score: httpStatusScore, displayValue: httpStatusScore === 0 ? '403' : '200' },
        'is-crawlable': { id: 'is-crawlable', title: 'Page isn’t blocked from indexing', score: 1 },
        'robots-txt': { id: 'robots-txt', title: 'robots.txt is valid', score: 1 },
        'document-title': { id: 'document-title', title: 'Document has a <title> element', score: 1 },
        'meta-description': { id: 'meta-description', title: 'Document has a meta description', score: 1 },
        canonical: { id: 'canonical', title: 'Document has a valid rel=canonical', score: 1 },
        viewport: { id: 'viewport', title: 'Has a <meta name="viewport"> tag', score: 1 },
        'crawlable-anchors': { id: 'crawlable-anchors', title: 'Links are crawlable', score: 1 },
        'link-text': {
          id: 'link-text',
          title: 'Links have descriptive text',
          score: 0,
          details: {
            items: [
              { text: 'Click here', href: 'https://wwws.airfrance.fr/offers' },
              { text: 'More', href: 'https://wwws.airfrance.fr/info' },
            ],
          },
        },
        hreflang: { id: 'hreflang', title: 'Document has a valid hreflang', score: 1 },
        'image-alt': {
          id: 'image-alt',
          title: 'Image elements have [alt] attributes',
          score: 0,
          details: {
            items: [
              { node: { snippet: '<img src="/hero.jpg">', selector: 'img.hero', nodeLabel: 'img.hero' } },
            ],
          },
        },
        'heading-order': { id: 'heading-order', title: 'Heading elements appear in a sequentially-descending order', score: 1 },
        'landmark-one-main': { id: 'landmark-one-main', title: 'Document has a main landmark', score: 1 },
        'html-has-lang': { id: 'html-has-lang', title: '<html> element has a [lang] attribute', score: 1 },
        'dom-size': { id: 'dom-size', numericValue: 942 },
        'unsized-images': { id: 'unsized-images', title: 'Image elements have explicit width and height', score: 0, details: { items: [{ url: '/a.jpg' }] } },
        'render-blocking-resources': { id: 'render-blocking-resources', title: 'Eliminate render-blocking resources', score: 0.5, details: { items: [{ url: '/app.css' }] } },
        'largest-contentful-paint': { id: 'largest-contentful-paint', title: 'Largest Contentful Paint', score: 0.72, numericValue: 2950 },
        'cumulative-layout-shift': { id: 'cumulative-layout-shift', title: 'Cumulative Layout Shift', score: 0.96, numericValue: 0.04 },
        'total-blocking-time': { id: 'total-blocking-time', title: 'Total Blocking Time', score: 0.85, numericValue: 165 },
        'first-contentful-paint': { id: 'first-contentful-paint', score: 0.82, numericValue: 1420 },
        'speed-index': { id: 'speed-index', score: 0.8, numericValue: 2610 },
        'server-response-time': { id: 'server-response-time', score: 0.9, numericValue: 310 },
      },
    },
  };
}

test('1. parsePageSpeedResponse extracts CrUX field metrics, Lighthouse categories, and SEO audits', () => {
  const res = parsePageSpeedResponse(buildRealisticPsiPayload({ includeCrux: true }), {
    requestedUrl: 'https://www.airfrance.fr/',
    strategy: 'mobile',
  });

  assert.equal(res.ok, true);
  assert.equal(res.telemetry.final_url, 'https://wwws.airfrance.fr/');
  assert.deepEqual(res.telemetry.categories, {
    performance: 78,
    seo: 92,
    accessibility: 88,
  });
  assert.equal(res.telemetry.core_web_vitals.source, 'crux_field');
  assert.equal(res.telemetry.core_web_vitals.inp_ms, 185);
  assert.equal(res.telemetry.core_web_vitals.cls, 0.08);
  assert.equal(res.telemetry.core_web_vitals.lcp_ms, 2400);
  // CrUX sub-scores are all FAST (9.2), blended 0.65 * 9.2 + 0.35 * 7.8 = 8.71 -> 8.7
  assert.equal(res.telemetry.core_web_vitals.cwv_score_10, 8.7);
  assert.equal(res.telemetry.seo_audits.has_main_landmark, true);
  assert.equal(res.telemetry.seo_audits.is_crawlable, true);
  assert.equal(res.telemetry.seo_audits.has_canonical, true);
  assert.equal(res.telemetry.seo_audits.dom_size_elements, 942);
  assert.equal(res.telemetry.seo_audits.missing_alt_count, 1);
  assert.deepEqual(res.telemetry.seo_audits.missing_alt_samples, ['<img src="/hero.jpg">']);
  assert.equal(res.telemetry.seo_audits.generic_link_count, 2);
  assert.deepEqual(res.telemetry.seo_audits.generic_anchor_samples, [
    { text: 'Click here', href: 'https://wwws.airfrance.fr/offers' },
    { text: 'More', href: 'https://wwws.airfrance.fr/info' },
  ]);
  assert.ok(res.telemetry.failed_audits.some((a) => a.id === 'link-text'));
});

test('2. parsePageSpeedResponse falls back to Lighthouse lab metrics when CrUX is absent', () => {
  const res = parsePageSpeedResponse(buildRealisticPsiPayload({ includeCrux: false }), {
    requestedUrl: 'https://www.airfrance.fr/',
    strategy: 'mobile',
  });

  assert.equal(res.ok, true);
  assert.equal(res.telemetry.core_web_vitals.source, 'lighthouse_lab');
  assert.equal(res.telemetry.core_web_vitals.inp_ms, null);
  assert.equal(res.telemetry.core_web_vitals.tbt_ms, 165);
  assert.equal(res.telemetry.core_web_vitals.lcp_ms, 2950);
  assert.equal(res.telemetry.core_web_vitals.cls, 0.04);
  assert.equal(res.telemetry.core_web_vitals.cwv_score_10, 7.8);
});

test('3. parsePageSpeedResponse rejects Lighthouse runtimeError payloads', () => {
  const res = parsePageSpeedResponse(
    buildRealisticPsiPayload({
      runtimeError: { code: 'ERRORED_DOCUMENT_REQUEST', message: 'Status code 403' },
    }),
    { requestedUrl: 'https://blocked.example/' }
  );

  assert.equal(res.ok, false);
  assert.match(res.error, /ERRORED_DOCUMENT_REQUEST/);
});

test('4. parsePageSpeedResponse rejects failing http-status-code audit (score: 0)', () => {
  const res = parsePageSpeedResponse(
    buildRealisticPsiPayload({ httpStatusScore: 0 }),
    { requestedUrl: 'https://blocked.example/' }
  );

  assert.equal(res.ok, false);
  assert.match(res.error, /non-2xx/i);
});

test('5. fetchPageSpeedInsights retries without key on 403 API_KEY_SERVICE_BLOCKED and detects 429 rate limits', async () => {
  const calledUrls = [];
  const retryFetch = async (url) => {
    calledUrls.push(url);
    if (url.includes('key=bad-key')) {
      return {
        ok: false,
        status: 403,
        statusText: 'Forbidden',
        text: async () => JSON.stringify({ error: { message: 'API_KEY_SERVICE_BLOCKED: PageSpeed API disabled' } }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => buildRealisticPsiPayload({ includeCrux: true }),
    };
  };

  const recovered = await fetchPageSpeedInsights('https://www.airfrance.fr/', {
    apiKey: 'bad-key',
    fetchImpl: retryFetch,
    timeoutMs: 10000,
  });
  assert.equal(recovered.ok, true);
  assert.equal(calledUrls.length, 2);
  assert.ok(calledUrls[0].includes('key=bad-key'));
  assert.ok(!calledUrls[1].includes('key='));

  const rateLimitFetch = async () => ({
    ok: false,
    status: 429,
    statusText: 'Too Many Requests',
    text: async () => JSON.stringify({ error: { message: 'Quota exceeded' } }),
  });
  const limited = await fetchPageSpeedInsights('https://www.airfrance.fr/', {
    apiKey: '',
    fetchImpl: rateLimitFetch,
    timeoutMs: 10000,
  });
  assert.equal(limited.ok, false);
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.status, 429);
  assert.match(limited.error, /PAGESPEED_API_KEY not configured/);

  const keyFailThen429Fetch = async (url) => {
    if (url.includes('key=bad-key')) {
      return {
        ok: false,
        status: 403,
        statusText: 'Forbidden',
        text: async () => JSON.stringify({ error: { message: 'API_KEY_SERVICE_BLOCKED: PageSpeed API disabled' } }),
      };
    }
    return {
      ok: false,
      status: 429,
      statusText: 'Too Many Requests',
      text: async () => JSON.stringify({ error: { message: 'Quota exceeded' } }),
    };
  };
  const bothFailed = await fetchPageSpeedInsights('https://www.airfrance.fr/', {
    apiKey: 'bad-key',
    fetchImpl: keyFailThen429Fetch,
    timeoutMs: 10000,
  });
  assert.equal(bothFailed.ok, false);
  assert.equal(bothFailed.rateLimited, true);
  assert.match(bothFailed.error, /Configured PAGESPEED_API_KEY rejected.*403/);
  assert.match(bothFailed.error, /unauthenticated fallback failed.*429/);
});

test('6. geminiService measures core_web_vitals with PSI cwv_score_10 when present and keeps it unmeasured when absent', () => {
  const cwvDef = CANONICAL_GOOGLE_PARAMETERS.find((p) => p.id === 'core_web_vitals');
  const parsed = parsePageSpeedResponse(buildRealisticPsiPayload({ includeCrux: true }), {
    requestedUrl: 'https://www.airfrance.fr/',
    strategy: 'mobile',
  });

  const liveSignalsWithPsi = {
    psi_telemetry: parsed.telemetry,
    entity_grounding: { entity_grounding_score: 65, wikidata_url: 'https://www.wikidata.org/wiki/Q131005' },
    headings: { h1: null, h2: null, h3: null, h4: null },
    landmarks: { main: true, nav: null, article: null, header: null, footer: null },
    images: { with_alt: null, without_alt: 1 },
    aio_signals: { has_viewport: true, has_canonical: true, has_meta_description: true },
  };

  const cwvDirect = computeSignalBasedGoogleParameter(cwvDef, 4, 'https://www.airfrance.fr/', 'Air France', liveSignalsWithPsi, []);
  assert.equal(cwvDirect.measured, true);
  assert.equal(cwvDirect.score, 8.7);
  assert.equal(cwvDirect.measurement_source, 'google_pagespeed_insights');

  // Even if LLM engines propose a conflicting CWV score (e.g. 4.1), normalizeGoogleAuditResult keeps PSI's measured 8.7
  const normalizedWithPsi = normalizeGoogleAuditResult(
    {
      parameters: [{ name: 'Core Web Vitals & INP Responsiveness', score: 4.1, explanation: 'LLM guess' }],
    },
    'https://www.airfrance.fr/',
    'Air France',
    liveSignalsWithPsi,
    [],
    {
      gemini: { google_parameter_scores: { core_web_vitals: 3.5 } },
      openai: { google_parameter_scores: { core_web_vitals: 4.0 } },
    }
  );
  const cwvNormPsi = normalizedWithPsi.parameters.find((p) => p.id === 'core_web_vitals');
  assert.equal(cwvNormPsi.measured, true);
  assert.equal(cwvNormPsi.score, 8.7);
  assert.equal(cwvNormPsi.measurement_source, 'google_pagespeed_insights');

  // Without PSI telemetry, core_web_vitals remains Not Tested (measured: false, score: null)
  const normalizedWithoutPsi = normalizeGoogleAuditResult(
    {
      parameters: [{ name: 'Core Web Vitals & INP Responsiveness', score: 8.5, explanation: 'LLM guess' }],
    },
    'https://example.com/',
    'Example',
    { schemas: [], headings: { h1: 1, h2: 2 }, landmarks: { main: true }, images: { with_alt: 2, without_alt: 0 }, aio_signals: {} },
    []
  );
  const cwvNormNoPsi = normalizedWithoutPsi.parameters.find((p) => p.id === 'core_web_vitals');
  assert.equal(cwvNormNoPsi.measured, false);
  assert.equal(cwvNormNoPsi.score, null);
  assert.equal(cwvNormNoPsi.status, 'not_tested');
});

test('7. fetchPageSpeedInsights retries with www. when apex URL hits FAILED_DOCUMENT_REQUEST', async () => {
  const seenUrls = [];
  const mockFetch = async (endpoint) => {
    const parsed = new URL(endpoint);
    const target = parsed.searchParams.get('url');
    seenUrls.push(target);
    if (target === 'https://airfrance.com/') {
      return {
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        text: async () => JSON.stringify({ error: { message: 'Lighthouse returned error: FAILED_DOCUMENT_REQUEST.' } }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        lighthouseResult: {
          requestedUrl: target,
          finalDisplayedUrl: target,
          categories: { seo: { score: 0.92 }, performance: { score: 0.5 }, accessibility: { score: 0.88 } },
          audits: {
            'is-crawlable': { score: 1 },
            'largest-contentful-paint': { numericValue: 2800 },
            'cumulative-layout-shift': { numericValue: 0.05 },
          },
        },
      }),
    };
  };

  const res = await fetchPageSpeedInsights('https://airfrance.com/', {
    apiKey: '',
    timeoutMs: 25000,
    fetchImpl: mockFetch,
  });

  assert.equal(res.ok, true);
  assert.deepEqual(seenUrls, ['https://airfrance.com/', 'https://www.airfrance.com/']);
  assert.equal(res.telemetry.categories.seo, 92);
});
