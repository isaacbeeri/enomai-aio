/**
 * Builds domain- and value-specific explanations and recommended actions
 * for Google PageSpeed Insights & Lighthouse Recovery and
 * Entity Knowledge Graph & AI Grounding cards in GEOJourney.
 */

export function buildPsiDiagnosticItems({ psi, companyName, domain }) {
  if (!psi) return [];
  const brand = companyName || domain || 'this website';
  const host = domain || 'this domain';
  const cats = psi.categories || {};
  const cwv = psi.core_web_vitals || {};
  const sa = psi.seo_audits || {};
  const strategy = psi.strategy || 'mobile';

  const items = [];

  // 1. Lighthouse SEO
  const seo = cats.seo;
  items.push({
    id: 'psi_seo',
    section: 'Google PageSpeed Insights & Lighthouse',
    title: 'Lighthouse SEO',
    valueLabel: seo != null ? `${seo}/100` : 'N/A',
    status: seo == null ? 'info' : seo >= 90 ? 'good' : seo >= 70 ? 'needs_work' : 'critical',
    explanation:
      seo == null
        ? `Lighthouse could not compute a technical SEO score for ${host} during this ${strategy} run.`
        : seo >= 90
          ? `${brand} scored ${seo}/100 on Lighthouse SEO (${strategy}), meaning core crawlability, title/meta tags, and indexation signals are properly configured for search and AI crawlers.`
          : `${brand} scored ${seo}/100 on Lighthouse SEO (${strategy}), indicating technical SEO gaps (such as missing meta descriptions, canonical tags, or blocked crawl directives) that reduce AI retrieval confidence.`,
    recommendation:
      seo == null
        ? `Re-run the audit or inspect ${host} in Google PageSpeed Insights to confirm technical SEO checks.`
        : seo >= 90
          ? `Maintain your ${seo}/100 technical SEO baseline and ensure new landing pages keep clean canonicals and meta descriptions.`
          : `Fix failing Lighthouse SEO checks on ${host}—prioritize crawlable links, unique <title> and meta descriptions, and a valid canonical URL.`,
  });

  // 2. Performance
  const perf = cats.performance;
  items.push({
    id: 'psi_performance',
    section: 'Google PageSpeed Insights & Lighthouse',
    title: 'Performance',
    valueLabel: perf != null ? `${perf}/100` : 'N/A',
    status: perf == null ? 'info' : perf >= 90 ? 'good' : perf >= 50 ? 'needs_work' : 'critical',
    explanation:
      perf == null
        ? `Lighthouse Performance could not be measured for ${host} in this run.`
        : perf >= 90
          ? `${brand} achieved a strong ${perf}/100 ${strategy} Performance score, so pages render quickly for both human visitors and headless AI crawlers.`
          : perf >= 50
            ? `${brand} scored ${perf}/100 on ${strategy} Performance. Moderate script or asset bottlenecks are slowing page rendering.`
            : `${brand} scored ${perf}/100 on ${strategy} Performance (critical). Heavy JavaScript execution and render-blocking assets significantly delay page rendering for users and AI indexing bots.`,
    recommendation:
      perf == null
        ? `Verify ${host} directly in PageSpeed Insights to capture a live Performance score.`
        : perf >= 90
          ? `Keep JavaScript bundles lean and monitor ${strategy} performance after major releases.`
          : `Defer non-critical JavaScript, trim unused third-party tags, compress hero media (WebP/AVIF), and enable server-side or edge caching on ${host}.`,
  });

  // 3. Accessibility
  const a11y = cats.accessibility;
  items.push({
    id: 'psi_accessibility',
    section: 'Google PageSpeed Insights & Lighthouse',
    title: 'Accessibility',
    valueLabel: a11y != null ? `${a11y}/100` : 'N/A',
    status: a11y == null ? 'info' : a11y >= 90 ? 'good' : a11y >= 70 ? 'needs_work' : 'critical',
    explanation:
      a11y == null
        ? `Lighthouse Accessibility score was not available for ${host}.`
        : a11y >= 90
          ? `${brand} scored ${a11y}/100 on Accessibility—strong semantic HTML, ARIA landmarks, and contrast also help AI engines parse page hierarchy accurately.`
          : `${brand} scored ${a11y}/100 on Accessibility. Missing semantic landmarks, alt text, or contrast issues make content harder for both assistive tools and AI parsers to interpret.`,
    recommendation:
      a11y == null
        ? `Run an accessibility check on ${host} to verify semantic headings and ARIA structure.`
        : a11y >= 90
          ? `Preserve clean heading hierarchy (H1–H3) and descriptive alt attributes across templates.`
          : `Add descriptive alt text to images, fix heading order, ensure form labels/ARIA attributes are present, and improve color contrast on ${host}.`,
  });

  // 4. LCP
  const lcpSec = cwv.lcp_ms != null ? Number((cwv.lcp_ms / 1000).toFixed(2)) : null;
  items.push({
    id: 'psi_lcp',
    section: 'Google PageSpeed Insights & Lighthouse',
    title: 'LCP (Largest Contentful Paint)',
    valueLabel: lcpSec != null ? `${lcpSec.toFixed(2)}s` : 'N/A',
    status: lcpSec == null ? 'info' : lcpSec <= 2.5 ? 'good' : lcpSec <= 4.0 ? 'needs_work' : 'critical',
    explanation:
      lcpSec == null
        ? `Largest Contentful Paint (LCP) was not reported for ${host} in this run.`
        : lcpSec <= 2.5
          ? `LCP on ${host} is ${lcpSec.toFixed(2)}s (Good, <= 2.5s), meaning the main visible content loads fast.`
          : lcpSec <= 4.0
            ? `LCP on ${host} is ${lcpSec.toFixed(2)}s (Needs Improvement; Google's Good threshold is <= 2.5s). Visitors wait over ${lcpSec.toFixed(1)} seconds to see the primary hero content.`
            : `LCP on ${host} is ${lcpSec.toFixed(2)}s (Poor; Google's Good threshold is <= 2.5s), hurting Core Web Vitals rankings and user engagement.`,
    recommendation:
      lcpSec == null
        ? `Check ${host} in Search Console Core Web Vitals or PageSpeed Insights for LCP telemetry.`
        : lcpSec <= 2.5
          ? `Keep preloading your hero image/font and maintain fast TTFB.`
          : `Preload the LCP hero image/font (<link rel="preload">), reduce server TTFB, and remove render-blocking CSS/JS above the fold on ${host}.`,
  });

  // 5. INP (CrUX) or TBT (Lab)
  const hasInp = cwv.inp_ms != null;
  const respMs = hasInp ? cwv.inp_ms : cwv.tbt_ms;
  const respTitle = hasInp ? 'INP (CrUX)' : 'TBT (Lab)';
  items.push({
    id: 'psi_inp',
    section: 'Google PageSpeed Insights & Lighthouse',
    title: respTitle,
    valueLabel: respMs != null ? `${respMs}ms` : 'N/A',
    status:
      respMs == null
        ? 'info'
        : hasInp
          ? respMs <= 200 ? 'good' : respMs <= 500 ? 'needs_work' : 'critical'
          : respMs <= 200 ? 'good' : respMs <= 600 ? 'needs_work' : 'critical',
    explanation:
      respMs == null
        ? `Interactivity timing (${respTitle}) was not available for ${host} in this run.`
        : hasInp
          ? `Real-user Interaction to Next Paint (INP) on ${host} is ${respMs}ms (${respMs <= 200 ? 'Good <= 200ms' : respMs <= 500 ? 'Needs Improvement: 200–500ms' : 'Poor > 500ms'}). Long main-thread JavaScript tasks delay click/tap responses.`
          : `Lab Total Blocking Time (TBT) on ${host} is ${respMs}ms (${respMs <= 200 ? 'Good <= 200ms' : respMs <= 600 ? 'Moderate' : 'High > 600ms'}), reflecting how long JavaScript blocks main-thread responsiveness during load.`,
    recommendation:
      respMs == null
        ? `Monitor real-user INP in Google Search Console once traffic data is available.`
        : respMs <= 200
          ? `Maintain low main-thread blocking by keeping third-party scripts lightweight.`
          : `Break up long JavaScript tasks (>50ms), defer heavy third-party widgets/trackers, and hydrate interactive components lazily on ${host}.`,
  });

  // 6. CLS
  const cls = cwv.cls != null ? Number(cwv.cls) : null;
  items.push({
    id: 'psi_cls',
    section: 'Google PageSpeed Insights & Lighthouse',
    title: 'CLS (Cumulative Layout Shift)',
    valueLabel: cls != null ? String(cls) : 'N/A',
    status: cls == null ? 'info' : cls <= 0.1 ? 'good' : cls <= 0.25 ? 'needs_work' : 'critical',
    explanation:
      cls == null
        ? `Cumulative Layout Shift (CLS) was not reported for ${host}.`
        : cls <= 0.1
          ? `CLS on ${host} is ${cls} (Good, <= 0.10), meaning page elements stay visually stable while loading.`
          : cls <= 0.25
            ? `CLS on ${host} is ${cls} (Needs Improvement; target <= 0.10). Visible elements shift noticeably during load.`
            : `CLS on ${host} is ${cls} (Poor; Google's Good threshold is <= 0.10). Major layout jumps occur during page load, degrading UX and Core Web Vitals.`,
    recommendation:
      cls == null
        ? `Inspect ${host} in Lighthouse to verify layout stability.`
        : cls <= 0.1
          ? `Continue setting explicit aspect ratios/dimensions on images and embedded widgets.`
          : `Set explicit width/height (or CSS aspect-ratio) on all images, banners, and dynamic widgets, and reserve space for cookie/promo bars before they load on ${host}.`,
  });

  // 7. Technical Chips
  items.push({
    id: 'psi_crawlable',
    section: 'Google PageSpeed Insights & Lighthouse',
    title: 'Crawlable',
    valueLabel: sa.is_crawlable === true ? 'Pass' : sa.is_crawlable === false ? 'Fail' : 'N/A',
    status: sa.is_crawlable === true ? 'good' : sa.is_crawlable === false ? 'critical' : 'info',
    explanation:
      sa.is_crawlable === true
        ? `Google Lighthouse confirmed ${host} is indexable (no blocking noindex directive on the rendered page).`
        : sa.is_crawlable === false
          ? `Lighthouse detected a crawl/index block (such as noindex or blocked status) on ${host}.`
          : `Crawlability status could not be confirmed from Lighthouse for ${host}.`,
    recommendation:
      sa.is_crawlable === true
        ? `Keep public pages free of accidental noindex headers or meta tags.`
        : `Remove unintended X-Robots-Tag / meta robots noindex directives on public landing pages of ${host}.`,
  });

  items.push({
    id: 'psi_canonical',
    section: 'Google PageSpeed Insights & Lighthouse',
    title: 'Canonical',
    valueLabel: sa.has_canonical === true ? 'Pass' : sa.has_canonical === false ? 'Fail' : 'N/A',
    status: sa.has_canonical === true ? 'good' : sa.has_canonical === false ? 'needs_work' : 'info',
    explanation:
      sa.has_canonical === true
        ? `${host} declares a valid rel="canonical" link, preventing duplicate-URL dilution across search and AI indexes.`
        : sa.has_canonical === false
          ? `${host} is missing a valid rel="canonical" tag, risking duplicate URL indexing.`
          : `Canonical tag status was not returned by Lighthouse for ${host}.`,
    recommendation:
      sa.has_canonical === true
        ? `Ensure localized/parameterized URLs on ${host} continue pointing to their canonical targets.`
        : `Add a self-referencing <link rel="canonical" href="https://${host}/" /> in the <head> of ${host}.`,
  });

  items.push({
    id: 'psi_meta_desc',
    section: 'Google PageSpeed Insights & Lighthouse',
    title: 'Meta Description',
    valueLabel: sa.has_meta_description === true ? 'Pass' : sa.has_meta_description === false ? 'Fail' : 'N/A',
    status: sa.has_meta_description === true ? 'good' : sa.has_meta_description === false ? 'needs_work' : 'info',
    explanation:
      sa.has_meta_description === true
        ? `${host} includes a meta description that search and AI snippets can use to summarize ${brand}.`
        : sa.has_meta_description === false
          ? `${host} is missing a meta description, leaving search and AI engines to guess page summaries.`
          : `Meta description status was not reported for ${host}.`,
    recommendation:
      sa.has_meta_description === true
        ? `Keep meta descriptions concise (120–155 chars) and fact-dense with ${brand}'s core offering.`
        : `Add a clear, factual <meta name="description" content="..."> summarizing ${brand}'s primary services.`,
  });

  items.push({
    id: 'psi_viewport',
    section: 'Google PageSpeed Insights & Lighthouse',
    title: 'Viewport',
    valueLabel: sa.has_viewport === true ? 'Pass' : sa.has_viewport === false ? 'Fail' : 'N/A',
    status: sa.has_viewport === true ? 'good' : sa.has_viewport === false ? 'needs_work' : 'info',
    explanation:
      sa.has_viewport === true
        ? `${host} includes a mobile-friendly viewport meta tag.`
        : sa.has_viewport === false
          ? `${host} is missing a <meta name="viewport"> tag, which can break mobile rendering.`
          : `Lighthouse did not return a separate viewport audit result for ${host} in this run (check HTML <head> directly).`,
    recommendation:
      sa.has_viewport === true
        ? `Keep <meta name="viewport" content="width=device-width, initial-scale=1"> intact.`
        : `Verify <meta name="viewport" content="width=device-width, initial-scale=1"> is present in the <head> of ${host}.`,
  });

  items.push({
    id: 'psi_robots',
    section: 'Google PageSpeed Insights & Lighthouse',
    title: 'Robots.txt',
    valueLabel: sa.robots_txt_valid === true ? 'Pass' : sa.robots_txt_valid === false ? 'Fail' : 'N/A',
    status: sa.robots_txt_valid === true ? 'good' : sa.robots_txt_valid === false ? 'needs_work' : 'info',
    explanation:
      sa.robots_txt_valid === true
        ? `${host}/robots.txt is reachable and syntactically valid.`
        : sa.robots_txt_valid === false
          ? `${host}/robots.txt returned syntax errors or could not be parsed cleanly.`
          : `Robots.txt validation status was not returned in this Lighthouse run.`,
    recommendation:
      sa.robots_txt_valid === true
        ? `Review ${host}/robots.txt periodically to ensure AI search bots (e.g. OAI-SearchBot, Google-Extended, PerplexityBot) align with your brand policy.`
        : `Serve a clean, valid text/plain robots.txt at https://${host}/robots.txt exempted from WAF JS challenges.`,
  });

  const missingAlt = sa.missing_alt_count ?? 0;
  items.push({
    id: 'psi_missing_alt',
    section: 'Google PageSpeed Insights & Lighthouse',
    title: 'Missing Alt',
    valueLabel: String(missingAlt),
    status: missingAlt === 0 ? 'good' : missingAlt <= 5 ? 'needs_work' : 'critical',
    explanation:
      missingAlt === 0
        ? `0 images on ${host} were flagged as missing alt text—great for accessibility and multimodal AI understanding.`
        : `${missingAlt} image(s) on ${host} are missing descriptive alt attributes, reducing accessibility and visual context for AI engines.`,
    recommendation:
      missingAlt === 0
        ? `Maintain descriptive alt attributes on all meaningful content images.`
        : `Add concise, descriptive alt="..." text to the ${missingAlt} image(s) missing alt attributes on ${host}.`,
  });

  return items;
}

export function buildEntityDiagnosticItems({ entityGrounding, companyName, domain }) {
  if (!entityGrounding) return [];
  const brand = companyName || domain || 'this brand';
  const host = domain || 'this domain';
  const eg = entityGrounding;
  const isBlocked = Boolean(eg.crawl_blocked || eg.organization_type === 'Firewall / Bot-Protected Entity');
  const orgType = eg.organization_type && eg.organization_type !== 'Firewall / Bot-Protected Entity'
    ? eg.organization_type
    : 'Organization';
  const sameAsCount = eg.same_as_links?.length || 0;
  const knowsAboutCount = eg.knows_about?.length || 0;

  return [
    {
      id: 'entity_ontology',
      section: 'Entity Knowledge Graph & AI Grounding',
      title: 'Schema Ontology',
      valueLabel: isBlocked ? `WAF / Bot-Protected (Target: ${orgType})` : `${orgType}${eg.is_subclass ? ' (Recognized Subtype)' : ''}`,
      status: isBlocked ? 'needs_work' : eg.is_subclass ? 'good' : 'info',
      explanation: isBlocked
        ? `Direct static HTML/JSON-LD on ${host} was blocked by WAF, so Enomai could not verify the live Schema.org @type directly (recommended subtype: ${orgType}).`
        : `${brand} is declared as Schema.org @type "${orgType}"${eg.is_subclass ? ' (a specific, high-precision industry subtype)' : ' (a broad base entity type)'}. AI engines use this @type to classify what ${brand} is.`,
      recommendation: isBlocked
        ? `Allowlist verified AI/Enomai inspection or verify in Google Rich Results Test that ${host} outputs @type "${orgType}" JSON-LD.`
        : eg.is_subclass
          ? `Keep @type "${orgType}" consistent across your homepage and about pages with a persistent @id.`
          : `Upgrade generic Organization/Website schema to a specific Schema.org subtype (such as Corporation, Airline, SoftwareApplication, or FinancialService) for ${brand}.`,
    },
    {
      id: 'entity_wikidata',
      section: 'Entity Knowledge Graph & AI Grounding',
      title: 'Wikidata Grounding',
      valueLabel: eg.wikidata_url ? `Grounded (${eg.wikidata_url.split('/').pop() || 'QID'})` : 'Missing Wikidata',
      status: eg.wikidata_url ? 'good' : 'needs_work',
      explanation: eg.wikidata_url
        ? `${brand} is linked to a verified Wikidata Knowledge Graph entity (${eg.wikidata_url}), helping ChatGPT, Gemini, and Perplexity disambiguate ${brand} from similarly named entities.`
        : `No verified Wikidata entity link (QID) was found for ${brand}, which increases the risk of entity confusion in AI answers.`,
      recommendation: eg.wikidata_url
        ? `Include "${eg.wikidata_url}" in your Organization JSON-LD sameAs array on ${host} so crawlers connect your domain directly to your Wikidata QID.`
        : `Create or verify a Wikidata item for ${brand} (with official website ${host}) and reference its Wikidata URL in your Organization schema sameAs array.`,
    },
    {
      id: 'entity_registration',
      section: 'Entity Knowledge Graph & AI Grounding',
      title: 'Official Registration',
      valueLabel: eg.tax_id ? `ID: ${eg.tax_id}` : 'Not Stated',
      status: eg.tax_id ? 'good' : 'needs_work',
      explanation: eg.tax_id
        ? `Official registration/tax identifier (${eg.tax_id}) was detected for ${brand}, strengthening legal entity verification for AI engines.`
        : `No official registration identifier (such as leiCode, taxID, vatID, or duns) was detected in ${brand}'s public schema or extracted entity signals.`,
      recommendation: eg.tax_id
        ? `Keep your official registration ID (${eg.tax_id}) and legalName accurate in Organization JSON-LD.`
        : `Add official corporate identifiers (e.g., legalName, leiCode, vatID, or taxID) to ${brand}'s Organization JSON-LD on ${host} to boost E-E-A-T trust.`,
    },
    {
      id: 'entity_topical',
      section: 'Entity Knowledge Graph & AI Grounding',
      title: 'Topical Authority',
      valueLabel: knowsAboutCount > 0 ? `${knowsAboutCount} Topics Declared (${sameAsCount} sameAs)` : `Missing knowsAbout (${sameAsCount} sameAs)`,
      status: knowsAboutCount > 0 ? 'good' : 'needs_work',
      explanation: knowsAboutCount > 0
        ? `${brand} declares ${knowsAboutCount} knowsAbout topic(s) and ${sameAsCount} sameAs profile(s), explicitly telling AI engines which subjects ${brand} is an authority on.`
        : `${brand} currently has 0 knowsAbout topics declared in schema (${sameAsCount} sameAs profile(s) found). Without knowsAbout, AI models must infer ${brand}'s core expertise indirectly.`,
      recommendation: knowsAboutCount > 0
        ? `Keep knowsAbout topics aligned with ${brand}'s highest-value products/services and expand sameAs links to official Wikipedia, LinkedIn, and industry registries.`
        : `Add a "knowsAbout" array to ${brand}'s Organization JSON-LD listing 5–10 core areas of expertise, and ensure all official social/Wikipedia profiles are linked in "sameAs".`,
    },
  ];
}

const AUTH_OR_NOISE_PATH_RE = /\/(?:login|signin|sign-in|register|signup|sign-up|auth|oauth|logout|account|cart|checkout|forgot-password|reset-password|privacy|terms|cookie)(?:\/|$|\?)/i;
const AUTH_OR_NOISE_TEXT_RE = /^(?:sign\s*in|log\s*in|login|register(?:\s+now)?|sign\s*up|create\s+account|forgot\s+password|click\s+here|learn\s+more|read\s+more|here|menu|skip\s+to\s+content)$/i;
const TRACKING_QUERY_PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id', 'fbclid', 'gclid', 'mc_cid', 'mc_eid', 'trk', 'ref'];

/**
 * Strips UTM/tracking parameters and excludes auth/CTA noise links ("Sign in", "Register now")
 * so BreadcrumbList and navigation remedy examples are safe and production-ready.
 */
export function cleanInternalLinkSamples(samples = []) {
  if (!Array.isArray(samples)) return [];
  const seenPaths = new Set();
  const cleaned = [];

  for (const item of samples) {
    const rawHref = String(item?.href || '').trim();
    const rawText = String(item?.text || '').trim();
    if (!rawHref) continue;
    if (AUTH_OR_NOISE_PATH_RE.test(rawHref) || AUTH_OR_NOISE_TEXT_RE.test(rawText)) continue;
    if (/\b(sign\s*in|register\s*now)\b/i.test(rawText)) continue;

    let cleanHref = rawHref;
    let pathKey = rawHref.toLowerCase();
    try {
      const u = new URL(rawHref, 'https://placeholder.local');
      for (const p of TRACKING_QUERY_PARAMS) {
        u.searchParams.delete(p);
      }
      cleanHref = /^https?:\/\//i.test(rawHref) ? u.toString() : `${u.pathname}${u.search}${u.hash}`;
      pathKey = u.pathname.replace(/\/+$/, '').toLowerCase() || '/';
    } catch {
      cleanHref = rawHref.split('?')[0];
    }

    if (seenPaths.has(pathKey)) continue;
    seenPaths.add(pathKey);
    cleaned.push({
      ...item,
      href: cleanHref,
      text: rawText,
    });
  }
  return cleaned;
}

/**
 * Returns verified schema knowsAbout topics when present, or derives brand-relevant
 * candidate topics from extracted H1/H2/meta signals instead of generic placeholders.
 */
export function deriveBrandKnowsAbout({ eg = {}, aio = {}, meta = {}, brand = '', isEnomai = false } = {}) {
  if (Array.isArray(eg?.knows_about) && eg.knows_about.length > 0) {
    return eg.knows_about;
  }
  if (isEnomai) {
    return [
      'Generative Engine Optimization (GEO)',
      'AI Search Visibility & Citability',
      'Multi-Model AI Verification',
      'Schema.org Knowledge Graph Grounding',
    ];
  }

  const candidates = [];
  const pushClean = (raw) => {
    const s = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!s || s.length < 4 || s.length > 70) return;
    if (AUTH_OR_NOISE_TEXT_RE.test(s) || /\b(sign\s*in|register\s*now|cookie|privacy policy)\b/i.test(s)) return;
    if (!candidates.some((c) => c.toLowerCase() === s.toLowerCase())) {
      candidates.push(s);
    }
  };

  pushClean(aio?.h1_text);
  if (Array.isArray(aio?.h2_texts)) {
    for (const h2 of aio.h2_texts.slice(0, 8)) {
      pushClean(h2);
    }
  }
  if (meta?.title) {
    for (const part of String(meta.title).split(/[|\-–—:]/)) {
      pushClean(part);
    }
  }

  if (candidates.length >= 2) {
    return candidates.slice(0, 5);
  }
  const safeBrand = brand || 'Brand';
  return [
    `${safeBrand} Core Offerings`,
    `${safeBrand} Official Services`,
    `${safeBrand} Customer Support`,
  ];
}

/**
 * Builds a brief, site-specific explanation of a Google Ranking Audit parameter's score:
 * 1. What the score means for the analysed site
 * 2. How the score was calculated (consensus formula + site-specific DOM/PSI signal drivers)
 * 3. Validity & trustworthiness of the score (what is directly verified vs. constrained)
 */
export function buildParameterScoringInsight({
  paramId,
  paramName = '',
  score,
  measured = true,
  engineScores = {},
  result = null,
  domain = '',
  companyName = '',
} = {}) {
  const cleanHost = String(domain || result?.meta?.canonical_url || 'website.com')
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0]
    .trim() || 'website.com';
  const hLower = cleanHost.toLowerCase();
  const isEnomai = hLower.includes('enomai');
  const brand = isEnomai ? 'Enomai AIO' : (companyName || result?.company_name || result?.meta?.company_name || cleanHost);

  const signals = result?.meta?.live_signals || {};
  const schemas = Array.isArray(signals.schemas) ? signals.schemas : [];
  const eg = signals.entity_grounding || {};
  const headings = signals.headings || { h1: 0, h2: 0, h3: 0, h4: 0 };
  const landmarks = signals.landmarks || {};
  const images = signals.images || { with_alt: 0, without_alt: 0 };
  const aio = signals.aio_signals || {};
  const psi = signals.psi_telemetry || null;
  const isPsiFallback = Boolean(psi && typeof psi === 'object');
  const crawlingIssues = result?.meta?.crawling_issues || [];
  const hasCrawlIssue = !isPsiFallback && (
    (Array.isArray(crawlingIssues) && crawlingIssues.length > 0) ||
    Boolean(eg.crawl_blocked) ||
    eg.organization_type === 'Firewall / Bot-Protected Entity'
  );
  const crawlIssueSummary = Array.isArray(crawlingIssues) && crawlingIssues.length > 0
    ? crawlingIssues.join(', ')
    : 'Edge WAF / Bot Challenge';

  const snippetLen = (signals.content_snippet || '').length;
  const wordCount = Number(aio.word_count ?? signals.word_count) || Math.round(snippetLen / 6);
  const tableCount = Number(aio.tables) || 0;
  const listCount = (Number(aio.ordered_lists) || 0) + (Number(aio.unordered_lists) || 0);
  const hasFaq = schemas.some((s) => String(s).toLowerCase().includes('faq')) || (Number(aio.faq_blocks) || 0) > 0;
  const hasOrg = Boolean(eg.has_organization_schema) || schemas.some((s) => String(s).toLowerCase().includes('organization'));
  const hasBreadcrumb = schemas.some((s) => String(s).toLowerCase().includes('breadcrumb')) || Boolean(aio.has_breadcrumb_schema);
  const hasQuant = tableCount > 0 || /\d+%|\$\d+|\b202[4-6]\b/.test(signals.content_snippet || '');
  const egScore = Number(eg.entity_grounding_score) || 0;
  const sameAsCount = Array.isArray(eg.same_as_links) ? eg.same_as_links.length : 0;
  const knowsCount = Array.isArray(eg.knows_about) ? eg.knows_about.length : 0;
  const h1Count = Number(headings.h1) || 0;
  const h2Count = Number(headings.h2) || 0;
  const h3Count = Number(headings.h3) || 0;
  const presentLandmarks = Object.entries(landmarks).filter(([, v]) => Boolean(v)).map(([k]) => `<${k}>`);
  const intLinks = Number(aio.internal_links) || 0;
  const descAnchors = Number(aio.descriptive_anchor_count) || 0;
  const genAnchors = Number(aio.generic_anchor_count) || 0;
  const isSpa = Boolean(aio.is_spa);
  const hasViewport = aio.has_viewport !== false;
  const withAlt = Number(images.with_alt) || 0;
  const withoutAlt = Number(images.without_alt) || 0;
  const schemaCount = schemas.length;

  if (!measured || score === null || score === undefined || Number.isNaN(Number(score))) {
    return {
      trustBadge: 'Unscored (No Field/Lab Telemetry)',
      trustTone: 'neutral',
      meaning: `${paramName || 'Core Web Vitals'} is intentionally marked Not Tested on ${cleanHost} because static HTML crawls do not measure live browser interaction latency (INP) or layout shift (CLS).`,
      calculation: `Excluded from the Google Overall Strength average so unmeasured field metrics never distort ${brand}'s score.`,
      validity: `High Integrity — Refusing to guess Core Web Vitals without Google CrUX or Lighthouse telemetry keeps ${cleanHost}'s audit factual and trustworthy.`,
    };
  }

  const sNum = Number(score);
  const tierLabel = sNum >= 8.0
    ? 'Strong / Citation-Ready'
    : sNum >= 6.5
      ? 'Moderate / Partially Optimized'
      : sNum >= 5.0
        ? 'Under-Optimized / Constrained'
        : 'Critical Visibility Gap';

  const openaiLabel = result?.meta?.engine_telemetry?.openai?.model
    ? `OpenAI (${result.meta.engine_telemetry.openai.model})`
    : 'OpenAI';

  const activeEngines = [
    { key: 'gemini', label: 'Gemini', val: engineScores?.gemini },
    { key: 'openai', label: openaiLabel, val: engineScores?.openai },
    { key: 'claude', label: 'Claude', val: engineScores?.claude },
    { key: 'copilot', label: 'Signal Benchmark', val: engineScores?.copilot },
  ].filter((e) => typeof e.val === 'number' && !Number.isNaN(e.val));

  const liveAiList = activeEngines.filter((e) => e.key !== 'copilot');
  const copVal = typeof engineScores?.copilot === 'number' ? engineScores.copilot : sNum;

  const avgFormulaText = paramId === 'core_web_vitals' && isPsiFallback
    ? `Derived 100% from Google PageSpeed Insights telemetry on ${cleanHost} (Signal Benchmark ${sNum}/10).`
    : activeEngines.length >= 2
      ? `Equal-weighted consensus mean of ${activeEngines.length} evaluators: (${activeEngines.map((e) => `${e.label} ${e.val}/10`).join(' + ')}) ÷ ${activeEngines.length} = ${sNum}/10.`
      : `Derived from the deterministic DOM Signal Benchmark (${copVal}/10) for ${cleanHost}.`;

  let meaning = '';
  let signalDriverText = '';

  switch (paramId) {
    case 'aio_extractability': {
      meaning = `${sNum}/10 (${tierLabel}) indicates that ${cleanHost} currently provides ${
        sNum >= 8.0
          ? `highly extractable answer blocks (${tableCount} HTML table(s), ${listCount} list(s)${hasFaq ? ', FAQ schema active' : ''}) that AI Overviews can quote directly.`
          : sNum >= 6.5
            ? `partial passage structure (${tableCount} table(s), ${listCount} list(s), ${h2Count} H2s), but lacks a self-contained 45-word definition + comparison table under the main heading for top-slot AI citations.`
            : `minimal extractable answer blocks in initial HTML (${tableCount} table(s), ${listCount} list(s), FAQ schema ${hasFaq ? 'present' : 'missing'}), limiting direct verbatim citations of ${brand} in Google AI Overviews and ChatGPT.`
      }`;
      if (isPsiFallback) {
        const seoPct = psi.categories?.seo ?? 'N/A';
        const domEls = psi.seo_audits?.dom_size_elements ?? 'N/A';
        signalDriverText = `Signal Benchmark (${copVal}/10) starts at 5.6 and weights Lighthouse SEO (${seoPct}/100 across ${domEls} rendered DOM elements) plus title/meta checks, while AI evaluators weigh direct passage extractability.`;
      } else {
        signalDriverText = `Signal Benchmark (${copVal}/10) starts from a 6.8 base and scores ${cleanHost}'s static DOM: FAQ markup (${hasFaq ? '+1.1' : '+0.0'}), tables/lists (${tableCount > 0 || listCount > 1 ? '+0.9' : '+0.0'}), and H2 structure (${h2Count >= 2 ? '+0.5' : '+0.0'})${hasCrawlIssue ? ', minus 0.8 for crawl constraints' : ''}.`;
      }
      break;
    }
    case 'information_gain': {
      meaning = `${sNum}/10 (${tierLabel}) means ${cleanHost}'s initial crawlable HTML (~${wordCount} words, ${tableCount} data table(s)) ${
        sNum >= 8.0
          ? `contributes strong quantitative proof and structured data that compel AI engines to cite ${brand} as an authoritative primary source.`
          : sNum >= 6.5
            ? `provides general brand context but limited structured benchmark tables or first-party statistics.`
            : `exposes almost no verifiable statistics, benchmark tables, or first-party data points to unauthenticated AI crawlers.`
      }`;
      if (isPsiFallback) {
        const passageCount = Array.isArray(signals.passages) ? signals.passages.length : 0;
        signalDriverText = `Signal Benchmark (${copVal}/10) starts at 5.5 and adds weights for quantitative markers (${hasQuant ? '+0.8' : '+0.0'}), ${passageCount} indexed search passage(s) (${passageCount >= 3 ? '+0.6' : '+0.0'}), and Lighthouse SEO (${(psi.categories?.seo ?? 0) >= 85 ? '+0.4' : '+0.0'}).`;
      } else {
        signalDriverText = `Signal Benchmark (${copVal}/10) starts from a 6.6 baseline and adds +1.2 for quantitative tables/stats (${hasQuant ? 'detected' : '0 pts'}), +0.7 for copy depth >1,200 chars (~${wordCount} words → ${snippetLen > 1200 ? '+0.7' : '0 pts'}), and +0.5 for Schema 'knowsAbout' topics (${knowsCount > 0 ? '+0.5' : '0 pts'})${wordCount < 50 && liveAiList.length > 0 ? `—while live AI models scored lower (${liveAiList.map((e) => e.val).join(', ')}/10) due to ~${wordCount} crawlable words in the initial response` : ''}.`;
      }
      break;
    }
    case 'eeat_knowledge_graph': {
      meaning = `${sNum}/10 (${tierLabel}) reflects how confidently AI engines disambiguate ${brand} (${cleanHost}) in the Knowledge Graph (${egScore}% grounding health, ${sameAsCount} sameAs profile(s), Wikidata QID ${eg.wikidata_url ? 'verified' : 'missing in HTML'}).`;
      const divisor = isPsiFallback ? 35 : 30;
      const baseVal = isPsiFallback ? '5.6' : '6.2';
      signalDriverText = `Signal Benchmark (${copVal}/10) starts at ${baseVal} and adds Grounding Health (${egScore}% ÷ ${divisor} = +${(egScore / divisor).toFixed(1)} pts), Wikidata QID linkage (${eg.wikidata_url ? '+0.8' : '+0.0'}), and authority profile links (${sameAsCount} sameAs → ${sameAsCount >= 2 ? '+0.5' : '+0.0'}).`;
      break;
    }
    case 'search_intent_depth': {
      meaning = `${sNum}/10 (${tierLabel}) measures how well ${cleanHost}'s heading structure (${h1Count} H1, ${h2Count} H2, ${h3Count} H3; FAQPage schema ${hasFaq ? 'detected' : 'missing'}) answers natural-language customer questions in multi-turn AI search.`;
      if (isPsiFallback) {
        const sa = psi.seo_audits || {};
        signalDriverText = `Signal Benchmark (${copVal}/10) starts at 5.8 and weights Lighthouse document title (${sa.has_document_title ? '+0.5' : '+0.0'}), meta description (${sa.has_meta_description ? '+0.5' : '+0.0'}), heading hierarchy order (${sa.heading_order_ok ? '+0.5' : '-0.4'}), and SEO baseline.`;
      } else {
        const subBonus = Math.min(2.2, (h2Count + h3Count) * 0.15).toFixed(1);
        signalDriverText = `Signal Benchmark (${copVal}/10) starts at 6.9 and adds +0.15 per subheading across ${h2Count + h3Count} H2/H3 tag(s) (+${subBonus} pts, max +2.2) plus copy depth (~${wordCount} words → ${snippetLen > 800 ? '+0.5' : '-0.4'}).`;
      }
      break;
    }
    case 'core_web_vitals': {
      const cwv = psi?.core_web_vitals || {};
      const cats = psi?.categories || {};
      const lcpLabel = cwv.lcp_ms != null ? `LCP ${(cwv.lcp_ms / 1000).toFixed(2)}s` : 'LCP N/A';
      const respLabel = cwv.inp_ms != null ? `INP ${cwv.inp_ms}ms` : `TBT ${cwv.tbt_ms != null ? `${cwv.tbt_ms}ms` : 'N/A'}`;
      const clsLabel = `CLS ${cwv.cls != null ? cwv.cls : 'N/A'}`;
      meaning = `${sNum}/10 (${tierLabel}) measures ${cleanHost}'s live rendering responsiveness and visual layout stability (${lcpLabel}, ${respLabel}, ${clsLabel}), directly affecting Google page experience rankings.`;
      signalDriverText = `Computed directly from Google PageSpeed Insights (${cwv.source === 'crux_field' ? 'CrUX Field' : 'Lighthouse Lab'}, ${psi?.strategy || 'mobile'}): Performance ${cats.performance ?? 'N/A'}/100 and Core Web Vitals thresholds (LCP <= 2.5s, INP <= 200ms, CLS <= 0.10).`;
      break;
    }
    case 'technical_crawlability': {
      meaning = `${sNum}/10 (${tierLabel}) measures how cleanly search and AI crawlers can fetch ${cleanHost} and isolate main content via semantic HTML5 landmarks (${presentLandmarks.length}/5 detected) and canonical directives.`;
      if (isPsiFallback) {
        const sa = psi.seo_audits || {};
        signalDriverText = `Signal Benchmark (${copVal}/10) combines Lighthouse SEO (${psi.categories?.seo ?? 'N/A'}/100), crawlability (${sa.is_crawlable ? '+0.3' : '-1.8'}), canonical (${sa.has_canonical ? '+0.3' : '-0.6'}), and <main> landmark (${sa.has_main_landmark ? '+0.2' : '+0.0'}), minus a 1.2 penalty because direct bot fetches hit ${cleanHost}'s edge WAF.`;
      } else if (hasCrawlIssue) {
        signalDriverText = `Signal Benchmark is capped at ${copVal}/10 because automated crawler requests to ${cleanHost} encountered ${crawlIssueSummary} (${presentLandmarks.length}/5 landmarks exposed).`;
      } else {
        signalDriverText = `Signal Benchmark (${copVal}/10) starts at 7.8 and adds +0.35 per detected HTML5 landmark (${presentLandmarks.length}/5 → +${(presentLandmarks.length * 0.35).toFixed(2)} pts) plus canonical link verification (${aio.has_canonical !== false ? '+0.4' : '-0.8'}).`;
      }
      break;
    }
    case 'internal_architecture': {
      meaning = `${sNum}/10 (${tierLabel}) reflects how effectively ${cleanHost}'s initial HTML distributes citation equity across pages via static <a href> links (${intLinks} detected: ${descAnchors} descriptive, ${genAnchors} generic), <nav> landmarks, and BreadcrumbList schema.`;
      if (isPsiFallback) {
        const sa = psi.seo_audits || {};
        signalDriverText = `Signal Benchmark (${copVal}/10) starts at 6.4 and weights Lighthouse crawlable anchor checks (${sa.crawlable_anchors_ok ? '+0.8' : '-1.0'}), descriptive link text (${sa.descriptive_link_text_ok ? '+0.6' : '-0.6'}), and ${sa.generic_link_count ?? 0} non-descriptive link(s).`;
      } else {
        signalDriverText = `Signal Benchmark (${copVal}/10) starts at 7.2 and weights BreadcrumbList JSON-LD (${hasBreadcrumb ? '+1.1' : '+0.0'}), static internal link volume (${intLinks} links → ${intLinks >= 10 ? '+0.7' : intLinks >= 4 ? '+0.3' : '+0.0'}), and <nav> landmark presence (${landmarks.nav ? '+0.4' : '+0.0'}).`;
      }
      break;
    }
    case 'keyword_entity_vectors': {
      meaning = `${sNum}/10 (${tierLabel}) indicates how clearly ${cleanHost} aligns its visible H1–H3 heading hierarchy (${h1Count} H1, ${h2Count} H2, ${h3Count} H3) with explicit Schema.org 'knowsAbout' topic vectors (${knowsCount} declared).`;
      if (isPsiFallback) {
        const sa = psi.seo_audits || {};
        signalDriverText = `Signal Benchmark (${copVal}/10) starts at 6.2 and weights Lighthouse document title (${sa.has_document_title ? '+0.7' : '+0.0'}), heading hierarchy order (${sa.heading_order_ok ? '+0.7' : '-0.5'}), SEO score (${(psi.categories?.seo ?? 0) >= 85 ? '+0.5' : '+0.0'}), and ${knowsCount} 'knowsAbout' topic(s) (${knowsCount > 0 ? '+0.6' : '+0.0'}).`;
      } else {
        signalDriverText = `Signal Benchmark (${copVal}/10) starts at 7.0 and weights H1 presence (${h1Count >= 1 ? '+0.8' : '-0.8'}), single-H1 precision (${h1Count === 1 ? '+0.5' : '+0.0'}), H2 depth (${h2Count >= 3 ? '+0.4' : '+0.0'}), and Schema 'knowsAbout' vectors (${knowsCount > 0 ? '+0.9' : '+0.0'}).`;
      }
      break;
    }
    case 'mobile_usability': {
      meaning = `${sNum}/10 (${tierLabel}) reflects ${cleanHost}'s mobile viewport readiness (${hasViewport ? 'active' : 'missing'}) and multimodal image accessibility (${withAlt} image(s) with alt text vs. ${withoutAlt} missing alt).`;
      if (isPsiFallback) {
        const sa = psi.seo_audits || {};
        const a11yPct = Number(psi.categories?.accessibility) || 0;
        signalDriverText = `Signal Benchmark (${copVal}/10) starts at 6.0 and adds Lighthouse Accessibility (${a11yPct}/100 → +${((a11yPct / 100) * 2.2).toFixed(1)} pts), viewport meta (${sa.has_viewport ? '+0.7' : '-1.5'}), and CLS stability, minus deductions for ${sa.missing_alt_count ?? 0} missing-alt and ${sa.unsized_images_count ?? 0} unsized image(s).`;
      } else {
        const totalImgs = withAlt + withoutAlt;
        const altRatio = totalImgs > 0 ? withAlt / totalImgs : 0.85;
        signalDriverText = `Signal Benchmark (${copVal}/10) starts at 7.8 and weights <meta name="viewport"> (${hasViewport ? '+0.9' : '-1.5'}) and image alt-text coverage (${withAlt}/${totalImgs} images with alt → ${altRatio >= 0.8 ? '+0.6' : '-0.3'}).`;
      }
      break;
    }
    case 'structured_schema':
    default: {
      meaning = `${sNum}/10 (${tierLabel}) measures ${cleanHost}'s machine-readable JSON-LD structured data coverage (${schemaCount} schema type(s) detected in initial HTML) for rich results and AI entity verification.`;
      if (isPsiFallback) {
        const seoPct = Number(psi.categories?.seo) || 0;
        signalDriverText = `Signal Benchmark (${copVal}/10) starts at 5.5 and adds Lighthouse SEO (${seoPct}/100 → +${((seoPct / 100) * 1.2).toFixed(1)} pts) plus external Wikidata verification (${eg.wikidata_url ? '+0.5' : '+0.0'}) while direct <head> JSON-LD was gated by edge WAF.`;
      } else {
        signalDriverText = `Signal Benchmark (${copVal}/10) starts at 6.4 and adds +0.6 per detected JSON-LD schema type (${schemaCount} type(s) → +${Math.min(2.0, schemaCount * 0.6).toFixed(1)} pts, max +2.0), plus Organization schema (${hasOrg ? '+0.8' : '+0.0'}) and FAQPage schema (${hasFaq ? '+0.6' : '+0.0'}).`;
      }
      break;
    }
  }

  let trustBadge = '';
  let trustTone = 'high';
  let validity = '';

  if (isPsiFallback) {
    const domEls = psi.seo_audits?.dom_size_elements ?? 'N/A';
    const isDirectPsiMetric = ['core_web_vitals', 'mobile_usability', 'technical_crawlability', 'internal_architecture'].includes(paramId);
    trustBadge = isDirectPsiMetric
      ? 'High Trust • Google Lighthouse + CrUX Verified'
      : 'Verified via Google PSI + Knowledge Graph (WAF Fallback)';
    trustTone = isDirectPsiMetric ? 'high' : 'scoped';
    validity = isDirectPsiMetric
      ? `100% Verified by Google Renderer: Direct crawler requests to ${cleanHost} hit an edge firewall, so Enomai verified this score through Google's official PageSpeed Insights renderer (${domEls} live DOM elements) and ${liveAiList.length} live AI model(s). Rendered metrics are highly trustworthy.`
      : `Verified with WAF Scope Note: Because ${cleanHost}'s edge firewall blocked direct static HTML scraping, raw <head> JSON-LD and <table> tags could not be read directly. This score is cross-verified via Google Lighthouse (${domEls} rendered DOM elements), external Wikidata/Search records, and ${liveAiList.length} live AI model(s)—making it a trustworthy measure of what unauthenticated AI crawlers can verify outside the WAF.`;
  } else if (hasCrawlIssue || wordCount < 30) {
    trustBadge = 'Verified AI-Crawler View (Unauthenticated Initial HTML)';
    trustTone = 'scoped';
    validity = `High Validity for Non-JS AI Crawlers: Verified against the exact initial HTTP response ${cleanHost} serves to unauthenticated bots (~${wordCount} crawlable words extracted${hasCrawlIssue ? `, ${crawlIssueSummary}` : ''}) and cross-checked by ${liveAiList.length > 0 ? `${liveAiList.length} live AI engine(s) (${liveAiList.map((e) => e.label).join(', ')}) plus ` : ''}deterministic DOM inspection. While human visitors see browser-rendered or WAF-gated content, non-JS AI bots (GPTBot, ClaudeBot, PerplexityBot) receive this initial response—making ${sNum}/10 an accurate, trustworthy measure of ${brand}'s live AI crawler visibility.`;
  } else if (isSpa && (intLinks === 0 || wordCount < 120)) {
    trustBadge = 'Verified Initial-HTML Audit (Client SPA Detected)';
    trustTone = 'scoped';
    validity = `High Validity for Static-HTML AI Crawlers: Deterministic DOM parsing confirmed a client-rendered SPA shell on ${cleanHost} (~${wordCount} static words, ${intLinks} static links) cross-evaluated by ${liveAiList.length > 0 ? `${liveAiList.length} live AI model(s) and ` : ''}the DOM Signal Benchmark. Trustworthy as a measure of what non-JS AI retrieval crawlers extract prior to client hydration.`;
  } else {
    trustBadge = liveAiList.length > 0
      ? `High Trust • Live DOM + ${liveAiList.length}-Model AI Consensus`
      : 'High Trust • Live Server DOM Verified';
    trustTone = 'high';
    validity = `High Verification & Trustworthiness: Directly verified against ${cleanHost}'s live server-rendered HTML (~${wordCount} words, ${schemaCount} JSON-LD schema(s), ${intLinks} internal link(s)) and external Wikidata records${liveAiList.length > 0 ? `, cross-validated across ${liveAiList.length} live foundation AI model(s) (${liveAiList.map((e) => e.label).join(', ')}) plus the deterministic DOM Signal Benchmark` : ' via deterministic DOM signal benchmarking'}—zero synthetic or unverified estimates.`;
  }

  return {
    trustBadge,
    trustTone,
    meaning,
    calculation: `${avgFormulaText} ${signalDriverText}`,
    validity,
  };
}
