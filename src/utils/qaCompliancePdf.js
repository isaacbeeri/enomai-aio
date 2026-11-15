import { ensurePdfFonts, PdfReportBuilder } from './pdfEngine.js';
import {
  classifyQaItem,
  buildAndValidateFaqJsonLd,
} from './qaAuditAnalyzer.js';

function cleanDomain(url) {
  return String(url || '')
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0]
    .trim();
}

async function blobToDataUrl(blob) {
  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }
  const buf = Buffer.from(await blob.arrayBuffer());
  return `data:${blob.type || 'image/png'};base64,${buf.toString('base64')}`;
}

async function getImageDimensions(dataUrl) {
  if (typeof Image === 'undefined') return { width: 120, height: 40 };
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 120, height: img.naturalHeight || 40 });
    img.onerror = () => resolve({ width: 120, height: 40 });
    img.src = dataUrl;
  });
}

async function fetchLogoAsset(urlCandidates = []) {
  for (const rawUrl of urlCandidates) {
    if (!rawUrl) continue;
    try {
      const res = await fetch(rawUrl);
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') || '';
      if (!ct.startsWith('image/') && !rawUrl.endsWith('.png') && !rawUrl.endsWith('.jpg') && !rawUrl.endsWith('.jpeg')) {
        continue;
      }
      const blob = await res.blob();
      const dataUrl = await blobToDataUrl(blob);
      const dims = await getImageDimensions(dataUrl);
      const format = ct.includes('jpeg') || ct.includes('jpg') ? 'JPEG' : 'PNG';
      return { dataUrl, format, width: dims.width, height: dims.height };
    } catch {
      // Try next candidate
    }
  }
  return null;
}

export const generateQaCompliancePdf = async ({
  url,
  companyName,
  brandLogoUrl = '',
  qas = [],
  user = null,
  brandColor = '#7c3aed',
  languages = [],
  download = true,
  logoLoader = null,
}) => {
  const fonts = await ensurePdfFonts();

  const domain = cleanDomain(url) || 'target-domain.com';
  const company = companyName || domain;
  const timestamp = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  // Enomai logo (left corner) & Brand logo (right corner)
  let leftLogo = null;
  let rightLogo = null;
  if (typeof logoLoader === 'function') {
    const loaded = await logoLoader({ domain, brandLogoUrl }).catch(() => ({}));
    leftLogo = loaded?.leftLogo || null;
    rightLogo = loaded?.rightLogo || null;
  } else if (typeof window !== 'undefined') {
    const brandCandidates = [];
    if (brandLogoUrl) {
      brandCandidates.push(brandLogoUrl);
      if (/^https?:\/\//i.test(brandLogoUrl)) {
        brandCandidates.push(`/api/proxy-image?url=${encodeURIComponent(brandLogoUrl)}`);
      }
    }
    brandCandidates.push(`/api/proxy-image?url=${encodeURIComponent(`https://www.google.com/s2/favicons?domain=${domain}&sz=128`)}`);

    [leftLogo, rightLogo] = await Promise.all([
      fetchLogoAsset(['/logo.png', '/images/logo.png']),
      fetchLogoAsset(brandCandidates),
    ]);
  }

  // Classify every Q&A item while preserving ALL items & fields
  const parsedQas = (Array.isArray(qas) ? qas : []).map((qa, idx) => {
    const analyzed = classifyQaItem(qa, idx);
    const groundingStatus = qa.grounding_status || (qa.source_quote ? 'site_grounded' : 'draft');
    const isSourceGrounded =
      (qa.validated === 1 || qa.validated === true) &&
      groundingStatus !== 'fallback_template' &&
      groundingStatus !== 'unverified_draft' &&
      groundingStatus !== 'extractive_draft';

    const obs = analyzed.engineObservation;
    return {
      ...analyzed,
      isEvaluated: obs.isEvaluated,
      isReferring: obs.isEvaluated && (obs.domainCited || obs.brandNamed),
      isNotReferring: obs.isEvaluated && !obs.domainCited && !obs.brandNamed,
      isSimulated: obs.isSimulated,
      groundingStatus,
      isSourceGrounded,
    };
  });

  const totalQas = parsedQas.length;
  const evaluatedQas = parsedQas.filter((q) => q.isEvaluated);
  const liveEvaluated = evaluatedQas.filter((q) => !q.isSimulated);
  const simEvaluated = evaluatedQas.filter((q) => q.isSimulated);
  const directCitations = parsedQas.filter((q) => q.isReferring).length;
  const competitorAlerts = parsedQas.filter((q) => q.isNotReferring).length;
  const unverifiedChecks = totalQas - evaluatedQas.length;
  const groundedCount = parsedQas.filter((q) => q.isSourceGrounded).length;

  const readyItems = parsedQas.filter((q) => q.editorialApproval === 'ready');
  const needsEditItems = parsedQas.filter((q) => q.editorialApproval === 'needs_edit');
  const rejectedItems = parsedQas.filter((q) => q.editorialApproval === 'rejected');
  const absenceItems = parsedQas.filter((q) => q.isAbsenceClaim);
  const uniqueIntents = new Set(parsedQas.map((q) => q.intentId));

  const targetLangList = Array.isArray(languages) && languages.length > 0
    ? languages
    : [...new Set(parsedQas.map((q) => q.requested_language || q.language).filter(Boolean))];
  const targetLang = targetLangList.length > 0 ? targetLangList.join(', ') : 'Auto / Primary';

  const failedLanguages = targetLangList.filter((lang) => {
    const hasValid = parsedQas.some(
      (q) => String(q.language || '').toLowerCase() === String(lang).toLowerCase() && q.languageOk && q.isSourceGrounded
    );
    const wasRequested = parsedQas.some(
      (q) => String(q.requested_language || q.language || '').toLowerCase() === String(lang).toLowerCase()
    );
    return wasRequested && !hasValid;
  });

  const citationRateText = evaluatedQas.length > 0
    ? `${Math.round((directCitations / evaluatedQas.length) * 100)}%`
    : 'Not Tested';

  const builder = new PdfReportBuilder(fonts, {
    brandColor,
    headerTitle: 'Enomai GEO  |  Executive Q&A & AI Answer Readiness Audit',
    headerSubtitle: `${domain}  |  ${timestamp}`,
    footerLeft: `enomai.com  |  Q&A Readiness & Marketing Audit for ${domain}`,
  });

  // --- BANNER (Preserves original fields + adds Enomai left logo & Brand right logo) ---
  const probeBadgeLabel = liveEvaluated.length > 0
    ? `Live AI Citations: ${liveEvaluated.filter((q) => q.isReferring).length}/${liveEvaluated.length}`
    : (simEvaluated.length > 0
      ? `AI Probe: Simulated Only (${simEvaluated.length})`
      : 'Engine Referral Probe: Pending / Not Run');

  builder.drawBanner({
    eyebrow: 'Executive Q&A Compliance & Retrieval Audit',
    title: `${company} — Generative Answer Readiness`,
    domain: `Target Domain: https://${domain}/`,
    rightKicker: `Audit Date: ${timestamp}`,
    leftLogo,
    rightLogo,
    metaLines: [
      `Prepared by: Enomai Intelligence${user?.username ? ` (${user.username})` : ''}  |  Target Language(s): ${targetLang}`,
      `Methodology: Provenance-gated Q&A extraction + Generative engine referral verification`,
    ],
    badges: [
      {
        label: `Source-Grounded: ${groundedCount}/${totalQas}`,
        bg: groundedCount > 0 ? [22, 101, 52] : [146, 64, 14],
        color: [255, 255, 255],
      },
      {
        label: `Publish-Ready: ${readyItems.length}/${totalQas}`,
        bg: readyItems.length > 0 ? [30, 64, 175] : [146, 64, 14],
        color: [255, 255, 255],
      },
      {
        label: probeBadgeLabel,
        bg: simEvaluated.length > 0 && liveEvaluated.length === 0 ? [124, 45, 18] : [30, 41, 59],
        color: [226, 232, 240],
      },
    ],
  });

  // --- 4 KPI TILES (Original 4 KPIs kept + enriched with honest/actionable subtext) ---
  builder.drawKpiGrid([
    {
      label: 'Total Q&A Items',
      value: `${totalQas}`,
      sub: `${groundedCount} grounded (${uniqueIntents.size} unique intents, ${readyItems.length} ready)`,
      color: [15, 23, 42],
    },
    {
      label: 'Direct Citations',
      value: evaluatedQas.length > 0
        ? (liveEvaluated.length > 0 ? `${directCitations}/${evaluatedQas.length}` : `${directCitations}/${evaluatedQas.length} (Sim)`)
        : '0 Checked',
      valueSize: evaluatedQas.length > 0 && liveEvaluated.length === 0 ? 13 : 16,
      sub: evaluatedQas.length > 0
        ? (liveEvaluated.length > 0 ? `${citationRateText} live citation rate` : `${citationRateText} SIMULATED — not live`)
        : `${unverifiedChecks} not measured`,
      color: directCitations > 0 ? [22, 163, 74] : [100, 116, 139],
    },
    {
      label: 'Competitor Alerts',
      value: `${competitorAlerts}`,
      sub: competitorAlerts > 0
        ? (liveEvaluated.length > 0 ? 'Missing target attribution' : 'Simulated gap — verify live')
        : (evaluatedQas.length > 0 ? 'No gaps found' : 'Run live probe to verify'),
      color: competitorAlerts > 0 ? [217, 119, 6] : [15, 23, 42],
    },
    {
      label: 'Target Language',
      value: targetLang,
      valueSize: targetLang.length > 12 ? 11.5 : 14,
      sub: failedLanguages.length > 0
        ? `Failed: ${failedLanguages.join(', ')}`
        : (unverifiedChecks > 0 ? `${unverifiedChecks} awaiting engine check` : 'All probes executed'),
      color: failedLanguages.length > 0 ? [185, 28, 28] : builder.brandInkRgb,
    },
  ]);

  if (unverifiedChecks > 0) {
    builder.drawAlertBox({
      tone: 'warning',
      badge: 'PROVENANCE NOTICE',
      title: `${unverifiedChecks} of ${totalQas} Q&A items have not completed live engine referral verification`,
      body: 'Items without an executed generative referral probe are marked "Not Checked / Pending" and are excluded from live citation percentages.',
    });
  } else if (simEvaluated.length > 0 && liveEvaluated.length === 0) {
    builder.drawAlertBox({
      tone: 'warning',
      badge: 'SIMULATION NOTICE',
      title: 'Engine referral checks shown below are SIMULATED (indicative only, NOT live search data)',
      body: 'Live search grounding was unavailable during this run. Treat citation figures as estimates until re-run with live search probes.',
    });
  }

  // --- 1. EXECUTIVE KEY FINDINGS FOR MARKETING & BRAND MANAGEMENT (NEW) ---
  builder.drawSectionHeader(
    '1. Executive Key Findings (Marketing & Brand Leadership)',
    'What the CMO, Marketing Manager, and Brand Manager need to know from this audit'
  );

  const keyFindings = [];
  keyFindings.push(`- Publish Readiness: ${readyItems.length} of ${totalQas} Q&As (${uniqueIntents.size} unique customer intents) are accurate, grounded, and ready to publish; ${needsEditItems.length} need Brand/Legal edits; ${rejectedItems.length} draft(s) were excluded from schema export.`);
  if (needsEditItems.some((q) => !q.conditionCheck.ok)) {
    keyFindings.push(`- Brand & Legal Risk (Offer Conditions): At least one promotional/policy answer drops qualifying conditions from the website (e.g., "עלינו" / "במידה ו...") — Brand & Legal must restore these qualifiers before publishing.`);
  }
  if (needsEditItems.some((q) => !q.entityCheck.ok)) {
    keyFindings.push(`- Brand Authority Risk (Missing Names): Corporate ownership answer omits the specific owner/partner names stated on your About page — add explicit names so AI engines associate them with ${company}.`);
  }
  if (absenceItems.length > 0) {
    keyFindings.push(`- Content Gap Alert: ${absenceItems.length} answer(s) state "no information available" on crawled pages — remove from public FAQ and publish an explicit answer on the site if applicable.`);
  }
  if (failedLanguages.length > 0) {
    keyFindings.push(`- Language Coverage Alert: Requested language(s) [${failedLanguages.join(', ')}] failed generation and produced 0 valid items (excluded from export).`);
  }

  const stages = ['Discover & Trust', 'Evaluate & Compare', 'Use & Transact', 'Support & Policy'];
  const missingStages = stages.filter((st) => parsedQas.filter((q) => q.journeyStage === st && q.editorialApproval !== 'rejected').length === 0);
  if (missingStages.length > 0) {
    keyFindings.push(`- Customer Journey Gap: No grounded Q&As currently cover [${missingStages.join(', ')}] — prioritize adding top customer-support and decision-stage questions.`);
  }

  builder.drawParagraph(keyFindings.join('\n'), { fontSize: 9.1, lineHeight: 13.5, gapAfter: 8 });

  // --- 2. CLEAR INSTRUCTIONS FOR THE WEB & MARKETING TEAM (NEW) ---
  builder.drawSectionHeader(
    '2. Actionable Instructions: Web, Content & Brand Teams',
    'Exactly what to change on the website and how to deploy the Q&A markup safely'
  );

  const webInstructions = [
    [
      { text: '1. Brand & Legal', bold: true, color: [185, 28, 28] },
      needsEditItems.length > 0
        ? `Review & fix ${needsEditItems.length} flagged item(s): restore dropped offer conditions, add missing owner/entity names, and remove any "no info available" answers from FAQ.`
        : 'Sign off on the grounded Q&A wording before publishing.',
      'Before launch',
    ],
    [
      { text: '2. Web / SEO Team (Page)', bold: true, color: [30, 64, 175] },
      `Verify your target FAQ URL exists (do not assume /faq without checking). Publish the approved Q&As as VISIBLE HTML text on the page and merge with any existing homepage FAQ.`,
      'With deploy',
    ],
    [
      { text: '3. Web / SEO Team (Schema)', bold: true, color: [30, 64, 175] },
      `Download the clean .json FAQPage file from the Enomai web UI (do NOT copy RTL/Hebrew text out of this PDF). Paste the <script type="application/ld+json"> into <head> of that same visible FAQ page and validate in Google Rich Results Test.`,
      'With deploy',
    ],
    [
      { text: '4. Marketing / Content', bold: true, color: [21, 128, 61] },
      `Add dedicated Q&As for core revenue/support topics not yet covered (e.g., primary product usage, pricing/fines, cancellation) and run live AI visibility probes to benchmark citations.`,
      'Next sprint',
    ],
  ];

  builder.drawTable({
    columns: [
      { label: 'Owner', width: 1.7 },
      { label: 'What & How to Change', width: 5.3 },
      { label: 'Timing', width: 1.1 },
    ],
    rows: webInstructions,
  });

  // --- 3. EXECUTIVE PROTOCOL & VERIFICATION SCOPE (KEPT INTACT FROM ORIGINAL SECTION 1) ---
  builder.drawSectionHeader(
    '3. Executive Protocol & Verification Scope',
    'How each Q&A candidate is audited before FAQPage JSON-LD deployment'
  );
  builder.drawParagraph(
    `- Source Evidence Grounding: Drafts are anchored to verbatim crawled passages or verified search snippets with explicit provenance (${groundedCount} source-grounded, ${totalQas - groundedCount} draft/unverified).\n` +
    `- Attribution Verification: Live search-grounded probes (or clearly labeled simulated probes when live search is unavailable) evaluate whether ${domain} is explicitly named over third-party aggregators or competitors.\n` +
    `- Schema Eligibility Gate: Only publish-ready, source-grounded Q&A items (excluding unverified drafts and flagged brand/legal edits) are included in the deployable Schema.org FAQPage snippet in Section 5.`,
    { fontSize: 9.1, lineHeight: 13.5, gapAfter: 10 }
  );

  // --- 4. Q&A ELEMENTS & REFERRAL EVALUATIONS (ALL ORIGINAL ITEMS & FIELDS KEPT INTACT) ---
  builder.drawSectionHeader(
    '4. Q&A Elements & Referral Evaluations',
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
      const check = qa.engineObservation;
      let badgeText = `ITEM #${idx + 1}  |  ${qa.statusChip}`;
      let badgeTone = 'neutral';
      if (qa.editorialApproval === 'ready') badgeTone = 'success';
      else if (qa.editorialApproval === 'needs_edit') badgeTone = 'warning';
      else badgeTone = 'danger';

      const groundingLabel = qa.isSourceGrounded
        ? 'Source Grounded'
        : (qa.groundingStatus === 'fallback_template' || qa.groundingStatus === 'extractive_draft'
          ? 'Draft Template - Verify Before Use'
          : 'Pending Verification');

      const referredEntities = check.referredEntities.length > 0
        ? check.referredEntities.join(', ')
        : (qa.isReferring ? domain : (qa.isNotReferring ? 'Competitor / Aggregators' : 'Not Checked'));

      const engineLabel = !check.isEvaluated
        ? 'Not Checked'
        : (check.isSimulated ? `SIMULATED (${check.domainCited || check.brandNamed ? 'Cited' : 'Not Cited'} - NOT LIVE)` : `LIVE (${check.domainCited ? 'Domain Cited' : (check.brandNamed ? 'Brand Named' : 'Not Cited')})`);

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
          text: `Grounding: ${groundingLabel}  |  Provider: ${qa.ai_provider || 'Engine Probe'}  |  Engine Check: ${engineLabel}  |  Referred Entities: ${referredEntities}`,
          size: 8.1,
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

      if (qa.issues && qa.issues.length > 0) {
        blocks.push({
          text: `Marketing / Brand Review Note: ${qa.issues.map((i) => `[${i.owner}] ${i.message}`).join(' ; ')}`,
          style: 'bold',
          size: 8.2,
          lineHeight: 11.5,
          color: qa.editorialApproval === 'rejected' ? [185, 28, 28] : [180, 83, 9],
          gapBottom: 4,
        });
      }

      if (check.responseExcerpt) {
        const prefix = check.isSimulated ? 'Simulated AI Probe (NOT LIVE)' : `Live AI Probe (${check.engine || 'Search'})`;
        blocks.push({
          text: `${prefix}: "${check.responseExcerpt}"`,
          size: 8.3,
          lineHeight: 12,
          color: [71, 85, 105],
          gapBottom: 4,
        });
      }

      if (qa.isNotReferring && check.alertMessage) {
        blocks.push({
          text: `GEO Strategy: ${check.alertMessage}`,
          style: 'bold',
          size: 8.4,
          lineHeight: 12,
          color: [180, 83, 9],
          gapBottom: 2,
        });
      }

      builder.drawCard({
        headerLeft: `Pillar: ${qa.category || 'General'}  |  ${qa.language || targetLang}  |  Stage: ${qa.journeyStage}`,
        badgeText,
        badgeTone,
        blocks,
      });
    });
  }

  // --- 5. DEPLOYABLE SCHEMA.ORG FAQPAGE JSON-LD (KEPT INTACT + VALIDATED) ---
  builder.drawSectionHeader(
    '5. Deployable Schema.org FAQPage JSON-LD',
    'Verified production snippet formatted without truncation (for Web/SEO implementation)'
  );

  const exportableQas = readyItems;
  const schemaCheck = buildAndValidateFaqJsonLd(exportableQas);

  if (!schemaCheck.valid) {
    builder.drawAlertBox({
      tone: 'warning',
      badge: 'EXPORT GATED',
      title: 'No Publish-Ready Source-Grounded Q&A Items Eligible for FAQPage JSON-LD',
      body: 'To prevent publishing unverified or incomplete claims into structured search schemas, review and resolve flagged items before exporting FAQPage JSON-LD.',
    });
  } else {
    if (exportableQas.length < totalQas) {
      builder.drawAlertBox({
        tone: 'info',
        badge: 'FILTERED EXPORT',
        title: `Exporting ${exportableQas.length} publish-ready pairs (${totalQas - exportableQas.length} flagged/draft items excluded)`,
        body: 'Unverified drafts and items with Brand/Legal review flags are withheld from JSON-LD output until resolved. Note: Download the .json file from the Enomai web UI to avoid PDF copy-paste RTL formatting issues.',
      });
    }

    builder.drawCodeBlock({
      title: `Embed in <head> on your verified visible FAQ page for ${domain} (${exportableQas.length} ready entries)`,
      language: 'application/ld+json',
      code: `<script type="application/ld+json">\n${schemaCheck.jsonString}\n</script>`,
      fontSize: 7.8,
    });
  }

  const safeSlug = domain.replace(/[^a-z0-9]/gi, '_');
  return builder.save(`Enomai_QA_Compliance_${safeSlug}.pdf`, { download });
};
