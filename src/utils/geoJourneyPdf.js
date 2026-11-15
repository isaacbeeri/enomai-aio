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

  const evidenceProbes = Array.isArray(result.evidence_probes) && result.evidence_probes.length > 0
    ? result.evidence_probes
    : (Array.isArray(result.meta?.evidence_probes) ? result.meta.evidence_probes : []);
  const promptCount = evidenceProbes.length;
  const runProvenance = result.run_provenance || result.meta?.run_provenance || {};
  const crawlQuality = result.crawl_quality || result.meta?.crawl_quality || 'adequate';
  const wordCount = Number(liveSignals.aio_signals?.word_count ?? 999);
  const isInconclusiveCrawl = crawlQuality === 'inconclusive_thin_dom' || (liveSignals.aio_signals?.is_spa && wordCount < 50);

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
      `GEO ${geoScore !== null ? `${geoScore}/100` : 'N/A'}  |  Static HTML ${googleScore !== null ? `${googleScore}/100` : 'N/A'}  |  AI Prompts Audited: ${promptCount}`,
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

  if (typeof onProgress === 'function') onProgress(2, 3);

  // --- 1. CMO DECISIONS & SCOPE BRIEF (PAGE 1 PRIORITY) ---
  builder.drawSectionHeader(
    '1. Executive Decisions & Audit Scope (CMO Brief)',
    'Leadership decisions, run provenance, and what was vs. was not tested'
  );

  const googleParams = Array.isArray(result.google_parameters) ? result.google_parameters : [];
  const paramsText = googleParams.map((p) => `${p.parameter || p.name || ''} ${p.explanation || p.finding || ''}`).join(' ');
  const altMatch = paramsText.match(/(\d+)\s+image\(s\)\s+missing\s+alt/i);
  const genericLinkMatch = paramsText.match(/(\d+)\s+generic\/empty/i);
  const missingAlts = liveSignals.images?.without_alt ?? liveSignals.images_missing_alt ?? liveSignals.missing_alt_count ?? liveSignals.aio_signals?.images_missing_alt ?? liveSignals.images?.missing_alt ?? (altMatch ? Number(altMatch[1]) : 'N/A');
  const genericLinks = liveSignals.generic_anchor_count ?? liveSignals.aio_signals?.generic_anchor_count ?? (genericLinkMatch ? Number(genericLinkMatch[1]) : 'N/A');
  const missingAltSamples = Array.isArray(liveSignals.images?.missing_alt_samples) ? liveSignals.images.missing_alt_samples : [];
  const genericAnchorSamples = Array.isArray(liveSignals.aio_signals?.generic_anchor_samples) ? liveSignals.aio_signals.generic_anchor_samples : [];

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
    badge: isInconclusiveCrawl ? 'INCONCLUSIVE CRAWL' : 'METHOD & SCOPE DISCLOSURE',
    title: isInconclusiveCrawl
      ? `INCONCLUSIVE STATIC CRAWL (${wordCount} words) | ${promptCount} Prompts`
      : `Scope: ${scopeLabel} | Static HTML | ${promptCount} Prompts`,
    body:
      `${isInconclusiveCrawl ? 'WARNING: Static HTML returned fewer than 50 visible words (likely client-rendered SPA shell); HTML scores are INCONCLUSIVE. ' : ''}${scoreCalcNote} Telemetry: ${engineScopeSummary}. ${provLine}\n` +
      `NOT TESTED in this run: ${promptCount === 0 ? 'Consumer AI prompts & live citation share (0 prompts run — see Sec. 2), ' : ''}${sampledPages.length === 1 ? 'inner category/article/support pages (homepage only), ' : ''}live CrUX Core Web Vitals (INP/CLS), rendered JS-only DOM, and live web-search grounding.`,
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
        `Static HTML hygiene: ${missingAlts} image(s) missing alt, ${genericLinks} generic link(s) (Ticket T-01)`,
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

  const evidenceSummary = result.evidence_summary || result.meta?.evidence_summary || null;
  const ownedChecked = Array.isArray(evidenceSummary?.owned_domains_checked) && evidenceSummary.owned_domains_checked.length > 0
    ? evidenceSummary.owned_domains_checked
    : [...new Set([domain, cleanDomain(runProvenance.requested_url), cleanDomain(runProvenance.final_url)].filter(Boolean))];

  // --- 2. REAL AI ANSWER & CITATION EVIDENCE ---
  builder.drawSectionHeader(
    '2. AI Model Answer & Recall Evidence (Prompted vs. Unbranded)',
    `Parametric model responses (not live web-search citations) | Owned domains checked: ${ownedChecked.join(', ')}`
  );

  if (evidenceProbes.length > 0) {
    const usefulCount = evidenceProbes.filter((p) => p.answer_useful === 'Useful' || p.useful_answer).length;
    const promptedProbes = evidenceProbes.filter((p) => p.probe_type !== 'unbranded_discovery');
    const unbrandedProbes = evidenceProbes.filter((p) => p.probe_type === 'unbranded_discovery');
    const unbrandedCited = unbrandedProbes.filter((p) => p.owned_domain_cited || p.brand_mentioned).length;
    builder.drawKpiGrid([
      { label: 'AI Probes Executed', value: `${promptCount}`, sub: `${promptedProbes.length} prompted / ${unbrandedProbes.length} unbranded`, color: builder.brandInkRgb },
      { label: 'Brand Recall (Prompted)', value: `${Math.round((mentionCount / promptCount) * 100)}%`, sub: `${mentionCount}/${promptCount} named brand`, color: mentionCount > 0 ? [22, 163, 74] : [185, 28, 28] },
      { label: 'Domain in Output (Parametric)', value: `${Math.round((citedCount / promptCount) * 100)}%`, sub: `${citedCount}/${promptCount} (not web-search citation)`, color: citedCount > 0 ? [22, 163, 74] : [217, 119, 6] },
      { label: 'Unbranded Discovery', value: unbrandedProbes.length > 0 ? `${unbrandedCited}/${unbrandedProbes.length}` : 'N/A', sub: 'Brand surfaced without naming', color: [37, 99, 235] },
    ]);

    builder.drawTable({
      columns: [
        { label: 'Task & Prompt', width: 1.85 },
        { label: 'Engine / Date', width: 1.1 },
        { label: 'Brand', width: 0.55, align: 'center' },
        { label: 'Entity', width: 0.85, align: 'center' },
        { label: 'Useful', width: 0.65, align: 'center' },
        { label: 'Output URLs (Parametric)', width: 1.2 },
        { label: 'Answer Excerpt', width: 1.5 },
      ],
      rows: evidenceProbes.slice(0, 12).map((ep) => {
        const citedList = Array.isArray(ep.cited_domains) && ep.cited_domains.length > 0
          ? ep.cited_domains.slice(0, 4).join(', ')
          : (Array.isArray(ep.cited_urls) && ep.cited_urls.length > 0 ? ep.cited_urls.slice(0, 2).join(', ') : 'Not observed');
        const shortDate = ep.tested_at ? String(ep.tested_at).slice(0, 10) : (ep.probed_at || timestamp);
        const isMentioned = Boolean(ep.brand_mentioned ?? ep.brand_named);
        return [
          `${ep.audience_task || 'Audience Task'}: ${String(ep.prompt || '').slice(0, 85)}`,
          `${ep.engine || 'Engine'}\n(${shortDate})`,
          { text: isMentioned ? 'Yes' : 'No', bold: true, color: isMentioned ? [22, 163, 74] : [185, 28, 28] },
          ep.entity_correct || (ep.correct_company ? 'Observed' : 'Not observed'),
          ep.answer_useful || (ep.useful_answer ? 'Useful' : 'Not observed'),
          citedList,
          String(ep.answer_excerpt || ep.response_excerpt || 'Not observed').slice(0, 110),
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
      sub: isInconclusiveCrawl ? 'Static body unread (<50 words)' : 'DOM structure heuristic (1 URL)',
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

  // --- 4. ENGINE PROVENANCE & TECHNICAL SIGNALS ---
  const probeEnginesList = [...new Set(evidenceProbes.map((p) => p.engine).filter(Boolean))];
  builder.drawSectionHeader(
    '4. Separate Engine Pipelines & Static HTML Signals',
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

  if (googleParams.length > 0) {
    builder.drawTable({
      columns: [
        { label: 'Signal / Check (Static HTML)', width: 2.3 },
        { label: 'Score', width: 0.9, align: 'center' },
        { label: 'Observed Finding & Note', width: 2.6 },
      ],
      rows: googleParams.slice(0, 12).map((p) => {
        const paramLabel = relabelStaticHtmlParamName(p.name || p.parameter || '');
        const rawNote = sanitizeCausalLanguage(p.explanation || p.reason || p.recommendation || '-');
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

  const rawTitle = String(liveSignals.title || result.meta?.title || domain).replace(/(?:Loading\.{2,}\s*)+/gi, ' ').replace(/\s+/g, ' ').trim();
  const cleanTitle = rawTitle.length > 95 ? rawTitle.slice(0, 92) + '...' : rawTitle;

  builder.drawParagraph(
    `Audited URL: ${canonicalUrl} (${scopeLabel})\n` +
    `Title: ${cleanTitle}  |  H1: ${h1Count ?? 'N/A'}  |  H2: ${h2Count ?? 'N/A'}\n` +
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
          `${missingAlts} image(s) missing alt${altSampleText}; ${genericLinks} generic link(s)${linkSampleText} (Static HTML)`,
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
    const seenRemedyKeys = new Set();
    const seenExplanations = new Set();
    resolvedActions.forEach((item, idx) => {
      if (item && typeof item === 'object') {
        const keyName = item.parameterName || item.name || item.title;
        const paramLabel = relabelStaticHtmlParamName(item.parameterName || item.category || 'GEO Parameter');
        const sol = solutions[item.id] || solutions[idx] || expandedFullDetails[item.id] || expandedFullDetails[keyName] || solutions[keyName] || null;
        const expl = sanitizeCausalLanguage(sol?.description || item.explanation || item.recommendation || '');
        const explSig = expl.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 80);
        if (seenRemedyKeys.has(paramLabel.toLowerCase()) || (explSig && seenExplanations.has(explSig))) {
          return;
        }
        seenRemedyKeys.add(paramLabel.toLowerCase());
        if (explSig) seenExplanations.add(explSig);
        detailedRemedies.push({
          title: item.title || item.action || keyName || `Priority Action #${idx + 1}`,
          parameterName: paramLabel,
          score: item.score ?? null,
          explanation: expl,
          steps: (sol?.implementation_steps || item.implementation_steps || []).map(sanitizeCausalLanguage),
          code_content: sol?.code_content || item.example_snippet || '',
        });
      }
    });
  }

  detailedRemedies.forEach((rem, idx) => {
    const provenance = validateRemedySnippetProvenance(rem.code_content, rem.parameterName, {
      domain,
      grounding,
      internalLinkSamples: liveSignals.aio_signals?.internal_link_samples || [],
    });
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
        const gateAction = provenance.isCrawlerPolicy
          ? 'Action: Hold robots.txt changes until Brand & Legal confirm allow/block policy per crawler (Googlebot/OAI-SearchBot for search vs. Google-Extended for AI training).'
          : 'Action: Brand Manager must supply verified facts/hierarchy from owned pages and sign off before Web deploys.';
        blocks.push({
          text: `CODE SNIPPET BLOCKED BY PROVENANCE GATE — Owner Input & Sign-Off Required:\n` +
            provenance.reasons.map((r) => `- ${r}`).join('\n') +
            `\n${gateAction}`,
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
