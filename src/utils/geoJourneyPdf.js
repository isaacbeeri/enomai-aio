import { ensurePdfFonts, PdfReportBuilder } from './pdfEngine.js';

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
  return /\[[^\]]*(?:insert|your|placeholder|todo|example|replace|company|domain)[^\]]*\]/i.test(String(text || ''));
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
}) => {
  if (!result) return null;

  if (typeof onProgress === 'function') onProgress(1, 3);
  const fonts = await ensurePdfFonts();

  const domain = cleanDomain(url) || cleanDomain(result?.url) || 'target-domain.com';
  const companyName = result.company_name || domain;
  const brandColor = activeBrand?.primary_color || '#7c3aed';
  const timestamp = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const analyst = user?.email || user?.name || 'Enomai Automated Intelligence';

  const liveSignals = result.meta?.live_signals || {};
  const grounding = liveSignals.entity_grounding || {};

  const isCrawlBlocked = Boolean(
    result.crawl_blocked ||
    (result.meta?.is_bot_protected && result.meta?.verified_dom_extracted === false) ||
    result.geo_overall_score === null ||
    result.geo_overall_score === undefined
  );

  const builder = new PdfReportBuilder(fonts, {
    brandColor,
    headerTitle: 'Enomai GEO  |  Executive AI Citability Audit',
    headerSubtitle: `${domain}  |  ${timestamp}`,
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
      metaLines: [
        `Analyst: ${analyst}  |  Token Billing Status: 0 Tokens Deducted (Auto-Refunded)`,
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
      body: `Enomai refused to fabricate an artificial GEO or Lighthouse score because live HTML extraction from https://${domain}/ did not succeed (${blockReason}). No synthetic H1 counts, fake canonical assertions, or generic SaaS templates are generated when origin access is denied.`,
    });

    builder.drawKpiGrid([
      { label: 'GEO Overall Score', value: 'N/A', sub: 'Origin DOM blocked', color: [185, 28, 28] },
      { label: 'Google Tech Rating', value: 'N/A', sub: 'Requires live HTML', color: [185, 28, 28] },
      { label: 'DOM Extraction', value: 'Blocked', sub: blockReason, valueSize: 12, color: [180, 83, 9] },
      { label: 'Token Charge', value: '0', sub: 'Credited back automatically', color: [22, 163, 74] },
    ]);

    builder.drawSectionHeader(
      '1. Recommended Firewall & AI Bot Allowlist Actions',
      'Steps required before AI search crawlers and Enomai can inspect live DOM signals'
    );
    builder.drawParagraph(
      `- Allowlist verified AI search crawlers in Cloudflare / WAF / Akamai rules (OAI-SearchBot, ChatGPT-User, Google-Extended, PerplexityBot, ClaudeBot) alongside Enomai inspection requests.\n` +
      `- Verify that https://${domain}/robots.txt explicitly permits crawl paths rather than broad Disallow: / rules.\n` +
      `- Publish a static https://${domain}/llms.txt summary endpoint exempted from interactive JS challenges.\n` +
      `- Re-run the Enomai GEO Audit after whitelisting to obtain verified multi-model citability scores.`,
      { fontSize: 9.3, lineHeight: 14, gapAfter: 10 }
    );

    const extPresence = result.external_presence || grounding;
    if (extPresence?.wikidata_url || extPresence?.same_as_links?.length > 0) {
      builder.drawSectionHeader(
        '2. External Registry Signals Only (Origin Blocked)',
        'Publicly observable third-party graph records retrieved outside the blocked origin'
      );
      builder.drawParagraph(
        `Wikidata Hub: ${extPresence.wikidata_url || 'Not matched'}\n` +
        `Discovered External References: ${(extPresence.same_as_links || []).slice(0, 6).join(', ') || 'None'}`,
        { fontSize: 9, lineHeight: 13.5, gapAfter: 8 }
      );
    }

    if (typeof onProgress === 'function') onProgress(3, 3);
    const safeDomain = domain.replace(/[^a-z0-9]/gi, '_');
    return builder.save(`Enomai_GEO_Blocked_Diagnostic_${safeDomain}.pdf`, { download });
  }

  // Authoritative score parity with UI (never recalculate a mismatched integer)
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
  const telemetry = result.engine_telemetry || result.meta?.engine_telemetry || {};
  const cv = result.cross_validation || {};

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

  const liveEngineCount = ENGINE_META.filter((e) => telemetry?.[e.key]?.status === 'live_api').length;

  builder.drawBanner({
    eyebrow: 'Executive Generative Engine Optimization Audit',
    title: `${companyName} — Multi-Engine Citability Report`,
    domain: `Audited Target: https://${domain}/`,
    rightKicker: `Audit Date: ${timestamp}`,
    metaLines: [
      `Analyst: ${analyst}  |  Telemetry: ${liveEngineCount > 0 ? `${liveEngineCount} Live AI APIs Executed` : 'Signal-Grounded Engine Evaluation'}`,
      `Authoritative Screen-Matched Scores: GEO ${geoScore !== null ? `${geoScore}/100` : 'N/A'}  |  Google Tech ${googleScore !== null ? `${googleScore}/100` : 'N/A'}`,
    ],
    badges: [
      { label: `GEO Overall: ${geoScore !== null ? `${geoScore}/100` : 'N/A'}`, bg: builder.brandDarkBgRgb, color: [255, 255, 255] },
      { label: `Google Tech: ${googleScore !== null ? `${googleScore}/100` : 'N/A'}`, bg: [30, 41, 59], color: [226, 232, 240] },
      {
        label: result.meta?.verified_dom_extracted ? 'DOM: 200 OK Verified' : 'DOM: Partial Signal Extraction',
        bg: result.meta?.verified_dom_extracted ? [22, 101, 52] : [180, 83, 9],
        color: [255, 255, 255],
      },
    ],
  });

  builder.drawKpiGrid([
    {
      label: 'GEO Overall Score',
      value: `${geoScore !== null ? `${geoScore}/100` : 'N/A'}`,
      sub: 'Matches live dashboard',
      color: builder.brandInkRgb,
    },
    {
      label: 'Google Tech Rating',
      value: `${googleScore !== null ? `${googleScore}/100` : 'N/A'}`,
      sub: '10 SEO & AIO signals',
      color: [15, 23, 42],
    },
    {
      label: 'Grounding Health',
      value: `${groundingScore}%`,
      sub: grounding.wikidata_url ? 'Wikidata entity matched' : 'Schema & registry checks',
      color: groundingScore >= 70 ? [22, 163, 74] : [217, 119, 6],
    },
    {
      label: 'AIO / Info Gain',
      value: `${aioScore !== null ? `${aioScore}%` : 'N/A'} / ${infoGainScore !== null ? `${infoGainScore}%` : 'N/A'}`,
      sub: 'Overviews & depth readiness',
      color: [37, 99, 235],
    },
  ]);

  if (typeof onProgress === 'function') onProgress(2, 3);

  builder.drawSectionHeader(
    '1. Multi-Model GEO Trait Matrix',
    'Five core generative visibility dimensions scored from 0 to 100'
  );
  builder.drawTable({
    columns: [
      { label: 'GEO Trait Dimension', width: 2.5 },
      { label: 'Score (/100)', width: 1.0, align: 'center' },
      { label: 'Assessment', width: 1.5, align: 'center' },
    ],
    rows: Object.keys(TRAIT_LABELS).map((k) => {
      const val = Number(traits[k] ?? 0);
      return [
        { text: TRAIT_LABELS[k], bold: true },
        { text: `${val}/100`, bold: true, color: builder.brandInkRgb },
        {
          text: val >= 75 ? 'Strong' : (val >= 55 ? 'Moderate' : 'Needs Optimization'),
          color: val >= 75 ? [22, 163, 74] : (val >= 55 ? [217, 119, 6] : [185, 28, 28]),
        },
      ];
    }),
  });

  const googleParams = Array.isArray(result.google_parameters) ? result.google_parameters : [];
  if (googleParams.length > 0) {
    builder.drawSectionHeader(
      '2. Modern Google Ranking & AIO Parameters',
      'Technical and semantic ranking drivers extracted during this audit'
    );
    builder.drawTable({
      columns: [
        { label: 'Parameter', width: 2.2 },
        { label: 'Score', width: 0.7, align: 'center' },
        { label: 'Primary Observation', width: 2.6 },
      ],
      rows: googleParams.slice(0, 12).map((p) => [
        { text: p.name || '', bold: true },
        { text: `${p.score ?? 'N/A'}/10`, bold: true },
        { text: p.explanation || p.reason || p.recommendation || '-' },
      ]),
    });
  }

  builder.drawSectionHeader(
    '3. Entity Knowledge Graph & Live Crawler Telemetry',
    'Observed DOM markers and knowledge-graph identity properties'
  );

  builder.drawKpiGrid([
    {
      label: 'Schema Ontology',
      value: grounding.organization_type || 'Website',
      valueSize: 11,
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
      label: 'Official Registry',
      value: grounding.tax_id ? `ID: ${grounding.tax_id}` : 'Not Found',
      valueSize: 11,
      sub: certsList.length > 0 ? certsList.join(', ') : 'No formal registry ID detected',
      color: [15, 23, 42],
    },
    {
      label: 'Topics & SameAs',
      value: `${grounding.knows_about?.length || 0} / ${grounding.same_as_links?.length || 0}`,
      sub: 'knowsAbout / sameAs',
      color: builder.brandInkRgb,
    },
  ]);

  const headings = liveSignals.headings || {};
  const h1Count = headings.h1_count ?? headings.h1;
  const h2Count = headings.h2_count ?? headings.h2;
  const headingSummary = Array.isArray(headings.h1_texts) && headings.h1_texts.length > 0
    ? `H1 (${h1Count ?? headings.h1_texts.length}): ${headings.h1_texts.slice(0, 2).join(' | ')}  |  H2: ${h2Count ?? 0}`
    : `H1 Count: ${h1Count ?? 'N/A'}  |  H2 Count: ${h2Count ?? 'N/A'}`;
  const detectedSchemas = liveSignals.schema_types || liveSignals.schemas || result.meta?.schema_types || [];
  const hasCanonical = liveSignals.has_canonical ?? liveSignals.aio_signals?.has_canonical;
  const hasViewport = liveSignals.has_viewport ?? liveSignals.aio_signals?.has_viewport;

  builder.drawParagraph(
    `Discovered Title: ${liveSignals.title || result.meta?.title || domain}\n` +
    `Meta Description: ${liveSignals.description || result.meta?.description || 'None discovered in DOM'}\n` +
    `Heading Structure: ${headingSummary}\n` +
    `Detected Schemas: ${(Array.isArray(detectedSchemas) ? detectedSchemas : []).join(', ') || 'None'}\n` +
    `Canonical & Viewport: canonical=${hasCanonical === true ? 'Yes' : (hasCanonical === false ? 'No' : 'Unknown')}, viewport=${hasViewport === true ? 'Yes' : (hasViewport === false ? 'No' : 'Unknown')}`,
    { fontSize: 9, lineHeight: 13.5, gapAfter: 10 }
  );

  builder.drawSectionHeader(
    '4. Multi-Engine Cross-Validation & Provenance',
    'Transparent engine breakdown showing exact live API execution vs heuristic benchmark'
  );

  builder.drawTable({
    columns: [
      { label: 'AI Engine / Benchmark', width: 1.5 },
      { label: 'Provenance Status', width: 1.5 },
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
          : (status === 'unavailable' ? 'Unavailable' : 'Recorded Audit'));
      const statusColor = status === 'live_api'
        ? [22, 163, 74]
        : (status === 'unavailable' ? [185, 28, 28] : [217, 119, 6]);

      return [
        { text: eng.label, bold: true },
        { text: statusLabel, bold: true, color: statusColor },
        { text: tel.model || (eng.key === 'copilot' ? 'DOM Benchmark' : '-') },
        { text: avg, bold: true },
        { text: tel.latency_ms ? `${tel.latency_ms}ms` : '-' },
      ];
    }),
  });

  builder.drawSectionHeader(
    '5. Strategic Optimization Plan & Action Roadmap',
    'Prescriptive prioritized remedies matched to live audit telemetry'
  );

  const overallRecs = result.overall_recommendations ||
    `Audit for ${companyName} measured a GEO Overall Score of ${geoScore !== null ? `${geoScore}/100` : 'N/A'} and Google Technical Rating of ${googleScore !== null ? `${googleScore}/100` : 'N/A'}. Focus on missing schema markup, concise 45-word answer capsules under H1/H2 headers, and verifiable entity citations.`;
  builder.drawParagraph(overallRecs, { fontSize: 9.4, lineHeight: 14, gapAfter: 10 });

  const resolvedActions = Array.isArray(passedActionItems) && passedActionItems.length > 0
    ? passedActionItems
    : (Array.isArray(result.action_items) ? result.action_items : []);

  const detailedRemedies = [];
  if (selectedParamRemedy) {
    const param = selectedParamRemedy;
    const sol = expandedFullDetails[param.name] || solutions[param.name] || null;
    detailedRemedies.push({
      title: param.remedy_title || sol?.title || `Remediate: ${param.name}`,
      parameterName: param.name,
      score: param.score ?? null,
      explanation: sol?.description || param.explanation || param.reason || '',
      steps: sol?.implementation_steps || param.implementation_steps || [],
      code_content: sol?.code_content || param.example_snippet || '',
      isTemplateDraft: Boolean(sol?.is_template_draft || hasTemplatePlaceholders(sol?.code_content || param.example_snippet)),
    });
  } else {
    resolvedActions.forEach((item, idx) => {
      if (typeof item === 'string') {
        detailedRemedies.push({
          title: item,
          parameterName: 'GEO Core Priority',
          score: null,
          explanation: `Action priority #${idx + 1} for ${companyName}.`,
          steps: [],
          code_content: '',
          isTemplateDraft: false,
        });
      } else if (item && typeof item === 'object') {
        const keyName = item.parameterName || item.name || item.title;
        const sol = expandedFullDetails[keyName] || solutions[keyName] || null;
        const code = sol?.code_content || item.example_snippet || '';
        detailedRemedies.push({
          title: item.title || item.action || keyName || `Priority Action #${idx + 1}`,
          parameterName: item.parameterName || item.category || 'GEO Parameter',
          score: item.score ?? null,
          explanation: sol?.description || item.explanation || item.recommendation || '',
          steps: sol?.implementation_steps || item.implementation_steps || [],
          code_content: code,
          isTemplateDraft: Boolean(sol?.is_template_draft || hasTemplatePlaceholders(code)),
        });
      }
    });
  }

  if (detailedRemedies.length === 0) {
    builder.drawAlertBox({
      tone: 'info',
      title: 'No custom code remedies attached to this export',
      body: 'Click "Generate Solution" on any parameter in the GEO Journey workspace to embed full verified implementation code into your report.',
    });
  } else {
    detailedRemedies.forEach((rem, idx) => {
      const blocks = [];
      if (rem.explanation) {
        blocks.push({ text: rem.explanation, size: 9, lineHeight: 13, gapBottom: 6 });
      }
      if (Array.isArray(rem.steps) && rem.steps.length > 0) {
        blocks.push({
          text: rem.steps.map((s, si) => `${si + 1}. ${s}`).join('\n'),
          size: 8.8,
          lineHeight: 12.5,
          color: [30, 41, 59],
          gapBottom: 6,
        });
      }
      if (rem.code_content) {
        blocks.push({
          type: 'code',
          text: rem.code_content,
          fontSize: 7.4,
        });
      }

      builder.drawCard({
        headerLeft: `Remedy #${idx + 1}: ${rem.parameterName}${rem.score !== null ? ` (${rem.score}/10)` : ''}`,
        badgeText: rem.isTemplateDraft ? 'DRAFT TEMPLATE - VERIFY FIELDS' : (rem.code_content ? 'IMPLEMENTATION CODE' : 'ACTION ITEM'),
        badgeTone: rem.isTemplateDraft ? 'warning' : 'brand',
        blocks,
      });
    });
  }

  if (typeof onProgress === 'function') onProgress(3, 3);
  const safeSlug = domain.replace(/[^a-z0-9]/gi, '_');
  return builder.save(`Enomai_GEO_Audit_Report_${safeSlug}.pdf`, { download });
};
