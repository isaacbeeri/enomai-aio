import { appendDownloadTimestamp } from './pdfEngine.js';

export function extractCleanHost(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return 'site';
  try {
    const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
    return new URL(withProto).hostname.replace(/^www\./i, '').toLowerCase() || 'site';
  } catch {
    return s.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0].toLowerCase() || 'site';
  }
}

function toSafeSlug(raw) {
  return String(raw || 'site').replace(/[^a-z0-9._-]+/gi, '_').replace(/^_+|_+$/g, '') || 'site';
}

export function triggerBlobDownload(blob, filename) {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !blob) return false;
  const dlUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = dlUrl;
  a.download = filename;
  a.style.display = 'none';
  // Deliberately omit target attribute so Chromium downloads directly instead of opening an about:blank tab
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try {
      a.remove();
    } catch {
      if (a.parentNode) a.parentNode.removeChild(a);
    }
  }, 150);
  // Defer ObjectURL revocation so the browser download stream has ample time to read the blob
  setTimeout(() => {
    try {
      URL.revokeObjectURL(dlUrl);
    } catch {
      // ignore
    }
  }, 60000);
  return true;
}

export function buildEvidenceTrailData(report, fallbackUrl = '') {
  if (!report) return null;
  const canonicalUrl = report?.meta?.canonical_url || report?.website_url || fallbackUrl || '';
  const requestedUrl = fallbackUrl || report?.meta?.requested_url || report?.website_url || canonicalUrl;
  const domain = extractCleanHost(canonicalUrl || requestedUrl);

  return {
    exported_at: new Date().toISOString(),
    requested_url: requestedUrl,
    canonical_url: canonicalUrl,
    domain,
    company_name: report?.company_name || report?.meta?.company_name || domain,
    crawl_status: report?.crawl_status || (report?.crawl_blocked ? 'blocked' : (report?.crawl_insufficient ? 'insufficient_data' : 'completed')),
    crawl_fallback_source: report?.crawl_fallback_source || report?.meta?.crawl_fallback_source || null,
    crawl_metrics: report?.crawl_metrics || report?.meta?.crawl_metrics || null,
    run_provenance: report?.run_provenance || report?.meta?.run_provenance || null,
    psi_telemetry: report?.meta?.live_signals?.psi_telemetry || report?.psi_telemetry || null,
    engine_telemetry: report?.engine_telemetry || report?.meta?.engine_telemetry || null,
    cross_validation: report?.cross_validation || null,
    evidence_summary: report?.evidence_summary || report?.meta?.evidence_summary || null,
    evidence_probes: report?.evidence_probes || report?.meta?.evidence_probes || [],
    entity_grounding: report?.meta?.live_signals?.entity_grounding || null,
    site_crawl_summary: report?.meta?.live_signals?.site_crawl_summary || null,
  };
}

export function buildLlmsTxtContent(report, fallbackUrl = '') {
  if (!report || report.crawl_blocked || report.crawl_status === 'blocked') return '';
  const signals = report.meta?.live_signals || {};
  const rawCanonical =
    report.meta?.canonical_url ||
    report.meta?.run_provenance?.final_url ||
    report.website_url ||
    fallbackUrl ||
    '';
  const cleanHost = extractCleanHost(rawCanonical);
  const canonicalUrl = /^https?:\/\//i.test(rawCanonical)
    ? rawCanonical
    : (rawCanonical ? `https://${rawCanonical}` : `https://${cleanHost}`);
  const brandName = report.meta?.company_name || report.company_name || cleanHost;
  const eg = signals.entity_grounding || {};

  const cleanSkipLinks = (txt) => String(txt || '')
    .replace(/^\s*(skip to (main )?content|skip navigation|דלג לתוכן(?: העיקרי)?|מעבר לתוכן(?: הראשי)?)[\s|\-–•:]*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const formatCerts = (certs) => {
    if (!Array.isArray(certs)) return '';
    return certs
      .map((c) => (typeof c === 'string' ? c : (c?.name || c?.title || c?.label || '')))
      .filter(Boolean)
      .join(', ');
  };

  const truncateSentence = (txt, maxLen = 700) => {
    const cleaned = cleanSkipLinks(txt);
    if (cleaned.length <= maxLen) return cleaned;
    const cut = cleaned.slice(0, maxLen);
    const lastPeriod = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    return (lastPeriod > maxLen * 0.45 ? cut.slice(0, lastPeriod + 1) : cut.replace(/\s+\S*$/, ''));
  };

  const isBoilerplateExcerpt = (txt) => /(?:accept all cookies|manage cookie|necessary cookies|targeting cookies|we use cookies|your privacy choices|sign in to continue|log in to continue)/i.test(String(txt || ''));
  const cleanPassages = (Array.isArray(signals.passages) ? signals.passages : []).filter((p) => {
    const body = String(p?.excerpt || p?.text || '').trim();
    return body.length >= 25 && !isBoilerplateExcerpt(body);
  });

  const passages = cleanPassages.length > 0
    ? cleanPassages
        .slice(0, 8)
        .map((p) => {
          const pUrl = p.url || p.source_url || canonicalUrl;
          const heading = cleanSkipLinks(p.section || p.heading || 'Key Page') || 'Key Page';
          const excerpt = truncateSentence(p.excerpt || p.text || '', 280);
          return `- [${heading}](${pUrl}): ${excerpt}`;
        })
        .join('\n')
    : `- [Home Page](${canonicalUrl}): ${truncateSentence(signals.meta_description || signals.content_snippet || 'Official portal and service overview.', 320)}`;

  const certText = formatCerts(eg.has_certifications);
  const dedupedSameAs = [];
  const seenSameAs = new Set();
  for (const rawU of (Array.isArray(eg.same_as_links) ? eg.same_as_links : [])) {
    const cleanedU = String(rawU || '').trim().replace(/\/+$/, '');
    if (!cleanedU) continue;
    const key = cleanedU.replace(/^http:\/\//i, 'https://').replace(/^https:\/\/www\./i, 'https://').replace(/twitter\.com/i, 'x.com').toLowerCase();
    if (key.includes('wikidata.org') && eg.wikidata_status === 'unconfirmed') continue;
    if (!seenSameAs.has(key)) {
      seenSameAs.add(key);
      dedupedSameAs.push(cleanedU);
    }
  }

  const sameAsText = dedupedSameAs.length > 0
    ? dedupedSameAs.slice(0, 8).map((u) => `- ${u}`).join('\n')
    : `- ${canonicalUrl}`;

  const summaryText = truncateSentence(
    signals.meta_description || signals.content_snippet || report.overall_recommendations || `Official website for ${brandName}.`,
    650
  );

  const hasConfirmedWikidata = Boolean(eg.wikidata_url && eg.wikidata_status !== 'unconfirmed');
  return [
    `# ${brandName}`,
    '',
    `> ${summaryText}`,
    '',
    '## Verified Domain Identity',
    `- Canonical URL: ${canonicalUrl}`,
    `- Organization Type: ${eg.organization_type || 'Organization'}`,
    hasConfirmedWikidata ? `- Wikidata Entity: ${eg.wikidata_url}` : null,
    certText ? `- Regulatory / Security Credentials: ${certText}` : null,
    '',
    '## Key Crawled Passages',
    passages,
    '',
    '## Official Profiles & References',
    sameAsText,
    '',
  ].filter((line) => line !== null).join('\n');
}

export function downloadEvidenceTrailJson(report, fallbackUrl = '') {
  const payload = buildEvidenceTrailData(report, fallbackUrl);
  if (!payload) return false;
  const slug = toSafeSlug(payload.domain || extractCleanHost(fallbackUrl));
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  return triggerBlobDownload(blob, appendDownloadTimestamp(`${slug}_evidence_trail.json`));
}

export function downloadLlmsTxt(report, fallbackUrl = '') {
  const content = buildLlmsTxtContent(report, fallbackUrl);
  if (!content) return false;
  const rawCanonical =
    report?.meta?.canonical_url ||
    report?.website_url ||
    fallbackUrl ||
    '';
  const slug = toSafeSlug(extractCleanHost(rawCanonical));
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  return triggerBlobDownload(blob, appendDownloadTimestamp(`${slug}-llms.txt`));
}
