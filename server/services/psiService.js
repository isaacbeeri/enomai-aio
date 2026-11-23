import { cleanApiKey } from './aiClients.js';

// PageSpeed Insights v5 API client
const PSI_ENDPOINT = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';
const KEY_REJECT_RE = /API_KEY_INVALID|API_KEY_SERVICE_BLOCKED|accessNotConfigured|API key not valid/i;
const CURATED_AUDIT_IDS = [
  'is-crawlable',
  'robots-txt',
  'document-title',
  'meta-description',
  'canonical',
  'viewport',
  'crawlable-anchors',
  'link-text',
  'image-alt',
  'heading-order',
  'landmark-one-main',
  'html-has-lang',
  'unsized-images',
  'render-blocking-resources',
  'largest-contentful-paint',
  'cumulative-layout-shift',
  'total-blocking-time',
];

function numRound(val) {
  return typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : null;
}

function auditPassed(audit) {
  if (audit?.score === 1) return true;
  if (audit?.score === 0) return false;
  return null;
}

function scoreCruxThreshold(val, goodMax, needsImprovementMax) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  if (val <= goodMax) return 9.2;
  if (val <= needsImprovementMax) return 6.8;
  return 4.2;
}

/**
 * Parses a raw Google PageSpeed Insights v5 API response into normalized
 * Lighthouse SEO, Accessibility, Performance, and CrUX/Lab Core Web Vitals telemetry.
 */
export function parsePageSpeedResponse(psiJson, { requestedUrl = '', strategy = 'mobile' } = {}) {
  const lhr = psiJson?.lighthouseResult;
  if (!lhr || typeof lhr !== 'object') {
    return { ok: false, error: 'Missing lighthouseResult in PSI response' };
  }

  if (lhr.runtimeError?.code && lhr.runtimeError.code !== 'NO_ERROR') {
    return {
      ok: false,
      error: `Lighthouse runtimeError (${lhr.runtimeError.code}): ${lhr.runtimeError.message || 'failed'}`,
      runtimeError: lhr.runtimeError,
    };
  }

  const audits = lhr.audits || {};
  const cats = lhr.categories || {};

  if (audits['http-status-code']?.score === 0) {
    return {
      ok: false,
      error: `Origin returned non-2xx to Google Lighthouse (${audits['http-status-code']?.displayValue || 'HTTP error'})`,
    };
  }

  const performance = typeof cats.performance?.score === 'number' ? Math.round(cats.performance.score * 100) : null;
  const seo = typeof cats.seo?.score === 'number' ? Math.round(cats.seo.score * 100) : null;
  const accessibility = typeof cats.accessibility?.score === 'number' ? Math.round(cats.accessibility.score * 100) : null;
  const domSize = typeof audits['dom-size']?.numericValue === 'number' ? Math.round(audits['dom-size'].numericValue) : null;

  if (seo === null && performance === null && accessibility === null && (domSize === null || domSize < 15)) {
    return { ok: false, error: 'PSI returned empty category scores and minimal DOM' };
  }

  const cruxMetrics = psiJson?.loadingExperience?.metrics || psiJson?.originLoadingExperience?.metrics || null;
  const cruxInpMs = numRound(cruxMetrics?.INTERACTION_TO_NEXT_PAINT?.percentile);
  const cruxInpCat = cruxMetrics?.INTERACTION_TO_NEXT_PAINT?.category || null;
  const rawCruxCls = cruxMetrics?.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile;
  const cruxCls = typeof rawCruxCls === 'number' && Number.isFinite(rawCruxCls)
    ? Number((rawCruxCls / 100).toFixed(3))
    : null;
  const cruxClsCat = cruxMetrics?.CUMULATIVE_LAYOUT_SHIFT_SCORE?.category || null;
  const cruxLcpMs = numRound(cruxMetrics?.LARGEST_CONTENTFUL_PAINT_MS?.percentile);
  const cruxLcpCat = cruxMetrics?.LARGEST_CONTENTFUL_PAINT_MS?.category || null;
  const cruxFcpMs = numRound(cruxMetrics?.FIRST_CONTENTFUL_PAINT_MS?.percentile);
  const cruxTtfbMs = numRound(cruxMetrics?.EXPERIMENTAL_TIME_TO_FIRST_BYTE?.percentile);
  const hasCrux = Boolean(cruxInpMs != null || cruxLcpMs != null || cruxCls != null);

  const labLcpMs = numRound(audits['largest-contentful-paint']?.numericValue);
  const rawLabCls = audits['cumulative-layout-shift']?.numericValue;
  const labCls = typeof rawLabCls === 'number' && Number.isFinite(rawLabCls)
    ? Number(rawLabCls.toFixed(3))
    : null;
  const labTbtMs = numRound(audits['total-blocking-time']?.numericValue);
  const labFcpMs = numRound(audits['first-contentful-paint']?.numericValue);
  const labSiMs = numRound(audits['speed-index']?.numericValue);
  const labTtfbMs = numRound(audits['server-response-time']?.numericValue);

  const cruxSubScores = [
    scoreCruxThreshold(cruxInpMs, 200, 500),
    scoreCruxThreshold(cruxLcpMs, 2500, 4000),
    scoreCruxThreshold(cruxCls, 0.1, 0.25),
  ].filter((v) => typeof v === 'number');

  let rawCwvScore10;
  if (hasCrux && cruxSubScores.length > 0) {
    const cruxAvg = cruxSubScores.reduce((sum, v) => sum + v, 0) / cruxSubScores.length;
    rawCwvScore10 = performance != null ? (cruxAvg * 0.65 + (performance / 10) * 0.35) : cruxAvg;
  } else if (performance != null) {
    rawCwvScore10 = performance / 10;
  } else {
    const labSubScores = [
      audits['largest-contentful-paint']?.score,
      audits['total-blocking-time']?.score,
      audits['cumulative-layout-shift']?.score,
    ]
      .filter((s) => typeof s === 'number' && Number.isFinite(s))
      .map((s) => s * 10);
    rawCwvScore10 = labSubScores.length > 0
      ? labSubScores.reduce((sum, v) => sum + v, 0) / labSubScores.length
      : 5.5;
  }
  const cwv_score_10 = Math.round(Math.min(9.8, Math.max(2.0, rawCwvScore10)) * 10) / 10;

  const missingAltItems = Array.isArray(audits['image-alt']?.details?.items) ? audits['image-alt'].details.items : [];
  const genericLinkItems = Array.isArray(audits['link-text']?.details?.items) ? audits['link-text'].details.items : [];

  const seo_audits = {
    http_status_ok: auditPassed(audits['http-status-code']) !== false,
    is_crawlable: auditPassed(audits['is-crawlable']),
    robots_txt_valid: auditPassed(audits['robots-txt']),
    has_document_title: auditPassed(audits['document-title']),
    has_meta_description: auditPassed(audits['meta-description']),
    has_canonical: auditPassed(audits['canonical']),
    has_viewport: auditPassed(audits['viewport']),
    crawlable_anchors_ok: auditPassed(audits['crawlable-anchors']),
    descriptive_link_text_ok: auditPassed(audits['link-text']),
    hreflang_valid: auditPassed(audits['hreflang']),
    image_alt_ok: auditPassed(audits['image-alt']),
    heading_order_ok: auditPassed(audits['heading-order']),
    has_main_landmark: auditPassed(audits['landmark-one-main']),
    html_has_lang: auditPassed(audits['html-has-lang']),
    dom_size_elements: domSize,
    missing_alt_count: missingAltItems.length,
    missing_alt_samples: missingAltItems
      .slice(0, 8)
      .map((it) => String(it?.node?.snippet || it?.node?.selector || it?.node?.nodeLabel || '(img missing alt)').slice(0, 110)),
    generic_link_count: genericLinkItems.length,
    generic_anchor_samples: genericLinkItems
      .slice(0, 8)
      .map((it) => ({ text: String(it?.text || '(generic)').slice(0, 60), href: String(it?.href || '') })),
    unsized_images_count: Array.isArray(audits['unsized-images']?.details?.items)
      ? audits['unsized-images'].details.items.length
      : 0,
    render_blocking_count: Array.isArray(audits['render-blocking-resources']?.details?.items)
      ? audits['render-blocking-resources'].details.items.length
      : 0,
  };

  const failed_audits = [];
  for (const id of CURATED_AUDIT_IDS) {
    const a = audits[id];
    if (a && typeof a.score === 'number' && a.score < 0.9) {
      failed_audits.push({
        id,
        title: a.title || id,
        displayValue: a.displayValue || null,
        score: a.score,
      });
      if (failed_audits.length >= 10) break;
    }
  }

  return {
    ok: true,
    telemetry: {
      source: 'google_pagespeed_insights',
      strategy,
      requested_url: requestedUrl || lhr.requestedUrl || '',
      final_url: lhr.finalDisplayedUrl || lhr.finalUrl || requestedUrl || '',
      fetched_at: lhr.fetchTime || new Date().toISOString(),
      lighthouse_version: lhr.lighthouseVersion || null,
      categories: {
        performance,
        seo,
        accessibility,
      },
      core_web_vitals: {
        source: hasCrux ? 'crux_field' : 'lighthouse_lab',
        overall_category: psiJson?.loadingExperience?.overall_category || psiJson?.originLoadingExperience?.overall_category || null,
        inp_ms: cruxInpMs,
        inp_category: cruxInpCat,
        tbt_ms: labTbtMs,
        cls: cruxCls ?? labCls,
        cls_category: cruxClsCat,
        lcp_ms: cruxLcpMs ?? labLcpMs,
        lcp_category: cruxLcpCat,
        fcp_ms: cruxFcpMs ?? labFcpMs,
        ttfb_ms: cruxTtfbMs ?? labTtfbMs,
        speed_index_ms: labSiMs,
        cwv_score_10,
      },
      seo_audits,
      failed_audits,
    },
  };
}

/**
 * Fetches live Lighthouse + CrUX telemetry from Google PageSpeed Insights v5.
 * Never reuses GEMINI_API_KEY; optionally uses PAGESPEED_API_KEY / GOOGLE_PSI_API_KEY.
 */
export async function fetchPageSpeedInsights(targetUrl, options = {}) {
  const strategy = options.strategy || 'mobile';
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 75000;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const apiKey = cleanApiKey(options.apiKey ?? process.env.PAGESPEED_API_KEY ?? process.env.GOOGLE_PSI_API_KEY ?? '');
  const deadlineAt = Date.now() + timeoutMs;

  if (typeof fetchImpl !== 'function') {
    return { ok: false, status: null, rateLimited: false, error: 'Fetch implementation unavailable' };
  }

  const buildEndpoint = (urlToCheck, strat, includeKey) => {
    const params = new URLSearchParams();
    params.set('url', urlToCheck);
    params.set('strategy', strat);
    params.append('category', 'seo');
    params.append('category', 'performance');
    params.append('category', 'accessibility');
    if (includeKey && apiKey) {
      params.set('key', apiKey);
    }
    return `${PSI_ENDPOINT}?${params.toString()}`;
  };

  const runSingleRequest = async (urlToCheck, strat, includeKey) => {
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs <= 0) {
      return { ok: false, status: null, rateLimited: false, error: `PSI timed out after ${timeoutMs}ms` };
    }
    const res = await fetchImpl(buildEndpoint(urlToCheck, strat, includeKey), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(remainingMs),
    });

    if (!res.ok) {
      let errText = '';
      let parsedErr = null;
      try {
        errText = await res.text();
        parsedErr = JSON.parse(errText);
      } catch {}
      const apiMsg = parsedErr?.error?.message || errText || res.statusText || `HTTP ${res.status}`;
      return {
        ok: false,
        status: res.status,
        rateLimited: res.status === 429,
        error: `PSI HTTP ${res.status}: ${String(apiMsg).slice(0, 220)}`,
        rawErrorText: `${apiMsg} ${errText}`,
      };
    }

    const data = await res.json();
    const parsed = parsePageSpeedResponse(data, { requestedUrl: urlToCheck, strategy: strat });
    if (!parsed.ok) {
      return {
        ok: false,
        status: res.status,
        rateLimited: false,
        error: parsed.error,
        rawErrorText: parsed.error,
      };
    }
    return parsed;
  };

  const isRetryableDocError = (res) => {
    if (!res || res.ok) return false;
    if (res.status >= 500 && res.status < 600) return true;
    const msg = `${res.rawErrorText || ''} ${res.error || ''}`;
    return /FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|NO_FCP|Lighthouse returned error/i.test(msg);
  };

  const buildWwwVariant = (raw) => {
    try {
      const u = new URL(raw);
      if (!u.hostname.startsWith('www.') && u.hostname.split('.').length === 2) {
        u.hostname = `www.${u.hostname}`;
        return u.toString();
      }
    } catch {}
    return null;
  };

  try {
    let useKey = Boolean(apiKey);
    let firstKeyError = null;

    const runWithKeyFallback = async (urlToCheck, strat) => {
      let res = await runSingleRequest(urlToCheck, strat, useKey);
      if (
        !res.ok &&
        useKey &&
        (res.status === 400 || res.status === 403) &&
        KEY_REJECT_RE.test(res.rawErrorText || res.error || '') &&
        deadlineAt - Date.now() > 3000
      ) {
        firstKeyError = res.error || `PSI HTTP ${res.status}`;
        useKey = false;
        res = await runSingleRequest(urlToCheck, strat, false);
      }
      return res;
    };

    let attempt = await runWithKeyFallback(targetUrl, strategy);

    // Retry with www. subdomain and/or alternate strategy when Lighthouse hits FAILED_DOCUMENT_REQUEST
    if (!attempt.ok && isRetryableDocError(attempt) && deadlineAt - Date.now() > 8000) {
      const wwwUrl = buildWwwVariant(targetUrl);
      if (wwwUrl) {
        attempt = await runWithKeyFallback(wwwUrl, strategy);
      }
      if (!attempt.ok && isRetryableDocError(attempt) && deadlineAt - Date.now() > 8000) {
        const altStrategy = strategy === 'mobile' ? 'desktop' : 'mobile';
        attempt = await runWithKeyFallback(wwwUrl || targetUrl, altStrategy);
      }
    }

    if (!attempt.ok) {
      const baseErr = attempt.error || 'PSI request failed';
      const combinedErr = firstKeyError
        ? `Configured PAGESPEED_API_KEY rejected (${firstKeyError}); unauthenticated fallback failed (${baseErr})`
        : (!apiKey && attempt.rateLimited ? `${baseErr} (PAGESPEED_API_KEY not configured in runtime environment)` : baseErr);
      return {
        ok: false,
        status: attempt.status ?? null,
        rateLimited: Boolean(attempt.rateLimited),
        error: combinedErr,
      };
    }
    return attempt;
  } catch (err) {
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError' || /timeout/i.test(err?.message || '');
    return {
      ok: false,
      status: null,
      rateLimited: false,
      error: isTimeout ? `PSI timed out after ${timeoutMs}ms` : (err?.message || 'PSI request failed'),
    };
  }
}
