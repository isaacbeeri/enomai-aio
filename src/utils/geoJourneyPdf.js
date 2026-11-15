import { ensurePdfFonts, PdfReportBuilder, fetchLogoPairForPdf } from './pdfEngine.js';

function cleanDomain(url) {
  return String(url || '')
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0]
    .trim();
}

export function formatCertificationsList(certs) {
  if (!Array.isArray(certs) || certs.length === 0) return [];
  return certs
    .map((c) => {
      if (typeof c === 'string') return c.trim();
      if (c && typeof c === 'object') {
        return String(c.name || c.title || c.label || c.type || c.id || '').trim();
      }
      return '';
    })
    .filter(Boolean);
}

function hasTemplatePlaceholders(text) {
  return /\[[^\]]*(?:insert|your|placeholder|todo|example|replace|company|domain|draft template)[^\]]*\]/i.test(String(text || ''));
}

const GENERIC_KNOWS_ABOUT_RE = /\b(?:core products & services|customer solutions & support|official .{1,30} documentation & policies|industry standards & operations)\b/i;
const GENERIC_FAQ_BOILERPLATE_RE = /\b(?:official solutions,\s*verified customer resources|complete specifications,\s*pricing,\s*and support documentation|verified frequently asked questions for .{1,40} are published directly|canonical product specifications,\s*service tiers,\s*and verified answers)\b/i;
const AIRLINE_TEMPLATE_RE = /\/mileageplus|\/baggage|\bfrequent flyer\b/i;
const UTILITY_BREADCRUMB_RE = /\bsection\s+\d+\b|ptrt=|returnurl=|redirect_uri=|\/login\b|\/signin\b|account\.[^/]+\/|accessibility help/i;
const CAUSAL_CLAIM_REPLACEMENTS = [
  [/\bensures AI crawlers discover and pass citation authority[^.]*\./gi, 'may help crawlers discover internal pages (Google states no special markup guarantees AI citations).'],
  [/\banchors your topical authority in LLM vector embeddings\.?/gi, 'may help machines disambiguate topics; Google states structured data is not required for AI features.'],
  [/\bensures zero indexing barriers\.?/gi, 'helps clarify crawl intent, though crawler access depends on publisher policy.'],
  [/\bcompletes full entity graph coverage\.?/gi, 'adds structural context if all fields reflect verified visible page content.'],
  [/\belevate .{1,40} from a passively cited source to an actively optimized generative engine reference\.?/gi, 'improve machine readability; Google states no special optimization guarantees inclusion in AI Overviews or AI Mode.'],
];

export function sanitizeCausalLanguage(text) {
  let out = String(text || '');
  for (const [re, rep] of CAUSAL_CLAIM_REPLACEMENTS) {
    out = out.replace(re, rep);
  }
  return out.replace(/\bensures\b/gi, 'supports');
}

export function validateRemedySnippetProvenance(code, paramName = '', { domain = '' } = {}) {
  const src = String(code || '');
  const reasons = [];
  if (!src.trim()) return { allowed: true, reasons: [], isCrawlerPolicy: false };

  if (hasTemplatePlaceholders(src)) {
    reasons.push('Contains unresolved template placeholders');
  }
  if (GENERIC_KNOWS_ABOUT_RE.test(src) || /<h2>[^<]*Customer Solutions & Support<\/h2>/i.test(src)) {
    reasons.push('Contains generic unverified knowsAbout/heading phrases not sourced from page content');
  }
  if (GENERIC_FAQ_BOILERPLATE_RE.test(src)) {
    reasons.push('Contains generic unverified FAQPage boilerplate ("pricing, specifications, support") not sourced from page content');
  }
  const isAirlineDomain = /united|airline|airways|flight|aviation|delta|lufthansa|elal/i.test(domain);
  if (!isAirlineDomain && AIRLINE_TEMPLATE_RE.test(src)) {
    reasons.push('Contains cross-industry template leakage not belonging to this domain');
  }
  if (/BreadcrumbList/i.test(src) && UTILITY_BREADCRUMB_RE.test(src)) {
    reasons.push('BreadcrumbList uses scraped utility/auth/placeholder links rather than canonical site hierarchy');
  }
  const isCrawlerPolicy = /robots\.txt|GPTBot|OAI-SearchBot|ClaudeBot|PerplexityBot|Google-Extended/i.test(src) ||
    /crawlability|bot access/i.test(paramName);
  if (isCrawlerPolicy) {
    reasons.push('AI crawler allow/block & WAF IP rules require explicit publisher Brand/Legal policy approval');
  }

  return {
    allowed: reasons.length === 0,
    reasons,
    isCrawlerPolicy,
  };
}

function relabelStaticHtmlParamName(name) {
  const n = String(name || '');
  if (/core web vitals|inp responsiveness/i.test(n)) {
    return 'HTML Performance Hygiene (Static HTML — INP/CLS not measured)';
  }
  if (/mobile usability|layout stability/i.test(n)) {
    return 'Viewport & Image Alt Hygiene (Static HTML)';
  }
  if (/e-e-a-t/i.test(n)) {
    return 'Entity & Authority Signals (Static HTML — sameAs/Wikidata check)';
  }
  return n;
}

const TRAIT_LABELS = {
  technical_accessibility: 'Technical Accessibility',
  content_snippability: 'Content Snippability',
  semantic_relevance: 'Semantic Relevance',
  topical_authority: 'Topical Authority',
  brand_mentions: 'Brand Mentions',
};

const ENGINE_META = [
  { key: 'gemini', label: 'Google Gemini', role: 'Knowledge Graph & Entities' },
  { key: 'openai', label: 'OpenAI GPT', role: 'Snippability & Retrieval' },
  { key: 'claude', label: 'Anthropic Claude', role: 'Semantic Hierarchy' },
  { key: 'copilot', label: 'Signal Benchmark', role: 'DOM Signal Heuristic' },
];

export const generateGeoJourneyPdf = async ({
  result,
  url,
  user = null,
  activeBrand = null,
  solutions = {},
  actionItems: passedActionItems = null,
  expandedFullDetails = {},
  selectedParamRemedy = null,
  onProgress = null,
  download = true,
  logoLoader = null,
}) => {
  if (!result) return null;

  if (typeof onProgress === 'function') onProgress(1, 3);
  const fonts = await ensurePdfFonts();

  const inputUrl = url || result?.url || 'target-domain.com';
  const domain = cleanDomain(inputUrl) || 'target-domain.com';
  const canonicalUrl = result.meta?.canonical_url || `https://${domain}/`;
  const companyName = result.company_name || domain;
  const brandColor = activeBrand?.primary_color || '#7c3aed';
  const brandLogoUrl = result.meta?.logo_url || activeBrand?.logo_url || '';
  const timestamp = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  // Never print personal Gmail addresses in an executive CMO deliverable
  const preparedBy = user?.organization || (user?.username ? `Enomai Intelligence (${user.username})` : 'Enomai Automated Intelligence');

  // Load Enomai logo (top-left) and Brand logo (top-right)
  let leftLogo = null;
  let rightLogo = null;
  if (typeof logoLoader === 'function') {
    const loaded = await logoLoader({ domain, brandLogoUrl }).catch(() => ({}));
    leftLogo = loaded?.leftLogo || null;
    rightLogo = loaded?.rightLogo || null;
  } else if (typeof window !== 'undefined') {
    const logos = await fetchLogoPairForPdf({ domain, brandLogoUrl });
    leftLogo = logos.leftLogo;
    rightLogo = logos.rightLogo;
  }

  const liveSignals = result.meta?.live_signals || {};
  const grounding = liveSignals.entity_grounding || {};

  const isCrawlBlocked = Boolean(
    result.crawl_blocked ||
    (result.meta?.is_bot_protected && result.meta?.verified_dom_extracted === false) ||
    result.geo_overall_score === null ||
    result.geo_overall_score === undefined
  );

  const telemetry = result.engine_telemetry || result.meta?.engine_telemetry || {};
  const cv = result.cross_validation || {};
  const liveAiEngines = ENGINE_META.filter((e) => e.key !== 'copilot' && telemetry?.[e.key]?.status === 'live_api');
  const liveEngineCount = liveAiEngines.length;
  const isTrueMultiModel = liveEngineCount >= 2;

  const sampledPages = Array.isArray(result.sampled_pages) && result.sampled_pages.length > 0
    ? result.sampled_pages
    : [{ url: canonicalUrl, status: result.meta?.verified_dom_extracted ? '200 OK' : 'Partial', type: 'Homepage' }];
  const scopeLabel = sampledPages.length === 1 ? 'Homepage Only (1 URL)' : `${sampledPages.length} Pages Audited`;

  const builder = new PdfReportBuilder(fonts, {
    brandColor,
    headerTitle: isTrueMultiModel ? 'Enomai GEO  |  Multi-Engine GEO Audit' : 'Enomai GEO  |  Executive Signal & Engine Audit',
    headerSubtitle: `${domain}  |  ${scopeLabel}  |  ${timestamp}`,
    footerLeft: `enomai.com  |  Executive GEO Audit for ${domain}`,
  });

  if (isCrawlBlocked) {
    const blockReason = result.crawl_block_reason ||
      result.meta?.crawling_issues?.join(', ') ||
      'Target origin returned an Edge WAF / bot challenge or refused direct crawler extraction.';

    builder.drawBanner({
      eyebrow: 'Executive GEO Crawler Diagnostic — Unscored (WAF Blocked)',
      title: `${companyName} — Automated Crawl Blocked`,
      domain: `Target Origin: https://${domain}/`,
      rightKicker: `Audit Date: ${timestamp}`,
      leftLogo,
      rightLogo,
      metaLines: [
        `Prepared by: ${preparedBy}  |  Token Billing Status: 0 Tokens Deducted`,
        `Reason: ${blockReason}`,
      ],
      badges: [
        { label: 'SCORE UNAVAILABLE (WAF BLOCKED)', bg: [185, 28, 28], color: [255, 255, 255] },
        { label: '0 TOKENS CHARGED', bg: [30, 41, 59], color: [226, 232, 240] },
      ],
    });

    builder.drawAlertBox({
      tone: 'danger',
      badge: 'DO NOT SCORE BLIND',
      title: 'Origin DOM Was Protected by Bot Mitigation / Firewall',
      body: `Enomai refused to fabricate an artificial GEO score because live HTML extraction from https://${domain}/ did not succeed (${blockReason}).`,
    });

    builder.drawKpiGrid([
      { label: 'GEO Overall Score', value: 'N/A', sub: 'Origin DOM blocked', color: [185, 28, 28] },
      { label: 'Google Tech Rating', value: 'N/A', sub: 'Requires live HTML', color: [185, 28, 28] },
      { label: 'DOM Extraction', value: 'Blocked', sub: blockReason, valueSize: 12, color: [180, 83, 9] },
      { label: 'Token Charge', value: '0', sub: 'Credited back automatically', color: [22, 163, 74] },
    ]);

    builder.drawSectionHeader(
      '1. Publisher Policy & Crawler Access Decision',
      'Allowing AI search or training bots is a publisher business & legal policy decision'
    );
    builder.drawParagraph(
      `- Review https://${domain}/robots.txt with Brand/Legal owners before changing bot rules (Google AI features use Googlebot + snippet controls; Google-Extended controls separate AI training/grounding).\n` +
      `- If audit inspection is desired, exempt Enomai's verified inspection request or provide an HTML snapshot.\n` +
      `- Re-run the Enomai GEO Audit once access policy is decided.`,
      { fontSize: 9.3, lineHeight: 14, gapAfter: 10 }
    );

    if (typeof onProgress === 'function') onProgress(3, 3);
    const safeDomain = domain.replace(/[^a-z0-9]/gi, '_');
    return builder.save(`Enomai_GEO_Blocked_Diagnostic_${safeDomain}.pdf`, { download });
  }

  const rawGeo = result.geo_overall_score ?? result.scorecard?.geo_overall;
  const geoScore = rawGeo !== undefined && rawGeo !== null && Number.isFinite(Number(rawGeo))
    ? Math.round(Number(rawGeo))
    : null;
  const rawGoogle = result.google_score ?? result.google_overall_score ?? result.scorecard?.google_overall;
  const googleScore = rawGoogle !== undefined && rawGoogle !== null && Number.isFinite(Number(rawGoogle))
    ? Math.round(Number(rawGoogle))
    : null;

  const sc = result.scorecard || {};
  const traits = result.traits || result.geo_traits || {};

  let groundingScore = grounding.grounding_health_score;
  if (groundingScore === undefined || groundingScore === null) {
    groundingScore = grounding.entity_grounding_score ?? result.entity_grounding_score ?? result.meta?.entity_grounding_score;
  }
  if (groundingScore === undefined || groundingScore === null) {
    let gs = 0;
    if (grounding.organization_type && grounding.organization_type !== 'Website') gs += 25;
    if (grounding.wikidata_url) gs += 35;
    if (grounding.tax_id) gs += 20;
    if (grounding.knows_about?.length > 0) gs += 20;
    groundingScore = gs;
  }

  const aioRaw = result.meta?.aio_readiness_score ?? result.aio_readiness_score ?? sc.google_aio_readiness;
  const aioScore = aioRaw !== undefined && aioRaw !== null && Number.isFinite(Number(aioRaw))
    ? Math.round(Number(aioRaw))
    : null;
  const infoGainRaw = result.meta?.information_gain_score ?? result.information_gain_score ?? sc.google_information_gain;
  const infoGainScore = infoGainRaw !== undefined && infoGainRaw !== null && Number.isFinite(Number(infoGainRaw))
    ? Math.round(Number(infoGainRaw))
    : null;
  const certsList = formatCertificationsList(grounding.has_certifications);

  const engineScopeSummary = isTrueMultiModel
    ? `${liveEngineCount} Live AI APIs + DOM Heuristic`
    : (liveEngineCount === 1
      ? `1 Live AI Engine (${liveAiEngines[0].label}) + DOM Heuristic`
      : 'Static HTML Heuristic Only (0 Live AI APIs)');

  const evidenceProbes = Array.isArray(result.evidence_probes) ? result.evidence_probes : [];
  const promptCount = evidenceProbes.length;

  builder.drawBanner({
    eyebrow: 'Executive Generative Engine Optimization Audit',
    title: isTrueMultiModel
      ? `${companyName} — Multi-Engine GEO Audit`
      : `${companyName} — Signal & Single-Engine GEO Audit`,
    domain: `Audited URL: ${canonicalUrl} (${scopeLabel})`,
    rightKicker: `Audit Date: ${timestamp}`,
    leftLogo,
    rightLogo,
    metaLines: [
      `Prepared by: ${preparedBy}  |  Telemetry: ${engineScopeSummary}`,
      `Same values as dashboard: GEO ${geoScore !== null ? `${geoScore}/100` : 'N/A'}  |  Technical HTML ${googleScore !== null ? `${googleScore}/100` : 'N/A'}  |  Prompts Audited: ${promptCount}`,
    ],
    badges: [
      { label: `GEO Overall: ${geoScore !== null ? `${geoScore}/100` : 'N/A'} (${scopeLabel})`, bg: builder.brandDarkBgRgb, color: [255, 255, 255] },
      { label: `HTML Signals: ${googleScore !== null ? `${googleScore}/100` : 'N/A'}`, bg: [30, 41, 59], color: [226, 232, 240] },
      {
        label: result.meta?.verified_dom_extracted ? 'Static HTML: 200 OK' : 'DOM: Partial Extraction',
        bg: result.meta?.verified_dom_extracted ? [22, 101, 52] : [180, 83, 9],
        color: [255, 255, 255],
      },
    ],
  });

  builder.drawKpiGrid([
    {
      label: `GEO Score (${scopeLabel})`,
      value: `${geoScore !== null ? `${geoScore}/100` : 'N/A'}`,
      sub: isTrueMultiModel ? `${liveEngineCount}-engine + DOM blend` : `${engineScopeSummary}`,
      color: builder.brandInkRgb,
    },
    {
      label: 'HTML Signal Rating',
      value: `${googleScore !== null ? `${googleScore}/100` : 'N/A'}`,
      sub: '10 static HTML checks (not AI rank)',
      color: [15, 23, 42],
    },
    {
      label: 'Grounding Health',
      value: `${groundingScore}%`,
      sub: grounding.wikidata_url ? 'Wikidata entity matched' : 'Schema & registry checks',
      color: groundingScore >= 70 ? [22, 163, 74] : [217, 119, 6],
    },
    {
      label: 'AIO / Info Gain (HTML)',
      value: `${aioScore !== null ? `${aioScore}%` : 'N/A'} / ${infoGainScore !== null ? `${infoGainScore}%` : 'N/A'}`,
      sub: 'Structure heuristic (single URL)',
      color: [37, 99, 235],
    },
  ]);

  if (typeof onProgress === 'function') onProgress(2, 3);

  // --- CMO DECISIONS & SCOPE BRIEF ---
  builder.drawSectionHeader(
    '1. Executive Decisions & Audit Scope (CMO Brief)',
    'What was measured, what was NOT tested, and immediate leadership decisions'
  );

  const googleParams = Array.isArray(result.google_parameters) ? result.google_parameters : [];
  const paramsText = googleParams.map((p) => `${p.parameter || ''} ${p.explanation || p.finding || ''}`).join(' ');
  const altMatch = paramsText.match(/(\d+)\s+image\(s\)\s+missing\s+alt/i);
  const genericLinkMatch = paramsText.match(/(\d+)\s+generic\/empty/i);
  const missingAlts = liveSignals.images_missing_alt ?? liveSignals.missing_alt_count ?? liveSignals.aio_signals?.images_missing_alt ?? liveSignals.images?.missing_alt ?? (altMatch ? Number(altMatch[1]) : 'N/A');
  const genericLinks = liveSignals.generic_anchor_count ?? liveSignals.aio_signals?.generic_anchor_count ?? (genericLinkMatch ? Number(genericLinkMatch[1]) : 'N/A');

  const traitKeys = Object.keys(TRAIT_LABELS);
  const traitVals = traitKeys.map((k) => Number(traits[k] ?? 0));
  const traitMean = traitVals.length > 0 ? Math.round(traitVals.reduce((a, b) => a + b, 0) / traitVals.length) : null;
  const scoreCalcNote = traitMean !== null && geoScore !== null
    ? `Score calculation: 5-dimension mean (${traitVals.join(' + ')}) / 5 = ${traitMean}/100${traitMean !== geoScore ? ` (dashboard overall ${geoScore}/100)` : ''}.`
    : '';

  builder.drawAlertBox({
    tone: promptCount > 0 && isTrueMultiModel ? 'info' : 'warning',
    badge: 'METHOD & SCOPE DISCLOSURE',
    title: `Scope: ${scopeLabel} | Static HTML | ${promptCount} Prompts`,
    body:
      `How scores were produced: ${engineScopeSummary}. ${scoreCalcNote} Trait scores reflect ${liveEngineCount > 0 ? 'model judgment blended with DOM heuristics' : 'DOM heuristics only'} on ${sampledPages.map((p) => p.url).join(', ')}.\n` +
      `NOT TESTED in this run: ${promptCount === 0 ? 'Consumer AI prompts & live citation share (0 prompts run here — use Q&A Workspace / Brand Safety Scanner), ' : ''}${sampledPages.length === 1 ? 'inner category/article/support pages (homepage only), ' : ''}live CrUX Core Web Vitals (INP/CLS), and rendered JS-only DOM.`,
  });

  builder.drawTable({
    columns: [
      { label: 'Finding & Evidence Link', width: 2.3 },
      { label: 'Confidence', width: 0.9 },
      { label: 'Decision & Owner', width: 1.7 },
      { label: 'Effort', width: 0.5, align: 'center' },
      { label: 'Success Test (with Baseline)', width: 2.3 },
    ],
    rows: [
      [
        promptCount === 0
          ? 'No AI prompt/citation evidence in this HTML audit (Sec. 4)'
          : `${promptCount} AI prompt probes recorded (Sec. 4)`,
        { text: promptCount === 0 ? 'Not Tested' : 'Observed', bold: true, color: promptCount === 0 ? [180, 83, 9] : [22, 163, 74] },
        'Run agreed audience-task prompts in Q&A Workspace (Brand / Marketing)',
        'S',
        'Baseline brand mention & owned-domain citation rate on agreed query set',
      ],
      [
        `Static HTML hygiene: ${missingAlts} image(s) missing alt, ${genericLinks} generic link(s) (Sec. 3)`,
        { text: 'Observed', bold: true, color: [22, 163, 74] },
        'Review missing alt attributes & generic anchors on sampled URL (Web / Accessibility)',
        'S',
        'Each flagged image/link reviewed in context for meaningful or decorative role',
      ],
      [
        'AI crawler & schema policy (Sec. 5 & 6)',
        { text: 'Policy / Inferred', bold: true, color: [37, 99, 235] },
        'Confirm robots.txt AI-bot policy & approve entity facts before code deploy (Legal / Brand)',
        'M',
        'Signed-off crawler policy + Rich Results / Schema Validator pass on real fields',
      ],
    ],
  });

  // --- 2. TRAIT MATRIX (HONESTLY LABELED) ---
  builder.drawSectionHeader(
    isTrueMultiModel ? '2. Multi-Model GEO Trait Matrix' : '2. Trait Evaluation Matrix (Single-Engine / Signal Heuristic)',
    `Five retrieval-readiness dimensions scored 0–100 on ${scopeLabel} (no comparative baseline included)`
  );
  builder.drawTable({
    columns: [
      { label: 'Dimension', width: 2.5 },
      { label: 'Score (/100)', width: 1.0, align: 'center' },
      { label: 'Basis', width: 1.5, align: 'center' },
    ],
    rows: Object.keys(TRAIT_LABELS).map((k) => {
      const val = Number(traits[k] ?? 0);
      const label = (k === 'brand_mentions' && promptCount === 0)
        ? 'Brand Mentions (HTML/Entity Heuristic — 0 prompts tested)'
        : TRAIT_LABELS[k];
      return [
        { text: label, bold: true },
        { text: `${val}/100`, bold: true, color: builder.brandInkRgb },
        {
          text: val >= 75 ? 'High Heuristic' : (val >= 55 ? 'Moderate' : 'Low / Review'),
          color: val >= 75 ? [22, 163, 74] : (val >= 55 ? [217, 119, 6] : [185, 28, 28]),
        },
      ];
    }),
  });

  // --- 3. TECHNICAL SIGNALS (HONEST STATIC-HTML LABELS) ---
  if (googleParams.length > 0) {
    builder.drawSectionHeader(
      '3. Technical & Structural Signals (Static HTML)',
      'HTML checks extracted from the sampled URL — static HTML checks are not AI search rankings'
    );
    builder.drawTable({
      columns: [
        { label: 'Signal / Check', width: 2.3 },
        { label: 'Score', width: 0.7, align: 'center' },
        { label: 'Observed Finding & Note', width: 2.8 },
      ],
      rows: googleParams.slice(0, 12).map((p) => [
        { text: relabelStaticHtmlParamName(p.name || ''), bold: true },
        { text: `${p.score ?? 'N/A'}/10`, bold: true },
        { text: sanitizeCausalLanguage(p.explanation || p.reason || p.recommendation || '-') },
      ]),
    });
  }

  // --- 4. ENGINE PROVENANCE & BRAND EVIDENCE ---
  builder.drawSectionHeader(
    '4. Engine Provenance & Brand Evidence',
    'Exact reported engine status, model, and audience prompt citation evidence'
  );

  builder.drawTable({
    columns: [
      { label: 'AI Engine / Benchmark', width: 1.5 },
      { label: 'Reported Status', width: 1.5 },
      { label: 'Model', width: 1.3 },
      { label: 'Avg Score', width: 0.9, align: 'center' },
      { label: 'Latency', width: 0.7, align: 'center' },
    ],
    rows: ENGINE_META.map((eng) => {
      const tel = telemetry?.[eng.key] || {};
      const scoresObj = cv?.[eng.key];
      const numericVals = scoresObj && typeof scoresObj === 'object'
        ? Object.values(scoresObj).filter((v) => Number.isFinite(Number(v))).map(Number)
        : [];
      const avg = numericVals.length > 0
        ? `${(numericVals.reduce((a, b) => a + b, 0) / numericVals.length).toFixed(1)}/10`
        : 'N/A';

      const status = tel.status || (scoresObj ? 'legacy_or_heuristic' : 'unavailable');
      const statusLabel = status === 'live_api'
        ? 'Live AI API'
        : (status === 'heuristic_benchmark' ? 'Heuristic Benchmark'
          : (status === 'unavailable' ? `Unavailable (${tel.reason || 'reason not recorded'})` : 'Recorded Audit'));
      const statusColor = status === 'live_api'
        ? [22, 163, 74]
        : (status === 'unavailable' ? [185, 28, 28] : [217, 119, 6]);

      return [
        { text: eng.label, bold: true },
        { text: statusLabel, bold: true, color: statusColor },
        { text: tel.model || (eng.key === 'copilot' ? 'DOM Benchmark' : '-') },
        { text: avg, bold: true },
        { text: status === 'unavailable' ? '-' : (tel.latency_ms ? `${tel.latency_ms}ms` : '-') },
      ];
    }),
  });

  if (evidenceProbes.length > 0) {
    builder.drawTable({
      columns: [
        { label: 'Audience Question / Engine', width: 2.3 },
        { label: 'Brand', width: 0.6, align: 'center' },
        { label: 'Entity', width: 0.6, align: 'center' },
        { label: 'Useful', width: 0.6, align: 'center' },
        { label: 'Domain Cited', width: 0.8, align: 'center' },
        { label: 'Answer Excerpt & Source', width: 2.5 },
      ],
      rows: evidenceProbes.slice(0, 10).map((ep) => [
        `${ep.prompt || ''}\n(${ep.engine || 'Probe'}, ${ep.probed_at || timestamp})`,
        ep.brand_named ? 'Yes' : 'No',
        ep.correct_company ? 'Yes' : 'No',
        ep.useful_answer ? 'Yes' : 'No',
        ep.domain_cited ? 'Yes' : 'No',
        `${String(ep.response_excerpt || '').slice(0, 140)} ${ep.cited_urls?.[0] || ''}`,
      ]),
    });
  } else {
    builder.drawAlertBox({
      tone: 'warning',
      badge: 'EVIDENCE GAP',
      title: '0 Audience Questions or AI Answers Tested in This Run',
      body: 'An HTML audit checks markup and structure, not how ChatGPT, Perplexity, or Google AI answers real user questions. Run the Q&A Workspace or Brand Safety Scanner to measure brand mention, entity accuracy, usefulness, and owned-domain citations.',
    });
  }

  // --- 5. BRAND MANAGER IDENTITY & CONTROL LEVERS ---
  builder.drawSectionHeader(
    '5. Brand Identity & Control Levers (Brand Manager)',
    'Observed entity signals, third-party dependencies, and human approval requirements'
  );

  const schemaOntology = grounding.organization_type || 'Website';
  builder.drawKpiGrid([
    {
      label: 'Schema Ontology',
      value: schemaOntology,
      valueSize: schemaOntology.length > 16 ? 9 : 11,
      sub: grounding.is_subclass ? 'Recognized subtype' : 'Base entity',
      color: [15, 23, 42],
    },
    {
      label: 'Wikidata Grounding',
      value: grounding.wikidata_url ? 'Matched' : 'Unlinked',
      valueSize: 12,
      sub: grounding.wikidata_url || 'No QID found',
      color: grounding.wikidata_url ? [22, 163, 74] : [217, 119, 6],
    },
    {
      label: 'Registry / IDs',
      value: grounding.tax_id ? `ID: ${grounding.tax_id}` : 'Not in HTML',
      valueSize: 11,
      sub: certsList.length > 0 ? certsList.join(', ') : 'Optional unless regulated entity',
      color: [15, 23, 42],
    },
    {
      label: 'Topics / sameAs',
      value: `${grounding.knows_about?.length || 0} / ${grounding.same_as_links?.length || 0}`,
      sub: 'knowsAbout / sameAs links',
      color: builder.brandInkRgb,
    },
  ]);

  const headings = liveSignals.headings || {};
  const h1Count = headings.h1_count ?? headings.h1;
  const h2Count = headings.h2_count ?? headings.h2;
  const detectedSchemas = liveSignals.schema_types || liveSignals.schemas || result.meta?.schema_types || [];

  builder.drawParagraph(
    `Audited URL: ${canonicalUrl} (${scopeLabel})\n` +
    `Title: ${liveSignals.title || result.meta?.title || domain}  |  H1: ${h1Count ?? 'N/A'}  |  H2: ${h2Count ?? 'N/A'}\n` +
    `Detected Schemas: ${(Array.isArray(detectedSchemas) ? detectedSchemas : []).join(', ') || 'None'}\n` +
    `Control Levers: (1) Owned pages & visible facts (full control); (2) Wikipedia/Wikidata (subject to community editorial rules); (3) AI crawler robots.txt rules (Brand/Legal policy decision — Google AI features use Googlebot + snippet controls, while Google-Extended is a separate AI training control).`,
    { fontSize: 8.8, lineHeight: 13, gapAfter: 8 }
  );

  // --- 6. IMPLEMENTATION & TICKETS APPENDIX (WEBSITE TEAM) ---
  builder.drawSectionHeader(
    '6. Website Team Tickets & Provenance-Gated Remedies',
    'Every code snippet is checked for sourced fields & valid hierarchy; unverified snippets are blocked for Brand input'
  );

  builder.drawAlertBox({
    tone: 'info',
    badge: 'GOOGLE GUIDANCE',
    title: 'Primary-Source Expectations (Google Search Central)',
    body: 'Google Search Central states there are no special schema.org requirements to appear in AI Overviews or AI Mode (eligibility = indexed & snippet-eligible), and FAQ rich results are restricted to well-known authoritative government and health sites. Treat schema enhancements as structured-data hygiene, not guaranteed citation drivers.',
  });

  const resolvedActions = Array.isArray(passedActionItems) && passedActionItems.length > 0
    ? passedActionItems
    : (Array.isArray(result.action_items) ? result.action_items : []);

  const ticketRows = [
    [
      'T-01',
      canonicalUrl,
      `${missingAlts} image(s) missing alt; ${genericLinks} generic link(s) (Static HTML)`,
      'Review each flagged image/link in context; add meaningful or empty alt="" (Web)',
      'Medium',
      'Re-crawl & manual review',
      'Good Practice',
    ],
    [
      'T-02',
      `https://${domain}/robots.txt`,
      'AI crawler policy not confirmed in this HTML run',
      'NO CHANGE until Brand/Legal confirms allow/block policy per bot (Policy)',
      'Decision',
      'Signed policy record',
      'Policy Decision',
    ],
    [
      'T-03',
      canonicalUrl,
      `Schemas: ${(Array.isArray(detectedSchemas) ? detectedSchemas : []).join(', ') || 'None'}`,
      'Add/update schema ONLY with brand-approved visible facts; no fabricated knowsAbout (Web + Brand)',
      'Low',
      'Rich Results Test & Schema Validator',
      'Hypothesis / Hygiene',
    ],
  ];

  builder.drawTable({
    columns: [
      { label: 'ID', width: 0.45 },
      { label: 'URL', width: 1.12 },
      { label: 'Observed Finding', width: 1.55 },
      { label: 'Action & Owner', width: 1.75 },
      { label: 'Priority', width: 0.78 },
      { label: 'Verify With', width: 1.05 },
      { label: 'Basis', width: 0.9 },
    ],
    rows: ticketRows,
  });

  const detailedRemedies = [];
  if (selectedParamRemedy) {
    const param = selectedParamRemedy;
    const sol = solutions[param.id] || expandedFullDetails[param.name] || solutions[param.name] || null;
    detailedRemedies.push({
      title: param.remedy_title || sol?.title || `Remediate: ${param.name}`,
      parameterName: relabelStaticHtmlParamName(param.name),
      score: param.score ?? null,
      explanation: sanitizeCausalLanguage(sol?.description || param.explanation || param.reason || ''),
      steps: (sol?.implementation_steps || param.implementation_steps || []).map(sanitizeCausalLanguage),
      code_content: sol?.code_content || param.example_snippet || '',
    });
  } else {
    resolvedActions.forEach((item, idx) => {
      if (item && typeof item === 'object') {
        const keyName = item.parameterName || item.name || item.title;
        const sol = solutions[item.id] || solutions[idx] || expandedFullDetails[item.id] || expandedFullDetails[keyName] || solutions[keyName] || null;
        detailedRemedies.push({
          title: item.title || item.action || keyName || `Priority Action #${idx + 1}`,
          parameterName: relabelStaticHtmlParamName(item.parameterName || item.category || 'GEO Parameter'),
          score: item.score ?? null,
          explanation: sanitizeCausalLanguage(sol?.description || item.explanation || item.recommendation || ''),
          steps: (sol?.implementation_steps || item.implementation_steps || []).map(sanitizeCausalLanguage),
          code_content: sol?.code_content || item.example_snippet || '',
        });
      }
    });
  }

  detailedRemedies.forEach((rem, idx) => {
    const provenance = validateRemedySnippetProvenance(rem.code_content, rem.parameterName, { domain });
    const blocks = [];
    if (rem.explanation) {
      blocks.push({ text: rem.explanation, size: 8.8, lineHeight: 12.5, gapBottom: 5 });
    }
    if (Array.isArray(rem.steps) && rem.steps.length > 0) {
      blocks.push({
        text: rem.steps.map((s, si) => `${si + 1}. ${s}`).join('\n'),
        size: 8.6,
        lineHeight: 12,
        color: [30, 41, 59],
        gapBottom: 5,
      });
    }
    if (rem.code_content) {
      if (provenance.allowed) {
        blocks.push({ type: 'code', text: rem.code_content, fontSize: 7.4 });
      } else {
        blocks.push({
          text: `CODE SNIPPET BLOCKED BY PROVENANCE GATE — Owner Input & Sign-Off Required:\n` +
            provenance.reasons.map((r) => `- ${r}`).join('\n') +
            `\nAction: Brand Manager must supply verified topics/hierarchy and sign off before Web deploys.`,
          style: 'bold',
          size: 8.4,
          lineHeight: 12,
          color: [180, 83, 9],
          gapBottom: 3,
        });
      }
    }

    builder.drawCard({
      headerLeft: `Remedy #${idx + 1}: ${rem.parameterName}${rem.score !== null ? ` (${rem.score}/10)` : ''}`,
      badgeText: !rem.code_content
        ? 'GUIDANCE'
        : (provenance.isCrawlerPolicy ? 'POLICY DECISION REQUIRED' : (provenance.allowed ? 'SOURCED CODE' : 'NEEDS OWNER INPUT')),
      badgeTone: !rem.code_content ? 'neutral' : (provenance.allowed ? 'brand' : 'warning'),
      blocks,
    });
  });

  if (typeof onProgress === 'function') onProgress(3, 3);
  const safeSlug = domain.replace(/[^a-z0-9]/gi, '_');
  return builder.save(`Enomai_GEO_Audit_Report_${safeSlug}.pdf`, { download });
};
