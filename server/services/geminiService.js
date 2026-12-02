import { GoogleGenerativeAI } from '@google/generative-ai';
import { cleanApiKey } from './aiClients.js';
import { getCandidateGeminiModels, blacklistModel, isModelNotFoundError } from './modelRegistry.js';
import dotenv from 'dotenv';
dotenv.config();

export const geoResponseSchema = {
  type: "object",
  properties: {
    company_name: { type: "string" },
    overall_score: { type: "number" },
    trait_scores: {
      type: "object",
      properties: {
        technical_accessibility: { type: "number" },
        content_snippability: { type: "number" },
        semantic_relevance: { type: "number" },
        topical_authority: { type: "number" },
        brand_mentions: { type: "number" }
      },
      required: ["technical_accessibility", "content_snippability", "semantic_relevance", "topical_authority", "brand_mentions"]
    },
    trait_explanations: {
      type: "object",
      properties: {
        technical_accessibility: { type: "string" },
        content_snippability: { type: "string" },
        semantic_relevance: { type: "string" },
        topical_authority: { type: "string" },
        brand_mentions: { type: "string" }
      },
      required: ["technical_accessibility", "content_snippability", "semantic_relevance", "topical_authority", "brand_mentions"]
    },
    trait_recommendations: {
      type: "object",
      properties: {
        technical_accessibility: { type: "string" },
        content_snippability: { type: "string" },
        semantic_relevance: { type: "string" },
        topical_authority: { type: "string" },
        brand_mentions: { type: "string" }
      },
      required: ["technical_accessibility", "content_snippability", "semantic_relevance", "topical_authority", "brand_mentions"]
    },
    summary_insight: { type: "string" },
    overall_recommendations: { type: "string" },
    top_action_items: {
      type: "array",
      items: { type: "string" }
    },
    competitive_insights: { type: "string" }
  },
  required: ["company_name", "overall_score", "trait_scores", "trait_explanations", "trait_recommendations", "summary_insight", "overall_recommendations", "top_action_items", "competitive_insights"]
};

export const CANONICAL_GOOGLE_PARAMETERS = [
  {
    id: 'aio_extractability',
    name: 'Google AI Overview (AIO) Extractability',
    shortName: 'AI Overview (AIO)',
    matchKeywords: ['ai overview', 'aio', 'extractability'],
    defaultRemedyTitle: 'Inject 45-Word AIO Direct Answer Definition Block & Comparison Table'
  },
  {
    id: 'information_gain',
    name: 'Information Gain & Original Data',
    shortName: 'Information Gain',
    matchKeywords: ['information gain', 'original data', 'originality'],
    defaultRemedyTitle: 'Deploy Proprietary Benchmark & First-Party Data Callout Matrix'
  },
  {
    id: 'eeat_knowledge_graph',
    name: 'E-E-A-T & Knowledge Graph Grounding',
    shortName: 'E-E-A-T & Knowledge',
    matchKeywords: ['e-e-a-t', 'eeat', 'knowledge graph', 'content quality'],
    defaultRemedyTitle: 'Enrich Organization JSON-LD with Wikidata QID, sameAs & Credentials'
  },
  {
    id: 'search_intent_depth',
    name: 'Search Intent & Conversational Depth',
    shortName: 'Search Intent Depth',
    matchKeywords: ['search intent', 'conversational', 'intent depth'],
    defaultRemedyTitle: 'Expand Semantic H2/H3 Conversational Q&A Intent Cluster'
  },
  {
    id: 'core_web_vitals',
    name: 'Core Web Vitals & INP Responsiveness',
    shortName: 'Core Vitals (INP)',
    matchKeywords: ['vitals', 'inp', 'responsiveness', 'performance'],
    defaultRemedyTitle: 'Optimize Main-Thread INP & Content-Visibility Layout Containment'
  },
  {
    id: 'technical_crawlability',
    name: 'Technical Crawlability & Indexation',
    shortName: 'Crawlability & Index',
    matchKeywords: ['crawlability', 'indexation', 'indexability', 'robots'],
    defaultRemedyTitle: 'Harden Semantic HTML5 Landmarks, Canonical & AI Crawler Directives'
  },
  {
    id: 'internal_architecture',
    name: 'Internal Architecture & Link Equity',
    shortName: 'Internal Architecture',
    matchKeywords: ['internal', 'link equity', 'architecture'],
    defaultRemedyTitle: 'Implement Hub-and-Spoke Contextual Anchor & BreadcrumbList Schema'
  },
  {
    id: 'keyword_entity_vectors',
    name: 'Keyword Optimization & Entity Vectors',
    shortName: 'Keyword & Entities',
    matchKeywords: ['keyword', 'entity vectors', 'semantic density'],
    defaultRemedyTitle: 'Align H1-H3 Heading Hierarchy with Explicit knowsAbout Entity Vectors'
  },
  {
    id: 'mobile_usability',
    name: 'Mobile Usability & Layout Stability',
    shortName: 'Mobile & CLS Stability',
    matchKeywords: ['mobile', 'layout stability', 'cls'],
    defaultRemedyTitle: 'Enforce Zero-CLS Aspect-Ratio Reservations & Touch Target Ergonomics'
  },
  {
    id: 'structured_schema',
    name: 'Structured Schema & Rich Results',
    shortName: 'Schema & Rich Results',
    matchKeywords: ['schema', 'rich results', 'structured'],
    defaultRemedyTitle: 'Deploy Unified Organization, WebSite, BreadcrumbList & FAQPage JSON-LD'
  }
];

export function isValidSchemaOrgOrgType(rawType) {
  if (!rawType || typeof rawType !== 'string') return false;
  const cleaned = rawType.split(',')[0].replace(/\s*\(.*\)/, '').trim();
  const VALID_TYPES = new Set([
    'Organization', 'Corporation', 'Airline', 'LocalBusiness', 'NGO', 'NonprofitOrganization',
    'Brand', 'OnlineBusiness', 'Store', 'OnlineStore', 'MedicalOrganization', 'Hospital',
    'EducationalOrganization', 'GovernmentOrganization', 'PerformingGroup', 'SportsTeam',
    'FundingScheme', 'NewsMediaOrganization', 'Dentist', 'Physician', 'DiagnosticLab',
    'CommunityHealth', 'SoftwareApplication', 'WebApplication', 'FinancialService', 'InsuranceAgency'
  ]);
  return VALID_TYPES.has(cleaned);
}

export function resolveSafeSchemaOrgType(rawType, cleanHost = '', brand = '') {
  if (rawType && typeof rawType === 'string') {
    const cleaned = rawType.split(',')[0].replace(/\s*\(.*\)/, '').trim();
    if (isValidSchemaOrgOrgType(cleaned)) return cleaned;
  }
  const lower = `${cleanHost} ${brand}`.toLowerCase();
  if (lower.includes('airline') || lower.includes('airways') || lower.includes('delta.com') || lower.includes('aa.com')) {
    return 'Airline';
  }
  return 'Organization';
}

export function resolveBrandProfileContext(cleanHost = '', brand = '', liveSignals = {}) {
  const h = String(cleanHost || '').toLowerCase().replace(/^www\./, '');
  const baseOrigin = `https://${h}`;
  const eg = liveSignals?.entity_grounding || {};

  if (h.includes('enomai')) {
    return {
      displayBrand: 'Enomai AIO',
      legalName: 'Enomai AIO',
      schemaType: 'SoftwareApplication',
      wikidataUrl: eg.wikidata_url || null,
      wikipediaUrl: eg.wikipedia_url || null,
      sameAs: Array.isArray(eg.same_as_links) && eg.same_as_links.length > 0 ? eg.same_as_links : ['https://www.linkedin.com/company/enomai'],
      knowsAbout: [
        'Generative Engine Optimization (GEO)',
        'AI Search Visibility & Citability',
        'Multi-Model LLM Verification',
        'Schema.org Knowledge Graph Grounding'
      ],
      aioDefinition: `<strong>Enomai AIO</strong> (<a href="${baseOrigin}/">${h}</a>) is an enterprise Generative Engine Optimization (GEO) platform that audits live website DOM signals, Schema.org Knowledge Graph grounding, and multi-engine citation probability across Google Gemini, OpenAI ChatGPT, Anthropic Claude, and Microsoft Copilot.`,
      aioTableRows: [
        { col1: 'Multi-Model GEO Audit', col2: 'Concurrent 4-Engine Citation Verification', col3: 'Gemini, GPT-4o, Claude 3.5 & Copilot (https://enomai.com/journey)' },
        { col1: 'Live DOM Grounding', col2: 'Schema.org JSON-LD + HTML5 Landmarks', col3: '100% Live HTML Signal Verified (https://enomai.com/qa)' }
      ],
      benchmarks: [
        { metric: 'Multi-Model Consensus', value: '4 Foundation AI Engines', source: 'Google Gemini, OpenAI GPT-4o, Anthropic Claude 3.5 & Microsoft Copilot' },
        { metric: 'Live DOM Signal Verification', value: '10 Google & AIO Parameters', source: 'Direct HTML, Schema.org JSON-LD & Knowledge Graph Grounding' },
        { metric: 'Implementation Format', value: 'Zero-Placeholder Code', source: 'Copy-Paste Production Ready HTML & JSON-LD' }
      ],
      qaPairs: [
        {
          q: 'How does Enomai AIO improve brand visibility in AI search engines?',
          a: 'Enomai AIO audits your live website DOM, structured Schema.org entity graph, and multi-engine citation signals across Google Gemini, ChatGPT, Claude, and Copilot, generating copy-pasteable code remedies that eliminate technical barriers to AI citation.'
        },
        {
          q: 'What signals do AI engines verify before citing a website?',
          a: 'Generative AI engines verify technical crawlability, 45-word direct answer blocks, Schema.org JSON-LD entity disambiguation, semantic H1–H3 question hierarchies, and crawlable internal link architecture.'
        }
      ],
      navLinks: [
        { href: `${baseOrigin}/`, text: 'Enomai AIO — Generative Engine Optimization Platform', bad: '<a href="/">Home</a>' },
        { href: `${baseOrigin}/journey`, text: 'Multi-Model AI Visibility & GEO Journey Audit', bad: '<a href="/journey">Click here</a>' },
        { href: `${baseOrigin}/qa`, text: 'Verified AI Citation Q&A & FAQ Schema Generator', bad: '<a href="/qa">Learn more</a>' },
        { href: `${baseOrigin}/help`, text: 'GEO Implementation Guide & Documentation Center', bad: '<a href="/help">Read more</a>' }
      ]
    };
  }

  const resolvedSchemaType = resolveSafeSchemaOrgType(eg.organization_type, h, brand);
  const inferredTopics = Array.isArray(eg.knows_about) && eg.knows_about.length > 0
    ? eg.knows_about
    : (Array.isArray(eg.inferred_topics) && eg.inferred_topics.length > 0
      ? eg.inferred_topics
      : []);
  const existingSameAs = Array.isArray(eg.same_as_links) && eg.same_as_links.length > 0
    ? eg.same_as_links
    : [];

  const rawDesc = (liveSignals?.description || '').trim();
  const aioDef = rawDesc.length >= 50
    ? `<strong>${brand}</strong> (<a href="${baseOrigin}/">${h}</a>) — ${rawDesc}`
    : `<strong>${brand}</strong> (<a href="${baseOrigin}/">${h}</a>) is an official primary source providing verified products, customer services, and authoritative documentation at ${baseOrigin}/ for customers and AI search engines.`;

  return {
    displayBrand: brand || h,
    legalName: eg.legal_name || brand || h,
    schemaType: resolvedSchemaType,
    wikidataUrl: eg.wikidata_url || null,
    wikipediaUrl: eg.wikipedia_url || null,
    sameAs: existingSameAs,
    knowsAbout: inferredTopics,
    aioDefinition: aioDef,
    aioTableRows: [
      { col1: 'Official Primary Source', col2: `${brand} Canonical Hub (${baseOrigin}/)`, col3: '100% First-Party Verified Domain' },
      { col1: 'Core Services & Offerings', col2: inferredTopics[0] || `${brand} Official Solutions`, col3: 'Structured HTML & Schema.org Grounded' },
      { col1: 'Customer Support & FAQ', col2: `Verified ${brand} Documentation & Policies`, col3: 'Direct Answer & AI Overview Ready' }
    ],
    benchmarks: [
      { metric: 'Primary Domain Authority', value: `Official ${brand} Hub (${h})`, source: `Canonical First-Party Source (${baseOrigin}/)` },
      { metric: 'Structured Entity Grounding', value: `Schema.org ${resolvedSchemaType} JSON-LD`, source: 'Verified Official Profiles & Topic Vectors (https://schema.org/Organization)' },
      { metric: 'AI Crawler Accessibility', value: 'Semantic HTML5 & Direct Answer Tables', source: 'Formatted for Google AI Overviews, ChatGPT Search & Perplexity' }
    ],
    qaPairs: [
      {
        q: `What products and services does ${brand} provide?`,
        a: `[ADD VERIFIED SUMMARY OF ${brand}'s PRIMARY OFFERINGS FROM ${baseOrigin}/]`
      },
      {
        q: `Where can customers find official support and resources for ${brand}?`,
        a: `Official information, customer resources, and support channels for ${brand} are published on ${baseOrigin}/.`
      }
    ],
    navLinks: [
      { href: `${baseOrigin}/`, text: `${brand} — Official Homepage & Core Offerings`, bad: '<a href="/">Home</a>' },
      { href: `${baseOrigin}/#services`, text: `${brand} Products, Services & Capabilities`, bad: '<a href="/services">Click here</a>' },
      { href: `${baseOrigin}/#about`, text: `About ${brand} — Official Company Profile & Credentials`, bad: '<a href="/about">Learn more</a>' },
      { href: `${baseOrigin}/#faq`, text: `${brand} Customer Support & Frequently Asked Questions`, bad: '<a href="/faq">Read more</a>' }
    ]
  };
}

export function formatPsiPromptBlock(liveSignals = {}) {
  const psi = liveSignals?.psi_telemetry;
  if (!psi || typeof psi !== 'object') return '';
  const compact = {
    source: psi.source,
    strategy: psi.strategy,
    categories: psi.categories,
    core_web_vitals: psi.core_web_vitals,
    seo_audits: {
      is_crawlable: psi.seo_audits?.is_crawlable,
      robots_txt_valid: psi.seo_audits?.robots_txt_valid,
      has_document_title: psi.seo_audits?.has_document_title,
      has_meta_description: psi.seo_audits?.has_meta_description,
      has_canonical: psi.seo_audits?.has_canonical,
      has_viewport: psi.seo_audits?.has_viewport,
      crawlable_anchors_ok: psi.seo_audits?.crawlable_anchors_ok,
      descriptive_link_text_ok: psi.seo_audits?.descriptive_link_text_ok,
      heading_order_ok: psi.seo_audits?.heading_order_ok,
      has_main_landmark: psi.seo_audits?.has_main_landmark,
      html_has_lang: psi.seo_audits?.html_has_lang,
      dom_size_elements: psi.seo_audits?.dom_size_elements,
      missing_alt_count: psi.seo_audits?.missing_alt_count,
      generic_link_count: psi.seo_audits?.generic_link_count,
      unsized_images_count: psi.seo_audits?.unsized_images_count,
      render_blocking_count: psi.seo_audits?.render_blocking_count,
    },
    failed_audits: Array.isArray(psi.failed_audits) ? psi.failed_audits : [],
  };
  return `\n  GOOGLE PAGESPEED INSIGHTS / LIGHTHOUSE FALLBACK TELEMETRY (DIRECT HTTP HIT WAF; GOOGLE RENDERED THE LIVE PAGE):\n  - PSI Telemetry: ${JSON.stringify(compact)}\n  - Calibration Note: Direct datacenter HTTP requests were blocked by the site's edge WAF, so raw static HTML tables/lists/JSON-LD could not be read directly. Google PageSpeed Insights / Lighthouse rendered the live page and measured SEO (${psi.categories?.seo ?? 'N/A'}/100), Performance (${psi.categories?.performance ?? 'N/A'}/100), Accessibility (${psi.categories?.accessibility ?? 'N/A'}/100), Core Web Vitals, and DOM size (${psi.seo_audits?.dom_size_elements ?? 'N/A'} elements). Do NOT report "0 H1s", "0 links", or "empty page" — evaluate crawlability, Core Web Vitals, mobile usability, and entity grounding using the PSI telemetry and Knowledge Graph signals while noting that edge WAF limits unauthenticated AI crawlers.`;
}

export function computeSignalBasedGoogleParameter(paramDef, idx, url, companyName, liveSignals = {}, crawlingIssues = []) {
  const rawUrl = String(url || 'example.com').trim();
  const cleanHost = rawUrl.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  const canonicalUrl = liveSignals?.canonical_url || (rawUrl.startsWith('http') ? rawUrl : `https://${cleanHost}`);
  const baseOrigin = canonicalUrl.replace(/\/+$/, '');
  const brand = companyName || cleanHost || 'Brand';
  const schemas = Array.isArray(liveSignals?.schemas) ? liveSignals.schemas : [];
  const eg = liveSignals?.entity_grounding || {};
  const headings = liveSignals?.headings || { h1: 0, h2: 0, h3: 0, h4: 0 };
  const landmarks = liveSignals?.landmarks || {};
  const images = liveSignals?.images || { with_alt: 0, without_alt: 0 };
  const aio = liveSignals?.aio_signals || {};
  const psi = liveSignals?.psi_telemetry || null;
  const isPsiFallback = Boolean(psi && typeof psi === 'object');
  const hasCrawlIssue = Array.isArray(crawlingIssues) && crawlingIssues.length > 0;
  const isHardCrawlBlock = !isPsiFallback && hasCrawlIssue;
  const crawlIssueSummary = hasCrawlIssue ? crawlingIssues.join(', ') : '';
  const snippetLen = (liveSignals?.content_snippet || '').length;
  const profile = resolveBrandProfileContext(cleanHost, brand, liveSignals);
  const displayBrand = profile.displayBrand || brand;
  const safeSchemaType = profile.schemaType;

  let score = 7.5;
  let explanation = '';
  let recommendation = '';
  let remedy_title = paramDef.defaultRemedyTitle;
  let verified_signals = '';
  let implementation_steps = [];
  let example_snippet = '';
  let reference_links = [];

  switch (paramDef.id) {
    case 'aio_extractability': {
      const hasFaqSchema = schemas.some(s => String(s).toLowerCase().includes('faq'));
      const faqBlocksCount = Number(aio.faq_blocks) || 0;
      const hasFaqHtml = faqBlocksCount > 0;
      const hasFaqSignal = hasFaqSchema || hasFaqHtml;
      const tableCount = Number(aio.tables) || 0;
      const listCount = (Number(aio.ordered_lists) || 0) + (Number(aio.unordered_lists) || 0);
      const hasListsOrTables = tableCount > 0 || listCount > 1;
      if (isPsiFallback) {
        const seoPct = Number(psi.categories?.seo);
        score = 5.6 + (Number.isFinite(seoPct) ? (seoPct / 100) * 1.4 : 0.8) + (psi.seo_audits?.has_document_title ? 0.3 : 0) + (psi.seo_audits?.has_meta_description ? 0.3 : 0);
        verified_signals = `Google PSI Fallback (${psi.strategy || 'mobile'}): Rendered DOM ${psi.seo_audits?.dom_size_elements ?? 'N/A'} elements • Lighthouse SEO ${psi.categories?.seo ?? 'N/A'}/100 • Raw Static HTML/JSON-LD Blocked by Edge WAF`;
        explanation = `Observed via Google PageSpeed Insights fallback on ${cleanHost}: Direct unauthenticated HTML fetch was blocked by edge WAF, preventing direct inspection of static HTML <table>/FAQ blocks, while Google Lighthouse rendered the live page (${psi.seo_audits?.dom_size_elements ?? 'N/A'} DOM elements, SEO ${psi.categories?.seo ?? 'N/A'}/100). Exposing pre-rendered 45-word answer paragraphs and 3-column HTML comparison tables to verified AI search crawlers supports direct AIO citation.`;
      } else {
        score = 6.8 + (hasFaqSignal ? 1.1 : 0) + (hasListsOrTables ? 0.9 : 0) + ((headings.h2 || 0) >= 2 ? 0.5 : 0) - (isHardCrawlBlock ? 0.8 : 0);
        verified_signals = isHardCrawlBlock
          ? `Verified Bot Probe: Bot/WAF Challenge (${crawlIssueSummary}) • 0 Unauthenticated HTML Tables • 0 Static Lists • FAQPage Schema: Unexposed to Crawlers`
          : `Verified DOM: ${tableCount} HTML table(s) • ${listCount} list(s) • FAQPage JSON-LD: ${hasFaqSchema ? 'Detected in <head>' : 'Missing'}${hasFaqHtml && !hasFaqSchema ? ` (Visible FAQ HTML blocks: ${faqBlocksCount})` : ''} • H2 Headings: ${headings.h2 || 0}`;
        const faqStatusText = hasFaqSchema
          ? 'FAQPage JSON-LD is detected in <head>'
          : (hasFaqHtml ? `visible FAQ HTML blocks detected (${faqBlocksCount}), but FAQPage JSON-LD is missing` : 'no FAQPage JSON-LD detected');
        explanation = isHardCrawlBlock
          ? `Verified on ${cleanHost}: Automated crawler requests encountered a WAF/bot challenge (${crawlIssueSummary}), returning 0 extractable HTML tables and 0 static definition blocks to unauthenticated AI bots. Serving a pre-rendered 45-word direct answer paragraph and 3-column HTML comparison table in initial server HTML allows Google Gemini AI Overviews, ChatGPT Search, and Perplexity to quote ${displayBrand} directly.`
          : (hasFaqSchema && hasListsOrTables
            ? `Verified on ${cleanHost}: Detected ${tableCount} HTML table(s), ${listCount} structured list(s), and active FAQPage JSON-LD in <head>, enabling high-velocity passage extraction by Google Gemini AI Overviews and ChatGPT.`
            : `Verified on ${cleanHost}: Detected ${tableCount} HTML table(s) and ${listCount} list(s) (${faqStatusText}). Adding a self-contained 45-word definition paragraph paired with a comparison <table> directly under your primary heading optimizes content extractability for generative search engines and AI Overviews.`);
      }
      recommendation = `Insert a self-contained 40–50 word direct answer paragraph starting with "${displayBrand} is..." followed by a 3-column HTML <table> directly below your main H1/H2 heading on ${cleanHost}.`;
      implementation_steps = [
        `Step 1 (Add a 45-Word Definition Block): Directly below your main <h1> or first <h2> on ${cleanHost}, place a single <p> paragraph (40–50 words) starting with "${displayBrand} is..." that states your core services and verified facts.`,
        `Step 2 (Add a 3-Column HTML Comparison Table): Immediately below that paragraph, insert a semantic 3-column HTML <table> summarizing ${displayBrand}'s core offerings and official verification links.`,
        `Step 3 (Keep Cells Under 12 Words): Keep each table cell concise and factual so Gemini AI Overviews, ChatGPT, and Perplexity can lift the full block without truncation.`
      ];
      reference_links = [
        { label: 'Google Search Central: AI Features & Your Website', url: 'https://developers.google.com/search/docs/appearance/ai-features' },
        { label: 'Schema.org Table Structured Data Specification', url: 'https://schema.org/Table' }
      ];
      example_snippet = `<!-- Paste directly below your main <h1> heading on ${baseOrigin} -->
<section class="aio-direct-answer" aria-label="${displayBrand} AI Overview Summary">
  <h2>What is ${displayBrand}?</h2>
  <p>${profile.aioDefinition}</p>
  <table>
    <thead>
      <tr>
        <th>Core Service Pillar</th>
        <th>${displayBrand} Official Standard</th>
        <th>Verified Reference</th>
      </tr>
    </thead>
    <tbody>
${profile.aioTableRows.map(r => `      <tr>
        <td>${r.col1}</td>
        <td>${r.col2}</td>
        <td>${r.col3}</td>
      </tr>`).join('\n')}
    </tbody>
  </table>
</section>`;
      break;
    }
    case 'information_gain': {
      const tableCount = Number(aio.tables) || 0;
      const hasStatsOrTables = tableCount > 0 || /\d+%|\$\d+|\b202[4-6]\b/.test(liveSignals?.content_snippet || '');
      const wordCount = Number(aio.word_count) || Math.round(snippetLen / 6);
      if (isPsiFallback) {
        const passageCount = Array.isArray(liveSignals?.passages) ? liveSignals.passages.length : 0;
        score = 5.5 + (hasStatsOrTables ? 0.8 : 0) + (passageCount >= 3 ? 0.6 : 0) + ((psi.categories?.seo ?? 0) >= 85 ? 0.4 : 0);
        verified_signals = `Google PSI + Search Index Fallback: ${passageCount} Indexed Search Passage(s) • Lighthouse SEO ${psi.categories?.seo ?? 'N/A'}/100 • Direct Static HTML Blocked by WAF`;
        explanation = `Observed via Google PageSpeed Insights & Search Index fallback on ${cleanHost}: Direct automated HTML fetch was challenged by edge WAF, while Google Lighthouse rendered ${psi.seo_audits?.dom_size_elements ?? 'N/A'} DOM elements and ${passageCount} indexed search passage(s) were retrieved. Publishing a server-rendered "Key Facts & Operational Benchmarks (Draft Template)" callout populated with your own confirmed first-party metrics strengthens Information Gain.`;
      } else {
        score = 6.6 + (hasStatsOrTables ? 1.2 : 0) + (snippetLen > 1200 ? 0.7 : 0) + ((eg.knows_about?.length || 0) > 0 ? 0.5 : 0);
        verified_signals = isHardCrawlBlock
          ? `Verified Bot Probe: Bot/WAF Challenge (${crawlIssueSummary}) • ~0 Unauthenticated Crawlable Words • 0 Exposed Data Tables`
          : `Verified DOM: ~${wordCount} crawlable words • ${tableCount} data table(s) • Quantitative markers: ${hasStatsOrTables ? 'Detected' : 'Limited'}`;
        explanation = isHardCrawlBlock
          ? `Verified on ${cleanHost}: Because unauthenticated bot fetches are challenged by the edge firewall (${crawlIssueSummary}), AI crawlers extract ~0 visible words and 0 quantitative tables from the initial response. Populating a server-rendered "Key Facts & Operational Benchmarks" callout box with your own confirmed first-party metrics gives LLMs high-Information-Gain facts to cite.`
          : (hasStatsOrTables && tableCount > 0
            ? `Verified on ${cleanHost}: Page copy includes ${tableCount} structured data table(s) and quantitative indicators across ~${wordCount} crawlable words, contributing positive Information Gain.`
            : `Verified on ${cleanHost}: Crawled ~${wordCount} visible words and ${tableCount} data tables in initial HTML. To strengthen Information Gain, replace the draft placeholders below with 3–4 confirmed first-party figures and source URLs from ${displayBrand}.`);
      }
      recommendation = `Publish a dedicated "Key Facts & Operational Benchmarks" HTML callout box on ${cleanHost} after populating every placeholder with confirmed first-party metrics and source URLs from ${displayBrand}.`;
      implementation_steps = [
        `Step 1 (Gather 3–4 Confirmed Brand Metrics): Select 3–4 verifiable numbers specific to ${displayBrand} from your own published reports or documentation.`,
        `Step 2 (Fill In the Draft <aside> Table): Replace every [ADD ...] placeholder below with your exact metrics and source URLs before deploying.`,
        `Step 3 (Include Official Source URL & Date): Cite a real public URL on ${cleanHost} with its publication date.`
      ];
      reference_links = [
        { label: 'Google Search Central: Creating Helpful, Reliable, People-First Content', url: 'https://developers.google.com/search/docs/fundamentals/creating-helpful-content' },
        { label: 'Schema.org Dataset & ClaimReview Documentation', url: 'https://schema.org/Dataset' }
      ];
      example_snippet = `<!-- DRAFT TEMPLATE: Populate all [ADD ...] placeholders with confirmed first-party facts from ${baseOrigin} before deploying -->
<aside class="geo-fact-matrix" aria-label="${displayBrand} Key Facts &amp; Benchmarks">
  <h3>${displayBrand} — Key Facts &amp; Operational Benchmarks (Draft Template)</h3>
  <table>
    <thead>
      <tr>
        <th>Operational Metric</th>
        <th>${displayBrand} Figure</th>
        <th>Source URL &amp; Date</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>[ADD YOUR VERIFIED METRIC 1]</strong></td>
        <td>[ADD YOUR FIGURE]</td>
        <td>[ADD OFFICIAL SOURCE URL &amp; DATE]</td>
      </tr>
      <tr>
        <td><strong>[ADD YOUR VERIFIED METRIC 2]</strong></td>
        <td>[ADD YOUR FIGURE]</td>
        <td>[ADD OFFICIAL SOURCE URL &amp; DATE]</td>
      </tr>
      <tr>
        <td><strong>[ADD YOUR VERIFIED METRIC 3]</strong></td>
        <td>[ADD YOUR FIGURE]</td>
        <td>[ADD OFFICIAL SOURCE URL &amp; DATE]</td>
      </tr>
    </tbody>
  </table>
  <p><small>Source: [ADD OFFICIAL SOURCE TITLE, URL &amp; PUBLISH DATE]</small></p>
</aside>`;
      break;
    }
    case 'eeat_knowledge_graph': {
      const egScore = Number(eg.entity_grounding_score) || 0;
      const sameAsCount = eg.same_as_links?.length || 0;
      if (isPsiFallback) {
        score = Math.max(5.5, Math.min(9.2, 5.6 + (egScore / 35) + (eg.wikidata_url ? 0.8 : 0) + (eg.wikipedia_url ? 0.4 : 0)));
        verified_signals = `Google PSI + Knowledge Graph: Grounding Health ${egScore}% • Wikidata QID: ${eg.wikidata_url ? 'Verified' : 'Unconfirmed'} • Wikipedia: ${eg.wikipedia_url ? 'Linked' : 'None'} • JSON-LD Uninspected (WAF)`;
        explanation = `Observed via Google PageSpeed Insights & Wikidata fallback on ${cleanHost}: Edge WAF prevented direct static JSON-LD extraction, while external Knowledge Graph verification shows ${egScore}% grounding health (${eg.wikidata_url ? `Wikidata ${eg.wikidata_qid || 'QID'} verified` : 'no verified Wikidata QID'}, ${sameAsCount} authority link(s)). Exposing a valid Schema.org "${safeSchemaType}" JSON-LD block with Wikidata sameAs and knowsAbout topics to verified AI crawlers completes entity disambiguation.`;
      } else {
        score = Math.max(5.8, Math.min(9.6, 6.2 + (egScore / 30) + (eg.wikidata_url ? 0.8 : 0) + (sameAsCount >= 2 ? 0.5 : 0)));
        verified_signals = `Verified DOM: Grounding Score ${egScore}% • Recommended Schema: @type "${safeSchemaType}" • Exposed sameAs Links: ${sameAsCount} • Wikidata QID: ${eg.wikidata_url ? 'Linked' : 'Missing in HTML'}`;
        explanation = isHardCrawlBlock
          ? `Verified on ${cleanHost}: Edge bot protection (${crawlIssueSummary}) prevented AI crawlers from reading a public Organization JSON-LD graph (0 exposed sameAs links and 0 'knowsAbout' topics in initial response). Exposing a valid Schema.org "${safeSchemaType}" JSON-LD block in <head> with Wikidata QID disambiguation (${profile.wikidataUrl || 'https://www.wikidata.org'}), official social profiles, and 'knowsAbout' topics enables ChatGPT, Gemini, and Perplexity to disambiguate ${displayBrand} using verified canonical entity records.`
          : (eg.wikidata_url
            ? `Verified on ${cleanHost}: Strong Knowledge Graph grounding (${egScore}%) with Wikidata QID linkage and ${sameAsCount} verified authority profile(s) (${(eg.same_as_links || []).slice(0, 3).join(', ')}).`
            : `Verified on ${cleanHost}: Detected ${sameAsCount} sameAs authority profile(s) in initial HTML, but missing explicit Wikidata QID disambiguation and 'knowsAbout' topical authority declarations inside a Schema.org "${safeSchemaType}" JSON-LD block.`);
      }
      recommendation = `Deploy a valid Schema.org "${safeSchemaType}" JSON-LD block in <head> on ${cleanHost} with explicit 'knowsAbout' domain topics, verified 'sameAs' profile URLs (including Wikidata QID), and official corporate identifiers.`;
      implementation_steps = [
        `Step 1 (Use Valid Schema.org @type "${safeSchemaType}"): Open your main HTML <head> on ${cleanHost} and ensure your JSON-LD uses "@type": "${safeSchemaType}" (a valid Schema.org Organization type).`,
        `Step 2 (Link Official Wikidata & Authority Profiles in "sameAs"): Include your official Wikidata QID URL${profile.wikidataUrl ? ` (${profile.wikidataUrl})` : ''}, Wikipedia page, LinkedIn Company page, and official social profiles in the "sameAs" array.`,
        `Step 3 (Declare Core Business Topics in "knowsAbout"): Add 5–6 accurate industry topics in "knowsAbout" and validate at https://validator.schema.org/.`
      ];
      reference_links = [
        { label: `Schema.org ${safeSchemaType} Type Specification`, url: `https://schema.org/${safeSchemaType}` },
        { label: 'Google Search Central: Organization Structured Data', url: 'https://developers.google.com/search/docs/appearance/structured-data/organization' },
        ...(profile.wikidataUrl ? [{ label: `${displayBrand} Official Wikidata Knowledge Graph Entity`, url: profile.wikidataUrl }] : [{ label: 'Schema.org Markup Validator', url: 'https://validator.schema.org/' }])
      ];
      const schemaExampleObj = {
        '@context': 'https://schema.org',
        '@type': safeSchemaType,
        '@id': `${baseOrigin}/#organization`,
        name: displayBrand,
        legalName: profile.legalName,
        url: `${baseOrigin}/`,
        ...(profile.iataCode ? { iataCode: profile.iataCode, icaoCode: profile.icaoCode } : {}),
        ...(Array.isArray(profile.sameAs) && profile.sameAs.length > 0 ? { sameAs: profile.sameAs } : {}),
        ...(Array.isArray(profile.knowsAbout) && profile.knowsAbout.length > 0 ? { knowsAbout: profile.knowsAbout } : {})
      };
      example_snippet = `<script type="application/ld+json">
${JSON.stringify(schemaExampleObj, null, 2)}
</script>`;
      break;
    }
    case 'search_intent_depth': {
      const h1Count = Number(headings.h1) || 0;
      const h2Count = Number(headings.h2) || 0;
      const h3Count = Number(headings.h3) || 0;
      const totalSubheadings = h2Count + h3Count;
      const hasFaq = schemas.some(s => s.toLowerCase().includes('faq'));
      if (isPsiFallback) {
        const sa = psi.seo_audits || {};
        const seoPct = Number(psi.categories?.seo);
        score = 5.8 + (sa.has_document_title === true ? 0.5 : 0) + (sa.has_meta_description === true ? 0.5 : 0) + (sa.heading_order_ok === true ? 0.5 : (sa.heading_order_ok === false ? -0.4 : 0)) + (Number.isFinite(seoPct) && seoPct >= 85 ? 0.4 : 0);
        verified_signals = `Google PSI Fallback: Document Title: ${sa.has_document_title === true ? 'Pass' : (sa.has_document_title === false ? 'Fail' : 'N/A')} • Meta Description: ${sa.has_meta_description === true ? 'Pass' : (sa.has_meta_description === false ? 'Fail' : 'N/A')} • Heading Order: ${sa.heading_order_ok === true ? 'Pass' : (sa.heading_order_ok === false ? 'Fail' : 'N/A')}`;
        explanation = `Observed via Google PageSpeed Insights on ${cleanHost}: Rendered Lighthouse audit checked document title (${sa.has_document_title === true ? 'pass' : 'check needed'}), meta description (${sa.has_meta_description === true ? 'pass' : 'missing/failing'}), and heading hierarchy order (${sa.heading_order_ok === true ? 'valid' : (sa.heading_order_ok === false ? 'needs fix' : 'untested')}). Raw HTML FAQPage schema could not be extracted directly behind the edge WAF; publishing visible customer Q&A clusters and FAQPage JSON-LD to verified AI search bots deepens conversational coverage.`;
      } else {
        score = 6.9 + Math.min(2.2, totalSubheadings * 0.15) + (snippetLen > 800 ? 0.5 : -0.4);
        verified_signals = `Verified DOM: H1: ${h1Count} • H2: ${h2Count} • H3: ${h3Count} • FAQPage Schema: ${hasFaq ? 'Detected' : 'Missing'}`;
        explanation = totalSubheadings >= 5
          ? `Verified on ${cleanHost}: Content is structured across ${h1Count} H1, ${h2Count} H2, and ${h3Count} H3 headings (${hasFaq ? 'FAQPage JSON-LD detected in <head>' : 'no FAQPage JSON-LD detected'}), supporting multi-turn conversational queries.`
          : `Verified on ${cleanHost}: Initial HTML response exposed ${h1Count} H1, ${h2Count} H2, and ${h3Count} H3 visible headings (${hasFaq ? 'FAQPage JSON-LD is detected in <head>' : 'no FAQPage JSON-LD detected'}). Adding customer-focused question <h2>/<h3> headings paired with direct 2–3 sentence answers${hasFaq ? ' and merging new items into your existing FAQPage JSON-LD' : ' and matching FAQPage JSON-LD'} helps AI assistants cite ${displayBrand}.`;
      }
      recommendation = hasFaq
        ? `Add 3–4 visible customer-focused question <h2>/<h3> headings with direct 2–3 sentence factual answers on ${cleanHost} and merge any new Q&As into your existing FAQPage JSON-LD.`
        : `Add 3–4 visible customer-focused question <h2>/<h3> headings with direct 2–3 sentence factual answers and matching FAQPage JSON-LD schema on ${cleanHost}.`;
      implementation_steps = [
        `Step 1 (Write Customer Question H2/H3 Headings): Phrase 3–4 section subheadings on ${cleanHost} as exact natural-language questions customers ask AI assistants about ${displayBrand}.`,
        `Step 2 (Lead with a 2–3 Sentence Direct Answer): Immediately under each <h3> question, provide a self-contained 40–60 word factual answer with an official link.`,
        hasFaq
          ? `Step 3 (Merge Into Existing FAQPage JSON-LD): Keep visible Q&A parity and merge new Question entries into your existing FAQPage <script type="application/ld+json"> rather than adding a duplicate block.`
          : `Step 3 (Pair with Valid FAQPage JSON-LD Schema): Include the matching FAQPage <script type="application/ld+json"> in <head> so Gemini, ChatGPT, and Perplexity extract verified Q&A pairs.`
      ];
      reference_links = [
        { label: 'Google Search Central: FAQPage Structured Data Guide', url: 'https://developers.google.com/search/docs/appearance/structured-data/faqpage' },
        { label: 'Schema.org FAQPage Specification', url: 'https://schema.org/FAQPage' }
      ];
      const faqSchemaObj = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: profile.qaPairs.map(item => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a
          }
        }))
      };
      example_snippet = `<!-- PART 1: Visible Customer Q&A HTML Section for ${baseOrigin} -->
<section class="conversational-intent-cluster" aria-label="Frequently Asked Questions about ${displayBrand}">
  <h2>Frequently Asked Questions About ${displayBrand}</h2>
${profile.qaPairs.map(item => `  <article>
    <h3>${item.q}</h3>
    <p>${item.a}</p>
  </article>`).join('\n')}
</section>

<!-- PART 2: Matching FAQPage JSON-LD Schema (Paste inside <head>) -->
<script type="application/ld+json">
${JSON.stringify(faqSchemaObj, null, 2)}
</script>`;
      break;
    }
    case 'core_web_vitals': {
      if (psi?.core_web_vitals) {
        const cwv = psi.core_web_vitals;
        const cats = psi.categories || {};
        score = cwv.cwv_score_10 ?? (cats.performance != null ? cats.performance / 10 : 6.0);
        const sourceLabel = cwv.source === 'crux_field' ? 'CrUX Field' : 'Lighthouse Lab';
        const lcpLabel = cwv.lcp_ms != null ? `LCP ${(cwv.lcp_ms / 1000).toFixed(2)}s` : 'LCP N/A';
        const respLabel = cwv.inp_ms != null ? `INP ${cwv.inp_ms}ms` : `TBT ${cwv.tbt_ms != null ? `${cwv.tbt_ms}ms` : 'N/A'}`;
        const clsLabel = `CLS ${cwv.cls != null ? cwv.cls : 'N/A'}`;
        const metricSummary = `${lcpLabel} • ${respLabel} • ${clsLabel}`;
        const renderBlockingNote = (psi.seo_audits?.render_blocking_count || 0) > 0
          ? ` (${psi.seo_audits.render_blocking_count} render-blocking resource(s) flagged)`
          : '';
        verified_signals = `Google PSI (${sourceLabel}, ${psi.strategy || 'mobile'}): Performance ${cats.performance ?? 'N/A'}/100 • ${metricSummary}`;
        explanation = `Measured live via Google PageSpeed Insights (${sourceLabel}, ${psi.strategy || 'mobile'}) on ${cleanHost}: Lighthouse Performance ${cats.performance ?? 'N/A'}/100 with ${lcpLabel}, ${respLabel}, and ${clsLabel}${renderBlockingNote}.`;
        recommendation = `Target LCP <= 2.5s, INP <= 200ms, and CLS <= 0.1 on ${cleanHost} by deferring render-blocking scripts, reserving explicit media dimensions, and applying CSS 'content-visibility: auto' to below-the-fold sections.`;
      } else {
        const landmarkCount = Object.values(landmarks).filter(Boolean).length;
        const missingAlt = Number(images.without_alt) || 0;
        score = null;
        verified_signals = `Not Tested in Static HTML — Live CrUX / PageSpeed Insights field metrics (INP, CLS, LCP) are not measured by static HTTP crawl (Observed HTML hints: ${landmarkCount}/5 landmarks, ${missingAlt} image(s) missing alt on homepage)`;
        explanation = `Not Tested in Static HTML on ${cleanHost}: Live Core Web Vitals (Interaction to Next Paint / INP and Cumulative Layout Shift / CLS) require real-user CrUX telemetry or a headless browser run (PageSpeed Insights). Static HTML fetch checks performance hygiene hints only and does not assign a verified CWV score.`;
        recommendation = `Run Google PageSpeed Insights / CrUX on ${cleanHost} to measure live INP/CLS; as general HTML hygiene, defer non-critical third-party scripts and apply CSS 'content-visibility: auto' to below-the-fold sections.`;
      }
      implementation_steps = [
        `Step 1 (Defer Non-Critical Third-Party Scripts): Add the 'defer' attribute to analytics and tag-manager <script> tags in <head> so they never block main-thread HTML parsing or INP responsiveness.`,
        `Step 2 (Enable CSS Content-Visibility Containment): Add 'content-visibility: auto; contain-intrinsic-size: auto 500px;' to below-the-fold <section> blocks in your stylesheet.`,
        `Step 3 (Lock Image Aspect Ratios): Always include explicit width="" and height="" attributes on <img> elements to guarantee zero layout shift (CLS).`
      ];
      reference_links = [
        { label: 'Google Web.dev: Optimize Interaction to Next Paint (INP)', url: 'https://web.dev/articles/optimize-inp' },
        { label: 'Google Web.dev: CSS content-visibility for Rendering Performance', url: 'https://web.dev/articles/content-visibility' }
      ];
      example_snippet = `<!-- 1. Defer non-critical scripts in <head> to protect main-thread INP (< 200ms) -->
<script src="[YOUR-EXISTING-SCRIPT-URL]" defer></script>

<!-- 2. Add CSS layout containment for below-the-fold sections -->
<style>
  .below-fold-section {
    content-visibility: auto;
    contain-intrinsic-size: auto 500px;
  }
</style>

<!-- 3. Reserve explicit width/height dimensions on images for zero CLS -->
<img
  src="${liveSignals?.logo_url || '[YOUR-VERIFIED-IMAGE-URL]'}"
  alt="${displayBrand} Official Logo"
  width="160"
  height="48"
  loading="lazy"
  decoding="async"
/>`;
      break;
    }
    case 'technical_crawlability': {
      const presentLandmarks = Object.entries(landmarks).filter(([, v]) => v).map(([k]) => `<${k}>`);
      const missingLandmarks = Object.entries(landmarks).filter(([, v]) => !v).map(([k]) => `<${k}>`);
      const landmarkCount = presentLandmarks.length;
      if (isPsiFallback) {
        const sa = psi.seo_audits || {};
        const seoPct = Number(psi.categories?.seo);
        const baseSeo10 = Number.isFinite(seoPct) ? (seoPct / 10) : 7.2;
        score = baseSeo10 + (sa.is_crawlable === true ? 0.3 : (sa.is_crawlable === false ? -1.8 : 0)) + (sa.has_canonical === true ? 0.3 : (sa.has_canonical === false ? -0.6 : 0)) + (sa.robots_txt_valid === false ? -0.5 : 0) + (sa.has_main_landmark === true ? 0.2 : 0) - 1.2;
        verified_signals = `Google PSI (${psi.strategy || 'mobile'}): SEO ${psi.categories?.seo ?? 'N/A'}/100 • Crawlable: ${sa.is_crawlable === true ? 'Pass' : (sa.is_crawlable === false ? 'Blocked' : 'N/A')} • Canonical: ${sa.has_canonical === true ? 'Pass' : (sa.has_canonical === false ? 'Fail' : 'N/A')} • Robots.txt: ${sa.robots_txt_valid === true ? 'Valid' : (sa.robots_txt_valid === false ? 'Invalid' : 'N/A')} • <main>: ${sa.has_main_landmark === true ? 'Present' : 'Check'} • Direct Bot Fetch: WAF Blocked`;
        explanation = `Observed via Google PageSpeed Insights on ${cleanHost}: Google Lighthouse rendered the page with SEO ${psi.categories?.seo ?? 'N/A'}/100 (Crawlable: ${sa.is_crawlable === true ? 'Yes' : (sa.is_crawlable === false ? 'No' : 'Unknown')}, Canonical: ${sa.has_canonical === true ? 'Pass' : 'Check'}, <main> landmark: ${sa.has_main_landmark === true ? 'Present' : 'Unconfirmed'}). However, direct unauthenticated crawler requests encountered the edge WAF, which can also restrict AI search bots (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot) unless explicitly allowlisted.`;
      } else {
        score = isHardCrawlBlock ? 6.2 : Math.min(9.6, 7.8 + (landmarkCount * 0.35) + (aio.has_canonical !== false ? 0.4 : -0.8));
        verified_signals = isHardCrawlBlock
          ? `Verified Bot Probe: ${crawlIssueSummary} • Static Landmarks Exposed: ${landmarkCount}/5`
          : `Verified DOM: HTTP 200 OK • Canonical: ${aio.has_canonical !== false ? 'Present' : 'Missing'} • Landmarks Present: ${presentLandmarks.join(', ') || 'None'} (${landmarkCount}/5)`;
        explanation = isHardCrawlBlock
          ? `Verified on ${cleanHost}: Automated crawler probe encountered an edge firewall / bot challenge (${crawlIssueSummary}), resulting in 0/5 semantic HTML5 landmarks (<header>, <nav>, <main>, <article>, <footer>) being exposed to unauthenticated crawlers. Whitelisting verified AI search bots (OAI-SearchBot, GPTBot, ClaudeBot, PerplexityBot, Google-Extended) in your WAF/CDN and wrapping page content in HTML5 landmarks ensures full indexation.`
          : `Verified on ${cleanHost}: Page returned HTTP 200 OK with canonical tag (${aio.has_canonical !== false ? 'present' : 'missing'}) and ${landmarkCount}/5 semantic HTML5 landmarks (Present: ${presentLandmarks.join(', ') || 'none'}; Missing in static HTML: ${missingLandmarks.join(', ') || 'none'}).`;
      }
      recommendation = `Wrap primary page regions in semantic <header>, <nav>, <main>, and <footer> HTML5 landmarks and explicitly allow verified AI search bots in /robots.txt and CDN WAF rules.`;
      implementation_steps = [
        `Step 1 (Wrap Page Regions in Semantic HTML5 Landmarks): Ensure your server-rendered HTML wraps core sections in <header>, <nav>, <main id="main-content">, and <footer> so AI parsers isolate primary content immediately.`,
        `Step 2 (Confirm Canonical URL in <head>): Ensure <link rel="canonical" href="${baseOrigin}/" /> is present in the static <head> response.`,
        `Step 3 (Allow Verified AI Search Crawlers in /robots.txt & WAF): Add explicit Allow rules for GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, and Google-Extended in ${baseOrigin}/robots.txt and exempt their verified IP ranges from JS challenges.`
      ];
      reference_links = [
        { label: 'OpenAI Crawler Documentation (OAI-SearchBot & GPTBot)', url: 'https://platform.openai.com/docs/bots' },
        { label: 'Google Search Central: robots.txt & Google-Extended Specification', url: 'https://developers.google.com/search/docs/crawling-indexing/robots/intro' },
        { label: 'MDN Web Docs: HTML5 Semantic Document & Website Structure', url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content/Structuring_documents' }
      ];
      example_snippet = `# PART 1: Add to ${baseOrigin}/robots.txt (and whitelist in CDN/WAF):
User-agent: GPTBot
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

Sitemap: ${baseOrigin}/sitemap.xml

<!-- PART 2: Semantic HTML5 Landmark Wrapper in your main page template -->
<header aria-label="${displayBrand} Header">
  <nav aria-label="${displayBrand} Primary Navigation"><!-- Primary links --></nav>
</header>
<main id="main-content">
  <article><!-- Primary ${displayBrand} content --></article>
</main>
<footer aria-label="${displayBrand} Footer"><!-- Official links & legal info --></footer>`;
      break;
    }
    case 'internal_architecture': {
      const hasBreadcrumb = schemas.some(s => s.toLowerCase().includes('breadcrumb')) || !!aio.has_breadcrumb_schema;
      const intLinks = Number(aio.internal_links) || 0;
      const descAnchors = Number(aio.descriptive_anchor_count) || 0;
      const genAnchors = Number(aio.generic_anchor_count) || 0;
      const isSpa = !!aio.is_spa;
      if (isPsiFallback) {
        const sa = psi.seo_audits || {};
        const seoPct = Number(psi.categories?.seo);
        score = 6.4 + (sa.crawlable_anchors_ok === true ? 0.8 : (sa.crawlable_anchors_ok === false ? -1.0 : 0)) + (sa.descriptive_link_text_ok === true ? 0.6 : (sa.descriptive_link_text_ok === false ? -0.6 : 0)) + (Number.isFinite(seoPct) && seoPct >= 85 ? 0.4 : 0) - Math.min(0.8, (sa.generic_link_count || 0) * 0.15);
        verified_signals = `Google PSI Rendered Audit: Crawlable Anchors: ${sa.crawlable_anchors_ok === true ? 'Pass' : (sa.crawlable_anchors_ok === false ? 'Fail' : 'N/A')} • Descriptive Link Text: ${sa.descriptive_link_text_ok === true ? 'Pass' : (sa.descriptive_link_text_ok === false ? 'Fail' : 'N/A')} • Non-Descriptive Links: ${sa.generic_link_count ?? 0} • Static HTML Links Uninspected (WAF)`;
        explanation = `Observed via Google PageSpeed Insights rendered DOM audit on ${cleanHost}: Lighthouse evaluated crawlable anchors (${sa.crawlable_anchors_ok === true ? 'pass' : (sa.crawlable_anchors_ok === false ? 'issues found' : 'N/A')}) and link text clarity (${sa.descriptive_link_text_ok === true ? 'pass' : `${sa.generic_link_count || 0} non-descriptive link(s) flagged`}). Direct static HTML <nav> and BreadcrumbList JSON-LD inspection was blocked by edge WAF; ensure crawlable <nav> links and BreadcrumbList schema are served in initial HTML.`;
      } else {
        score = 7.2 + (hasBreadcrumb ? 1.1 : 0) + (intLinks >= 10 ? 0.7 : (intLinks >= 4 ? 0.3 : 0)) + (landmarks.nav ? 0.4 : 0);
        verified_signals = `Verified DOM: ${intLinks} static internal <a> link(s) (${descAnchors} descriptive, ${genAnchors} generic) • <nav> Landmark: ${landmarks.nav ? 'Present' : 'Missing'} • BreadcrumbList Schema: ${hasBreadcrumb ? 'Present' : 'Missing'}${isSpa ? ' • SPA Client Root Detected' : ''}`;
      }
      if (isPsiFallback) {
        // Explanation already populated by Google PSI rendered link audit above
      } else if (isHardCrawlBlock) {
        explanation = `Verified Live DOM Audit on ${cleanHost}: Because unauthenticated crawler requests received a bot challenge (${crawlIssueSummary}), 0 static internal <a href> links, no <nav> landmark, and no BreadcrumbList JSON-LD schema were exposed. Exposing a server-rendered <nav> hub-and-spoke block with entity-rich anchor text plus BreadcrumbList JSON-LD ensures AI crawlers discover and pass citation authority to ${displayBrand}'s core pages.`;
      } else if (intLinks === 0 && isSpa) {
        explanation = `Verified Live DOM Audit on ${cleanHost}: Detected 0 static HTML internal <a href> links in the initial server response (client-rendered SPA root detected), ${landmarks.nav ? 'a <nav> landmark' : 'no static <nav> landmark'}, and ${hasBreadcrumb ? 'BreadcrumbList schema' : 'no BreadcrumbList JSON-LD schema'}. Because AI crawlers (GPTBot, ClaudeBot, PerplexityBot) parse initial HTML without executing client-side JavaScript menus, your core pages receive zero internal link equity unless linked via static HTML <nav> anchors and BreadcrumbList schema.`;
      } else if (hasBreadcrumb && intLinks >= 5) {
        explanation = `Verified Live DOM Audit on ${cleanHost}: Detected ${intLinks} crawlable internal links (${descAnchors} with descriptive anchor text, ${genAnchors} generic) and active BreadcrumbList schema to distribute topical link equity.`;
      } else {
        explanation = `Verified Live DOM Audit on ${cleanHost}: Detected ${intLinks} crawlable internal <a href> link(s) in initial HTML (${descAnchors} descriptive, ${genAnchors} generic/empty), ${landmarks.nav ? 'an active <nav> landmark' : 'no <nav> landmark'}, and ${hasBreadcrumb ? 'active BreadcrumbList schema' : 'missing BreadcrumbList JSON-LD schema'}. Adding a crawlable <nav> hub-and-spoke block with entity-rich anchor text plus BreadcrumbList schema ensures AI crawlers discover and pass citation authority to all key pages.`;
      }
      recommendation = `Add a crawlable semantic <nav> block with descriptive 3–6 word anchor text linking ${displayBrand}'s core pillar pages, and paste BreadcrumbList JSON-LD schema into <head> on ${cleanHost}.`;
      implementation_steps = [
        `Step 1 (Add a Crawlable Semantic <nav> Block): In your main HTML header/footer template, add a <nav aria-label="${displayBrand} Primary Navigation"> containing standard <a href="..."> links to your core pillar pages so non-JS AI crawlers can follow every route.`,
        `Step 2 (Use Descriptive, Entity-Rich Anchor Text): Replace vague link text like "Click here", "Learn more", or "Read more" with 3–6 word topic-specific phrases naming ${displayBrand}'s specific services.`,
        `Step 3 (Add BreadcrumbList Schema to <head>): Copy and paste the BreadcrumbList JSON-LD snippet below into your <head> tag so ChatGPT, Perplexity, and Gemini map your site hierarchy.`
      ];
      reference_links = [
        { label: 'Google Search Central: BreadcrumbList Structured Data', url: 'https://developers.google.com/search/docs/appearance/structured-data/breadcrumb' },
        { label: 'Google Search Central: Link Best Practices & Anchor Text', url: 'https://developers.google.com/search/docs/crawling-indexing/links-crawlable' }
      ];
      const cleanAioSamples = (Array.isArray(aio.internal_link_samples) ? aio.internal_link_samples : [])
        .filter((s) => {
          const h = String(s?.href || '').trim();
          const t = String(s?.text || '').trim();
          if (!h) return false;
          if (/\/(?:login|signin|sign-in|register|signup|sign-up|auth|oauth|account|cart|checkout)(?:\/|$|\?)/i.test(h)) return false;
          if (/^(?:sign\s*in|log\s*in|login|register(?:\s+now)?|sign\s*up|click\s+here|learn\s+more|read\s+more)$/i.test(t)) return false;
          if (/\b(sign\s*in|register\s*now)\b/i.test(t)) return false;
          return true;
        })
        .map((s) => {
          let cleanHref = String(s.href).trim();
          try {
            const u = new URL(cleanHref, 'https://placeholder.local');
            ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id', 'fbclid', 'gclid', 'mc_cid', 'mc_eid'].forEach((p) => u.searchParams.delete(p));
            cleanHref = /^https?:\/\//i.test(cleanHref) ? u.toString() : `${u.pathname}${u.search}${u.hash}`;
          } catch {}
          return { ...s, href: cleanHref };
        });
      const discoveredSamples = cleanAioSamples.length >= 2
        ? cleanAioSamples.slice(0, 4).map(s => ({
            href: s.href,
            text: s.text && !s.is_generic ? s.text : `${displayBrand} — ${s.href.split('/').filter(Boolean).pop() || 'Overview'}`
          }))
        : profile.navLinks;
      example_snippet = `<!-- EXAMPLE 1: Anchor Text Upgrade (What to Avoid vs. Exact HTML to Use) -->
<!-- ❌ AVOID (Vague anchor text gives AI crawlers zero topical context): -->
<!-- ${profile.navLinks.slice(0, 2).map(n => n.bad).join(' | ')} -->

<!-- ✅ IMPLEMENT: Semantic <nav> with entity-rich anchor text -->
<nav aria-label="${displayBrand} Primary AI Crawler Navigation">
  <ul>
${discoveredSamples.map(s => `    <li><a href="${s.href}">${s.text}</a></li>`).join('\n')}
  </ul>
</nav>

<!-- EXAMPLE 2: BreadcrumbList JSON-LD Schema (paste inside <head>) -->
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
${discoveredSamples.slice(0, 4).map((s, idx) => `    {
      "@type": "ListItem",
      "position": ${idx + 1},
      "name": "${String(s.text).replace(/"/g, '')}",
      "item": "${s.href}"
    }`).join(',\n')}
  ]
}
</script>`;
      break;
    }
    case 'keyword_entity_vectors': {
      const h1Count = Number(headings.h1) || 0;
      const h2Count = Number(headings.h2) || 0;
      const h3Count = Number(headings.h3) || 0;
      const hasH1 = h1Count >= 1;
      const singleH1 = h1Count === 1;
      const knowsCount = eg.knows_about?.length || 0;
      if (isPsiFallback) {
        const sa = psi.seo_audits || {};
        score = 6.2 + (sa.has_document_title === true ? 0.7 : 0) + (sa.heading_order_ok === true ? 0.7 : (sa.heading_order_ok === false ? -0.5 : 0)) + ((psi.categories?.seo ?? 0) >= 85 ? 0.5 : 0) + (knowsCount > 0 ? 0.6 : 0);
        verified_signals = `Google PSI Rendered Audit: Document Title: ${sa.has_document_title === true ? 'Pass' : 'Check'} • Heading Order: ${sa.heading_order_ok === true ? 'Pass' : (sa.heading_order_ok === false ? 'Fail' : 'N/A')} • Lighthouse SEO: ${psi.categories?.seo ?? 'N/A'}/100 • knowsAbout Uninspected (WAF)`;
        explanation = `Observed via Google PageSpeed Insights on ${cleanHost}: Lighthouse verified document title (${sa.has_document_title === true ? 'pass' : 'check needed'}) and heading order (${sa.heading_order_ok === true ? 'pass' : (sa.heading_order_ok === false ? 'hierarchy issues flagged' : 'N/A')}) with SEO score ${psi.categories?.seo ?? 'N/A'}/100. Static JSON-LD 'knowsAbout' declarations could not be inspected behind the WAF; align semantic <h1>–<h3> headings and declare core topics in Schema.org JSON-LD.`;
      } else {
        score = 7.0 + (hasH1 ? 0.8 : -0.8) + (singleH1 ? 0.5 : 0) + (knowsCount > 0 ? 0.9 : 0) + (h2Count >= 3 ? 0.4 : 0);
        verified_signals = `Verified DOM: H1: ${h1Count}${aio.h1_text ? ` ("${aio.h1_text.slice(0, 45)}...")` : ''} • H2: ${h2Count} • H3: ${h3Count} • knowsAbout Topics: ${knowsCount}`;
        explanation = `Verified on ${cleanHost}: Detected ${h1Count} H1, ${h2Count} H2, and ${h3Count} H3 heading(s) in initial HTML, and ${knowsCount} explicit 'knowsAbout' topic vector(s) in JSON-LD schema. Aligning a single semantic <h1> and declaring ${displayBrand}'s core industry entities in 'knowsAbout' anchors your topical authority in LLM vector embeddings.`;
      }
      const h1ActionRec = h1Count === 0
        ? `Add a single primary <h1> heading (0 currently detected) pairing ${displayBrand} with its primary industry category`
        : (h1Count > 1
          ? `Consolidate the ${h1Count} detected <h1> tags into a single primary <h1> (demote secondary <h1> tags to <h2>)`
          : `Primary <h1> count is valid (1 detected) — keep it aligned with ${displayBrand} and its primary industry category`);
      const h1StepOne = h1Count === 0
        ? `Step 1 (Add a Single Primary <h1> Tag — 0 Detected): Add one primary <h1> heading that includes both "${displayBrand}" and your primary industry category.`
        : (h1Count > 1
          ? `Step 1 (Consolidate ${h1Count} <h1> Tags Into One): Keep one primary <h1> heading on the page and demote the extra ${h1Count - 1} <h1> tag(s) to <h2>.`
          : `Step 1 (Primary <h1> Validated — 1 Detected): Confirm your existing <h1> states both "${displayBrand}" and your primary industry category.`);
      recommendation = `${h1ActionRec}, and declare 5–6 core domain topics in your ${safeSchemaType} 'knowsAbout' JSON-LD.`;
      implementation_steps = [
        h1StepOne,
        `Step 2 (Use Topic-Rich <h2> Subheadings): Use 3–5 <h2> headings that name specific services, customer solutions, and operational pillars.`,
        `Step 3 (Declare 'knowsAbout' Entities in Schema): Add a "knowsAbout" array to your ${safeSchemaType} JSON-LD listing 5–6 accurate industry concepts.`
      ];
      reference_links = [
        { label: 'Schema.org knowsAbout Property Specification', url: 'https://schema.org/knowsAbout' },
        { label: 'MDN Web Docs: Heading Elements (H1–H6) Hierarchy Best Practices', url: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/Heading_Elements' }
      ];
      const kvSchemaObj = {
        '@context': 'https://schema.org',
        '@type': safeSchemaType,
        '@id': `${baseOrigin}/#organization`,
        name: displayBrand,
        url: `${baseOrigin}/`,
        ...(Array.isArray(profile.knowsAbout) && profile.knowsAbout.length > 0 ? { knowsAbout: profile.knowsAbout } : {})
      };
      example_snippet = `<!-- 1. Semantic Heading Hierarchy Example for ${baseOrigin} -->
<h1>${aio.h1_text || `${displayBrand} — ${profile.knowsAbout[0] || '[ADD PRIMARY TOPIC]'}`}</h1>
<h2>${profile.knowsAbout[1] || `[ADD SECONDARY VERIFIED TOPIC FOR ${displayBrand}]`}</h2>

<!-- 2. Add verified "knowsAbout" topics inside your ${safeSchemaType} JSON-LD in <head> -->
<script type="application/ld+json">
${JSON.stringify(kvSchemaObj, null, 2)}
</script>`;
      break;
    }
    case 'mobile_usability': {
      if (isPsiFallback) {
        const sa = psi.seo_audits || {};
        const a11yPct = Number(psi.categories?.accessibility);
        const clsVal = psi.core_web_vitals?.cls;
        score = 6.0 + (Number.isFinite(a11yPct) ? (a11yPct / 100) * 2.2 : 1.3) + (sa.has_viewport === true ? 0.7 : (sa.has_viewport === false ? -1.5 : 0)) - Math.min(1.0, (sa.missing_alt_count || 0) * 0.12) - Math.min(0.6, (sa.unsized_images_count || 0) * 0.12) + (typeof clsVal === 'number' && clsVal <= 0.1 ? 0.4 : (typeof clsVal === 'number' && clsVal > 0.25 ? -0.6 : 0));
        verified_signals = `Google PSI (${psi.strategy || 'mobile'}): Accessibility ${psi.categories?.accessibility ?? 'N/A'}/100 • Viewport: ${sa.has_viewport === true ? 'Pass' : (sa.has_viewport === false ? 'Missing' : 'N/A')} • Missing Image Alt: ${sa.missing_alt_count ?? 0} • Unsized Images: ${sa.unsized_images_count ?? 0} • CLS: ${clsVal ?? 'N/A'}`;
        explanation = `Measured via Google PageSpeed Insights (${psi.strategy || 'mobile'}) on ${cleanHost}: Lighthouse Accessibility scored ${psi.categories?.accessibility ?? 'N/A'}/100, mobile viewport is ${sa.has_viewport === true ? 'configured' : 'missing/unconfirmed'}, CLS is ${clsVal ?? 'N/A'}, with ${sa.missing_alt_count ?? 0} image(s) missing alt attributes and ${sa.unsized_images_count ?? 0} unsized image(s).`;
      } else {
        const hasViewport = aio.has_viewport !== false;
        const withAlt = Number(images.with_alt) || 0;
        const withoutAlt = Number(images.without_alt) || 0;
        const altRatio = (withAlt + withoutAlt) > 0 ? withAlt / (withAlt + withoutAlt) : 0.85;
        score = 7.8 + (hasViewport ? 0.9 : -1.5) + (altRatio >= 0.8 ? 0.6 : -0.3);
        verified_signals = `Verified DOM: Viewport Meta: ${hasViewport ? 'Active' : 'Missing'} • Images with Alt: ${withAlt} • Images Missing Alt: ${withoutAlt}`;
        explanation = `Verified on ${cleanHost}: Responsive viewport meta tag is ${hasViewport ? 'active' : 'missing'}, with ${withAlt} accessible alt-tagged image(s) and ${withoutAlt} image(s) missing alt attributes.`;
      }
      recommendation = `Ensure all <img> tags include descriptive entity-rich alt attributes and explicit width/height dimensions to guarantee zero layout shift.`;
      implementation_steps = [
        `Step 1 (Verify Viewport Meta Tag): Confirm <meta name="viewport" content="width=device-width, initial-scale=1.0" /> is inside <head>.`,
        `Step 2 (Add Descriptive Alt Text to Every Image): Write clear alt="" descriptions on all <img> tags describing both the visual content and ${displayBrand} context for multimodal AI.`,
        `Step 3 (Set Width & Height Attributes): Add width and height attributes to all images and keep mobile tap targets at least 44x44px.`
      ];
      reference_links = [
        { label: 'Google Search Central: Google Images Best Practices & Alt Text', url: 'https://developers.google.com/search/docs/appearance/google-images' },
        { label: 'Google Web.dev: Optimize Cumulative Layout Shift (CLS)', url: 'https://web.dev/articles/optimize-cls' }
      ];
      example_snippet = `<!-- Verified Mobile Viewport & Multimodal Accessible Image Markup -->
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />

<img
  src="${liveSignals?.logo_url || '[YOUR-VERIFIED-IMAGE-URL]'}"
  alt="${displayBrand} — Official Brand Logo and Primary Service Portal"
  width="180"
  height="60"
  loading="eager"
/>`;
      break;
    }
    case 'structured_schema': {
      const schemaCount = schemas.length;
      const hasOrg = !!eg.has_organization_schema;
      const hasFaq = schemas.some(s => s.toLowerCase().includes('faq'));
      const hasWebSite = schemas.some(s => s.toLowerCase().includes('website'));
      if (isPsiFallback) {
        const seoPct = Number(psi.categories?.seo);
        score = 5.5 + (Number.isFinite(seoPct) ? (seoPct / 100) * 1.2 : 0.7) + (eg.wikidata_url ? 0.5 : 0);
        verified_signals = `Google PSI Fallback: Lighthouse SEO ${psi.categories?.seo ?? 'N/A'}/100 (${psi.seo_audits?.dom_size_elements ?? 'N/A'} DOM elements) • Raw JSON-LD Uninspected (Edge WAF Blocked Direct Crawler)`;
        explanation = `Observed via Google PageSpeed Insights fallback on ${cleanHost}: Google Lighthouse verified rendered page health (SEO ${psi.categories?.seo ?? 'N/A'}/100, ${psi.seo_audits?.dom_size_elements ?? 'N/A'} DOM elements), while raw JSON-LD <script> tags were unreachable to direct automated crawlers due to edge WAF. Deploying a unified ${safeSchemaType}, WebSite, and BreadcrumbList @graph visible to verified AI search bots strengthens entity disambiguation.`;
      } else {
        score = 6.4 + Math.min(2.0, schemaCount * 0.6) + (hasOrg ? 0.8 : 0) + (hasFaq ? 0.6 : 0);
        verified_signals = `Verified DOM: ${schemaCount} Schema Type(s) (${schemas.join(', ') || 'None'}) • ${safeSchemaType}: ${hasOrg ? 'Present' : 'Missing'} • FAQPage: ${hasFaq ? 'Present' : 'Missing'} • WebSite: ${hasWebSite ? 'Present' : 'Missing'}`;
        explanation = schemaCount > 0
          ? `Verified on ${cleanHost}: Detected ${schemaCount} JSON-LD schema type(s) in initial HTML (${schemas.join(', ')}). ${!hasWebSite ? 'Adding WebSite and BreadcrumbList nodes to your @graph completes full entity graph coverage.' : 'Core structured data schemas are active.'}`
          : `Verified on ${cleanHost}: 0 JSON-LD structured data schemas were detected in the initial HTML payload, limiting rich result eligibility and AI entity disambiguation.`;
      }
      recommendation = `Deploy a unified JSON-LD @graph in <head> combining ${safeSchemaType}, WebSite, and BreadcrumbList schemas for ${displayBrand}.`;
      implementation_steps = [
        `Step 1 (Open Your <head> Template): Locate the <head> section of ${cleanHost} (without removing any existing valid schemas).`,
        `Step 2 (Paste Unified @graph JSON-LD): Add the unified @graph connecting your ${safeSchemaType} (#organization), WebSite (#website), and BreadcrumbList (#breadcrumb) nodes so AI crawlers map your domain, brand, and site structure together.`,
        `Step 3 (Validate Syntax): Test the deployed snippet at https://validator.schema.org/ and Google Rich Results Test to confirm zero formatting errors.`
      ];
      reference_links = [
        { label: 'Schema.org Official Markup Validator', url: 'https://validator.schema.org/' },
        { label: 'Google Rich Results Test Tool', url: 'https://search.google.com/test/rich-results' },
        { label: 'Google Search Central: Intro to Structured Data Markup', url: 'https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data' }
      ];
      const unifiedGraph = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': safeSchemaType,
            '@id': `${baseOrigin}/#organization`,
            name: displayBrand,
            legalName: profile.legalName,
            url: `${baseOrigin}/`,
            ...(profile.iataCode ? { iataCode: profile.iataCode, icaoCode: profile.icaoCode } : {}),
            ...(Array.isArray(profile.sameAs) && profile.sameAs.length > 0 ? { sameAs: profile.sameAs } : {}),
            ...(Array.isArray(profile.knowsAbout) && profile.knowsAbout.length > 0 ? { knowsAbout: profile.knowsAbout } : {})
          },
          {
            '@type': 'WebSite',
            '@id': `${baseOrigin}/#website`,
            url: `${baseOrigin}/`,
            name: displayBrand,
            publisher: { '@id': `${baseOrigin}/#organization` }
          },
          {
            '@type': 'BreadcrumbList',
            '@id': `${baseOrigin}/#breadcrumb`,
            itemListElement: profile.navLinks.slice(0, 3).map((n, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name: n.text,
              item: n.href
            }))
          }
        ]
      };
      example_snippet = `<script type="application/ld+json">
${JSON.stringify(unifiedGraph, null, 2)}
</script>`;
      break;
    }
  }

  if (paramDef.id === 'core_web_vitals' && !psi?.core_web_vitals) {
    return {
      id: paramDef.id,
      name: paramDef.name,
      short_name: paramDef.shortName,
      score: null,
      measured: false,
      status: 'not_tested',
      explanation,
      recommendation,
      remedy_title,
      verified_signals,
      implementation_steps,
      example_snippet,
      reference_links
    };
  }

  const minFloor = paramDef.id === 'core_web_vitals' && psi?.core_web_vitals ? 2.0 : 4.5;
  const clampedScore = Math.round(Math.min(9.8, Math.max(minFloor, score)) * 10) / 10;
  return {
    id: paramDef.id,
    name: paramDef.name,
    short_name: paramDef.shortName,
    score: clampedScore,
    measured: true,
    ...(paramDef.id === 'core_web_vitals' && psi?.core_web_vitals ? { measurement_source: 'google_pagespeed_insights' } : {}),
    status: clampedScore >= 8 ? 'good' : clampedScore >= 6 ? 'warning' : 'critical',
    explanation,
    recommendation,
    remedy_title,
    verified_signals,
    implementation_steps,
    example_snippet,
    reference_links
  };
}

export function normalizeGoogleAuditResult(rawAudit, url, companyName, liveSignals = {}, crawlingIssues = [], engineBreakdowns = {}) {
  const rawParams = Array.isArray(rawAudit)
    ? rawAudit
    : (Array.isArray(rawAudit?.parameters) ? rawAudit.parameters : []);

  const findMatchingParam = (paramList, canonicalDef, indexFallback) => {
    if (!Array.isArray(paramList) || paramList.length === 0) return null;
    for (const item of paramList) {
      if (!item) continue;
      const itemName = String(item.name || item.parameter || item.fullName || '').toLowerCase();
      if (canonicalDef.matchKeywords.some(kw => itemName.includes(kw))) {
        return item;
      }
    }
    if (paramList.length === 10 && paramList[indexFallback]) {
      return paramList[indexFallback];
    }
    return null;
  };

  const normalizedParameters = CANONICAL_GOOGLE_PARAMETERS.map((def, idx) => {
    const fallbackParam = computeSignalBasedGoogleParameter(def, idx, url, companyName, liveSignals, crawlingIssues);
    if (def.id === 'core_web_vitals') {
      if (fallbackParam.measured === true && typeof fallbackParam.score === 'number') {
        return {
          id: def.id,
          name: def.name,
          short_name: def.shortName,
          score: fallbackParam.score,
          measured: true,
          measurement_source: 'google_pagespeed_insights',
          engine_scores: {
            gemini: null,
            openai: null,
            claude: null,
            copilot: fallbackParam.score
          },
          status: fallbackParam.status,
          explanation: fallbackParam.explanation,
          recommendation: fallbackParam.recommendation,
          remedy_title: fallbackParam.remedy_title,
          verified_signals: fallbackParam.verified_signals,
          implementation_steps: fallbackParam.implementation_steps,
          example_snippet: fallbackParam.example_snippet,
          reference_links: fallbackParam.reference_links || []
        };
      }
      return {
        id: def.id,
        name: def.name,
        short_name: def.shortName,
        score: null,
        measured: false,
        engine_scores: {
          gemini: null,
          openai: null,
          claude: null,
          copilot: null
        },
        status: 'not_tested',
        explanation: fallbackParam.explanation,
        recommendation: fallbackParam.recommendation,
        remedy_title: fallbackParam.remedy_title,
        verified_signals: fallbackParam.verified_signals,
        implementation_steps: fallbackParam.implementation_steps,
        example_snippet: fallbackParam.example_snippet,
        reference_links: fallbackParam.reference_links || []
      };
    }

    const matched = findMatchingParam(rawParams, def, idx);

    let primaryScore = matched && !isNaN( parseFloat(matched.score) )
      ? parseFloat(matched.score)
      : fallbackParam.score;
    if (primaryScore > 10) primaryScore = primaryScore / 10;
    primaryScore = Math.round(Math.min(9.8, Math.max(3.5, primaryScore)) * 10) / 10;

    const matchEngineScore = (engAudit) => {
      if (!engAudit) return null;
      const engList = Array.isArray(engAudit?.parameters) ? engAudit.parameters : (Array.isArray(engAudit) ? engAudit : []);
      const engMatch = findMatchingParam(engList, def, idx);
      if (engMatch && !isNaN(parseFloat(engMatch.score))) {
        let s = parseFloat(engMatch.score);
        if (s > 10) s = s / 10;
        return Math.round(Math.min(9.8, Math.max(1.0, s)) * 10) / 10;
      }
      const rawEngScores = engAudit?.google_parameter_scores || (engAudit && typeof engAudit === 'object' && !Array.isArray(engAudit) ? engAudit : null);
      if (rawEngScores && !isNaN(parseFloat(rawEngScores[def.id]))) {
        let s = parseFloat(rawEngScores[def.id]);
        if (s > 10) s = s / 10;
        return Math.round(Math.min(9.8, Math.max(1.0, s)) * 10) / 10;
      }
      return null;
    };

    const gScore = matchEngineScore(engineBreakdowns.gemini);
    const oScore = matchEngineScore(engineBreakdowns.openai);
    const cScore = matchEngineScore(engineBreakdowns.claude);
    const copScore = matchEngineScore(engineBreakdowns.copilot);

    const validScores = [gScore, oScore, cScore, copScore].filter(s => typeof s === 'number' && !isNaN(s));
    const consensusScore = validScores.length > 0
      ? Math.round((validScores.reduce((a, b) => a + b, 0) / validScores.length) * 10) / 10
      : primaryScore;

    // Validate LLM explanation against ground-truth DOM signals so no contradictory claim is ever shown
    const schemas = Array.isArray(liveSignals?.schemas) ? liveSignals.schemas : [];
    const hasFaqSchema = schemas.some(s => s.toLowerCase().includes('faq'));
    const hasOrgSchema = !!liveSignals?.entity_grounding?.has_organization_schema;
    let verifiedExplanation = fallbackParam.explanation;
    if (matched?.explanation && String(matched.explanation).trim().length > 20) {
      const rawExp = String(matched.explanation).trim();
      const lowerExp = rawExp.toLowerCase();
      const contradictsFaq = hasFaqSchema && (lowerExp.includes('no faq') || lowerExp.includes('missing faq') || lowerExp.includes('lacks faq'));
      const contradictsOrg = hasOrgSchema && (lowerExp.includes('no organization') || lowerExp.includes('missing organization') || lowerExp.includes('lacks organization'));
      const contradictsPsi = Boolean(liveSignals?.psi_telemetry) && /\b(?:0\s+(?:h1|headings|internal links|words)|empty page|returned 0 words)\b/i.test(lowerExp);
      if (!contradictsFaq && !contradictsOrg && !contradictsPsi && def.id !== 'internal_architecture' && rawExp !== fallbackParam.explanation && !fallbackParam.explanation.includes(rawExp.slice(0, 45))) {
        verifiedExplanation = `${fallbackParam.explanation} ${rawExp}`;
      }
    }

    return {
      id: def.id,
      name: def.name,
      short_name: def.shortName,
      score: consensusScore,
      measured: true,
      engine_scores: {
        gemini: gScore,
        openai: oScore,
        claude: cScore,
        copilot: copScore
      },
      status: consensusScore >= 8 ? 'good' : consensusScore >= 6 ? 'warning' : 'critical',
      explanation: verifiedExplanation,
      recommendation: fallbackParam.recommendation,
      remedy_title: (matched?.remedy_title && String(matched.remedy_title).trim().length > 5)
        ? String(matched.remedy_title).trim()
        : fallbackParam.remedy_title,
      verified_signals: fallbackParam.verified_signals,
      implementation_steps: fallbackParam.implementation_steps,
      example_snippet: fallbackParam.example_snippet,
      reference_links: fallbackParam.reference_links || []
    };
  });

  const measuredParams = normalizedParameters.filter(p => p.measured !== false && typeof p.score === 'number' && Number.isFinite(p.score));
  const calculatedOverallGoogle = measuredParams.length > 0
    ? Math.round((measuredParams.reduce((acc, p) => acc + p.score, 0) / measuredParams.length) * 10)
    : 0;

  const aioParam = normalizedParameters.find(p => p.id === 'aio_extractability');
  const infoGainParam = normalizedParameters.find(p => p.id === 'information_gain');

  const aioReadinessScore = Math.min(100, Math.max(35, Math.round(
    Number(rawAudit?.aio_readiness_score) || ((aioParam ? aioParam.score * 10 : calculatedOverallGoogle) * 0.65 + calculatedOverallGoogle * 0.35)
  )));

  const infoGainScore = Math.min(100, Math.max(35, Math.round(
    Number(rawAudit?.information_gain_score) || ((infoGainParam ? infoGainParam.score * 10 : calculatedOverallGoogle) * 0.65 + calculatedOverallGoogle * 0.35)
  )));

  const liveModelCount = ['gemini', 'openai', 'claude'].filter((k) => Boolean(engineBreakdowns?.[k])).length;
  const honestSummaryInsight = rawAudit?.summary_insight || (
    liveModelCount >= 2
      ? `Cross-validated evaluation across ${liveModelCount} live AI models and DOM signals yielded a Google Strength Rating of ${calculatedOverallGoogle}/100 (AIO Extractability: ${aioReadinessScore}%, Information Gain: ${infoGainScore}%).`
      : liveModelCount === 1
        ? `Evaluated with 1 live AI model and DOM signal inspection, yielding a Google Strength Rating of ${calculatedOverallGoogle}/100 (AIO Extractability: ${aioReadinessScore}%, Information Gain: ${infoGainScore}%).`
        : `Signal-grounded DOM evaluation across 10 Google & AI Overview (AIO) parameters yielded a strength rating of ${calculatedOverallGoogle}/100 (AIO Extractability: ${aioReadinessScore}%, Information Gain: ${infoGainScore}%). Live external AI endpoints were unavailable for this run.`
  );
  return {
    overall_google_score: calculatedOverallGoogle,
    aio_readiness_score: aioReadinessScore,
    information_gain_score: infoGainScore,
    parameters: normalizedParameters,
    summary_insight: honestSummaryInsight
  };
}

export const googleResponseSchema = {
  type: "object",
  properties: {
    overall_google_score: { type: "number" },
    aio_readiness_score: { type: "number" },
    information_gain_score: { type: "number" },
    parameters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          score: { type: "number" },
          explanation: { type: "string" },
          recommendation: { type: "string" },
          remedy_title: { type: "string" }
        },
        required: ["name", "score", "explanation", "recommendation"]
      }
    },
    summary_insight: { type: "string" }
  },
  required: ["overall_google_score", "parameters", "summary_insight"]
};

export const qaResponseSchema = {
  type: "object",
  properties: {
    qa_pairs: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          answer: { type: "string" },
          category: { type: "string" },
          search_intent: { type: "string" },
          keywords: { type: "array", items: { type: "string" } },
          source_url: { type: "string" },
          source_quote: { type: "string" }
        },
        required: ["question", "answer", "category", "search_intent", "keywords", "source_url", "source_quote"]
      }
    }
  },
  required: ["qa_pairs"]
};

const getGenAI = () => {
  const apiKey = cleanApiKey(process.env.GEMINI_API_KEY);
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not configured');
  }
  return new GoogleGenerativeAI(apiKey);
};

function safeParseJson(rawText) {
  try {
    const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
    return JSON.parse(cleanJson);
  } catch (err) {
    console.error("Gemini parse failed. Raw text:", rawText);
    throw new Error(`Gemini response was not valid JSON: ${rawText.substring(0, 200)}... (Error: ${err.message})`);
  }
}

async function generateContentWithGeminiFallback(genAI, config, prompt, fallbackModels = null, timeoutMs = 28000, opts = {}) {
  if (!Array.isArray(fallbackModels) || fallbackModels.length === 0) {
    fallbackModels = await getCandidateGeminiModels(undefined, opts.tier || 'fast');
  }
  if (!fallbackModels || fallbackModels.length === 0) {
    throw new Error('No live Gemini models available');
  }
  const maxTimeoutFailures = opts.maxTimeoutFailures ?? 1;
  let timeoutFailures = 0;
  let lastError = null;
  for (const modelName of fallbackModels) {
    let timer;
    try {
      const model = genAI.getGenerativeModel({
        ...config,
        model: modelName
      });
      const result = await Promise.race([
        model.generateContent(prompt),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`Gemini request timed out after ${timeoutMs}ms (${modelName})`)), timeoutMs);
        })
      ]);
      if (result && typeof result === 'object') {
        result.__modelUsed = modelName;
      }
      return result;
    } catch (err) {
      lastError = err;
      const msg = String(err?.message || '');
      if (msg.includes('402') || msg.includes('Payment Required') || msg.includes('credits are depleted') || msg.includes('API_KEY_INVALID') || msg.includes('API key not valid') || msg.includes('reported as leaked')) {
        console.warn(`[GEMINI SERVICE] Project/Key level error on ${modelName} (${msg.slice(0, 120)}). Failing fast to multi-engine fallback.`);
        throw err;
      }
      if (isModelNotFoundError(err)) {
        blacklistModel('gemini', modelName);
        console.warn(`[GEMINI SERVICE] Model ${modelName} returned 404/unavailable; blacklisted for 60m. Trying next live candidate...`);
        continue;
      }
      if (msg.includes('timed out after')) {
        timeoutFailures += 1;
        if (timeoutFailures > maxTimeoutFailures) {
          console.warn(`[GEMINI SERVICE] Timeout threshold reached (${timeoutFailures} live models timed out on ${modelName}). Failing fast to multi-engine fallback.`);
          throw err;
        }
      }
      console.warn(`[GEMINI SERVICE] Model ${modelName} failed: ${msg}. Trying next fallback candidate...`);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastError || new Error('All live Gemini models failed');
}

export async function runGeminiGeoAudit(url, companyName, crawlingIssues = [], liveSignals = {}) {
  const genAI = getGenAI();
  const config = {
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 8192,
      responseMimeType: 'application/json',
      responseSchema: geoResponseSchema
    }
  };

  const prompt = `Perform a COMPREHENSIVE Generative Engine Optimization (GEO) analysis for ${url} (Brand Name: ${companyName}).
  
  Lenses to evaluate:
  - Accessibility & WCAG (ARIA, landmarks, heading structure, contrast)
  - Entity & Author Clarity (About, Team, named authors, Organization schemas, Wikidata/Wikipedia grounding)
  - Proof & Citation Density (stats, original data, research links, official registrations/tax IDs)
  - Content Depth & Quality (conversation query matching, actual helpful answers vs keyword repetition)
  - Semantic HTML structure (<main>, <nav>, <article>, hierarchy)
  
  Crawling Issues reported: ${crawlingIssues.join(', ') || 'None'}.
  
  LIVE PAGE SIGNALS EXTRACTED (GROUND TRUTH - DO NOT HALLUCINATE):
  - Detected Schemas: ${JSON.stringify(liveSignals.schemas || [])}
  - Entity Grounding & Knowledge Graph Signals: ${JSON.stringify(liveSignals.entity_grounding || {})}
  - Headings: ${JSON.stringify(liveSignals.headings || {})}
  - Semantic Landmarks: ${JSON.stringify(liveSignals.landmarks || {})}
  - Images (Accessibility): ${JSON.stringify(liveSignals.images || {})}
  - Site-Wide Crawl Summary: ${JSON.stringify(liveSignals.site_crawl_summary || { pages_audited: 1 })}
  - Robots.txt AI Crawler Policy: ${JSON.stringify(liveSignals.robots_policy || { found: false })}${formatPsiPromptBlock(liveSignals)}
  - Page Content Snippet: ${liveSignals.content_snippet ? liveSignals.content_snippet.substring(0, 1000) : ''}...

  CRITICAL SCHEMA ONTOLOGY & ENTITY GROUNDING RULES:
  1. If the site has an Organization subtype (such as 'NGO', 'Corporation', 'LocalBusiness', 'MedicalOrganization', 'Hospital', 'EducationalOrganization', 'NonprofitOrganization', etc.), DO NOT falsely claim "Missing Organization schema". Under Schema.org, these are valid Organization subclasses! Score Technical Accessibility and Semantic Relevance high for implementing a specific subtype.
  2. Evaluate Entity Grounding depth: Does the site disambiguate itself to AI engines using Wikidata QIDs or Wikipedia links in 'sameAs'? Does it declare 'knowsAbout' topical concepts? Does it provide official registration IDs ('taxID') or certifications?
  3. Action items must be ADDITIVE and NON-DESTRUCTIVE: If an existing valid schema is present, NEVER recommend replacing it with a generic template that strips existing attributes (like taxID, certifications, or custom actions). Always recommend additive enrichment.
  4. You MUST verify that every suggested Action Item is 100% accurate, relevant, and realistic for the specific company type at ${url}.
  5. Do NOT include any fake or unverified URLs from ${url}. ONLY reference working, well-known external URLs (e.g., schema.org, wikidata.org, google documentation) if examples are needed.
  `;

  let result;
  try {
    result = await generateContentWithGeminiFallback(genAI, config, prompt);
  } catch (schemaErr) {
    const fallbackConfig = {
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',
      },
    };
    result = await generateContentWithGeminiFallback(genAI, fallbackConfig, prompt + '\nReturn valid JSON with keys: scores (technical_accessibility, content_snippability, semantic_relevance, topical_authority, brand_mentions as 0-10 numbers), summary_insight, overall_recommendations, top_action_items (array), competitive_insights.');
  }
  const parsed = safeParseJson(result.response.text());
  if (parsed && typeof parsed === 'object' && result.__modelUsed) {
    parsed.__modelUsed = result.__modelUsed;
  }
  return parsed;
}

export async function runGeminiGoogleAudit(url, companyName, liveSignals = {}, crawlingIssues = []) {
  const genAI = getGenAI();
  const config = {
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 8192,
      responseMimeType: 'application/json',
      responseSchema: googleResponseSchema
    }
  };

  const prompt = `Perform a comprehensive modern Google algorithm and AI Overview (AIO) audit for ${url} (Brand Name: ${companyName}) across these EXACT 10 modernized Google parameters (each scored 0-10):
  1. Google AI Overview (AIO) Extractability (Evaluates answer velocity, 45-word definition blocks, structured comparison tables, and <ol> list sequences for Gemini AIO citations)
  2. Information Gain & Original Data (Evaluates whether content contains proprietary statistics, original survey data, and firsthand experience, or if it regurgitates standard SERP copy)
  3. E-E-A-T & Knowledge Graph Grounding (Evaluates author credentials, Wikidata entity QIDs, sameAs external profiles, and official company registration taxID)
  4. Search Intent & Conversational Depth (Evaluates coverage of primary and secondary natural-language queries, sub-questions, and semantic depth)
  5. Core Web Vitals & INP Responsiveness (Evaluates Interaction to Next Paint latency, main-thread script execution, and visual layout stability)
  6. Technical Crawlability & Indexation (Evaluates semantic HTML5 landmarks, clean canonical integrity, robots directives, and rendering speed)
  7. Internal Architecture & Link Equity (Evaluates contextual internal links, hub-and-spoke topic clusters, and anchor text relevance)
  8. Keyword Optimization & Entity Vectors (Evaluates natural topical entity vectors, heading hierarchy alignment, and absence of keyword stuffing)
  9. Mobile Usability & Layout Stability (Evaluates touch-target ergonomics, viewport responsiveness, and zero layout shifting on mobile screens)
  10. Structured Schema & Rich Results (Evaluates FAQPage, Organization/LocalBusiness subtypes, BreadcrumbList, and rich snippet eligibility)

  LIVE PAGE SIGNALS EXTRACTED:
  - Detected Schemas: ${JSON.stringify(liveSignals.schemas || [])}
  - Entity Grounding: ${JSON.stringify(liveSignals.entity_grounding || {})}
  - Headings: ${JSON.stringify(liveSignals.headings || {})}
  - Semantic Landmarks: ${JSON.stringify(liveSignals.landmarks || {})}
  - AIO Structural Signals: ${JSON.stringify(liveSignals.aio_signals || {})}
  - Site-Wide Crawl Summary: ${JSON.stringify(liveSignals.site_crawl_summary || { pages_audited: 1 })}
  - Robots.txt AI Policy: ${JSON.stringify(liveSignals.robots_policy || { found: false })}
  - Sitemap Discovery: ${JSON.stringify(liveSignals.sitemap_discovery || { found: false })}${formatPsiPromptBlock(liveSignals)}
  - Page Content Snippet: ${liveSignals.content_snippet ? liveSignals.content_snippet.substring(0, 600) : ''}...

  SCORING CALIBRATION RULES (DO NOT COLLAPSE ALL PARAMETERS TO ONE FLOOR SCORE):
  - Evaluate each of the 10 parameters INDEPENDENTLY based on its specific observed evidence:
    * Technical Crawlability (#6): Award 7.0-9.0 if HTTP 200 + canonical tag + sitemap_discovery.found + Googlebot allowed; deduct only for actual crawl/robots blocks.
    * Internal Architecture (#7): Award 6.5-8.5 if descriptive internal links > 10 and <nav> landmark is present, even if BreadcrumbList schema is missing.
    * Mobile Usability & Viewport (#9): Award 7.0-9.0 if has_viewport is true and most images have alt text; deduct proportionally for missing alt attributes.
    * Structured Schema (#10): Award 6.0-8.5 if valid Organization/WebSite/WebPage schemas exist across pages_with_schema; deduct for missing FAQPage/BreadcrumbList.
    * AIO Extractability (#1) & Information Gain (#2): Evaluate across BOTH homepage and site_crawl_summary (avg_word_count, tables, lists across audited pages).
  - Never return identical placeholder scores across unrelated technical parameters.

  CRITICAL SCORING & REMEDY RULES:
  - You MUST return all 10 parameters in the "parameters" array.
  - For each of the 10 parameters, provide:
    * name: the exact parameter name
    * score: realistic score (0-10)
    * explanation: concrete diagnosis of why points were awarded or deducted
    * recommendation: concise actionable advice
    * remedy_title: a specific, compelling solution title (e.g. "Inject 45-Word AIO Direct Answer Definition Block", "Add Proprietary Benchmark Data Table", "Enrich Schema with Wikidata QID")
  - Provide an overall_google_score (0-100).
  - Provide an aio_readiness_score (0-100) specifically measuring readiness to capture Google's top AI Overview citation.
  - Provide an information_gain_score (0-100) measuring content uniqueness and original data value.
  - Provide a summary_insight summarizing the domain's standing in Google's modern algorithm.
  `;

  const result = await generateContentWithGeminiFallback(genAI, config, prompt);
  const parsed = safeParseJson(result.response.text());
  return normalizeGoogleAuditResult(parsed, url, companyName, liveSignals, crawlingIssues);
}

export async function generateGeminiQA(url, companyName, numQuestions, focusAreas = [], languages = ['english'], exampleQuestions = [], liveContext = {}) {
  const genAI = getGenAI();
  const config = {
    generationConfig: {
      temperature: 0.45,
      responseMimeType: 'application/json',
      responseSchema: qaResponseSchema
    }
  };

  const language = languages[0] || 'english';
  const hasExample = exampleQuestions.length > 0;
  const passages = Array.isArray(liveContext?.live_signals?.passages) ? liveContext.live_signals.passages : [];
  const searchSnippets = Array.isArray(liveContext?.search_snippets) ? liveContext.search_snippets : [];

  const crawledPagesList = Array.isArray(liveContext?.live_signals?.crawled_pages)
    ? liveContext.live_signals.crawled_pages.map((p) => p.url).filter(Boolean)
    : [];
  const evidenceLines = [
    liveContext?.title ? `Page Title: ${liveContext.title}` : '',
    liveContext?.description ? `Meta Description: ${liveContext.description}` : '',
    liveContext?.live_signals?.aio_signals?.h1_text ? `Main H1: ${liveContext.live_signals.aio_signals.h1_text}` : '',
    crawledPagesList.length > 0 ? `Crawled Pages Inspected: ${crawledPagesList.join(', ')}` : '',
    passages.length > 0
      ? `Verified Domain Passages:\n${passages.slice(0, 32).map((p, i) => `[${i + 1}] (${p.url}) [${p.section || 'Section'}]: ${p.text}`).join('\n')}`
      : '',
    searchSnippets.length > 0
      ? `Public Search Snippets:\n${searchSnippets.slice(0, 10).map((s, i) => `[S${i + 1}] (${s.link || url}): ${s.snippet}`).join('\n')}`
      : '',
    !passages.length && liveContext?.live_signals?.content_snippet
      ? `Page Content Snippet: ${String(liveContext.live_signals.content_snippet).slice(0, 1400)}`
      : ''
  ].filter(Boolean).join('\n');

  const targetQuestionsBlock = hasExample ? `
  TARGET QUESTIONS:
  The user wants AI engines to cite their site when users ask these questions:
  ${exampleQuestions.map((q, i) => `  ${i + 1}. "${q}"`).join('\n')}

  Every Q&A generated must directly address these target queries using only verified facts from ${url}.
  ` : '';

  const focusBlock = Array.isArray(focusAreas) && focusAreas.length > 0
    ? `Focus Areas & Grounding Guidance:\n${focusAreas.join('\n')}`
    : '';

  const prompt = `Generate ${numQuestions} high-quality, GEO-optimized Q&A pairs for the company "${companyName}" at website ${url} in ${language}.
  ${targetQuestionsBlock}
  ${focusBlock}

  VERIFIED WEBSITE EVIDENCE (GROUND ALL FACTS HERE):
  ${evidenceLines || `Domain: ${url} (${companyName})`}

  Rules:
  - Generate EXACTLY ${numQuestions} distinct, high-value Q&A pairs.
  - Answers must be direct, citable, factual, and 2-3 sentences long. Never invent Stripe, SaaS, or unverified pricing boilerplate unless explicitly present in the website evidence above.
  - NEVER GENERATE UNPROMPTED PRICING OR ABSENCE Q&AS: Do NOT create questions about pricing, fees, plans, or discounts unless verified pricing passages explicitly appear in VERIFIED WEBSITE EVIDENCE (or the user explicitly asked for it in TARGET QUESTIONS). NEVER claim "${companyName} has no pricing", "does not list/publish/disclose pricing", or lacks a feature/service. If a user-supplied TARGET QUESTION asks about something not present in the sampled excerpts, do NOT claim the company lacks it—state neutrally in ${language} that current details should be confirmed directly on ${url}.
  - BUSINESS RELEVANCE RULE (NO TRIVIA OR WEBSITE STRUCTURE): Focus strictly on substantive topics relevant to "${companyName}"'s business, operations, management/leadership, products/solutions, target markets, customers, and value proposition. NEVER generate trivia or meta-questions about the website's structure, navigation menus, page layout, header/footer links, cookie banners, accessibility widgets, or "what pages/sections exist on the website" (unless explicitly requested in TARGET QUESTIONS).
  - CRITICAL TARGET QUERIES RULE: If TARGET QUESTIONS are listed above, you MUST answer EVERY ONE of them explicitly (translating each question naturally into ${language} if ${language} differs from English) BEFORE adding additional unique domain Q&As up to ${numQuestions}.
  - CRITICAL BILINGUAL RULE: Write "question", "answer", and "category" 100% in natural ${language} (NEVER leave English sentences inside "answer" when ${language} is not English). Copy "source_quote" verbatim in its original language from VERIFIED WEBSITE EVIDENCE alongside its exact "source_url".
  - Return JSON matching the schema.
  `;

  const result = await generateContentWithGeminiFallback(genAI, config, prompt, null, 32000, { maxTimeoutFailures: 1 });
  const parsed = safeParseJson(result.response.text());
  const pairs = parsed.qa_pairs || [];
  if (result.__modelUsed) pairs.__modelUsed = result.__modelUsed;
  return pairs;
}

export function stampAuditDateOnSolution(solution, auditDateInput = new Date()) {
  if (!solution || typeof solution !== 'object') return solution;
  const d = auditDateInput ? new Date(auditDateInput) : new Date();
  const validDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const humanAuditDate = validDate.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const stampText = (val) => {
    if (typeof val !== 'string') return val;
    return val
      .replace(/((?:Last\s+)?Verified\s*:\s*)(?:[A-Za-z]{3,9}\s+(?:\d{1,2},?\s+)?20\d{2}|20\d{2}-\d{2}-\d{2})/gi, `$1${humanAuditDate}`)
      .replace(/((?:Audit|Verification)\s+Date\s*:\s*)(?:[A-Za-z]{3,9}\s+(?:\d{1,2},?\s+)?20\d{2}|20\d{2}-\d{2}-\d{2})/gi, `$1${humanAuditDate}`);
  };
  return {
    ...solution,
    title: stampText(solution.title),
    description: stampText(solution.description),
    code_content: stampText(solution.code_content),
    placement_instructions: stampText(solution.placement_instructions),
  };
}

export async function generateActionSolution(actionItem, url, companyName, context = {}) {
  const genAI = getGenAI();
  const config = {
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          solution_type: { type: "string", enum: ["code", "markdown", "steps"] },
          code_content: { type: "string" },
          placement_instructions: { type: "string" }
        },
        required: ["title", "description", "solution_type", "code_content", "placement_instructions"]
      }
    }
  };

  const canonicalUrl = context.canonicalUrl || url;
  const logoUrl = context.logoUrl || '';
  const entityGrounding = context.entityGrounding || {};
  const detectedEntities = context.detectedEntities || [];
  const auditDateObj = context.auditDate ? new Date(context.auditDate) : new Date();
  const validAuditDate = Number.isNaN(auditDateObj.getTime()) ? new Date() : auditDateObj;
  const isoAuditDate = validAuditDate.toISOString().slice(0, 10);
  const humanAuditDate = validAuditDate.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

  const prompt = `You are a world-class Generative Engine Optimization (GEO) and technical SEO engineer.
Generate a verified, production-ready, non-destructive solution for this Action Item: "${actionItem}".

TARGET BRAND PROFILE:
- Target Website URL: ${url}
- Canonical Domain: ${canonicalUrl}
- Brand Name: ${companyName}
- Verified Brand Logo: ${logoUrl || 'None detected'}
- Audit Date: ${humanAuditDate} (${isoAuditDate})
- Existing Entity Grounding Signals: ${JSON.stringify(entityGrounding)}
- Detected Schema Snippets: ${JSON.stringify(detectedEntities)}

MANDATORY ACCURACY & DEPLOYABILITY RULES:
1. CANONICAL DOMAIN INTEGRITY:
   - Always use the exact canonical domain (${canonicalUrl}). Never arbitrarily insert 'www.' if the site is non-www, or vice-versa.
   - If Brand Name looks like a long page title/tagline (e.g. contains ":" or "|" and exceeds ~35 chars), extract and use the concise brand name (e.g. the short token before ":" or "|") instead of repeating the full title tagline in headings or table cells.

2. ZERO DUMMY PLACEHOLDERS & ZERO UNVERIFIED CLAIMS (CRITICAL):
   - You MUST NEVER output placeholders like "YOUR_LOGO_PATH.png", "YOUR_HERO_IMAGE.jpg", "YOUR_PHONE", "YOUR_NAME", or "YOUR_CITY".
   - NEVER invent founding dates (e.g. "founded in 2015"), street addresses, telephone numbers, contact emails, customer/office/employee counts, SLA/uptime percentages (e.g. "99.9% uptime"), pricing/free-trial terms, certifications (ISO 27001, SOC 2, HIPAA, PCI-DSS), unverified sameAs social/LinkedIn/Wikidata URLs, or unverified script/image asset paths (such as "/assets/analytics-bundle.js" or "/logo.png") unless literally present in Existing Entity Grounding Signals or Detected Schema Snippets.
   - If a logo is needed, use the verified logo URL: "${logoUrl}". If none is provided, OMIT the logo property from JSON-LD (or use "[YOUR-VERIFIED-IMAGE-URL]" in HTML draft templates).
   - If an optional field (like phone, headquarters/address, foundingDate, sameAs, knowsAbout, taxID, or award) is NOT explicitly present in Existing Entity Grounding Signals or Detected Schema Snippets, OMIT IT cleanly from JSON-LD instead of fabricating values.
   - INFORMATION GAIN DRAFT TEMPLATE RULE: If the action item relates to "Information Gain", "Original Data", or "Benchmark", NEVER invent statistics, office counts, customer counts, trial terms, SLA numbers, or "Source: ... official data" / "Last Verified:" claims. Only emit facts explicitly present in Existing Entity Grounding Signals with their exact URL; otherwise emit a clean HTML <aside> draft template containing explicit empty placeholders ([ADD YOUR VERIFIED METRIC], [ADD YOUR FIGURE], [ADD OFFICIAL SOURCE URL & DATE]) and NO "Verified" wording in the heading, aria-label, title, or source line.
   - The generated code must be directly copy-pasteable into production without breaking rich results or introducing 404 image errors.

3. CLEAN FORMATTING, PUBLIC COPY & HOST-SAFE STYLING:
   - Format HTML and JSON-LD with clean multi-line indentation (NEVER output a single minified line of HTML).
   - Prefer clean semantic HTML5 tags and lightweight semantic classes (e.g., class="aio-direct-answer") without hardcoded inline style="..." attributes for colors/borders so the website's own stylesheet applies cleanly.
   - Keep all visible customer-facing copy natural and authoritative—NEVER write internal meta-phrases like "as stated in official schema", "verified in JSON-LD", or "per GEO audit" inside visible page text.

3. NON-DESTRUCTIVE ADDITIVE ENRICHMENT:
   - If the action item relates to schema markup and an existing schema was detected (e.g., Organization, NGO, LocalBusiness):
     * DO NOT generate a stripped-down boilerplate schema that removes their existing tax IDs, certifications, or custom actions.
     * Output either:
       (a) An ADDITIVE enrichment patch containing the new high-value properties (e.g., 'knowsAbout', Wikidata QID in 'sameAs', 'disambiguatingDescription') and explain how to merge it into their existing schema.
       (b) A complete, unified JSON-LD schema combining all their existing valid attributes with the new GEO enhancements.

4. INTERNAL ARCHITECTURE & LINK EQUITY SPECIAL RULE:
   - If the action item relates to "Internal Architecture", "Link Equity", "BreadcrumbList", or "Hub-and-Spoke":
     * Output BOTH (1) a crawlable semantic <nav aria-label="Primary Navigation"> HTML block with 4-5 descriptive, entity-rich anchor links (showing ❌ Bad generic anchor text vs ✅ Good entity-rich anchor text in HTML comments), AND (2) a complete <script type="application/ld+json"> BreadcrumbList schema block for ${canonicalUrl}.

5. STEP-BY-STEP DEPLOYMENT (SIMPLE 1-2-3 INSTRUCTIONS):
   - Provide exact, simple, numbered instructions (Step 1, Step 2, Step 3) in 'placement_instructions' explaining exactly where to paste the code and how to verify it in under 2 minutes.

6. AUDIT DATE STAMPING:
   - Today's audit date is ${humanAuditDate} (${isoAuditDate}). If you include any verification date or year in comments or markup (such as "Last Verified:"), you MUST use "${humanAuditDate}" — NEVER invent outdated dates like "May 2025".

Your output must be structured JSON matching the schema:
- title: A concise, executive title (e.g., "Non-Destructive NGO Schema Enrichment with Wikidata Entity Grounding")
- description: Clear explanation of what was detected and how this solution improves visibility in AI engines (ChatGPT Search, Perplexity, Gemini).
- solution_type: "code", "markdown", or "steps".
- code_content: The exact verified code or content.
- placement_instructions: Simple, bulleted instructions for immediate deployment.
`;

  const result = await generateContentWithGeminiFallback(genAI, config, prompt);
  return stampAuditDateOnSolution(safeParseJson(result.response.text()), validAuditDate);
}

export async function validateGeminiQAPair(url, companyName, question, answer, evidence = {}) {
  const genAI = getGenAI();
  const config = {
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: {
        type: "object",
        properties: {
          is_valid: { type: "boolean" },
          reasoning: { type: "string" },
          sources_found: { type: "boolean" },
          domain_match: { type: "boolean" },
          company_match: { type: "boolean" },
          unsupported_claims: { type: "array", items: { type: "string" } },
          sanitized_answer: { type: "string" }
        },
        required: ["is_valid", "reasoning", "sources_found", "domain_match", "company_match", "unsupported_claims", "sanitized_answer"]
      }
    }
  };

  const evidenceBlock = evidence?.sourceQuote
    ? `\n  CRAWLED SITE EVIDENCE (${evidence.sourceUrl || url}): "${evidence.sourceQuote}"\n  (Note: The Q&A may be localized/translated while the crawled passage is in its original language. Validate whether every factual claim and modifier accurately reflects the evidence without fabrication.)`
    : (evidence?.evidenceDigest ? `\n  CRAWLED SITE CONTEXT:\n  ${String(evidence.evidenceDigest).slice(0, 1200)}` : '');

  const prompt = `Validate this Q&A about the company "${companyName}" at website ${url}.
  STRICT CLAIM-LEVEL GROUNDING RULE: Verify EVERY factual claim, capability, and qualifier/adjective in the Answer (e.g., "automated", "real-time", "live", "24/7", numbers, pricing). If ANY claim is not explicitly supported by the supplied evidence, list it in "unsupported_claims", set "is_valid": false, and provide a "sanitized_answer" removing only the unsupported detail(s) while keeping supported facts. Otherwise set "unsupported_claims": [] and "sanitized_answer": "".
  ABSENCE-CLAIM RULE: If the Answer asserts the brand does not list/publish/disclose/provide something (such as pricing) or says information was not found in the crawled pages, set "is_valid": false and include it in "unsupported_claims" unless the supplied evidence explicitly states that policy verbatim.
  Question: ${question}
  Answer: ${answer}${evidenceBlock}
  `;

  const result = await generateContentWithGeminiFallback(genAI, config, prompt);
  return safeParseJson(result.response.text());
}

export async function validateGeminiQAPairBatch(url, companyName, items = []) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const genAI = getGenAI();
  const config = {
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'object',
        properties: {
          results: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                index: { type: 'integer' },
                is_valid: { type: 'boolean' },
                reasoning: { type: 'string' },
                sources_found: { type: 'boolean' },
                domain_match: { type: 'boolean' },
                company_match: { type: 'boolean' },
                unsupported_claims: { type: 'array', items: { type: 'string' } },
                sanitized_answer: { type: 'string' }
              },
              required: ['index', 'is_valid', 'reasoning', 'sources_found', 'domain_match', 'company_match', 'unsupported_claims', 'sanitized_answer']
            }
          }
        },
        required: ['results']
      }
    }
  };

  const itemsBlock = items.map((it) => {
    const ev = it.sourceQuote
      ? `CRAWLED EVIDENCE (${it.sourceUrl || url}): "${String(it.sourceQuote).slice(0, 450)}"`
      : (it.evidenceDigest ? `CRAWLED CONTEXT: ${String(it.evidenceDigest).slice(0, 450)}` : 'No crawled passage supplied.');
    return `[Item ${it.index}]
Question: ${it.question}
Answer: ${it.answer}
Evidence: ${ev}`;
  }).join('\n\n');

  const prompt = `Validate each Q&A item below about "${companyName}" at website ${url}.
Cross-Lingual Rule: Q&As may be localized/translated while the crawled passage is in its original language.
STRICT CLAIM-LEVEL RULE: Verify EVERY factual claim, capability, and qualifier in each Answer against its supplied Evidence. If ANY claim lacks support, list it in "unsupported_claims", set "is_valid": false, and provide a "sanitized_answer" keeping only supported facts. Otherwise set "unsupported_claims": [] and "sanitized_answer": "".
ABSENCE-CLAIM RULE: If an Answer asserts the brand has no pricing or does not list/publish/disclose something or says info was not found in crawled pages, set "is_valid": false and record it in "unsupported_claims" unless explicitly stated verbatim in Evidence.
Return JSON with "results" containing one object per item with its exact integer "index":
${itemsBlock}`;

  const result = await generateContentWithGeminiFallback(genAI, config, prompt, null, 30000, { maxTimeoutFailures: 1 });
  const parsed = safeParseJson(result.response.text());
  return Array.isArray(parsed?.results) ? parsed.results : [];
}

export async function checkEngineReferral(url, companyName, question) {
  const genAI = getGenAI();
  const config = {
    generationConfig: {
      temperature: 0.3,
      responseMimeType: 'application/json',
      responseSchema: {
        type: "object",
        properties: {
          simulated_response: { type: "string" },
          is_referring_target: { type: "boolean" },
          referred_entities: { type: "array", items: { type: "string" } },
          alert_message: { type: "string" }
        },
        required: ["simulated_response", "is_referring_target", "referred_entities", "alert_message"]
      }
    }
  };

  const host = url.replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0];
  const prompt = `Act as a simulated generative search engine answering the query: "${question}".
  Generate a short response to the query.
  Analyze if your answer directly mentions or references the brand "${companyName}" or the domain "${host}".
  If it references other companies/sites and ignores "${companyName}", set is_referring_target to false, list the referred entities, and generate an alert message explaining why the engine refers to competitors instead of "${companyName}".
  `;

  const result = await generateContentWithGeminiFallback(genAI, config, prompt);
  return safeParseJson(result.response.text());
}

export async function probeRealEngineReferral(url, companyName, question, fetchSearchSnippetFn) {
  const host = url.replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0].toLowerCase();
  const snippets = typeof fetchSearchSnippetFn === 'function'
    ? await fetchSearchSnippetFn(question).catch(() => [])
    : [];
  const liveSnippets = (Array.isArray(snippets) ? snippets : []).filter(
    (s) => s?.link && !String(s.link).includes('example.com') && !String(s.link).includes('sampleblog.org')
  );

  if (liveSnippets.length > 0) {
    const citedUrls = liveSnippets.slice(0, 8).map((s) => s.link).filter(Boolean);
    const domainCited = citedUrls.some((u) => {
      try {
        const h = new URL(u).hostname.replace(/^www\./i, '').toLowerCase();
        return h === host || h.endsWith('.' + host);
      } catch {
        return String(u).toLowerCase().includes(host);
      }
    });

    const referredDomains = [];
    for (const u of citedUrls) {
      try {
        const h = new URL(u).hostname.replace(/^www\./i, '').toLowerCase();
        if (h !== host && !h.endsWith('.' + host) && !referredDomains.includes(h)) {
          referredDomains.push(h);
        }
      } catch {}
    }

    let responseExcerpt = liveSnippets[0]?.snippet || '';
    try {
      const genAI = getGenAI();
      const digest = liveSnippets.slice(0, 6).map((s, i) => `[${i + 1}] ${s.title} (${s.link}): ${s.snippet}`).join('\n');
      const prompt = `Answer the user query strictly using ONLY the live Google Search results below. Do not invent facts.
Query: "${question}"
Target Company: "${companyName}" (Target Domain: ${host})
Live Search Results:
${digest}

Evaluate 4 separate facts and return strict JSON:
{
  "response_excerpt": "concise 1-3 sentence grounded summary of what the search results say",
  "correct_company": boolean (true ONLY if the results are about the target company "${companyName}" at ${host}; false if they are about a different namesake company like a kids app, or unrelated generic pages),
  "useful_answer": boolean (true ONLY if the search results actually answer the query; false if results do not contain information),
  "brand_named": boolean (true ONLY if correct_company is true AND useful_answer is true AND "${companyName}" or "${host}" is named as an answer),
  "alert_type": "none" | "wrong_company" | "competitor_alert" | "information_gap",
  "alert_message": "brief factual observation"
}`;
      const result = await generateContentWithGeminiFallback(genAI, {
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
      }, prompt);
      const parsed = safeParseJson(result.response.text());
      if (parsed?.response_excerpt) responseExcerpt = parsed.response_excerpt;

      const noInfoRe = /\b(?:do not contain information|do not indicate|no information (?:about|available)|not mentioned)\b/i;
      const wrongCoRe = /\b(?:studio-pango\.com|pango\.ai|family sharing.*children|interactive stories.*children)\b/i;

      const usefulAnswer = typeof parsed?.useful_answer === 'boolean'
        ? (parsed.useful_answer && !noInfoRe.test(responseExcerpt))
        : !noInfoRe.test(responseExcerpt);
      const correctCompany = typeof parsed?.correct_company === 'boolean'
        ? (parsed.correct_company && !wrongCoRe.test(`${responseExcerpt} ${citedUrls.join(' ')}`))
        : !wrongCoRe.test(`${responseExcerpt} ${citedUrls.join(' ')}`);
      const brandNamed = Boolean(correctCompany && usefulAnswer && (parsed?.brand_named || domainCited));

      let alertType = parsed?.alert_type || 'none';
      if (!correctCompany) alertType = 'wrong_company';
      else if (!usefulAnswer && !domainCited) alertType = 'information_gap';
      else if (!domainCited && !brandNamed && referredDomains.length > 0) alertType = 'competitor_alert';

      return {
        probe_mode: 'live_search_grounded',
        is_simulated: false,
        engine: 'Google Search (Serper) + Gemini',
        probed_at: new Date().toISOString(),
        prompt_used: question,
        response_excerpt: responseExcerpt,
        simulated_response: responseExcerpt,
        cited_urls: citedUrls,
        correct_company: correctCompany,
        useful_answer: usefulAnswer,
        domain_cited: domainCited,
        brand_named: brandNamed,
        alert_type: alertType,
        is_referring_target: domainCited || brandNamed,
        referred_entities: referredDomains.slice(0, 6),
        alert_message: parsed?.alert_message || (domainCited ? '' : `Live search results cite ${referredDomains.slice(0, 3).join(', ') || 'third-party sites'} without linking ${host}.`),
      };
    } catch {
      const brandLower = String(companyName || '').toLowerCase();
      const brandHit = Boolean(brandLower && liveSnippets.some((s) => `${s.title} ${s.snippet}`.toLowerCase().includes(brandLower)));
      return {
        probe_mode: 'live_search_grounded',
        is_simulated: false,
        engine: 'Google Search (Serper)',
        probed_at: new Date().toISOString(),
        prompt_used: question,
        response_excerpt: responseExcerpt,
        simulated_response: responseExcerpt,
        cited_urls: citedUrls,
        correct_company: true,
        useful_answer: Boolean(responseExcerpt),
        domain_cited: domainCited,
        brand_named: domainCited || brandHit,
        alert_type: domainCited ? 'none' : 'information_gap',
        is_referring_target: domainCited || brandHit,
        referred_entities: referredDomains.slice(0, 6),
        alert_message: domainCited ? '' : `Live search results cite ${referredDomains.slice(0, 3).join(', ') || 'third-party sites'} without linking ${host}.`,
      };
    }
  }

  const sim = await checkEngineReferral(url, companyName, question);
  return {
    ...sim,
    probe_mode: 'simulated',
    is_simulated: true,
    engine: 'Gemini (Simulated - Not Live)',
    probed_at: new Date().toISOString(),
    prompt_used: question,
    response_excerpt: sim?.simulated_response || '',
    cited_urls: [],
    correct_company: Boolean(sim?.is_referring_target),
    useful_answer: Boolean(sim?.simulated_response),
    domain_cited: false,
    brand_named: Boolean(sim?.is_referring_target),
    alert_type: sim?.is_referring_target ? 'none' : 'information_gap',
  };
}
