import { ensurePdfFonts, PdfReportBuilder } from './pdfEngine.js';
import {
  classifyQaItem,
  buildAndValidateFaqJsonLd,
  SUPPORTED_LANGUAGES,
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

  // Load Enomai logo (left corner) & Brand logo (right corner)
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

  const classified = (Array.isArray(qas) ? qas : []).map((qa, idx) => classifyQaItem(qa, idx));

  const readyItems = classified.filter((q) => q.editorialApproval === 'ready');
  const needsEditItems = classified.filter((q) => q.editorialApproval === 'needs_edit');
  const rejectedItems = classified.filter((q) => q.editorialApproval === 'rejected');
  const absenceItems = classified.filter((q) => q.isAbsenceClaim);

  const uniqueIntentIds = new Set(classified.map((q) => q.intentId));
  const declaredLanguages = Array.isArray(languages) && languages.length > 0
    ? languages
    : [...new Set(classified.map((q) => q.requested_language || q.language).filter(Boolean))];

  const failedLanguages = declaredLanguages.filter((lang) => {
    const hasValidForLang = classified.some(
      (q) => String(q.language || '').toLowerCase() === String(lang).toLowerCase() && q.languageOk && q.editorialApproval !== 'rejected'
    );
    const wasRequested = classified.some(
      (q) => String(q.requested_language || q.language || '').toLowerCase() === String(lang).toLowerCase()
    );
    return wasRequested && !hasValidForLang;
  });

  // Engine observation stats (strictly separate Live Grounded vs Simulated vs Not Run)
  const evaluated = classified.filter((q) => q.engineObservation.isEvaluated);
  const liveEvaluated = evaluated.filter((q) => !q.engineObservation.isSimulated);
  const simEvaluated = evaluated.filter((q) => q.engineObservation.isSimulated);

  const liveCited = liveEvaluated.filter((q) => q.engineObservation.domainCited || q.engineObservation.brandNamed).length;
  const liveDomainCited = liveEvaluated.filter((q) => q.engineObservation.domainCited).length;
  const liveCompetitorAlerts = liveEvaluated.filter((q) => !q.engineObservation.domainCited && q.engineObservation.referredEntities.length > 0).length;

  const simCited = simEvaluated.filter((q) => q.engineObservation.domainCited || q.engineObservation.brandNamed).length;
  const simCompetitorAlerts = simEvaluated.filter((q) => !q.engineObservation.domainCited && q.engineObservation.referredEntities.length > 0).length;

  const hasLiveProbes = liveEvaluated.length > 0;
  const hasSimOnly = !hasLiveProbes && simEvaluated.length > 0;

  const builder = new PdfReportBuilder(fonts, {
    brandColor,
    headerTitle: 'Enomai GEO  |  AI Answer Readiness Audit',
    headerSubtitle: `${domain}  |  ${timestamp}`,
    footerLeft: `enomai.com  |  AI Answer Readiness Report for ${domain}`,
  });

  // --- BANNER (Enomai logo left corner, Brand logo right corner) ---
  const langSummary = declaredLanguages.length > 0 ? declaredLanguages.join(', ') : 'Auto';
  const visibilityBadgeLabel = hasLiveProbes
    ? `Live AI Citations: ${liveDomainCited}/${liveEvaluated.length} Domain Cited`
    : (hasSimOnly ? `AI Probe: Simulated Only (${simEvaluated.length})` : 'AI Visibility: Not Measured');

  builder.drawBanner({
    eyebrow: 'Enomai GEO  |  AI Answer Readiness Report (English)',
    title: `${company} — AI Answer Readiness`,
    domain: `Target Domain: https://${domain}/`,
    rightKicker: `Audit Date: ${timestamp}`,
    leftLogo,
    rightLogo,
    metaLines: [
      `Prepared by: Enomai Intelligence${user?.username ? ` (${user.username})` : ''}  |  Target Language(s): ${langSummary}`,
      `Unique Intents: ${uniqueIntentIds.size}  |  Total Audited Items: ${classified.length}  |  Platform Languages Supported: ${SUPPORTED_LANGUAGES.length}`,
    ],
    badges: [
      {
        label: `Ready to Publish: ${readyItems.length}/${classified.length}`,
        bg: readyItems.length > 0 ? [22, 101, 52] : [146, 64, 14],
        color: [255, 255, 255],
      },
      {
        label: `Needs Brand/Legal Edit: ${needsEditItems.length}`,
        bg: needsEditItems.length > 0 ? [180, 83, 9] : [30, 41, 59],
        color: [255, 255, 255],
      },
      {
        label: visibilityBadgeLabel,
        bg: hasLiveProbes ? [30, 64, 175] : (hasSimOnly ? [124, 45, 18] : [30, 41, 59]),
        color: [241, 245, 249],
      },
    ],
  });

  // --- 4 HONEST KPI TILES ---
  builder.drawKpiGrid([
    {
      label: 'Ready to Publish',
      value: `${readyItems.length} of ${uniqueIntentIds.size}`,
      sub: `${classified.length} total items (${uniqueIntentIds.size} unique intents)`,
      color: readyItems.length > 0 ? [22, 163, 74] : [180, 83, 9],
    },
    {
      label: 'Needs Brand / Legal Edit',
      value: `${needsEditItems.length}`,
      sub: `${rejectedItems.length} rejected draft(s) excluded`,
      color: needsEditItems.length > 0 ? [217, 119, 6] : [22, 163, 74],
    },
    {
      label: 'AI Engine Visibility',
      value: hasLiveProbes
        ? `${Math.round((liveCited / liveEvaluated.length) * 100)}%`
        : (hasSimOnly ? 'Simulated' : 'Not Measured'),
      valueSize: hasLiveProbes ? 16 : 13,
      sub: hasLiveProbes
        ? `${liveDomainCited} domain cited, ${liveCited} brand named`
        : (hasSimOnly ? `${simCited}/${simEvaluated.length} indicative (NOT live)` : 'Live engine probe not run'),
      color: hasLiveProbes ? [30, 64, 175] : (hasSimOnly ? [180, 83, 9] : [100, 116, 139]),
    },
    {
      label: 'Competitor Alerts',
      value: hasLiveProbes
        ? `${liveCompetitorAlerts}`
        : (hasSimOnly ? `${simCompetitorAlerts} (Sim)` : 'Not Measured'),
      valueSize: hasLiveProbes ? 16 : 13,
      sub: hasLiveProbes
        ? 'Queries citing others without target'
        : (hasSimOnly ? 'Simulated — verify with live probe' : 'Run live probe to detect gaps'),
      color: (hasLiveProbes && liveCompetitorAlerts > 0) ? [217, 119, 6] : [100, 116, 139],
    },
  ]);

  // --- 1. EXECUTIVE SUMMARY (CMO) ---
  builder.drawSectionHeader(
    '1. Executive Summary (CMO Brief)',
    'Overall readiness, top brand risks, and immediate leadership actions'
  );

  const langFailText = failedLanguages.length > 0
    ? ` Language generation failed for: ${failedLanguages.join(', ')} (0 valid items produced; excluded from publishable output).`
    : '';
  const visVerdict = hasLiveProbes
    ? `Live search-grounded probes ran on ${liveEvaluated.length} queries (${liveDomainCited} direct domain citations, ${liveCited} brand mentions).`
    : (hasSimOnly
      ? `Only simulated LLM probes are present (${simEvaluated.length} items) — treat visibility figures as indicative only, not live market evidence.`
      : 'AI engine visibility was NOT measured in this run.');

  const topRisks = [];
  if (needsEditItems.some((q) => !q.conditionCheck.ok)) {
    topRisks.push('Offer/policy conditions dropped from generated answers (legal & consumer-trust exposure)');
  }
  if (needsEditItems.some((q) => !q.entityCheck.ok)) {
    topRisks.push('Corporate ownership/entity names omitted in generated answers');
  }
  if (absenceItems.length > 0) {
    topRisks.push(`${absenceItems.length} answer(s) state "no information available" — must not be published as FAQ`);
  }
  if (failedLanguages.length > 0) {
    topRisks.push(`Requested language(s) failed generation (${failedLanguages.join(', ')})`);
  }
  if (!hasLiveProbes) {
    topRisks.push('No live AI-engine citation data yet — run grounded probes before claiming visibility');
  }
  if (topRisks.length === 0) {
    topRisks.push('No critical brand/grounding defects detected in ready items');
  }

  builder.drawAlertBox({
    tone: readyItems.length > 0 && needsEditItems.length === 0 ? 'success' : 'warning',
    badge: 'EXECUTIVE VERDICT',
    title: `${domain} has ${readyItems.length} publish-ready Q&A(s) and ${needsEditItems.length} item(s) requiring Brand/Legal review`,
    body:
      `Out of ${classified.length} audited items (${uniqueIntentIds.size} unique customer intents), ${readyItems.length} are grounded and ready for publication, ${needsEditItems.length} need editorial/legal fixes, and ${rejectedItems.length} were rejected.${langFailText} ${visVerdict}\n` +
      `Top Risks: ${topRisks.slice(0, 3).map((r, i) => `(${i + 1}) ${r}`).join('  ')}`,
  });

  // --- 2. BRAND MESSAGE FIDELITY (BRAND MANAGER) ---
  builder.drawSectionHeader(
    '2. Brand Message Fidelity (Brand & Legal Review)',
    'Checks whether offers, policy conditions, and named corporate entities survive into AI-ready answers'
  );

  const fidelityRows = [];
  for (const item of classified.filter((q) => q.editorialApproval !== 'rejected')) {
    const itemNum = classified.indexOf(item) + 1;
    if (!item.conditionCheck.ok) {
      fidelityRows.push([
        { text: `#${itemNum}`, bold: true },
        'Offer / Policy Conditions',
        item.conditionCheck.reason,
        { text: 'DISTORTED OFFER', bold: true, color: [185, 28, 28] },
        'Brand & Legal',
      ]);
    } else if (!item.entityCheck.ok) {
      fidelityRows.push([
        { text: `#${itemNum}`, bold: true },
        'Named Entity Preservation',
        item.entityCheck.reason,
        { text: 'ENTITY MISSING', bold: true, color: [180, 83, 9] },
        'Brand / Content',
      ]);
    } else if (item.isAbsenceClaim) {
      fidelityRows.push([
        { text: `#${itemNum}`, bold: true },
        'Absence / Crawl-Gap Claim',
        'States "no available information" — unsafe for public FAQ',
        { text: 'ROUTE TO GAPS', bold: true, color: [180, 83, 9] },
        'Content',
      ]);
    } else {
      fidelityRows.push([
        { text: `#${itemNum}`, bold: true },
        'Claim & Tone Fidelity',
        `Grounded in source passage (${item.language || 'auto'})`,
        { text: 'FAITHFUL', bold: true, color: [21, 128, 61] },
        'Approved',
      ]);
    }
  }

  if (fidelityRows.length > 0) {
    builder.drawTable({
      columns: [
        { label: 'Item', width: 0.6 },
        { label: 'Audit Check', width: 1.8 },
        { label: 'Finding', width: 3.4 },
        { label: 'Status', width: 1.3 },
        { label: 'Owner', width: 1.2 },
      ],
      rows: fidelityRows,
    });
  }

  // --- 3. CUSTOMER QUESTION COVERAGE & GAPS (MARKETING MANAGER) ---
  builder.drawSectionHeader(
    '3. Customer Question Coverage & Content Gaps (Marketing)',
    'Coverage across the customer journey — highlights where demand is answered vs. missing'
  );

  const stages = ['Discover & Trust', 'Evaluate & Compare', 'Use & Transact', 'Support & Policy'];
  const stageRows = stages.map((stage) => {
    const inStage = classified.filter((q) => q.journeyStage === stage && q.editorialApproval !== 'rejected');
    const readyInStage = inStage.filter((q) => q.editorialApproval === 'ready').length;
    const editInStage = inStage.filter((q) => q.editorialApproval === 'needs_edit').length;
    const statusText = inStage.length === 0
      ? 'GAP (0 items)'
      : (editInStage > 0 ? `${readyInStage} Ready, ${editInStage} Needs Edit` : `${readyInStage} Ready`);
    return [
      { text: stage, bold: true },
      `${inStage.length}`,
      {
        text: statusText,
        bold: inStage.length === 0,
        color: inStage.length === 0 ? [185, 28, 28] : (editInStage > 0 ? [180, 83, 9] : [21, 128, 61]),
      },
      inStage.length === 0
        ? 'Add grounded Q&As from customer support & People Also Ask'
        : inStage.slice(0, 2).map((q) => q.category || 'General').join(', '),
    ];
  });

  builder.drawTable({
    columns: [
      { label: 'Journey Stage', width: 1.8 },
      { label: 'Items', width: 0.7 },
      { label: 'Readiness', width: 1.8 },
      { label: 'Marketing Recommendation / Pillars', width: 3.7 },
    ],
    rows: stageRows,
  });

  if (absenceItems.length > 0) {
    builder.drawAlertBox({
      tone: 'info',
      badge: 'CONTENT GAPS',
      title: `${absenceItems.length} question(s) could not be answered from crawled pages`,
      body: absenceItems
        .map((q) => `- "${q.question}" -> Publish a clear official page/section before adding to FAQ.`)
        .join('\n'),
    });
  }

  // --- 4. PRIORITIZED ACTION PLAN ---
  builder.drawSectionHeader(
    '4. Prioritized Action Plan',
    'Sequenced execution roadmap with owners and effort'
  );

  const actionRows = [];
  if (needsEditItems.some((q) => !q.conditionCheck.ok)) {
    actionRows.push([{ text: 'P1', bold: true, color: [185, 28, 28] }, 'Restore dropped offer/policy qualifiers before publishing', 'Brand & Legal', 'Low', 'Condition-flagged items']);
  }
  if (needsEditItems.some((q) => !q.entityCheck.ok)) {
    actionRows.push([{ text: 'P1', bold: true, color: [185, 28, 28] }, 'Add explicit corporate owner/entity names from About page', 'Content', 'Low', 'Ownership items']);
  }
  if (absenceItems.length > 0) {
    actionRows.push([{ text: 'P1', bold: true, color: [185, 28, 28] }, 'Remove absence claims from FAQ; create dedicated landing content', 'Content', 'Medium', `${absenceItems.length} gap item(s)`]);
  }
  if (readyItems.length > 0) {
    actionRows.push([{ text: 'P2', bold: true, color: [180, 83, 9] }, `Publish ${readyItems.length} ready Q&A(s) as visible FAQ + JSON-LD`, 'Web / SEO', 'Medium', `${readyItems.length} ready items`]);
  }
  if (!hasLiveProbes) {
    actionRows.push([{ text: 'P2', bold: true, color: [180, 83, 9] }, 'Run live search-grounded AI visibility & competitor probes', 'Enomai / Marketing', 'Low', 'Top customer queries']);
  }
  if (failedLanguages.length > 0) {
    actionRows.push([{ text: 'P3', bold: true, color: [71, 85, 105] }, `Re-run or remove failed target language(s): ${failedLanguages.join(', ')}`, 'Marketing / Enomai', 'Low', 'Language scope']);
  }

  if (actionRows.length > 0) {
    builder.drawTable({
      columns: [
        { label: 'Priority', width: 0.8 },
        { label: 'Action', width: 3.7 },
        { label: 'Owner', width: 1.3 },
        { label: 'Effort', width: 0.9 },
        { label: 'Scope', width: 1.5 },
      ],
      rows: actionRows,
    });
  }

  // --- 5. AI ENGINE VISIBILITY & COMPETITOR PRESENCE ---
  builder.drawSectionHeader(
    '5. AI Engine Visibility & Competitor Presence',
    hasLiveProbes
      ? 'Live search-grounded citation check across target queries'
      : (hasSimOnly ? 'SIMULATED probes only — indicative, NOT live search data' : 'Engine referral probes were not executed in this run')
  );

  if (evaluated.length === 0) {
    builder.drawAlertBox({
      tone: 'info',
      badge: 'NOT MEASURED',
      title: 'Live AI engine referral probes were not run for these items',
      body: 'No citation percentages or competitor displacement claims are reported here. Re-run generation with live search probing enabled to measure real brand mentions and domain citations.',
    });
  } else {
    if (hasSimOnly) {
      builder.drawAlertBox({
        tone: 'warning',
        badge: 'SIMULATION NOTICE',
        title: 'Results below are SIMULATED (LLM-estimated), NOT live search/AI engine observations',
        body: 'No live search grounding was available when these probes ran. Do not present these figures as measured market share until verified with live grounded probes.',
      });
    }

    const visRows = evaluated.slice(0, 12).map((q) => {
      const obs = q.engineObservation;
      const modeTag = obs.isSimulated ? 'SIMULATED (Not Live)' : 'LIVE GROUNDED';
      return [
        String(q.question || '').slice(0, 55),
        `${obs.engine || 'Probe'} [${modeTag}]`,
        obs.brandNamed ? { text: 'Yes', bold: true, color: [21, 128, 61] } : { text: 'No', color: [185, 28, 28] },
        obs.domainCited ? { text: 'Yes', bold: true, color: [21, 128, 61] } : { text: 'No', color: [185, 28, 28] },
        obs.referredEntities.length > 0 ? obs.referredEntities.slice(0, 3).join(', ') : 'None detected',
      ];
    });

    builder.drawTable({
      columns: [
        { label: 'Query', width: 2.5 },
        { label: 'Engine & Mode', width: 2.0 },
        { label: 'Brand Named', width: 1.0 },
        { label: 'Domain Cited', width: 1.0 },
        { label: 'Other Entities / Domains', width: 1.8 },
      ],
      rows: visRows,
    });
  }

  // --- 6. AUDITED Q&A EVIDENCE CARDS ---
  builder.drawSectionHeader(
    '6. Audited Q&A Evidence & Provenance',
    `Complete itemized audit for ${domain} (${classified.length} entries)`,
    `${classified.length} ITEMS`
  );

  if (classified.length === 0) {
    builder.drawAlertBox({
      tone: 'info',
      title: 'No Q&A pairs available for this domain',
      body: 'Generate grounded Q&A pairs from a live crawl before exporting the readiness report.',
    });
  } else {
    classified.forEach((qa, idx) => {
      let badgeTone = 'neutral';
      if (qa.editorialApproval === 'ready') badgeTone = 'success';
      else if (qa.editorialApproval === 'needs_edit') badgeTone = 'warning';
      else badgeTone = 'danger';

      const obs = qa.engineObservation;
      const obsText = !obs.isEvaluated
        ? 'Not Measured'
        : (obs.isSimulated
          ? `SIMULATED (${obs.brandNamed ? 'Indicative Mention' : 'Indicative Gap'} — NOT LIVE)`
          : `${obs.domainCited ? 'Domain Cited' : (obs.brandNamed ? 'Brand Named Only' : 'Not Cited')} (LIVE)`);

      const blocks = [
        {
          text: `Q: ${qa.question || ''}`,
          style: 'bold',
          size: 10,
          lineHeight: 14,
          color: [15, 23, 42],
          gapBottom: 4,
        },
        {
          text: `Answer: ${qa.answer || ''}`,
          size: 9.2,
          lineHeight: 13,
          color: [51, 65, 85],
          gapBottom: 5,
        },
        {
          text: `Source Support: ${qa.sourceSupport.toUpperCase()}  |  Stage: ${qa.journeyStage}  |  AI Visibility: ${obsText}`,
          size: 8,
          lineHeight: 11.5,
          color: [71, 85, 105],
          gapBottom: 4,
        },
      ];

      if (qa.source_url || qa.source_quote) {
        const ev = [];
        if (qa.source_url) ev.push(`Source URL: ${qa.source_url}`);
        if (qa.source_quote) ev.push(`Evidence Quote: "${qa.source_quote}"`);
        blocks.push({
          text: ev.join('\n'),
          size: 8.1,
          lineHeight: 11.5,
          color: [22, 101, 52],
          gapBottom: 4,
        });
      }

      if (qa.issues.length > 0) {
        blocks.push({
          text: `Audit Flags: ${qa.issues.map((i) => `[${i.owner}] ${i.message}`).join(' ; ')}`,
          style: 'bold',
          size: 8.2,
          lineHeight: 11.5,
          color: qa.editorialApproval === 'rejected' ? [185, 28, 28] : [180, 83, 9],
          gapBottom: 3,
        });
      }

      if (obs.isEvaluated && obs.responseExcerpt) {
        const prefix = obs.isSimulated ? 'Simulated Probe Excerpt (NOT LIVE)' : `Live Probe Excerpt (${obs.engine})`;
        blocks.push({
          text: `${prefix}: "${String(obs.responseExcerpt).slice(0, 260)}"`,
          size: 8.1,
          lineHeight: 11.5,
          color: [71, 85, 105],
          gapBottom: 2,
        });
      }

      builder.drawCard({
        headerLeft: `ITEM #${idx + 1}  |  ${qa.category || 'General'}  |  ${qa.language || 'auto'}  |  ${qa.intentId}`,
        badgeText: qa.statusChip,
        badgeTone,
        blocks,
      });
    });
  }

  // --- 7. PUBLISHING KIT & SIGN-OFF ---
  builder.drawSectionHeader(
    '7. Publishing Kit (Schema.org FAQPage JSON-LD & Checklist)',
    'Build-time validated snippet containing ONLY publish-ready items'
  );

  const schemaCheck = buildAndValidateFaqJsonLd(readyItems);

  builder.drawAlertBox({
    tone: 'info',
    badge: 'DEPLOYMENT CHECKLIST',
    title: 'Before deploying this JSON-LD to production:',
    body:
      `1. Confirm the target FAQ page URL exists (do not assume /faq without checking).\n` +
      `2. Publish the Q&A text visibly on the page (structured data must match visible content) and merge with any existing homepage FAQ.\n` +
      `3. Download the clean .json file from the Enomai web UI instead of copying RTL text out of this PDF.\n` +
      `4. Benefit expectation: enables machine-readable Schema.org eligibility; AI citation impact depends on live engine retrieval.`,
  });

  if (!schemaCheck.valid) {
    builder.drawAlertBox({
      tone: 'warning',
      badge: 'EXPORT GATED',
      title: 'No Publish-Ready Q&A Items Eligible for FAQPage JSON-LD',
      body: 'Resolve Brand/Legal edit flags and grounding checks before exporting production JSON-LD.',
    });
  } else {
    builder.drawAlertBox({
      tone: 'success',
      badge: 'SCHEMA VALIDATED',
      title: `Exporting ${readyItems.length} publish-ready pairs (${classified.length - readyItems.length} flagged/rejected excluded)`,
      body: 'JSON-LD passed strict JSON.parse and Schema.org FAQPage structural validation at build time.',
    });

    builder.drawCodeBlock({
      title: `Embed in <head> on your verified visible FAQ page for ${domain} (${readyItems.length} ready entries)`,
      language: 'application/ld+json',
      code: `<script type="application/ld+json">\n${schemaCheck.jsonString}\n</script>`,
      fontSize: 7.6,
    });
  }

  builder.drawAlertBox({
    tone: 'info',
    badge: 'TEAM SIGN-OFF',
    title: 'Pre-Publish Sign-Off',
    body: 'Brand Approval: [  ] _______________    |    Legal Approval: [  ] _______________    |    Web / SEO Deploy: [  ] _______________',
  });

  // --- 8. TECHNICAL APPENDIX ---
  builder.drawSectionHeader(
    '8. Technical Appendix',
    'Rejected drafts, language failures, crawl provenance, and model metadata'
  );

  const uniqueSources = [...new Set(classified.map((q) => q.source_url).filter(Boolean))];
  const providersUsed = [...new Set(classified.map((q) => q.ai_provider).filter(Boolean))];

  builder.drawParagraph(
    `Crawl Provenance: ${classified.length} items drew evidence from ${uniqueSources.length} unique URL(s): ${uniqueSources.join(', ') || 'None'}.\n` +
    `AI Providers / Draft Generators: ${providersUsed.join(', ') || 'N/A'}.\n` +
    `Language Gate Failures: ${failedLanguages.length > 0 ? failedLanguages.join(', ') : 'None'}.\n` +
    `Rejected Items (${rejectedItems.length}): ${rejectedItems.length > 0 ? rejectedItems.map((q) => `"${String(q.question || '').slice(0, 60)}" (${q.issues.map((i) => i.message).join('; ')})`).join(' | ') : 'None'}.`,
    { fontSize: 8.5, lineHeight: 12.5, gapAfter: 8 }
  );

  const safeSlug = domain.replace(/[^a-z0-9]/gi, '_');
  return builder.save(`Enomai_AI_Answer_Readiness_${safeSlug}.pdf`, { download });
};
