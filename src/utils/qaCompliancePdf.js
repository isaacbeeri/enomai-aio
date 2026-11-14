import { ensurePdfFonts, PdfReportBuilder } from './pdfEngine.js';

function safeJsonParse(raw, fallback = {}) {
  if (!raw) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function cleanDomain(url) {
  return String(url || '')
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0]
    .trim();
}

export const generateQaCompliancePdf = async ({
  url,
  companyName,
  qas = [],
  user = null,
  brandColor = '#7c3aed',
  languages = [],
  download = true,
}) => {
  const fonts = await ensurePdfFonts();

  const domain = cleanDomain(url) || 'target-domain.com';
  const company = companyName || domain;
  const timestamp = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const analyst = user?.email || user?.name || 'Enomai Automated Intelligence';
  const targetLang = Array.isArray(languages) && languages.length > 0 ? languages.join(', ') : 'Auto / Primary';

  const parsedQas = (Array.isArray(qas) ? qas : []).map((qa) => {
    const check = safeJsonParse(qa.engine_check_result, {});
    const isEvaluated = check && typeof check.is_referring_target === 'boolean';
    const isReferring = check?.is_referring_target === true;
    const isNotReferring = check?.is_referring_target === false;

    const groundingStatus = qa.grounding_status || (qa.source_quote ? 'site_grounded' : 'draft');
    const isSourceGrounded =
      (qa.validated === 1 || qa.validated === true) &&
      groundingStatus !== 'fallback_template' &&
      groundingStatus !== 'unverified_draft';

    return {
      ...qa,
      parsedCheck: check,
      isEvaluated,
      isReferring,
      isNotReferring,
      groundingStatus,
      isSourceGrounded,
    };
  });

  const totalQas = parsedQas.length;
  const evaluatedQas = parsedQas.filter((q) => q.isEvaluated);
  const directCitations = parsedQas.filter((q) => q.isReferring).length;
  const competitorAlerts = parsedQas.filter((q) => q.isNotReferring).length;
  const unverifiedChecks = totalQas - evaluatedQas.length;
  const groundedCount = parsedQas.filter((q) => q.isSourceGrounded).length;

  const citationRateText = evaluatedQas.length > 0
    ? `${Math.round((directCitations / evaluatedQas.length) * 100)}%`
    : 'Not Tested';

  const builder = new PdfReportBuilder(fonts, {
    brandColor,
    headerTitle: 'Enomai GEO  |  Q&A Compliance & Retrieval Audit',
    headerSubtitle: `${domain}  |  ${timestamp}`,
    footerLeft: `enomai.com  |  Q&A Compliance Audit for ${domain}`,
  });

  builder.drawBanner({
    eyebrow: 'Executive Q&A Compliance & Retrieval Audit',
    title: `${company} — Generative Answer Readiness`,
    domain: `Target Domain: https://${domain}/`,
    rightKicker: `Audit Date: ${timestamp}`,
    metaLines: [
      `Analyst: ${analyst}  |  Target Language(s): ${targetLang}`,
      `Methodology: Provenance-gated Q&A extraction + Generative engine referral verification`,
    ],
    badges: [
      {
        label: `Source-Grounded: ${groundedCount}/${totalQas}`,
        bg: groundedCount > 0 ? [22, 101, 52] : [146, 64, 14],
        color: [255, 255, 255],
      },
      {
        label: evaluatedQas.length > 0
          ? `Engine Citations: ${directCitations}/${evaluatedQas.length} Verified`
          : 'Engine Referral Probe: Pending / Unverified',
        bg: [30, 41, 59],
        color: [226, 232, 240],
      },
    ],
  });

  builder.drawKpiGrid([
    {
      label: 'Total Q&A Items',
      value: `${totalQas}`,
      sub: `${groundedCount} source-grounded`,
      color: [15, 23, 42],
    },
    {
      label: 'Direct Citations',
      value: evaluatedQas.length > 0 ? `${directCitations}/${evaluatedQas.length}` : '0 Checked',
      sub: evaluatedQas.length > 0 ? `${citationRateText} evaluated rate` : `${unverifiedChecks} unverified`,
      color: directCitations > 0 ? [22, 163, 74] : [100, 116, 139],
    },
    {
      label: 'Competitor Alerts',
      value: `${competitorAlerts}`,
      sub: competitorAlerts > 0 ? 'Missing target attribution' : (evaluatedQas.length > 0 ? 'No gaps found' : 'Run check to verify'),
      color: competitorAlerts > 0 ? [217, 119, 6] : [15, 23, 42],
    },
    {
      label: 'Target Language',
      value: targetLang,
      valueSize: targetLang.length > 12 ? 12 : 14,
      sub: unverifiedChecks > 0 ? `${unverifiedChecks} awaiting engine check` : 'All probes executed',
      color: builder.brandInkRgb,
    },
  ]);

  if (unverifiedChecks > 0) {
    builder.drawAlertBox({
      tone: 'warning',
      badge: 'PROVENANCE NOTICE',
      title: `${unverifiedChecks} of ${totalQas} Q&A items have not completed live engine referral verification`,
      body: 'Items without an executed generative referral probe are labeled "Unverified / Pending" and are excluded from verified citation percentages.',
    });
  }

  builder.drawSectionHeader(
    '1. Executive Protocol & Verification Scope',
    'How each Q&A candidate is audited before FAQPage JSON-LD deployment'
  );
  builder.drawParagraph(
    `- Source Evidence Grounding: Drafts are anchored to verbatim crawled passages or verified search snippets with explicit provenance (${groundedCount} source-grounded, ${totalQas - groundedCount} draft/unverified).\n` +
    `- Attribution Verification: Simulated/live search probes evaluate whether ${domain} is explicitly named over third-party aggregators or competitors.\n` +
    `- Schema Eligibility Gate: Only verified source-grounded Q&A items are included in the deployable Schema.org FAQPage snippet in Section 3.`,
    { fontSize: 9.2, lineHeight: 13.5, gapAfter: 10 }
  );

  builder.drawSectionHeader(
    '2. Q&A Elements & Referral Evaluations',
    `Complete itemized audit for ${domain} (${totalQas} entries)`,
    `${totalQas} ITEMS`
  );

  if (parsedQas.length === 0) {
    builder.drawAlertBox({
      tone: 'info',
      title: 'No Q&A pairs available for this domain',
      body: 'Generate grounded Q&A pairs from a live crawl before exporting the compliance report.',
    });
  } else {
    parsedQas.forEach((qa, idx) => {
      const check = qa.parsedCheck;
      let badgeText = `ITEM #${idx + 1}  |  UNVERIFIED`;
      let badgeTone = 'neutral';
      if (qa.isReferring) {
        badgeText = `ITEM #${idx + 1}  |  CITES DOMAIN`;
        badgeTone = 'success';
      } else if (qa.isNotReferring) {
        badgeText = `ITEM #${idx + 1}  |  NOT CITED`;
        badgeTone = 'warning';
      }

      const groundingLabel = qa.isSourceGrounded
        ? 'Source Grounded'
        : (qa.groundingStatus === 'fallback_template' ? 'Draft Template - Verify Before Use' : 'Pending Verification');

      const referredEntities = Array.isArray(check?.referred_entities) && check.referred_entities.length > 0
        ? check.referred_entities.join(', ')
        : (qa.isReferring ? domain : (qa.isNotReferring ? 'Competitor / Aggregators' : 'Not Checked'));

      const blocks = [
        {
          text: `Q: ${qa.question || ''}`,
          style: 'bold',
          size: 10.2,
          lineHeight: 14,
          color: [15, 23, 42],
          gapBottom: 4,
        },
        {
          text: `Answer: ${qa.answer || ''}`,
          size: 9.2,
          lineHeight: 13,
          color: [51, 65, 85],
          gapBottom: 6,
        },
        {
          text: `Grounding: ${groundingLabel}  |  Provider: ${qa.ai_provider || check?.provider || 'Engine Probe'}  |  Referred Entities: ${referredEntities}`,
          size: 8.2,
          lineHeight: 11.5,
          color: [100, 116, 139],
          gapBottom: 4,
        },
      ];

      if (qa.source_quote || qa.source_url) {
        const evidenceParts = [];
        if (qa.source_url) evidenceParts.push(`Source URL: ${qa.source_url}`);
        if (qa.source_quote) evidenceParts.push(`Evidence Quote: "${qa.source_quote}"`);
        blocks.push({
          text: evidenceParts.join('\n'),
          size: 8.2,
          lineHeight: 11.5,
          color: [22, 101, 52],
          gapBottom: 4,
        });
      }

      if (check?.simulated_response) {
        blocks.push({
          text: `AI Probe Response (${check.engine || check.provider || 'AI Engine'}): "${check.simulated_response}"`,
          size: 8.4,
          lineHeight: 12,
          color: [71, 85, 105],
          gapBottom: 4,
        });
      }

      if (qa.isNotReferring && check?.alert_message) {
        blocks.push({
          text: `GEO Strategy: ${check.alert_message}`,
          style: 'bold',
          size: 8.5,
          lineHeight: 12,
          color: [180, 83, 9],
          gapBottom: 2,
        });
      }

      builder.drawCard({
        headerLeft: `Pillar: ${qa.category || 'General'}  |  ${qa.language || targetLang}`,
        badgeText,
        badgeTone,
        blocks,
      });
    });
  }

  builder.drawSectionHeader(
    '3. Deployable Schema.org FAQPage JSON-LD',
    'Verified production snippet formatted without truncation'
  );

  const exportableQas = parsedQas.filter((q) => q.isSourceGrounded);
  if (exportableQas.length === 0) {
    builder.drawAlertBox({
      tone: 'warning',
      badge: 'EXPORT GATED',
      title: 'No Verified Source-Grounded Q&A Items Eligible for FAQPage JSON-LD',
      body: 'To prevent publishing unverified claims into structured search schemas, review and confirm Q&A answers against live domain passages before exporting FAQPage JSON-LD.',
    });
  } else {
    if (exportableQas.length < totalQas) {
      builder.drawAlertBox({
        tone: 'info',
        badge: 'FILTERED EXPORT',
        title: `Exporting ${exportableQas.length} verified pairs (${totalQas - exportableQas.length} unverified drafts excluded)`,
        body: 'Unverified or fallback drafts are withheld from JSON-LD output until manually reviewed or domain-verified.',
      });
    }

    const faqSchema = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: exportableQas.map((qa) => ({
        '@type': 'Question',
        name: qa.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: qa.answer,
        },
      })),
    };

    builder.drawCodeBlock({
      title: `Embed in <head> on https://${domain}/faq (${exportableQas.length} verified entries)`,
      language: 'application/ld+json',
      code: `<script type="application/ld+json">\n${JSON.stringify(faqSchema, null, 2)}\n</script>`,
      fontSize: 7.8,
    });
  }

  const safeSlug = domain.replace(/[^a-z0-9]/gi, '_');
  return builder.save(`Enomai_QA_Compliance_${safeSlug}.pdf`, { download });
};
