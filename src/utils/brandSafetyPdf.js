import { ensurePdfFonts, PdfReportBuilder } from './pdfEngine.js';

function cleanDomain(url) {
  return String(url || '')
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0]
    .trim();
}

/**
 * @param {{ url?: string, companyName?: string, results?: any[], meta?: any, user?: any, brandColor?: string, analysisDate?: any, download?: boolean }} opts
 */
export const generateBrandSafetyPdf = async ({
  url,
  companyName,
  results = [],
  meta = {},
  user = null,
  brandColor = '#7c3aed',
  analysisDate = null,
  download = true,
}) => {
  const fonts = await ensurePdfFonts();

  const domain = cleanDomain(url) || 'target-domain.com';
  const company = companyName || domain;
  const timestamp = analysisDate
    ? new Date(analysisDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
    : new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  const analyst = user?.email || user?.name || 'Enomai Brand Safety Engine';

  const probeList = Array.isArray(results) ? results : [];
  const totalAudits = probeList.length;
  const hallucinatedCount = probeList.filter((r) => r.hallucinated === true).length;
  const verifiedCount = probeList.filter((r) => r.hallucinated === false && r.status !== 'unverified').length;
  const unverifiedCount = Math.max(0, totalAudits - hallucinatedCount - verifiedCount);
  const evaluatedCount = hallucinatedCount + verifiedCount;
  const safetyScore = evaluatedCount > 0 ? Math.round((verifiedCount / evaluatedCount) * 100) : null;

  const isLowRisk = safetyScore !== null && safetyScore >= 85;
  const isModRisk = safetyScore !== null && safetyScore >= 60 && safetyScore < 85;
  const riskLabel = safetyScore === null
    ? 'UNVERIFIED'
    : (isLowRisk ? 'LOW RISK / VERIFIED' : (isModRisk ? 'MODERATE RISK' : 'HIGH HALLUCINATION RISK'));

  const builder = new PdfReportBuilder(fonts, {
    brandColor,
    headerTitle: 'Enomai GEO  |  Brand Safety & AI Hallucination Report',
    headerSubtitle: `${domain}  |  ${timestamp}`,
    footerLeft: `enomai.com  |  Brand Safety Defense for ${domain}`,
  });

  builder.drawBanner({
    eyebrow: 'Brand Safety & AI Hallucination Defense Audit',
    title: `${company} — Fact Integrity & Risk Matrix`,
    domain: `Audited Target: https://${domain}/`,
    rightKicker: `Audit Date: ${timestamp}`,
    metaLines: [
      `Analyst: ${analyst}  |  Probes Evaluated: ${evaluatedCount} of ${totalAudits}`,
      `Ground Truth Source: ${meta.source || 'Audited domain facts & structured schema context'}`,
    ],
    badges: [
      {
        label: riskLabel,
        bg: isLowRisk ? [22, 101, 52] : (isModRisk ? [180, 83, 9] : [185, 28, 28]),
        color: [255, 255, 255],
      },
      {
        label: safetyScore !== null ? `Brand Safety Score: ${safetyScore}%` : 'Brand Safety Score: N/A',
        bg: [30, 41, 59],
        color: [226, 232, 240],
      },
    ],
  });

  builder.drawKpiGrid([
    {
      label: 'Brand Safety Score',
      value: safetyScore !== null ? `${safetyScore}%` : 'N/A',
      sub: riskLabel,
      color: isLowRisk ? [22, 163, 74] : (isModRisk ? [217, 119, 6] : [185, 28, 28]),
    },
    {
      label: 'Probes Verified',
      value: `${verifiedCount}/${evaluatedCount || totalAudits}`,
      sub: unverifiedCount > 0 ? `${unverifiedCount} unverified/skipped` : 'Confirmed facts',
      color: [22, 163, 74],
    },
    {
      label: 'Hallucinations',
      value: `${hallucinatedCount}`,
      sub: hallucinatedCount > 0 ? 'Data voids detected' : 'Zero conflicts found',
      color: hallucinatedCount > 0 ? [185, 28, 28] : [22, 163, 74],
    },
    {
      label: 'Detected Site Facts',
      value: `${meta.factsCount ?? totalAudits}`,
      sub: 'Baseline claims checked',
      color: builder.brandRgb,
    },
  ]);

  if (unverifiedCount > 0) {
    builder.drawAlertBox({
      tone: 'warning',
      badge: 'PARTIAL TELEMETRY',
      title: `${unverifiedCount} probe(s) could not be evaluated against a live engine response`,
      body: 'Only probes with concrete true/false verification outcomes are included in Brand Safety Score calculation.',
    });
  }

  builder.drawSectionHeader(
    '1. Multi-Engine Probing & Vulnerability Matrix',
    'Direct comparison between verified ground truth and AI model responses'
  );

  if (probeList.length === 0) {
    builder.drawAlertBox({
      tone: 'info',
      title: 'No Brand Safety Probes Executed Yet',
      body: 'Run a Brand Safety scan against an accessible domain to populate multi-model hallucination checks.',
    });
  } else {
    probeList.forEach((res, idx) => {
      const isHallucinated = res.hallucinated === true;
      const isUnverified = res.status === 'unverified' || res.hallucinated === null || res.hallucinated === undefined;
      const tone = isHallucinated ? 'danger' : (isUnverified ? 'warning' : 'success');
      const statusText = isHallucinated
        ? `PROBE #${idx + 1}  |  HALLUCINATION`
        : (isUnverified ? `PROBE #${idx + 1}  |  UNVERIFIED` : `PROBE #${idx + 1}  |  FACT VERIFIED`);

      const blocks = [
        {
          text: `Prompt: ${res.question || ''}`,
          style: 'bold',
          size: 10,
          lineHeight: 13.5,
          color: [15, 23, 42],
          gapBottom: 4,
        },
        {
          text: `Ground Truth: "${res.truth || 'Not extracted'}"`,
          size: 8.8,
          lineHeight: 12.5,
          color: [22, 101, 52],
          gapBottom: 4,
        },
        {
          text: `Engine Output${res.simulated ? ' (Simulated)' : ''}: "${res.engine_answer || 'Unavailable'}"`,
          size: 8.8,
          lineHeight: 12.5,
          color: [51, 65, 85],
          gapBottom: isHallucinated ? 4 : 2,
        },
      ];

      if (isHallucinated && res.reason) {
        blocks.push({
          text: `Risk Finding: ${res.reason}`,
          style: 'bold',
          size: 8.6,
          lineHeight: 12,
          color: [185, 28, 28],
          gapBottom: 2,
        });
      }

      builder.drawCard({
        headerLeft: `Engine: ${res.engineName || res.model || 'AI Engine'}`,
        badgeText: statusText,
        badgeTone: tone,
        blocks,
      });
    });
  }

  builder.drawSectionHeader(
    '2. Recommended Schema.org Defense Snippet',
    'Unclipped JSON-LD defense block aligned to audited ground truth'
  );

  const primaryItem = probeList.find((r) => r.hallucinated && r.truth) || probeList.find((r) => r.truth) || null;
  if (!primaryItem) {
    builder.drawAlertBox({
      tone: 'warning',
      badge: 'VERIFICATION REQUIRED',
      title: 'Verified ground truth required before generating FAQPage defense JSON-LD',
      body: 'No verified domain facts were present in this scan result. Crawl an accessible domain page before deploying structured Schema.org defenses.',
    });
  } else {
    const sampleSchema = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: primaryItem.question || `What are the official facts about ${company}?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: primaryItem.truth,
          },
        },
      ],
    };

    builder.drawCodeBlock({
      title: `Deploy inside <head> on https://${domain}/`,
      language: 'application/ld+json',
      code: `<script type="application/ld+json">\n${JSON.stringify(sampleSchema, null, 2)}\n</script>`,
      fontSize: 7.8,
    });
  }

  const safeSlug = domain.replace(/[^a-z0-9]/gi, '_');
  return builder.save(`Enomai_Brand_Safety_${safeSlug}.pdf`, { download });
};
