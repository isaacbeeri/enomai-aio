import { ensurePdfFonts, PdfReportBuilder, fetchLogoPairForPdf } from './pdfEngine.js';
import { redactSensitiveProviderErrors } from './errorRedactor.js';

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
  out = out.replace(/\bVerified\s+(?:on\s+[a-z0-9.-]+|Live\s+DOM\s+Audit)\b/gi, 'Observed in Static HTML');
  out = out.replace(/(?:Deferring[^.]*?)?keeps?\s+(?:Interaction to Next Paint\s*\()?INP\s*<\s*200\s*ms\)?\s+and\s+(?:Cumulative Layout Shift\s*\()?CLS\s*<\s*0\.1\)?\s+optimal\.?/gi, 'Basic HTML media hygiene check (live INP/CLS not measured in static HTML).');
  out = out.replace(/\b(?:Supports|Ensures)\s+verified\s+AI\s+search\s+crawlers[^.]*\./gi, 'Documents crawler access policy for verified AI search bots (publisher Brand/Legal sign-off required).');
  out = out.replace(/\bacross Google Knowledge Graph,\s*ChatGPT Search,\s*Claude,\s*and Perplexity\b/gi, 'for machine-readable page metadata (citation impact is unverified)');
  out = out.replace(/(^|[.!?]\s+)ensures\b/gi, (_, p1) => `${p1}Supports`);
  return out.replace(/\bensures\b/gi, 'supports');
}

export function validateRemedySnippetProvenance(code, paramName = '', { domain = '', grounding = null, internalLinkSamples = [] } = {}) {
  const src = String(code || '');
  const reasons = [];
  if (!src.trim()) return { allowed: true, reasons: [], isCrawlerPolicy: false };

  if (hasTemplatePlaceholders(src) || /DRAFT TEMPLATE|Populate verified first-party metrics|Internal Benchmark Study/i.test(src)) {
    reasons.push('Contains unresolved draft template or unverified benchmark placeholder text');
  }
  if (/\/methodology\b/i.test(src)) {
    const hasMethodologyLink = Array.isArray(internalLinkSamples) && internalLinkSamples.some((l) => /\/methodology\b/i.test(String(l?.href || l || '')));
    if (!hasMethodologyLink) {
      reasons.push('References /methodology URL not observed in sampled internal links');
    }
  }
  if (/Formatted for Google AI Overviews,\s*ChatGPT Search\s*&\s*Perplexity/i.test(src)) {
    reasons.push('Contains unverified multi-engine citation formatting claim');
  }
  if (/"knowsAbout"\s*:/i.test(src) && (!Array.isArray(grounding?.knows_about) || grounding.knows_about.length === 0)) {
    reasons.push('Declares "knowsAbout" topics not verified in page schema or brand-approved list');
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

function relabelStaticHtmlParamName(name, { cwvMeasuredByPsi = false } = {}) {
  const n = String(name || '');
  if (/core web vitals|inp responsiveness/i.test(n)) {
    return cwvMeasuredByPsi
      ? 'Core Web Vitals & INP (Google PSI)'
      : 'HTML Performance Hygiene (Static HTML — INP/CLS not measured)';
  }
  if (/mobile usability|layout stability/i.test(n)) {
    return cwvMeasuredByPsi
      ? 'Mobile Usability & Layout Stability (Google PSI)'
      : 'Viewport & Image Alt Hygiene (Static HTML)';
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
  barData: passedBarData = null,
  internalArchData: passedInternalArchData = null,
  expandedFullDetails = {},
  selectedParamRemedy = null,
  selectedDiagnosticItems = [],
  onProgress = null,
  download = true,
  logoLoader = null,
  reportType = 'executive',
}) => {
  const isPlaybook = reportType === 'playbook';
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

  const isPsiFallback = Boolean(
    result.crawl_status === 'psi_fallback' ||
    result.meta?.verified_psi_extracted ||
    liveSignals?.psi_telemetry
  );
  const cwvMeasuredByPsi = Boolean(isPsiFallback && liveSignals?.psi_telemetry?.core_web_vitals);
  const isCrawlBlocked = Boolean(
    !isPsiFallback && (
      result.crawl_blocked ||
      result.crawl_status === 'blocked' ||
      (result.meta?.is_bot_protected && result.meta?.verified_dom_extracted === false)
    )
  );
  const isCrawlInsufficient = Boolean(
    !isCrawlBlocked && !isPsiFallback && (result.crawl_insufficient || result.crawl_status === 'insufficient_data')
  );
  const isUnscoredDiagnostic = isCrawlBlocked || isCrawlInsufficient ||
    result.geo_overall_score === null ||
    result.geo_overall_score === undefined;

  const telemetry = result.engine_telemetry || result.meta?.engine_telemetry || {};
  const cv = result.cross_validation || {};
  const liveAiEngines = ENGINE_META.filter((e) => e.key !== 'copilot' && telemetry?.[e.key]?.status === 'live_api');
  const liveEngineCount = liveAiEngines.length;
  const isTrueMultiModel = liveEngineCount >= 2;

  const crawledPagesFromSignals = Array.isArray(liveSignals.crawled_pages) && liveSignals.crawled_pages.length > 0
    ? liveSignals.crawled_pages
    : [];
  const sampledPages = Array.isArray(result.sampled_pages) && result.sampled_pages.length > 0
    ? result.sampled_pages
    : (crawledPagesFromSignals.length > 0
      ? crawledPagesFromSignals
      : [{ url: canonicalUrl, status: isPsiFallback ? '200 OK (Google PSI)' : (result.meta?.verified_dom_extracted ? '200 OK' : 'Partial'), category: 'homepage' }]);
  const siteCrawlSummary = liveSignals.site_crawl_summary || null;
  const robotsPolicy = liveSignals.robots_policy || null;
  const sitemapDiscovery = liveSignals.sitemap_discovery || null;
  const scopeLabel = sampledPages.length === 1 ? 'Homepage Only (1 URL)' : `${sampledPages.length} Pages Audited`;

  const builder = new PdfReportBuilder(fonts, {
    brandColor,
    headerTitle: isPlaybook
      ? 'Enomai GEO  |  Technical Implementation Playbook'
      : (isTrueMultiModel ? 'Enomai GEO  |  Executive GEO Brief (AI Visibility)' : 'Enomai GEO  |  Executive GEO Brief'),
    headerSubtitle: `${domain}  |  ${scopeLabel}  |  ${timestamp}`,
    footerLeft: `enomai.com  |  Executive GEO Audit for ${domain}`,
  });

  if (isUnscoredDiagnostic) {
    const isBlockedCase = isCrawlBlocked && !isCrawlInsufficient;
    const blockReason = redactSensitiveProviderErrors(
      isBlockedCase
        ? (result.crawl_block_reason ||
          result.meta?.crawling_issues?.join(', ') ||
          'Target origin returned an Edge WAF / bot challenge or refused direct crawler extraction.')
        : (result.crawl_insufficient_reason ||
          result.meta?.crawl_insufficient_reason ||
          result.meta?.crawling_issues?.join(', ') ||
          'Target returned minimal crawlable static HTML or a login/auth wall.')
    );

    const metrics = result.crawl_metrics || result.meta?.crawl_metrics || {};
    const metricLine = metrics.word_count !== undefined
      ? `Observed Static HTML Metrics: HTTP ${metrics.http_status || 200} | ${metrics.word_count} words | ${metrics.headings_count || 0} headings${metrics.login_wall_reason ? ` | Gate: ${metrics.login_wall_reason}` : ''}`
      : '';
    const wikidataLine = grounding?.wikidata_url
      ? `External Entity Grounding: Verified Wikidata QID (${grounding.wikidata_url})`
      : '';

    builder.drawBanner({
      eyebrow: isBlockedCase
        ? 'Executive GEO Crawler Diagnostic — Unscored (WAF Blocked)'
        : 'Executive GEO Crawler Diagnostic — Unscored (Insufficient Data)',
      title: isBlockedCase
        ? `${companyName} — Automated Crawl Blocked`
        : `${companyName} — Insufficient Crawlable Data`,
      domain: `Target Origin: https://${domain}/`,
      rightKicker: `Audit Date: ${timestamp}`,
      leftLogo,
      rightLogo,
      metaLines: [
        `Prepared by: ${preparedBy}  |  Token Billing Status: 0 Tokens Deducted`,
        `Reason: ${blockReason}`,
        ...(metricLine ? [metricLine] : []),
        ...(wikidataLine ? [wikidataLine] : []),
      ],
      badges: [
        {
          label: isBlockedCase ? 'SCORE UNAVAILABLE (WAF BLOCKED)' : 'SCORE UNAVAILABLE (INSUFFICIENT DATA)',
          bg: isBlockedCase ? [185, 28, 28] : [180, 83, 9],
          color: [255, 255, 255]
        },
        { label: '0 TOKENS CHARGED', bg: [30, 41, 59], color: [226, 232, 240] },
      ],
    });

    builder.drawAlertBox({
      tone: isBlockedCase ? 'danger' : 'warning',
      badge: 'DO NOT SCORE BLIND',
      title: isBlockedCase
        ? 'Origin DOM Was Protected by Bot Mitigation / Firewall'
        : 'Login Wall or Thin Client-Rendered Shell Prevented Authoritative Scoring',
      body: isBlockedCase
        ? `Enomai refused to fabricate an artificial GEO score because live HTML extraction from https://${domain}/ did not succeed (${blockReason}).`
        : `Enomai refused to fabricate an artificial GEO score because static HTML from https://${domain}/ lacked sufficient public editorial DOM (${blockReason}).`,
    });

    builder.drawKpiGrid([
      { label: 'GEO Overall Score', value: 'N/A', sub: isBlockedCase ? 'Origin DOM blocked' : 'Insufficient static DOM', color: isBlockedCase ? [185, 28, 28] : [180, 83, 9] },
      { label: 'Google Tech Rating', value: 'N/A', sub: 'Requires live HTML', color: isBlockedCase ? [185, 28, 28] : [180, 83, 9] },
      { label: 'DOM Extraction', value: isBlockedCase ? 'Blocked' : 'Low Yield', sub: blockReason, valueSize: 12, color: [180, 83, 9] },
      { label: 'Token Charge', value: '0', sub: 'Credited back automatically', color: [22, 163, 74] },
    ]);

    builder.drawSectionHeader(
      isBlockedCase
        ? '1. Publisher Policy & Crawler Access Decision'
        : '1. SSR Hydration & Public Content Recommendations',
      isBlockedCase
        ? 'Allowing AI search or training bots is a publisher business & legal policy decision'
        : 'Making public product & entity facts accessible to non-JS AI crawlers'
    );
    builder.drawParagraph(
      isBlockedCase
        ? `- Review https://${domain}/robots.txt with Brand/Legal owners before changing bot rules (Google AI features use Googlebot + snippet controls; Google-Extended controls separate AI training/grounding).\n` +
          `- If audit inspection is desired, exempt Enomai's verified inspection request or provide an HTML snapshot.\n` +
          `- Re-run the Enomai GEO Audit once access policy is decided.`
        : `- Serve core product summaries, navigation links, and FAQs in server-rendered (SSR) HTML before JS hydration.\n` +
          `- Ensure public landing pages do not immediately gate automated crawlers behind an authentication/login wall.\n` +
          `- Publish public Schema.org Organization JSON-LD and /llms.txt outside authenticated app routes.`,
      { fontSize: 9.3, lineHeight: 14, gapAfter: 10 }
    );

    if (typeof onProgress === 'function') onProgress(3, 3);
    const safeDomain = domain.replace(/[^a-z0-9]/gi, '_');
    const diagFile = isBlockedCase
      ? `Enomai_GEO_Blocked_Diagnostic_${safeDomain}.pdf`
      : `Enomai_GEO_Insufficient_Data_Diagnostic_${safeDomain}.pdf`;
    return builder.save(diagFile, { download });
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
    ? `${liveEngineCount} Model-Memory APIs + Static HTML`
    : (liveEngineCount === 1
      ? `1 Model-Memory API (${liveAiEngines[0].label}) + Static HTML`
      : 'Static HTML Analysis Only (0 Model APIs)');

  const evidenceProbes = Array.isArray(result.evidence_probes) && result.evidence_probes.length > 0
    ? result.evidence_probes
    : (Array.isArray(result.meta?.evidence_probes) ? result.meta.evidence_probes : []);
  const promptCount = evidenceProbes.length;
  const runProvenance = result.run_provenance || result.meta?.run_provenance || {};
  const crawlQuality = result.crawl_quality || result.meta?.crawl_quality || 'adequate';
  const wordCount = Number(liveSignals.aio_signals?.word_count ?? 999);
  const isInconclusiveCrawl = !isPsiFallback && (crawlQuality === 'inconclusive_thin_dom' || (liveSignals.aio_signals?.is_spa && wordCount < 50));

  builder.drawBanner({
    eyebrow: isPlaybook
      ? 'GEO Technical Implementation Playbook (Engineering & Web)'
      : 'Executive GEO Brief — AI Engine Citability & Visibility',
    title: isPlaybook
      ? `${companyName} — GEO Technical Playbook`
      : (isTrueMultiModel
        ? `${companyName} — Executive GEO Brief`
        : `${companyName} — GEO Signal & Visibility Brief`),
    domain: `Audited URL: ${canonicalUrl} (${scopeLabel})`,
    rightKicker: `Audit Date: ${timestamp}`,
    leftLogo,
    rightLogo,
    metaLines: [
      `Prepared by: ${preparedBy}  |  Telemetry: ${engineScopeSummary}`,
      `GEO ${geoScore !== null ? `${geoScore}/100` : 'N/A'}  |  Static HTML ${googleScore !== null ? `${googleScore}/100` : 'N/A'}  |  AI Prompts Audited: ${promptCount}`,
    ],
    badges: [
      { label: `GEO Overall: ${geoScore !== null ? `${geoScore}/100` : 'N/A'} (${scopeLabel})`, bg: builder.brandDarkBgRgb, color: [255, 255, 255] },
      { label: `HTML Signals: ${googleScore !== null ? `${googleScore}/100` : 'N/A'}`, bg: [30, 41, 59], color: [226, 232, 240] },
      {
        label: isPsiFallback
          ? 'Google PSI: Lighthouse Verified'
          : (result.meta?.verified_dom_extracted ? 'Static HTML: 200 OK' : 'DOM: Partial Extraction'),
        bg: isPsiFallback
          ? [14, 116, 144]
          : (result.meta?.verified_dom_extracted ? [22, 101, 52] : [180, 83, 9]),
        color: [255, 255, 255],
      },
    ],
  });

  if (typeof onProgress === 'function') onProgress(2, 3);

  const googleParams = Array.isArray(result.google_parameters) ? result.google_parameters : [];
  const paramsText = googleParams.map((p) => `${p.parameter || p.name || ''} ${p.explanation || p.finding || ''}`).join(' ');
  const altMatch = paramsText.match(/(\d+)\s+image\(s\)\s+missing\s+alt/i);
  const genericLinkMatch = paramsText.match(/(\d+)\s+generic\/empty/i);
  const missingAlts = liveSignals.images?.without_alt ?? liveSignals.images_missing_alt ?? liveSignals.missing_alt_count ?? liveSignals.aio_signals?.images_missing_alt ?? liveSignals.images?.missing_alt ?? (altMatch ? Number(altMatch[1]) : 'N/A');
  const genericLinks = liveSignals.generic_anchor_count ?? liveSignals.aio_signals?.generic_anchor_count ?? (genericLinkMatch ? Number(genericLinkMatch[1]) : 'N/A');
  const missingAltSamples = Array.isArray(liveSignals.images?.missing_alt_samples) ? liveSignals.images.missing_alt_samples : [];
  const genericAnchorSamples = Array.isArray(liveSignals.aio_signals?.generic_anchor_samples) ? liveSignals.aio_signals.generic_anchor_samples : [];
  const headings = liveSignals.headings || {};
  const h1Count = headings.h1_count ?? headings.h1;
  const h2Count = headings.h2_count ?? headings.h2;
  const detectedSchemas = liveSignals.schema_types || liveSignals.schemas || result.meta?.schema_types || [];
  const robotsSummary = robotsPolicy?.found && robotsPolicy.ai_crawlers
    ? Object.entries(robotsPolicy.ai_crawlers).map(([bot, st]) => `${bot}: ${st}`).join(' | ')
    : 'robots.txt not fetched or unavailable';
  const sitemapNote = sitemapDiscovery?.found
    ? `${sitemapDiscovery.sitemap_url} (${sitemapDiscovery.total_urls_discovered} URLs)`
    : 'Not found at standard paths';

  const appendixInconclusiveItems = [];
  const resolvedBarParams = Array.isArray(passedBarData) && passedBarData.length > 0 ? passedBarData : googleParams;
  const evidenceSummary = result.evidence_summary || result.meta?.evidence_summary || null;

  if (isPlaybook) {
    // --- TECHNICAL PLAYBOOK: BRIEF SUMMARY + ADDITIONAL TECHNICAL DETAILS ONLY (NO EXECUTIVE DUPLICATION) ---
    builder.drawAlertBox({
      tone: 'info',
      badge: 'TECHNICAL PLAYBOOK SUMMARY',
      title: `Engineering & Implementation Reference — ${companyName} (${domain})`,
      body:
        `Companion document to the Executive GEO Brief (AI visibility, probes, and multi-engine consensus are in the Executive Brief).\n` +
        `• Scope: ${scopeLabel} | Sitemap: ${sitemapNote} | Schemas: ${(Array.isArray(detectedSchemas) ? detectedSchemas : []).join(', ') || 'None'}\n` +
        `• HTML Hygiene: H1: ${h1Count ?? 'N/A'}, H2: ${h2Count ?? 'N/A'}, Missing Alts (homepage): ${missingAlts}, Generic Links: ${genericLinks}\n` +
        `• robots.txt AI-Bot Policy: ${robotsSummary}`,
    });

    const playbookParams = Array.isArray(passedBarData) && passedBarData.length > 0 ? passedBarData : googleParams;
    if (playbookParams.length > 0) {
      builder.drawSectionHeader(
        '1. Full 10-Parameter Technical & HTML Audit Matrix',
        'Detailed technical checks (including HTML hygiene, schema, and unmeasured CWV notes) omitted from the Executive Brief'
      );
      builder.drawTable({
        columns: [
          { label: `Technical Parameter (Overall: ${googleScore !== null ? `${googleScore}/100` : 'N/A'})`, width: 2.35 },
          { label: 'Gemini', width: 0.62, align: 'center' },
          { label: 'OpenAI', width: 0.62, align: 'center' },
          { label: 'Claude', width: 0.62, align: 'center' },
          { label: 'Signal', width: 0.62, align: 'center' },
          { label: 'Score', width: 0.68, align: 'center' },
          { label: 'Status', width: 0.79, align: 'center' },
        ],
        rows: playbookParams.slice(0, 12).map((param, pIdx) => {
          const es = param.engine_scores || {};
          const pLabel = relabelStaticHtmlParamName(param.fullName || param.name || param.parameter || `Parameter ${pIdx + 1}`, { cwvMeasuredByPsi });
          const isNotTested = param.measured === false || param.score === null || param.score === undefined || (param.id === 'core_web_vitals' && (param.score == null || param.measured === false));
          const suppressScore = !isNotTested && isInconclusiveCrawl && !/entity|schema/i.test(pLabel);
          const sNum = Number(param.score);
          const scoreCell = isNotTested
            ? { text: 'N/A', bold: true, color: [100, 116, 139] }
            : suppressScore
              ? { text: 'Inconcl.', bold: true, color: [180, 83, 9] }
              : { text: Number.isFinite(sNum) ? `${sNum}/10` : 'N/A', bold: true, color: builder.brandInkRgb };
          const statusCell = isNotTested
            ? { text: 'Not Tested', bold: true, color: [100, 116, 139] }
            : suppressScore
              ? { text: 'Inconclusive', bold: true, color: [180, 83, 9] }
              : { text: sNum >= 8 ? 'Optimal' : 'Verified', bold: true, color: sNum >= 8 ? [22, 163, 74] : [217, 119, 6] };
          return [
            { text: `${pIdx + 1}. ${pLabel}`, bold: true },
            es.gemini != null ? String(es.gemini) : '-',
            es.openai != null ? String(es.openai) : '-',
            es.claude != null ? String(es.claude) : '-',
            es.copilot != null ? String(es.copilot) : '-',
            scoreCell,
            statusCell,
          ];
        }),
      });
    }
  } else {
  // --- 0. EXECUTIVE SUMMARY (MAIN FINDINGS & IMMEDIATE RECOMMENDATIONS) ---
  const execUnbranded = evidenceProbes.filter((p) => p.probe_type === 'unbranded_discovery');
  const execUnbrandedHits = execUnbranded.filter((p) => p.brand_mentioned || p.owned_domain_cited).length;
  const execLiveWeb = evidenceProbes.filter((p) => p.citation_basis === 'live_web_search');
  const execLiveWebHits = execLiveWeb.filter((p) => p.owned_domain_cited).length;
  const blockedBots = robotsPolicy?.ai_crawlers
    ? Object.entries(robotsPolicy.ai_crawlers).filter(([, st]) => st === 'disallowed').map(([b]) => b)
    : [];

  const pagesCrawledCount = siteCrawlSummary?.pages_crawled || sampledPages.length || 1;
  const siteWideMissingAlts = siteCrawlSummary?.total_missing_alts ?? missingAlts;
  const missingAltScopeLabel = pagesCrawledCount > 1
    ? `${missingAlts} on homepage (${siteWideMissingAlts} total across ${pagesCrawledCount} audited pages)`
    : `${missingAlts} on homepage`;

  const execSchemasLower = (Array.isArray(detectedSchemas) ? detectedSchemas : []).map((s) => String(s).toLowerCase());
  const execHasFaqSchema = execSchemasLower.some((s) => s.includes('faq'));
  const execHasBreadcrumbSchema = execSchemasLower.some((s) => s.includes('breadcrumb')) || Boolean(liveSignals?.aio_signals?.has_breadcrumb_schema);
  const missingSchemaItems = [
    ...(!execHasBreadcrumbSchema ? ['BreadcrumbList'] : []),
    ...(!execHasFaqSchema ? ['FAQPage'] : []),
  ];
  const schemaActionText = missingSchemaItems.length > 0
    ? `Add missing ${missingSchemaItems.join(' & ')} JSON-LD and declared 'knowsAbout' topics on core product/service pages`
    : `Maintain existing BreadcrumbList & FAQPage JSON-LD and expand declared 'knowsAbout' topics on core product/service pages`;

  const execFindings = [
    `• Site & Engine Coverage: Audited ${scopeLabel} (${isPsiFallback ? `${siteCrawlSummary?.dom_size_elements || 'N/A'} rendered DOM elements via Google PSI` : `avg ${siteCrawlSummary?.avg_word_count || wordCount} words/page`}) across ${liveEngineCount} model-memory AI API(s) + static HTML analysis.`,
    `• Technical GEO vs. AI Visibility: Technical GEO readiness scored ${geoScore !== null ? `${geoScore}/100` : 'N/A'} (HTML Signals: ${googleScore !== null ? `${googleScore}/100` : 'N/A'}${isInconclusiveCrawl ? ' — Note: thin static homepage DOM <50 words, likely JS-rendered' : ''}); unbranded AI discovery surfaced the brand in ${execUnbranded.length > 0 ? `${execUnbrandedHits}/${execUnbranded.length}` : '0/0'} non-branded queries${execLiveWeb.length > 0 ? ` (${execLiveWebHits}/${execLiveWeb.length} live web citations)` : ''}.`,
    blockedBots.length > 0
      ? `• Critical AI Crawler Block: robots.txt currently disallows ${blockedBots.join(', ')} — limiting AI training/retrieval visibility.`
      : `• AI Crawler Policy & Hygiene: ${robotsPolicy?.found ? 'robots.txt allows/partially allows major AI bots' : 'robots.txt not verified'}; observed ${missingAltScopeLabel} missing image alt attributes.`,
  ].join('\n');

  const execRecs = [
    blockedBots.length > 0
      ? `1. [Policy / Legal] Review robots.txt directives for ${blockedBots.join(', ')} to align AI search visibility with brand policy.`
      : `1. [CMO / Content] Expand product-level comparison tables & direct Q&A blocks on core product pages where unbranded AI discovery is below 100%.`,
    `2. [Web / Schema] ${schemaActionText} (currently ${grounding.same_as_links?.length || 0} sameAs profiles, ${grounding.knows_about?.length || 0} knowsAbout topics).`,
    `3. [Accessibility / SEO] Remediate missing alt attributes (${missingAltScopeLabel}) and generic anchor links across audited pages.`,
  ].join('\n');

  builder.drawAlertBox({
    tone: blockedBots.length > 0 || !isTrueMultiModel ? 'warning' : 'info',
    badge: 'EXECUTIVE SUMMARY',
    title: `Main Findings & Immediate Recommendations — ${companyName} (${domain})`,
    body: `MAIN FINDINGS:\n${execFindings}\n\nIMMEDIATE RECOMMENDATIONS:\n${execRecs}`,
  });

  // --- 1. CMO DECISIONS & SCOPE BRIEF (PAGE 1 PRIORITY) ---
  builder.drawSectionHeader(
    '1. Executive Decisions & Audit Scope (CMO Brief)',
    'Leadership decisions, run provenance, and what was vs. was not tested'
  );



  const traitKeys = Object.keys(TRAIT_LABELS);
  const traitVals = traitKeys.map((k) => Number(traits[k] ?? 0));
  const traitMean = traitVals.length > 0 ? Math.round(traitVals.reduce((a, b) => a + b, 0) / traitVals.length) : null;
  const scoreCalcNote = traitMean !== null && geoScore !== null
    ? `GEO Overall (${geoScore}/100) = 5-dimension mean (${traitVals.join(' + ')}) / 5 = ${traitMean}.`
    : '';

  const provLine = runProvenance.final_url
    ? `Run Provenance: Captured ${runProvenance.captured_at || timestamp} | Requested: ${runProvenance.requested_url || canonicalUrl} -> Final: ${runProvenance.final_url} | Mode: ${runProvenance.render_mode || 'static_html'} (${runProvenance.parser || 'cheerio'}) | Hash: ${runProvenance.content_hash || 'N/A'}`
    : `Run Provenance: Captured ${timestamp} | URL: ${canonicalUrl} | Mode: static_html (cheerio) — count changes across runs reflect measurement changes unless content hash matches.`;

  builder.drawAlertBox({
    tone: isInconclusiveCrawl || promptCount === 0 || !isTrueMultiModel ? 'warning' : 'info',
    badge: isInconclusiveCrawl ? 'INCONCLUSIVE CRAWL' : (isPsiFallback ? 'METHOD & SCOPE (GOOGLE PSI FALLBACK)' : 'METHOD & SCOPE DISCLOSURE'),
    title: isInconclusiveCrawl
      ? `INCONCLUSIVE STATIC CRAWL (${wordCount} words) | ${promptCount} Prompts`
      : (isPsiFallback
        ? `Scope: ${scopeLabel} | Google PSI (Lighthouse) | ${promptCount} Prompts`
        : `Scope: ${scopeLabel} | Static HTML | ${promptCount} Prompts`),
    body:
      `${isInconclusiveCrawl ? 'WARNING: Static HTML returned fewer than 50 visible words (likely client-rendered SPA shell); HTML scores are INCONCLUSIVE. ' : ''}${isPsiFallback ? `FALLBACK MODE: Direct HTTP crawl encountered edge WAF (${result.meta?.direct_crawl_block_reason || 'Bot Shield'}); Google PageSpeed Insights / Lighthouse rendered the live page and measured Core Web Vitals. ` : ''}${scoreCalcNote} Telemetry: ${engineScopeSummary}. ${provLine}\n` +
      `NOT TESTED in this run: ${promptCount === 0 ? 'Consumer AI prompts & live citation share (0 prompts run — see Sec. 2), ' : ''}${sampledPages.length === 1 ? 'inner category/article/support pages (homepage only), ' : ''}${isPsiFallback ? 'raw unauthenticated static HTML & JSON-LD (blocked behind edge WAF)' : 'live CrUX Core Web Vitals (INP/CLS) and rendered JS-only DOM'}${evidenceProbes.some(p => p.citation_basis === 'live_web_search') ? '.' : ', and live web-search grounding.'}\n` +
      `Score Stability Note: Multi-model LLM scoring runs at temperature 0 for maximum determinism; minor ±2-4 pt run-to-run variance may still occur across live provider responses.`,
  });

  const mentionCount = evidenceProbes.filter((p) => p.brand_mentioned).length;
  const citedCount = evidenceProbes.filter((p) => p.owned_domain_cited).length;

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
          ? '0 AI prompt/citation probes recorded in this run (Sec. 2)'
          : `${promptCount} AI probes: ${mentionCount}/${promptCount} brand mentions, ${citedCount}/${promptCount} owned-domain citations (Sec. 2)`,
        { text: promptCount === 0 ? 'Not Tested' : 'Observed', bold: true, color: promptCount === 0 ? [180, 83, 9] : [22, 163, 74] },
        promptCount === 0
          ? 'Run audience-task prompts in Q&A Workspace to establish citation baseline (Brand / CMO)'
          : 'Prioritize content & entity fixes on tasks where owned domain was NOT cited (CMO / Brand)',
        'S',
        'Increase owned-domain citation rate & entity accuracy across agreed audience prompts',
      ],
      [
        isPsiFallback
          ? `Google PSI hygiene: ${missingAlts} missing alt, ${genericLinks} generic link(s) (Ticket T-01)`
          : `Static HTML hygiene: ${missingAlts} on homepage (${siteWideMissingAlts} across ${pagesCrawledCount} audited page(s)) missing alt, ${genericLinks} generic link(s) (Ticket T-01)`,
        { text: 'Observed', bold: true, color: [22, 163, 74] },
        'Review flagged alt attributes & generic anchors on sampled URL (Web / Accessibility)',
        'S',
        'Each flagged image/link reviewed in context for meaningful or decorative role',
      ],
      [
        'AI crawler & schema policy (Sec. 5 & 6)',
        { text: 'Policy / Inferred', bold: true, color: [37, 99, 235] },
        'Confirm robots.txt AI-bot policy & approve entity facts before code deploy (Legal / Brand)',
        'M',
        'Signed-off crawler policy (Googlebot vs. Google-Extended) + Schema Validator pass',
      ],
    ],
  });

  const ownedChecked = Array.isArray(evidenceSummary?.owned_domains_checked) && evidenceSummary.owned_domains_checked.length > 0
    ? evidenceSummary.owned_domains_checked
    : [...new Set([domain, cleanDomain(runProvenance.requested_url), cleanDomain(runProvenance.final_url)].filter(Boolean))];

  // --- 2. REAL AI ANSWER & CITATION EVIDENCE ---
  builder.drawSectionHeader(
    '2. AI Model Answer & Recall Evidence (Prompted vs. Unbranded)',
    `Parametric AI Brand Memory (model training recall — no live web search in run) | Owned domains checked: ${ownedChecked.join(', ')}`
  );

  if (evidenceProbes.length > 0) {
    const promptedProbes = evidenceProbes.filter((p) => p.probe_type !== 'unbranded_discovery');
    const unbrandedProbes = evidenceProbes.filter((p) => p.probe_type === 'unbranded_discovery');
    const promptedMentions = promptedProbes.filter((p) => p.brand_mentioned).length;
    const unbrandedCited = unbrandedProbes.filter((p) => p.owned_domain_cited || p.brand_mentioned).length;
    const liveSearchProbes = evidenceProbes.filter((p) => p.citation_basis === 'live_web_search');
    const liveSearchCited = liveSearchProbes.filter((p) => p.owned_domain_cited).length;
    builder.drawKpiGrid([
      { label: 'AI Probes Executed', value: `${promptCount}`, sub: `${promptedProbes.length} prompted / ${unbrandedProbes.length} unbranded`, color: builder.brandInkRgb },
      { label: 'Prompted Recall', value: promptedProbes.length > 0 ? `${Math.round((promptedMentions / promptedProbes.length) * 100)}%` : 'N/A', sub: `${promptedMentions}/${promptedProbes.length} named brand`, color: promptedMentions > 0 ? [22, 163, 74] : [185, 28, 28] },
      { label: 'Unbranded Discovery', value: unbrandedProbes.length > 0 ? `${Math.round((unbrandedCited / unbrandedProbes.length) * 100)}%` : 'N/A', sub: `${unbrandedCited}/${unbrandedProbes.length} surfaced without naming`, color: [37, 99, 235] },
      { label: 'Live Web Citations', value: liveSearchProbes.length > 0 ? `${liveSearchCited}/${liveSearchProbes.length}` : 'Parametric', sub: liveSearchProbes.length > 0 ? 'Google Search Grounding' : 'AI Brand Memory (no live web search)', color: liveSearchCited > 0 ? [22, 163, 74] : [217, 119, 6] },
    ]);

    builder.drawTable({
      columns: [
        { label: 'Task & Prompt', width: 1.65 },
        { label: 'Engine / Basis', width: 1.15 },
        { label: 'Brand / Domain', width: 0.65, align: 'center' },
        { label: 'Entity', width: 0.8, align: 'center' },
        { label: 'Useful', width: 0.65, align: 'center' },
        { label: 'Cited Domains', width: 1.3 },
        { label: 'Answer Excerpt', width: 1.5 },
      ],
      rows: evidenceProbes.slice(0, 18).map((ep) => {
        const citedList = Array.isArray(ep.cited_domains) && ep.cited_domains.length > 0
          ? ep.cited_domains.slice(0, 4).join(', ')
          : (Array.isArray(ep.cited_urls) && ep.cited_urls.length > 0 ? ep.cited_urls.slice(0, 2).join(', ') : 'Not observed');
        const shortDate = ep.tested_at ? String(ep.tested_at).slice(0, 10) : (ep.probed_at || timestamp);
        const isMentioned = Boolean(ep.brand_mentioned ?? ep.brand_named);
        const isDomainCited = Boolean(ep.owned_domain_cited);
        const hitLabel = isMentioned ? 'Yes' : (isDomainCited ? 'Yes (Domain)' : 'No');
        const isHit = isMentioned || isDomainCited;
        return [
          `${ep.audience_task || 'Audience Task'}: ${String(ep.prompt || '').slice(0, 85)}`,
          `${ep.engine || 'Engine'}\n[${ep.citation_basis === 'live_web_search' ? 'Live Web' : 'Parametric'}]`,
          { text: hitLabel, bold: true, color: isHit ? [22, 163, 74] : [185, 28, 28] },
          ep.entity_correct || (ep.correct_company ? 'Observed' : 'Not observed'),
          ep.answer_useful || (ep.useful_answer ? 'Useful' : 'Not observed'),
          citedList,
          redactSensitiveProviderErrors(String(ep.answer_excerpt || ep.response_excerpt || 'Not observed')).slice(0, 110),
        ];
      }),
    });
  } else {
    builder.drawAlertBox({
      tone: 'warning',
      badge: 'EVIDENCE GAP',
      title: '0 Audience Questions or AI Answers Tested in This Run',
      body: 'Live AI engines were unavailable or skipped for prompt probing during this run. No brand mention, entity accuracy, or owned-domain citation rate was observed. Run the Q&A Workspace or Brand Safety Scanner with active API keys to measure real AI answers.',
    });
  }

  // --- 3. HEURISTIC SCORECARDS & TRAIT APPENDIX ---
  builder.drawSectionHeader(
    '3. Heuristic Scorecards & Dimension Appendix',
    'Score definitions & 0–100 breakdown (static HTML + available engine judgment; not live AI search rankings)'
  );

  builder.drawKpiGrid([
    {
      label: `GEO Score (${scopeLabel})`,
      value: isInconclusiveCrawl ? 'Inconclusive' : `${geoScore !== null ? `${geoScore}/100` : 'N/A'}`,
      sub: isInconclusiveCrawl ? `Thin static DOM (${wordCount} words)` : 'Mean of 5 dimensions below',
      color: isInconclusiveCrawl ? [180, 83, 9] : builder.brandInkRgb,
    },
    {
      label: 'HTML Signal Rating',
      value: isInconclusiveCrawl ? 'Inconclusive' : `${googleScore !== null ? `${googleScore}/100` : 'N/A'}`,
      sub: isInconclusiveCrawl ? 'Requires rendered fetch' : 'Mean of 10 static HTML checks',
      color: isInconclusiveCrawl ? [180, 83, 9] : [15, 23, 42],
    },
    {
      label: 'Grounding Health',
      value: `${groundingScore}%`,
      sub: 'Schema+Wikidata+sameAs sum',
      color: groundingScore >= 70 ? [22, 163, 74] : [217, 119, 6],
    },
    {
      label: 'AIO / Info Gain (HTML)',
      value: isInconclusiveCrawl ? 'Inconclusive' : `${aioScore !== null ? `${aioScore}%` : 'N/A'} / ${infoGainScore !== null ? `${infoGainScore}%` : 'N/A'}`,
      sub: isInconclusiveCrawl ? 'Static body unread (<50 words)' : `DOM heuristic (${scopeLabel})`,
      color: isInconclusiveCrawl ? [180, 83, 9] : [37, 99, 235],
    },
  ]);

  builder.drawTable({
    columns: [
      { label: 'Dimension', width: 2.8 },
      { label: 'Score (/100)', width: 1.0, align: 'center' },
      { label: 'Basis (Threshold)', width: 1.5, align: 'center' },
    ],
    rows: Object.keys(TRAIT_LABELS).map((k) => {
      const val = Number(traits[k] ?? 0);
      const label = ((k === 'brand_mentions' || k === 'topical_authority') && promptCount === 0)
        ? `${TRAIT_LABELS[k]} (HTML/Entity Heuristic — 0 prompts tested)`
        : TRAIT_LABELS[k];
      return [
        { text: label, bold: true },
        { text: `${val}/100`, bold: true, color: builder.brandInkRgb },
        {
          text: val >= 75 ? 'Score >= 75 (Static/Model)' : (val >= 55 ? '55–74 (Moderate)' : '< 55 (Review)'),
          color: val >= 75 ? [22, 163, 74] : (val >= 55 ? [217, 119, 6] : [185, 28, 28]),
        },
      ];
    }),
  });

  // --- 4. ENGINE PROVENANCE, MULTI-ENGINE CONSENSUS & TECHNICAL SIGNALS ---
  const probeEnginesList = [...new Set(evidenceProbes.map((p) => p.engine).filter(Boolean))];
  builder.drawSectionHeader(
    '4. Multi-Engine Cross-Validation & Consensus Verification Log',
    `Scoring Audit Pipeline (below) vs. Audience Probe Pipeline (${probeEnginesList.length > 0 ? probeEnginesList.join(', ') : 'None'}) — separate runs`
  );

  builder.drawTable({
    columns: [
      { label: 'Scoring Pipeline Engine', width: 1.5 },
      { label: 'Scoring Status', width: 1.5 },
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
        ? 'Model API (Model Memory)'
        : (status === 'heuristic_benchmark' ? 'Heuristic Benchmark'
          : (status === 'unavailable' ? 'Unavailable (engine unavailable this run)' : 'Recorded Audit'));
      const statusColor = status === 'live_api'
        ? [22, 163, 74]
        : (status === 'unavailable' ? [185, 28, 28] : [217, 119, 6]);

      return [
        { text: eng.label, bold: true },
        { text: statusLabel, bold: true, color: statusColor },
        { text: status === 'unavailable' ? '-' : (tel.model || (eng.key === 'copilot' ? 'DOM Benchmark' : '-')) },
        { text: avg, bold: true },
        { text: status === 'unavailable' ? '-' : (tel.latency_ms ? `${tel.latency_ms}ms` : '-') },
      ];
    }),
  });

  // Core GEO Trait Multi-Engine Consensus Matrix (mirrors on-screen Consensus Verification Log)
  const extractEngineTraits = (engScores) => {
    if (!engScores || typeof engScores !== 'object') return null;
    const out = {};
    let hasAny = false;
    traitKeys.forEach((k) => {
      const n = Number(engScores[k]);
      if (engScores[k] !== null && engScores[k] !== undefined && Number.isFinite(n)) {
        out[k] = n;
        hasAny = true;
      } else {
        out[k] = null;
      }
    });
    return hasAny ? out : null;
  };
  const gTraitScores = extractEngineTraits(cv.gemini);
  const oTraitScores = extractEngineTraits(cv.openai);
  const cTraitScores = extractEngineTraits(cv.claude);
  const copTraitScores = extractEngineTraits(cv.bing_copilot || cv.copilot);
  const avgTraitMap = (m) => {
    if (!m) return null;
    const vals = Object.values(m).filter((v) => typeof v === 'number');
    return vals.length > 0 ? (vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  };
  const gAvg = avgTraitMap(gTraitScores);
  const oAvg = avgTraitMap(oTraitScores);
  const cAvg = avgTraitMap(cTraitScores);
  const copAvg = avgTraitMap(copTraitScores);
  const validEngAvgs = [gAvg, oAvg, cAvg, copAvg].filter((v) => typeof v === 'number');
  const overallEngAvg = validEngAvgs.length > 0
    ? (validEngAvgs.reduce((a, b) => a + b, 0) / validEngAvgs.length).toFixed(1)
    : 'N/A';
  const activeEngineCount = [gTraitScores, oTraitScores, cTraitScores, copTraitScores].filter(Boolean).length;

  const consensusRows = traitKeys.map((k) => {
    const vals = [gTraitScores?.[k], oTraitScores?.[k], cTraitScores?.[k], copTraitScores?.[k]].filter((v) => typeof v === 'number');
    const avgNum = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    const avg = avgNum !== null ? avgNum.toFixed(1) : '-';
    const tScore = typeof traits[k] === 'number' ? traits[k] : (avgNum !== null ? Math.round(avgNum * 10) : null);
    return [
      { text: TRAIT_LABELS[k], bold: true },
      gTraitScores?.[k] !== null && gTraitScores?.[k] !== undefined ? String(gTraitScores[k]) : '-',
      oTraitScores?.[k] !== null && oTraitScores?.[k] !== undefined ? String(oTraitScores[k]) : '-',
      cTraitScores?.[k] !== null && cTraitScores?.[k] !== undefined ? String(cTraitScores[k]) : '-',
      copTraitScores?.[k] !== null && copTraitScores?.[k] !== undefined ? String(copTraitScores[k]) : '-',
      { text: avg, bold: true, color: builder.brandInkRgb },
      { text: tScore !== null ? `${tScore}/100` : '-', bold: true },
      `${vals.length}/4 Scored`,
    ];
  });
  consensusRows.push([
    { text: 'Observed Engine Consensus', bold: true },
    { text: gAvg !== null ? gAvg.toFixed(1) : '-', bold: true },
    { text: oAvg !== null ? oAvg.toFixed(1) : '-', bold: true },
    { text: cAvg !== null ? cAvg.toFixed(1) : '-', bold: true },
    { text: copAvg !== null ? copAvg.toFixed(1) : '-', bold: true },
    { text: overallEngAvg, bold: true, color: builder.brandInkRgb },
    { text: geoScore !== null ? `${geoScore}/100` : '-', bold: true },
    { text: `${liveEngineCount} Live / ${activeEngineCount} Active`, bold: true },
  ]);

  builder.drawTable({
    columns: [
      { label: 'Core GEO Trait (Consensus Matrix)', width: 1.95 },
      { label: 'Gemini', width: 0.65, align: 'center' },
      { label: 'OpenAI', width: 0.65, align: 'center' },
      { label: 'Claude', width: 0.65, align: 'center' },
      { label: 'Signal', width: 0.65, align: 'center' },
      { label: 'Avg/10', width: 0.65, align: 'center' },
      { label: 'Trait/100', width: 0.75, align: 'center' },
      { label: 'Status', width: 0.95, align: 'center' },
    ],
    rows: consensusRows,
  });

  // GEO-focused Signal & Parameter Verification Matrix (inconclusive items moved to Appendix in Executive Brief)
  if (isInconclusiveCrawl) {
    appendixInconclusiveItems.push({
      item: 'Static HTML Content Depth',
      status: 'Inconclusive',
      reason: `Static HTML returned <50 visible words (${wordCount} words); site likely relies on client-side JS rendering.`,
      howToVerify: 'Run a rendered headless-browser crawl (Playwright/CrUX) to inspect hydrated DOM.',
    });
  }
  if (!cwvMeasuredByPsi) {
    appendixInconclusiveItems.push({
      item: 'Live Core Web Vitals (INP / CLS)',
      status: 'Unmeasured',
      reason: 'Static HTML fetch does not execute JS or measure field Core Web Vitals.',
      howToVerify: 'Check Google PageSpeed Insights / CrUX field telemetry for production URLs.',
    });
  }
  if (!evidenceProbes.some((p) => p.citation_basis === 'live_web_search')) {
    appendixInconclusiveItems.push({
      item: 'Live Web-Search Grounding',
      status: 'Parametric Only',
      reason: 'AI probes in this run used parametric model knowledge without live web-search tool grounding.',
      howToVerify: 'Enable Google Search Grounding / Perplexity live search probes.',
    });
  }
  if (!grounding.knows_about || grounding.knows_about.length === 0) {
    appendixInconclusiveItems.push({
      item: 'Schema.org knowsAbout Topic Vectors',
      status: 'Needs Owner Input',
      reason: '0 knowsAbout topics declared in JSON-LD; requires Brand/Legal approval before publishing.',
      howToVerify: 'Approve 4-6 core industry topics and validate at validator.schema.org.',
    });
  }

  const mappedParams = resolvedBarParams.slice(0, 12).map((param, pIdx) => {
    const es = param.engine_scores || {};
    const pLabel = relabelStaticHtmlParamName(param.fullName || param.name || param.parameter || `Parameter ${pIdx + 1}`, { cwvMeasuredByPsi });
    const isTraditionalSeoOnly = (!cwvMeasuredByPsi && /INP\/CLS not measured/i.test(pLabel)) || /Viewport & Image Alt/i.test(pLabel);
    const suppressScore = (isInconclusiveCrawl && !/entity|schema/i.test(pLabel)) || isTraditionalSeoOnly;
    if (suppressScore) {
      appendixInconclusiveItems.push({
        item: pLabel,
        status: isTraditionalSeoOnly ? 'Traditional SEO / Unmeasured' : 'Inconclusive',
        reason: isTraditionalSeoOnly
          ? 'Traditional web performance/HTML hygiene metric rather than direct AI-engine citability.'
          : `Thin static HTML (${wordCount} words) prevented conclusive scoring.`,
        howToVerify: isPlaybook ? 'See Technical Playbook for implementation steps.' : 'Review in Technical Playbook or PageSpeed Insights.',
      });
    }
    return { param, pIdx, es, pLabel, suppressScore, sNum: Number(param.score) };
  });

  const visibleParams = isPlaybook ? mappedParams : mappedParams.filter((m) => !m.suppressScore);
  if (visibleParams.length > 0) {
    builder.drawTable({
      columns: [
        { label: isPlaybook ? `10 Technical & GEO Strength Parameters (Overall: ${googleScore !== null ? `${googleScore}/100` : 'N/A'})` : 'Conclusive GEO Citability & Readiness Signals', width: 2.35 },
        { label: 'Gemini', width: 0.62, align: 'center' },
        { label: 'OpenAI', width: 0.62, align: 'center' },
        { label: 'Claude', width: 0.62, align: 'center' },
        { label: 'Signal', width: 0.62, align: 'center' },
        { label: 'Score', width: 0.68, align: 'center' },
        { label: 'Status', width: 0.79, align: 'center' },
      ],
      rows: visibleParams.map(({ es, pLabel, suppressScore, sNum }, rowIdx) => [
        { text: `${rowIdx + 1}. ${pLabel}`, bold: true },
        es.gemini != null ? String(es.gemini) : '-',
        es.openai != null ? String(es.openai) : '-',
        es.claude != null ? String(es.claude) : '-',
        es.copilot != null ? String(es.copilot) : '-',
        {
          text: suppressScore ? 'Inconcl.' : (Number.isFinite(sNum) ? `${sNum}/10` : 'N/A'),
          bold: true,
          color: suppressScore ? [180, 83, 9] : builder.brandInkRgb,
        },
        {
          text: suppressScore ? 'Inconclusive' : (sNum >= 8 ? 'Optimal' : 'Verified'),
          bold: true,
          color: suppressScore ? [180, 83, 9] : (sNum >= 8 ? [22, 163, 74] : [217, 119, 6]),
        },
      ]),
    });
  }

  if (googleParams.length > 0) {
    builder.drawTable({
      columns: [
        { label: 'Signal / Check (Static HTML)', width: 2.3 },
        { label: 'Score', width: 0.9, align: 'center' },
        { label: 'Observed Finding & Note', width: 2.6 },
      ],
      rows: googleParams.slice(0, 12).map((p) => {
        const paramLabel = relabelStaticHtmlParamName(p.name || p.parameter || '', { cwvMeasuredByPsi });
        const rawNote = redactSensitiveProviderErrors(sanitizeCausalLanguage(p.explanation || p.reason || p.recommendation || '-'));
        const suppressScore = isInconclusiveCrawl && !/entity|schema/i.test(paramLabel);
        return [
          { text: paramLabel, bold: true },
          { text: suppressScore ? 'Inconclusive' : `${p.score ?? 'N/A'}/10`, bold: true, color: suppressScore ? [180, 83, 9] : [15, 23, 42] },
          { text: suppressScore ? `Inconclusive (thin/JS DOM — ${wordCount} words read): ${rawNote}` : rawNote },
        ];
      }),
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
      sub: grounding.wikidata_url
        ? `${grounding.wikidata_url}${grounding.wikidata_confidence ? ` (${grounding.wikidata_confidence}: ${grounding.wikidata_match_basis || 'matched'})` : ''}`
        : 'No QID found',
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
      label: 'sameAs & Topics',
      value: `${grounding.same_as_links?.length || 0} Profiles`,
      sub: `${grounding.knows_about?.length || 0} knowsAbout topics in schema`,
      color: (grounding.same_as_links?.length || 0) > 0 ? [22, 163, 74] : builder.brandInkRgb,
    },
  ]);

  const rawTitle = String(liveSignals.title || result.meta?.title || domain).replace(/(?:Loading\.{2,}\s*)+/gi, ' ').replace(/\s+/g, ' ').trim();
  const cleanTitle = rawTitle.length > 95 ? rawTitle.slice(0, 92) + '...' : rawTitle;

  builder.drawParagraph(
    `Audited Scope: ${canonicalUrl} (${scopeLabel})  |  Sitemap: ${sitemapNote}\n` +
    `Homepage Title: ${cleanTitle}  |  H1: ${h1Count ?? 'N/A'}  |  H2: ${h2Count ?? 'N/A'}\n` +
    `Detected Schemas: ${(Array.isArray(detectedSchemas) ? detectedSchemas : []).join(', ') || 'None'}\n` +
    `Observed robots.txt AI-Bot Policy: ${robotsSummary}`,
    { fontSize: 8.8, lineHeight: 13, gapAfter: 8 }
  );

  if (sampledPages.length > 1) {
    builder.drawTable({
      columns: [
        { label: 'Audited Site Page URL', width: 2.9 },
        { label: 'Category', width: 1.1 },
        { label: 'Words', width: 0.65, align: 'center' },
        { label: 'Schemas', width: 0.7, align: 'center' },
        { label: 'H1', width: 0.5, align: 'center' },
        { label: 'Missing Alt', width: 0.85, align: 'center' },
      ],
      rows: sampledPages.slice(0, 15).map((pg) => [
        String(pg.url || '').slice(0, 62),
        String(pg.category || 'page').replace(/_/g, ' '),
        String(pg.word_count ?? '-'),
        String(Array.isArray(pg.schemas) ? pg.schemas.length : '-'),
        pg.has_h1 === true ? 'Yes' : (pg.has_h1 === false ? 'No' : '-'),
        String(pg.missing_alt_count ?? '-'),
      ]),
    });
  }

  } // end if (!isPlaybook)

  // --- 6. INTERNAL ARCHITECTURE & LINK EQUITY (TECHNICAL PLAYBOOK ONLY) ---
  const aioSig = liveSignals.aio_signals || {};
  const landmarks = liveSignals.landmarks || {};
  const schemasLower = (Array.isArray(detectedSchemas) ? detectedSchemas : []).map((s) => String(s).toLowerCase());
  const hasBreadcrumbSchema = schemasLower.some((s) => s.includes('breadcrumb')) || Boolean(aioSig.has_breadcrumb_schema);
  const intLinksCount = Number(aioSig.internal_links) || 0;
  const descAnchorsCount = Number(aioSig.descriptive_anchor_count) || 0;
  const genAnchorsCount = Number(aioSig.generic_anchor_count) || 0;
  const isSpaArch = Boolean(aioSig.is_spa);
  const baseOrigin = String(canonicalUrl || `https://${domain}`).replace(/\/+$/, '');

  const archData = passedInternalArchData ||
    resolvedBarParams.find((p) => p.id === 'internal_architecture') ||
    null;

  const archLinkSamples = Array.isArray(aioSig.internal_link_samples) ? aioSig.internal_link_samples : [];
  const pillarExamples = archLinkSamples.length >= 2
    ? archLinkSamples.slice(0, 4).map((s, idx) => ({
        bad: idx === 0 ? '<a href="/features">Click here</a>' : idx === 1 ? '<a href="/pricing">Learn more</a>' : '<a href="/about">Read more</a>',
        goodHref: s.href,
        goodText: s.text && !s.is_generic ? s.text : `${companyName} — ${String(s.href || '').split('/').filter(Boolean).pop() || 'Core Overview'}`,
      }))
    : [
        { bad: '<a href="/services">Click here</a>', goodHref: `${baseOrigin}/#services`, goodText: `${companyName} Products, Services & Capabilities` },
        { bad: '<a href="/about">Learn more</a>', goodHref: `${baseOrigin}/#about`, goodText: `About ${companyName} — Official Company Profile & Credentials` },
        { bad: '<a href="/faq">Read more</a>', goodHref: `${baseOrigin}/#faq`, goodText: `${companyName} Customer Support & Frequently Asked Questions` },
      ];

  const navHtmlSnippet = `<!-- Paste inside your site header/footer or inside <div id="root"> fallback HTML -->
<nav aria-label="${companyName} Primary AI Crawler Navigation">
  <ul>
    <li><a href="${baseOrigin}/">${companyName} — Official Homepage &amp; Primary Hub</a></li>
${pillarExamples.map((p) => `    <li><a href="${p.goodHref}">${p.goodText}</a></li>`).join('\n')}
  </ul>
</nav>`;

  const breadcrumbJsonLdSnippet = `<!-- Paste inside the <head> section of ${baseOrigin} -->
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    {
      "@type": "ListItem",
      "position": 1,
      "name": "${companyName} Home",
      "item": "${baseOrigin}/"
    },
${pillarExamples.slice(0, 3).map((p, i) => `    {
      "@type": "ListItem",
      "position": ${i + 2},
      "name": "${String(p.goodText || '').replace(/"/g, '')}",
      "item": "${p.goodHref}"
    }`).join(',\n')}
  ]
}
</script>`;

  builder.drawSectionHeader(
    '6. Internal Architecture & Link Equity',
    `Verified live DOM audit of crawlable internal links, anchor text quality, semantic <nav> landmarks, and BreadcrumbList hierarchy${archData?.score ? ` (Score: ${archData.score}/10)` : ''}`
  );

  builder.drawKpiGrid([
    {
      label: 'Crawlable Internal Links',
      value: `${intLinksCount} Static <a>`,
      valueSize: 13,
      sub: intLinksCount === 0 && isSpaArch ? 'SPA JS-Rendered Links Only' : 'In Initial Server HTML',
      color: intLinksCount > 0 ? [22, 163, 74] : [217, 119, 6],
    },
    {
      label: 'Anchor Text Quality',
      value: `${descAnchorsCount} Descriptive`,
      valueSize: 13,
      sub: `${genAnchorsCount} Generic / Empty Anchors`,
      color: descAnchorsCount > 0 && genAnchorsCount === 0 ? [22, 163, 74] : [37, 99, 235],
    },
    {
      label: 'Semantic <nav> Landmark',
      value: landmarks.nav ? 'Detected' : 'Missing',
      valueSize: 13,
      sub: 'AI Crawler Menu Discovery',
      color: landmarks.nav ? [22, 163, 74] : [217, 119, 6],
    },
    {
      label: 'BreadcrumbList Schema',
      value: hasBreadcrumbSchema ? 'Detected' : 'Missing',
      valueSize: 13,
      sub: 'Hierarchy & Link Equity Graph',
      color: hasBreadcrumbSchema ? [22, 163, 74] : [217, 119, 6],
    },
  ]);

  const archBlocks = [];
  if (archData?.explanation) {
    archBlocks.push({
      text: `Verified Diagnosis for ${domain}: ${sanitizeCausalLanguage(archData.explanation)}`,
      size: 8.8,
      lineHeight: 12.5,
      gapBottom: 5,
    });
  }
  if (Array.isArray(archData?.implementation_steps) && archData.implementation_steps.length > 0) {
    archBlocks.push({
      text: 'Simple 3-Step Implementation Instructions:\n' + archData.implementation_steps.map((s, si) => `${si + 1}. ${sanitizeCausalLanguage(s)}`).join('\n'),
      size: 8.6,
      lineHeight: 12,
      color: [30, 41, 59],
      gapBottom: 5,
    });
  }
  if (archBlocks.length > 0) {
    builder.drawCard({
      headerLeft: `Internal Architecture Blueprint for ${companyName}`,
      badgeText: archData?.score ? `SCORE: ${archData.score}/10` : 'LIVE DOM AUDIT',
      badgeTone: 'brand',
      blocks: archBlocks,
    });
  }

  builder.drawTable({
    columns: [
      { label: 'Generic Anchor Text (Avoid — Zero AI Context)', width: 2.7 },
      { label: 'Entity-Rich Anchor Text (Implement — High AI Citability)', width: 4.2 },
    ],
    rows: pillarExamples.map((ex) => [
      { text: ex.bad, color: [185, 28, 28] },
      { text: `<a href="${ex.goodHref}">${ex.goodText}</a>`, color: [22, 101, 52] },
    ]),
  });

  builder.drawCodeBlock({
    title: 'Example 2: Crawlable Hub-and-Spoke <nav> HTML',
    language: 'HTML',
    code: navHtmlSnippet,
    fontSize: 7.4,
  });

  builder.drawCodeBlock({
    title: 'Example 3: BreadcrumbList JSON-LD Schema (<head>)',
    language: 'JSON-LD',
    code: breadcrumbJsonLdSnippet,
    fontSize: 7.4,
  });

  // --- 7. TOP ACTION ITEMS & PRESCRIBED REMEDIES (WEBSITE TEAM & CMO PLAYBOOK) ---
  builder.drawSectionHeader(
    '7. Top Action Items & Prescribed Remedies (Full Implementation Playbook)',
    'Complete diagnosis, step-by-step instructions, comments, example code, and draft schema blueprints for every action item'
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

  const altSampleText = missingAltSamples.length > 0
    ? ` (e.g. ${missingAltSamples.slice(0, 2).join(', ')})`
    : '';
  const linkSampleText = genericAnchorSamples.length > 0
    ? ` (e.g. "${genericAnchorSamples[0].text}" -> ${genericAnchorSamples[0].href})`
    : '';

  const ticketRows = [
    isInconclusiveCrawl
      ? [
          'T-01',
          canonicalUrl,
          `Static HTML returned ${wordCount} visible words / 0 unread images (thin SPA shell)`,
          'Re-test with rendered browser fetch before ticketing alt/link fixes (Web)',
          'Verify',
          'Rendered DOM snapshot',
          'Inconclusive Crawl',
        ]
      : [
          'T-01',
          canonicalUrl,
          `${missingAlts} image(s) missing alt on homepage (${siteCrawlSummary?.total_missing_alts ?? missingAlts} across ${siteCrawlSummary?.pages_crawled || sampledPages.length || 1} audited page(s))${altSampleText}; ${genericLinks} generic link(s)${linkSampleText} (Static HTML)`,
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
  const seenRemedyKeys = new Set();

  const pushRemedy = (entry) => {
    const dedupKey = `${String(entry.id || '').toLowerCase()}|${String(entry.title || '').toLowerCase().slice(0, 60)}`;
    if (seenRemedyKeys.has(dedupKey)) return;
    seenRemedyKeys.add(dedupKey);
    detailedRemedies.push(entry);
  };

  if (selectedParamRemedy) {
    const param = selectedParamRemedy;
    const sol = solutions[param.id] || solutions[`selected-param-${param.id}`] || solutions[`aio-param-${param.id}`] || solutions[param.name] || null;
    pushRemedy({
      id: param.id || param.name,
      title: param.remedy_title || sol?.title || `Remediate: ${param.name}`,
      category: param.category || 'Selected Parameter Remedy',
      parameterName: relabelStaticHtmlParamName(param.fullName || param.name, { cwvMeasuredByPsi }),
      score: param.score ?? null,
      verified_signals: param.verified_signals || '',
      scoring_insight: param.scoring_insight || null,
      explanation: sanitizeCausalLanguage(param.explanation || param.reason || ''),
      strategy_context: sanitizeCausalLanguage(sol?.description || ''),
      recommendation: sanitizeCausalLanguage(param.recommendation || ''),
      steps: (param.implementation_steps || []).map(sanitizeCausalLanguage),
      deploy_instructions: sanitizeCausalLanguage(sol?.placement_instructions || ''),
      sol_steps: (sol?.implementation_steps || []).map(sanitizeCausalLanguage),
      reference_links: Array.isArray(param.reference_links) ? param.reference_links : [],
      example_title: param.example_title || 'Example Code & Implementation Snippet',
      example_snippet: param.example_snippet || '',
      draft_schema_title: sol?.title || 'Draft Schema / Generated Code Blueprint',
      draft_schema_code: sol?.code_content || '',
      is_template_draft: Boolean(param.is_template_draft || sol?.is_template_draft),
    });
  }

  resolvedActions.forEach((item, idx) => {
    if (item && typeof item === 'object') {
      const keyName = item.parameterName || item.name || item.title;
      const paramLabel = relabelStaticHtmlParamName(item.parameterName || item.category || 'GEO Parameter', { cwvMeasuredByPsi });
      const sol = solutions[item.id] || (item.paramId ? (solutions[item.paramId] || solutions[`aio-param-${item.paramId}`] || solutions[`selected-param-${item.paramId}`]) : null) || solutions[idx] || solutions[keyName] || null;
      pushRemedy({
        id: item.id || `action-${idx}`,
        title: item.title || item.action || keyName || `Priority Action #${idx + 1}`,
        category: item.category || 'Verified AI Visibility & Citability Remedy',
        parameterName: paramLabel,
        score: item.score ?? null,
        verified_signals: item.verified_signals || '',
        scoring_insight: item.scoring_insight || null,
        explanation: sanitizeCausalLanguage(item.explanation || ''),
        strategy_context: sanitizeCausalLanguage(sol?.description || ''),
        recommendation: sanitizeCausalLanguage(item.recommendation || item.action || ''),
        steps: (item.implementation_steps || []).map(sanitizeCausalLanguage),
        deploy_instructions: sanitizeCausalLanguage(sol?.placement_instructions || ''),
        sol_steps: (sol?.implementation_steps || []).map(sanitizeCausalLanguage),
        reference_links: Array.isArray(item.reference_links) ? item.reference_links : [],
        example_title: item.example_title || 'Example Code & Implementation Snippet',
        example_snippet: item.example_snippet || '',
        draft_schema_title: sol?.title || 'Draft Schema / Generated Code Blueprint',
        draft_schema_code: sol?.code_content || '',
        is_template_draft: Boolean(item.is_template_draft || sol?.is_template_draft),
      });
    }
  });

  if (!isPlaybook) {
    // Executive Brief: CMO-friendly GEO Action Plan + 30-Day Roadmap + Appendix
    const cmoUnbranded = evidenceProbes.filter((pr) => pr.probe_type === 'unbranded_discovery');
    const cmoUnbrandedHits = cmoUnbranded.filter((pr) => pr.brand_mentioned || pr.owned_domain_cited).length;
    const cmoBlockedBots = robotsPolicy?.ai_crawlers
      ? Object.entries(robotsPolicy.ai_crawlers).filter(([, st]) => st === 'disallowed').map(([b]) => b)
      : [];
    const cmoTopics = Array.isArray(siteCrawlSummary?.discovered_topics) ? siteCrawlSummary.discovered_topics.slice(0, 3) : [];
    const topCompetitors = Array.isArray(evidenceSummary?.top_competitor_domains)
      ? evidenceSummary.top_competitor_domains.slice(0, 3).map((c) => c.domain).filter(Boolean)
      : [];

    builder.drawSectionHeader(
      `6. CMO Action Plan: Making ${companyName} More Visible & Citable by AI Engines`,
      'Plain-language strategic instructions for Marketing, Brand, and Web teams (implementation code is in the Technical Playbook)'
    );

    builder.drawCard({
      headerLeft: `4-Pillar AI Citability Playbook for ${companyName} (${domain})`,
      badgeText: 'CMO BRIEF',
      badgeTone: 'brand',
      blocks: [
        {
          text: `1. Open AI Discovery Channels (robots.txt & llms.txt): ${
            cmoBlockedBots.length > 0
              ? `Your robots.txt currently blocks ${cmoBlockedBots.join(', ')}. Coordinate with Legal/Security to allow verified AI search bots, and publish the generated /llms.txt file at https://${domain}/llms.txt so AI assistants read approved brand facts.`
              : `Keep verified AI search crawlers (OAI-SearchBot, PerplexityBot, Googlebot) open, and publish the generated /llms.txt file at https://${domain}/llms.txt as an authoritative, hallucination-resistant brand brief.`
          }`,
          size: 8.8,
          lineHeight: 12.6,
          color: [15, 23, 42],
          gapBottom: 5,
        },
        {
          text: `2. Win Unbranded Customer Queries on Product Pages: ${
            cmoUnbranded.length > 0
              ? `In non-branded AI discovery, ${companyName} surfaced in ${cmoUnbrandedHits}/${cmoUnbranded.length} queries${topCompetitors.length > 0 ? ` (competing domains cited: ${topCompetitors.join(', ')})` : ''}.`
              : 'Add direct-answer Q&A blocks on core product pages.'
          } Add a 45-word "What is / Who is it for" summary and a concise comparison table on top product pages${cmoTopics.length > 0 ? ` (e.g., ${cmoTopics.join(', ')})` : ''} so AI engines quote ${companyName} when buyers do not search by name.`,
          size: 8.8,
          lineHeight: 12.6,
          color: [15, 23, 42],
          gapBottom: 5,
        },
        {
          text: `3. Publish First-Party Proof & Original Data: Generative engines cite concrete numbers over generic marketing copy. Add dated first-party benchmarks, rates/terms tables, and verified customer metrics directly in server-rendered HTML on key landing and product pages.`,
          size: 8.8,
          lineHeight: 12.6,
          color: [15, 23, 42],
          gapBottom: 5,
        },
        {
          text: `4. Lock In Brand Entity Grounding: Ensure ${companyName}'s Wikidata entity (${grounding.wikidata_url ? 'Matched' : 'Currently Unlinked'}), Wikipedia, and official profiles (currently ${grounding.same_as_links?.length || 0} sameAs links) are consistently referenced so Gemini, ChatGPT, and Claude attribute facts to ${domain}.`,
          size: 8.8,
          lineHeight: 12.6,
          color: [15, 23, 42],
          gapBottom: 2,
        },
      ],
    });

    builder.drawTable({
      columns: [
        { label: 'Timeframe', width: 1.15 },
        { label: 'CMO / Team Instruction', width: 3.45 },
        { label: 'Owner', width: 1.25 },
        { label: 'Success KPI', width: 1.85 },
      ],
      rows: [
        [
          { text: 'Week 1\n(Quick Win)', bold: true, color: builder.brandInkRgb },
          cmoBlockedBots.length > 0
            ? `Approve AI-bot access policy (${cmoBlockedBots.join(', ')}) & publish /llms.txt at site root.`
            : `Publish the generated /llms.txt at https://${domain}/llms.txt & verify robots.txt AI-bot access.`,
          'Brand / Legal / Web',
          'AI crawlers permitted + live /llms.txt (200 OK)',
        ],
        [
          { text: 'Weeks 2–3\n(Content & Proof)', bold: true, color: [37, 99, 235] },
          `Add 45-word direct-answer summaries, Q&As, and fact tables to top product/category pages${cmoTopics.length > 0 ? ` (${cmoTopics[0]})` : ''}.`,
          'Content / Product Mktg',
          'Increase Unbranded AI Discovery & Cited Pages',
        ],
        [
          { text: 'Ongoing\n(Monthly)', bold: true, color: [22, 163, 74] },
          'Hand the companion Technical Playbook to Engineering for Schema.org & BreadcrumbList rollout; re-run GEO Journey monthly.',
          'Web / SEO / CMO',
          'Track Share of Voice vs. competitors in Evidence Trail',
        ],
      ],
    });

    if (selectedParamRemedy) {
      const sp = selectedParamRemedy;
      const si = sp.scoring_insight || null;
      const spBlocks = [
        ...(sp.verified_signals ? [{
          text: `Verified Signals: ${sp.verified_signals}`,
          style: 'bold',
          size: 8.3,
          lineHeight: 11.8,
          color: [22, 101, 52],
          gapBottom: 4,
        }] : []),
        ...(sp.explanation ? [{
          text: `Verified Live DOM Diagnosis: ${sanitizeCausalLanguage(sp.explanation)}`,
          size: 8.6,
          lineHeight: 12.2,
          color: [15, 23, 42],
          gapBottom: 4,
        }] : []),
        ...(si ? [
          {
            text: `What ${sp.score != null ? `${sp.score}/10` : 'This Score'} Means: ${si.meaning}`,
            size: 8.4,
            lineHeight: 12.0,
            color: [15, 23, 42],
            gapBottom: 3,
          },
          {
            text: `How It Was Calculated: ${si.calculation}`,
            size: 8.4,
            lineHeight: 12.0,
            color: [30, 41, 59],
            gapBottom: 3,
          },
          {
            text: `Verification & Trustworthiness (${si.trustBadge}): ${si.validity}`,
            size: 8.4,
            lineHeight: 12.0,
            color: [22, 101, 52],
            gapBottom: 4,
          },
        ] : []),
        ...(sp.recommendation ? [{
          text: `Recommended Action: ${sanitizeCausalLanguage(sp.recommendation)}`,
          style: 'bold',
          size: 8.5,
          lineHeight: 12.0,
          color: [15, 23, 42],
          gapBottom: 2,
        }] : []),
      ];
      builder.drawCard({
        headerLeft: `Selected Parameter Inspector: ${sp.fullName || sp.name}`,
        badgeText: sp.score != null ? `SCORE: ${sp.score}/10` : 'INSPECTED',
        badgeTone: 'brand',
        blocks: spBlocks,
      });
    }

    if (Array.isArray(selectedDiagnosticItems) && selectedDiagnosticItems.length > 0) {
      builder.drawSectionHeader(
        'Selected Diagnostic Findings & Recommended Actions',
        'PageSpeed Insights & Entity Knowledge Graph items explicitly pinned to this Executive Report'
      );
      builder.drawTable({
        columns: [
          { label: 'Diagnostic Item', width: 1.85 },
          { label: 'Measured Result', width: 1.15, align: 'center' },
          { label: 'Analysis & Impact', width: 2.35 },
          { label: 'Recommended Action', width: 2.35 },
        ],
        rows: selectedDiagnosticItems.map((item) => [
          { text: `${item.title}\n(${item.section})`, bold: true },
          {
            text: String(item.valueLabel || 'N/A'),
            bold: true,
            color:
              item.status === 'good'
                ? [22, 163, 74]
                : item.status === 'critical'
                  ? [220, 38, 38]
                  : item.status === 'needs_work'
                    ? [217, 119, 6]
                    : [71, 85, 105],
          },
          item.explanation || '',
          item.recommendation || '',
        ]),
      });
    }

    builder.drawSectionHeader(
      'Appendix: Reviewed Items — Inconclusive, Unmeasured, or Pending Policy Sign-Off',
      'Items checked during the audit that were excluded from main scoring due to missing evidence, static-HTML limits, or required owner approval'
    );
    builder.drawTable({
      columns: [
        { label: 'Reviewed Item', width: 2.0 },
        { label: 'Status', width: 1.15, align: 'center' },
        { label: 'Why Excluded from Verified Findings', width: 2.55 },
        { label: 'How to Validate', width: 2.0 },
      ],
      rows: appendixInconclusiveItems.map((ap) => [
        { text: ap.item, bold: true },
        { text: ap.status, bold: true, color: [180, 83, 9] },
        ap.reason,
        ap.howToVerify,
      ]),
    });

    if (typeof onProgress === 'function') onProgress(3, 3);
    const safeSlug = domain.replace(/[^a-z0-9]/gi, '_');
    return builder.save(`Enomai_GEO_Executive_Brief_${safeSlug}.pdf`, { download });
  }

  detailedRemedies.forEach((rem, idx) => {
    const combinedCodeForCheck = [rem.example_snippet, rem.draft_schema_code].filter(Boolean).join('\n');
    const provenance = validateRemedySnippetProvenance(combinedCodeForCheck, rem.parameterName, {
      domain,
      grounding,
      internalLinkSamples: liveSignals.aio_signals?.internal_link_samples || [],
    });

    const badgeText = !combinedCodeForCheck
      ? 'GUIDANCE'
      : (provenance.isCrawlerPolicy
          ? 'POLICY DECISION REQUIRED'
          : (provenance.allowed ? 'SOURCED CODE' : 'NEEDS OWNER INPUT'));
    const badgeTone = !combinedCodeForCheck ? 'neutral' : (provenance.allowed ? 'brand' : 'warning');

    const blocks = [];
    blocks.push({
      text: `${idx + 1}. ${rem.title}${rem.category ? `  [${rem.category}]` : ''}`,
      style: 'bold',
      size: 9.2,
      lineHeight: 13,
      color: [15, 23, 42],
      gapBottom: 4,
    });

    if (rem.verified_signals) {
      blocks.push({
        text: `Verified DOM Signals: ${rem.verified_signals}`,
        style: 'bold',
        size: 8.2,
        lineHeight: 11.5,
        color: [22, 101, 52],
        gapBottom: 4,
      });
    }

    if (rem.explanation) {
      blocks.push({
        text: `Why This Change Is Needed: ${rem.explanation}`,
        size: 8.6,
        lineHeight: 12.2,
        gapBottom: 4,
      });
    }

    if (rem.scoring_insight) {
      blocks.push({
        text: `Score Meaning (${rem.scoring_insight.trustBadge || 'Verified'}): ${rem.scoring_insight.meaning}\nHow Calculated: ${rem.scoring_insight.calculation}\nVerification & Trustworthiness: ${rem.scoring_insight.validity}`,
        size: 8.3,
        lineHeight: 11.8,
        color: [30, 41, 59],
        gapBottom: 4,
      });
    }

    if (rem.strategy_context && rem.strategy_context !== rem.explanation) {
      blocks.push({
        text: `Strategy Context & Comments: ${rem.strategy_context}`,
        size: 8.5,
        lineHeight: 12,
        color: [51, 65, 85],
        gapBottom: 4,
      });
    }

    if (rem.recommendation) {
      blocks.push({
        text: `Prescribed Remedy: ${rem.recommendation}`,
        style: 'bold',
        size: 8.6,
        lineHeight: 12.2,
        color: [30, 41, 59],
        gapBottom: 4,
      });
    }

    const mergedSteps = rem.steps.length > 0 ? rem.steps : rem.sol_steps;
    if (mergedSteps.length > 0) {
      blocks.push({
        text: 'Step-by-Step Instructions:\n' + mergedSteps.map((s, si) => `${si + 1}. ${s}`).join('\n'),
        size: 8.5,
        lineHeight: 12,
        color: [30, 41, 59],
        gapBottom: 4,
      });
    }

    if (rem.deploy_instructions) {
      blocks.push({
        text: `Deployment & Placement Notes: ${rem.deploy_instructions}`,
        size: 8.4,
        lineHeight: 11.8,
        color: [51, 65, 85],
        gapBottom: 4,
      });
    }

    if (rem.reference_links.length > 0) {
      blocks.push({
        text: 'Comments & Official Reference Links:\n' + rem.reference_links.map((r) => `- ${r.label}: ${r.url}`).join('\n'),
        size: 8.1,
        lineHeight: 11.5,
        color: [37, 99, 235],
        gapBottom: 4,
      });
    }

    if (!provenance.allowed) {
      blocks.push({
        text: provenance.isCrawlerPolicy ? 'Status: POLICY DECISION REQUIRED' : 'Status: NEEDS OWNER INPUT',
        style: 'bold',
        size: 8.4,
        lineHeight: 11.5,
        color: [180, 83, 9],
        gapBottom: 4,
      });
    }

    if (rem.example_snippet) {
      blocks.push({
        text: `${rem.example_title}:`,
        style: 'bold',
        size: 8.3,
        lineHeight: 11.5,
        color: [15, 23, 42],
        gapBottom: 2,
      });
      blocks.push({ type: 'code', text: rem.example_snippet, fontSize: 7.3 });
    }

    if (rem.draft_schema_code && rem.draft_schema_code.trim() !== rem.example_snippet.trim()) {
      blocks.push({
        text: `Draft Schema Blueprint (${rem.draft_schema_title}):`,
        style: 'bold',
        size: 8.3,
        lineHeight: 11.5,
        color: [15, 23, 42],
        gapBottom: 2,
      });
      blocks.push({ type: 'code', text: rem.draft_schema_code, fontSize: 7.3 });
    }

    builder.drawCard({
      headerLeft: `Remedy #${idx + 1}: ${rem.parameterName}${rem.score !== null ? ` (${rem.score}/10)` : ''}`,
      badgeText,
      badgeTone,
      blocks,
    });
  });

  if (Array.isArray(selectedDiagnosticItems) && selectedDiagnosticItems.length > 0) {
    builder.drawSectionHeader(
      'Selected Diagnostic Findings & Recommended Actions',
      'PageSpeed Insights & Entity Knowledge Graph items explicitly pinned to this Executive Report'
    );
    builder.drawTable({
      columns: [
        { label: 'Diagnostic Item', width: 1.85 },
        { label: 'Measured Result', width: 1.15, align: 'center' },
        { label: 'Analysis & Impact', width: 2.35 },
        { label: 'Recommended Action', width: 2.35 },
      ],
      rows: selectedDiagnosticItems.map((item) => [
        { text: `${item.title}\n(${item.section})`, bold: true },
        {
          text: String(item.valueLabel || 'N/A'),
          bold: true,
          color:
            item.status === 'good'
              ? [22, 163, 74]
              : item.status === 'critical'
                ? [220, 38, 38]
                : item.status === 'needs_work'
                  ? [217, 119, 6]
                  : [71, 85, 105],
        },
        item.explanation || '',
        item.recommendation || '',
      ]),
    });
  }

  if (typeof onProgress === 'function') onProgress(3, 3);
  const safeSlug = domain.replace(/[^a-z0-9]/gi, '_');
  return builder.save(isPlaybook ? `Enomai_GEO_Technical_Playbook_${safeSlug}.pdf` : `Enomai_GEO_Executive_Brief_${safeSlug}.pdf`, { download });
};
