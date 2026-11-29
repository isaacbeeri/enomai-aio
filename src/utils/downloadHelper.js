import { appendDownloadTimestamp } from './pdfEngine.js';
import {
  classifyQaBatch,
  buildAndValidateFaqJsonLd,
  resolveLanguageMeta,
  normalizeLanguageKey,
} from './qaAuditAnalyzer.js';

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

/**
 * Extracts and validates embedded JSON-LD blocks, HTML blocks, CSS blocks, and robots.txt rules
 * from a verified code snippet so the receiving AI web builder gets both the unified snippet
 * and pre-validated, syntax-checked artifacts.
 */
const CLIENT_FORBIDDEN_PLACEHOLDERS = [
  /\bYOUR_[A-Z0-9_]{2,}\b/,
  /\bINSERT_[A-Z0-9_]{2,}\b/,
  /\bREPLACE_WITH_[A-Z0-9_]{2,}\b/,
  /\bexample\.com\b/i,
  /\bsampleblog\.org\b/i,
  /\bplaceholder\.com\b/i,
  /\blorem\s+ipsum\b/i,
  /\[Your\s+(?:Company|Brand|Domain|Website|Logo|Phone|Email)\]/i,
];

function parseAndValidateCodeArtifacts(rawCode = '') {
  const code = String(rawCode || '').trim();
  const jsonLdBlocks = [];
  const jsonLdValidation = [];
  const validationErrors = [];

  if (code.length < 20) {
    validationErrors.push('Generated code payload is empty or too short');
  }

  const scriptOpenCount = (code.match(/<script\b[^>]*>/gi) || []).length;
  const scriptCloseCount = (code.match(/<\/script>/gi) || []).length;
  const styleOpenCount = (code.match(/<style\b[^>]*>/gi) || []).length;
  const styleCloseCount = (code.match(/<\/style>/gi) || []).length;
  const balancedTags = scriptOpenCount === scriptCloseCount && styleOpenCount === styleCloseCount;
  if (!balancedTags) {
    validationErrors.push('Unbalanced <script> or <style> tags');
  }

  const scriptRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRegex.exec(code)) !== null) {
    const inner = String(match[1] || '').trim();
    if (!inner) {
      jsonLdValidation.push({ valid: false, error: 'Empty JSON-LD <script> block' });
      validationErrors.push('Empty JSON-LD <script> block');
      continue;
    }
    try {
      const parsed = JSON.parse(inner);
      jsonLdBlocks.push(parsed);
      jsonLdValidation.push({ valid: true, schema_type: parsed['@type'] || (Array.isArray(parsed['@graph']) ? '@graph' : 'Schema') });
    } catch (err) {
      const msg = err?.message || 'Invalid JSON-LD syntax';
      jsonLdValidation.push({ valid: false, error: msg });
      validationErrors.push(`Invalid JSON-LD syntax: ${msg}`);
    }
  }

  // Also check if the entire code block itself is pure JSON
  if (jsonLdBlocks.length === 0 && (code.startsWith('{') || code.startsWith('['))) {
    try {
      const parsed = JSON.parse(code);
      jsonLdBlocks.push(parsed);
      jsonLdValidation.push({ valid: true, schema_type: parsed['@type'] || (Array.isArray(parsed['@graph']) ? '@graph' : 'JSON') });
    } catch (err) {
      const msg = err?.message || 'Invalid JSON syntax';
      jsonLdValidation.push({ valid: false, error: msg });
      validationErrors.push(`Invalid JSON syntax: ${msg}`);
    }
  }

  const hasForbiddenPlaceholders = CLIENT_FORBIDDEN_PLACEHOLDERS.some((re) => re.test(code));
  if (hasForbiddenPlaceholders) {
    validationErrors.push('Contains unresolved dummy placeholder tokens');
  }

  const hasRobotsDirectives = /User-agent:\s*(?:GPTBot|OAI-SearchBot|ClaudeBot|PerplexityBot|Google-Extended|\*)/i.test(code);
  const hasHtmlMarkup = /<(?:section|aside|nav|header|main|article|footer|table|h1|h2|h3|p|img|ul|ol|div|meta)\b/i.test(code);
  const hasCssRules = /<style\b|content-visibility\s*:/i.test(code);
  const hasInlineStyles = /\bstyle\s*=\s*["'][^"']+["']/i.test(code);

  const targetLocations = [];
  if (jsonLdBlocks.length > 0 || /<link[^>]+rel=["']canonical["']|<meta[^>]+name=["']viewport["']|<script[^>]+defer/i.test(code)) {
    targetLocations.push('HTML <head> (JSON-LD structured data / head tags)');
  }
  if (hasHtmlMarkup) {
    targetLocations.push('Primary Page HTML <body> (Semantic HTML5 content / direct answer / navigation block)');
  }
  if (hasCssRules) {
    targetLocations.push('Global or Component Stylesheet (CSS layout & rendering containment)');
  }
  if (hasRobotsDirectives) {
    targetLocations.push('Public /robots.txt file at domain root');
  }

  const syntaxVerified =
    validationErrors.length === 0 &&
    jsonLdValidation.every((v) => v.valid);

  return {
    syntax_verified: syntaxVerified,
    errors: validationErrors,
    target_injection_locations: targetLocations.length > 0 ? targetLocations : ['Primary Page Template'],
    validated_json_ld_objects: jsonLdBlocks,
    contains_semantic_html: hasHtmlMarkup,
    contains_css_rules: hasCssRules,
    contains_robots_txt_rules: hasRobotsDirectives,
    has_inline_styles: hasInlineStyles,
  };
}

function formatReadableCodeSnippet(rawCode = '') {
  const code = String(rawCode || '').trim();
  if (!code) return '';

  const lineCount = code.split(/\r?\n/).length;
  // Preserve already-formatted multi-line code and any block containing <script> or <style>
  if (lineCount >= 3 || /<(?:script|style)\b/i.test(code)) {
    return code;
  }

  const hasBlockTags = /<(?:section|div|article|aside|nav|header|main|footer|table|thead|tbody|tr|h1|h2|h3|p|ul|ol|li)\b/i.test(code);
  if (!hasBlockTags || code.length <= 140) {
    return code;
  }

  const blockBoundaryRe = /(-->|<!--|<\/?(?:section|div|article|aside|nav|header|main|footer|table|thead|tbody|tr|ul|ol)\b[^>]*>|<\/(?:h1|h2|h3|p|li)>|<(?:h1|h2|h3|p|li)\b[^>]*>)/gi;
  let formatted = code.replace(blockBoundaryRe, (match) => {
    if (match === '-->') return '-->\n';
    if (match.startsWith('</')) return `\n${match}\n`;
    return `\n${match}`;
  });

  return formatted
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

function detectCodeFormat(parsedArtifacts) {
  const hasJsonLd = (parsedArtifacts?.validated_json_ld_objects?.length || 0) > 0;
  const hasHtml = Boolean(parsedArtifacts?.contains_semantic_html);
  const hasCss = Boolean(parsedArtifacts?.contains_css_rules);
  const hasRobots = Boolean(parsedArtifacts?.contains_robots_txt_rules);

  if (hasRobots && hasHtml) return 'robots.txt+html';
  if (hasRobots) return 'robots.txt';
  if (hasHtml && hasJsonLd) return 'html+json-ld';
  if (hasJsonLd) return 'json-ld';
  if (hasCss && hasHtml) return 'css+html';
  if (hasCss) return 'css';
  if (hasHtml) return 'html';
  return 'text';
}

function extractVerifiedGroundTruthFacts({
  report,
  cleanHost,
  canonicalUrl,
  companyName,
  logoUrl = '',
}) {
  const signals = report?.meta?.live_signals || {};
  const eg = signals.entity_grounding || {};
  const detectedSchemas = Array.isArray(signals.schemas) ? signals.schemas : [];

  const dedupedSameAs = [];
  const seenSameAs = new Set();
  for (const rawU of (Array.isArray(eg.same_as_links) ? eg.same_as_links : [])) {
    const cleanedU = String(rawU || '').trim().replace(/\/+$/, '');
    if (!cleanedU) continue;
    if (/^https?:\/\/(?:www\.)?facebook\.com\/profile\.php\/?$/i.test(cleanedU)) continue;
    const key = cleanedU
      .replace(/^http:\/\//i, 'https://')
      .replace(/^https:\/\/www\./i, 'https://')
      .replace(/twitter\.com/i, 'x.com')
      .toLowerCase();
    if (key.includes('wikidata.org') && eg.wikidata_status === 'unconfirmed') continue;
    if (!seenSameAs.has(key)) {
      seenSameAs.add(key);
      dedupedSameAs.push(cleanedU);
    }
  }

  const verifiedCerts = Array.isArray(eg.has_certifications)
    ? eg.has_certifications
        .map((c) => (typeof c === 'string' ? c : (c?.name || c?.title || c?.label || '')))
        .map((s) => String(s || '').trim())
        .filter(Boolean)
    : [];

  const isBoilerplateExcerpt = (txt) =>
    /(?:accept all cookies|manage cookie|necessary cookies|targeting cookies|we use cookies|your privacy choices|sign in to continue|log in to continue)/i.test(String(txt || ''));

  const verifiedPassages = (Array.isArray(signals.passages) ? signals.passages : [])
    .map((p) => {
      const rawExcerpt = String(p?.excerpt || p?.text || '').replace(/\s+/g, ' ').trim();
      if (rawExcerpt.length < 25 || isBoilerplateExcerpt(rawExcerpt)) return null;
      return {
        section: String(p?.section || p?.heading || 'Key Page').trim(),
        url: p?.url || p?.source_url || canonicalUrl,
        excerpt: rawExcerpt.length > 260 ? `${rawExcerpt.slice(0, 257).trim()}...` : rawExcerpt,
      };
    })
    .filter(Boolean)
    .slice(0, 5);

  const verifiedLogo = String(logoUrl || report?.meta?.logo_url || eg.logo_url || '').trim() || null;
  const verifiedWikidata = (eg.wikidata_url && eg.wikidata_status !== 'unconfirmed') ? eg.wikidata_url : null;

  return {
    company_name: companyName,
    domain: cleanHost,
    canonical_url: canonicalUrl,
    verified_logo_url: verifiedLogo,
    organization_schema_type: eg.organization_type || 'Organization',
    wikidata_verification_status: eg.wikidata_status || (eg.wikidata_url ? 'confirmed' : 'not_detected'),
    verified_wikidata_qid_url: verifiedWikidata,
    verified_same_as_profiles: dedupedSameAs,
    verified_knows_about_topics: Array.isArray(eg.knows_about) ? eg.knows_about.filter(Boolean) : [],
    verified_certifications: verifiedCerts,
    verified_meta_description: String(signals.meta_description || '').trim() || null,
    verified_existing_schemas_in_head: detectedSchemas,
    verified_crawled_passages: verifiedPassages,
  };
}

function buildVerificationEvidence({
  report,
  parameter,
  solution,
  parsedArtifacts,
  isTemplateDraft,
}) {
  const mergedChecks = [];
  const seenChecks = new Set();
  const pushCheck = (chk) => {
    const clean = String(chk || '').trim();
    if (!clean || seenChecks.has(clean)) return;
    seenChecks.add(clean);
    mergedChecks.push(clean);
  };

  if (Array.isArray(solution?.verification_checks)) {
    solution.verification_checks.forEach(pushCheck);
  }
  if (Array.isArray(solution?.verification?.checks)) {
    solution.verification.checks.forEach(pushCheck);
  }
  pushCheck('Code & markup syntax verified');
  if (parsedArtifacts.validated_json_ld_objects.length > 0) {
    pushCheck(`${parsedArtifacts.validated_json_ld_objects.length} Schema.org JSON-LD block(s) validated`);
  }
  if (!isTemplateDraft) {
    pushCheck('Zero dummy placeholders verified');
  } else {
    pushCheck('Draft template structure checked (replace placeholders before deploying)');
  }
  pushCheck('No-Fault AI Web Builder package ready');

  const es = parameter?.engine_scores || {};
  const modelsEvaluated = [
    es.gemini != null ? 'Gemini' : null,
    es.openai != null ? (report?.meta?.engine_telemetry?.openai?.model || 'OpenAI') : null,
    es.claude != null ? 'Anthropic Claude' : null,
    es.copilot != null ? 'Signal Benchmark' : null,
  ].filter(Boolean);

  return {
    verification_status: isTemplateDraft
      ? 'VERIFIED_STRUCTURE_REQUIRES_USER_METRIC_CONFIRMATION'
      : 'SYNTAX_AND_DOMAIN_VERIFIED_CONFIRM_DETAILS_IF_IN_DOUBT',
    verification_source: solution?.verification?.source || 'client_validated',
    verified_at: solution?.verified_at || solution?.verification?.verified_at || new Date().toISOString(),
    audit_timestamp: report?.meta?.run_provenance?.captured_at || report?.meta?.run_provenance?.completed_at || report?.meta?.audited_at || report?.created_at || null,
    crawl_status: report?.crawl_status || 'completed',
    crawl_fallback_source: report?.crawl_fallback_source || report?.meta?.crawl_fallback_source || null,
    code_syntax_verified: parsedArtifacts.syntax_verified,
    json_ld_blocks_validated: parsedArtifacts.validated_json_ld_objects.length,
    zero_dummy_placeholders_verified: !isTemplateDraft,
    canonical_domain_grounded: Boolean(solution?.verification?.domain_grounded ?? true),
    verification_checks_passed: mergedChecks,
    models_evaluated: modelsEvaluated,
  };
}

function buildUserConfirmationItems({
  companyName,
  cleanHost,
  verifiedFacts,
  primaryCodePayload,
  solution,
  isTemplateDraft,
  paramId,
}) {
  const items = [];
  const rawName = String(companyName || '').trim();
  const isLongOrTitleName = rawName.length > 35 || /[:|—–]/.test(rawName);
  if (isLongOrTitleName) {
    items.push(
      `Brand Display Name Check: "${rawName}" looks like a full page title/tagline. Ask the user to confirm their exact short brand name before writing visible headings or schema "name" fields.`
    );
  }

  if (solution?.verification?.source !== 'verified_dom_fallback') {
    items.push(
      `Factual Claims Cross-Check: Verify every descriptive claim, headquarters/location, market focus, metric, and reference label in "verified_code_payload" against "verified_ground_truth_facts" and the project's live content. If any fact is unconfirmed or outdated, prompt the user to check or update it before publishing.`
    );
  }

  if (/\bstyle\s*=\s*["'][^"']+["']/i.test(primaryCodePayload)) {
    items.push(
      `Visual Styling Alignment: The snippet contains inline CSS styles for preview readability. Adapt layout, classes, and colors to match ${cleanHost}'s existing stylesheet/design system (or ask the user where and how they want it styled).`
    );
  }

  if (isTemplateDraft) {
    items.push(
      `First-Party Metrics & Source Attribution: Confirm exact internal KPIs, benchmark numbers, and the live methodology URL with the website owner before deploying to production.`
    );
  }

  const schemaOrEntityParams = new Set(['eeat_knowledge_graph', 'structured_schema', 'aio_extractability']);
  if (!verifiedFacts.verified_wikidata_qid_url && schemaOrEntityParams.has(paramId)) {
    items.push(
      `Wikidata / Authority Entity Check: No confirmed Wikidata QID was verified for ${cleanHost} (status: ${verifiedFacts.wikidata_verification_status}). Ask the user if they have an official Wikidata QID or Wikipedia URL to include.`
    );
  }

  const logoParams = new Set(['eeat_knowledge_graph', 'structured_schema', 'core_web_vitals', 'mobile_usability']);
  if (!verifiedFacts.verified_logo_url && logoParams.has(paramId)) {
    items.push(
      `Verified Logo URL Check: No verified brand logo URL was attached. Ask the user for the exact production logo path/URL if a logo attribute or <img> is needed.`
    );
  }

  if (
    verifiedFacts.verified_same_as_profiles.length === 0 &&
    (paramId === 'eeat_knowledge_graph' || paramId === 'structured_schema')
  ) {
    items.push(
      `Official Profiles (sameAs) Check: No verified external profile URLs were detected in the initial HTML. Ask the user for their official LinkedIn, X, GitHub, Crunchbase, or directory URLs.`
    );
  }

  items.push(
    `Target Route & File Placement: Inspect the project codebase first to confirm the exact template/route for ${cleanHost}. If multiple candidate pages or components exist, ask the user which route(s) should receive this update.`
  );

  return items;
}

/**
 * Builds a strict, deterministic, no-fault JSON specification for a single verified Google Ranking
 * or GEO Journey audit parameter so the user can upload/send it directly to their AI Web Builder agent.
 */
export function buildAiWebBuilderSpec({
  report,
  url = '',
  parameter,
  solution = null,
  logoUrl = '',
}) {
  if (!report || !parameter) {
    throw new Error('Verified audit report and parameter data are required.');
  }
  if (report.crawl_blocked || report.crawl_status === 'blocked' || report.crawl_insufficient || report.crawl_status === 'insufficient_data') {
    throw new Error('Cannot export AI Web Builder instructions for an unverified or crawl-blocked page.');
  }
  if (parameter.measured === false || parameter.score === null || parameter.score === undefined) {
    throw new Error(`Parameter "${parameter.fullName || parameter.name}" was not measured in this audit and is excluded by the No-Fault verification gate.`);
  }

  const signals = report.meta?.live_signals || {};
  const aio = signals.aio_signals || {};
  const headings = signals.headings || {};
  const landmarks = signals.landmarks || {};
  const images = signals.images || {};
  const detectedSchemas = Array.isArray(signals.schemas) ? signals.schemas : [];

  const rawCanonical =
    report.meta?.canonical_url ||
    report.meta?.run_provenance?.final_url ||
    report.website_url ||
    url ||
    '';
  const cleanHost = extractCleanHost(rawCanonical || url);
  const canonicalUrl = /^https?:\/\//i.test(rawCanonical)
    ? rawCanonical
    : (rawCanonical ? `https://${rawCanonical}` : `https://${cleanHost}`);
  const companyName = report.company_name || report.meta?.company_name || cleanHost;

  const paramId = parameter.id || parameter.paramId || 'verified_parameter';
  const paramName = parameter.fullName || parameter.parameterName || parameter.name || 'Verified Google Ranking Audit Item';
  const remedyTitle = solution?.title || parameter.remedy_title || parameter.title || `${paramName} — Verified Implementation`;

  const rawPrimaryCodePayload = String(solution?.code_content || parameter.example_snippet || '').trim();
  const rawBlueprintExampleSnippet = String(parameter.example_snippet || '').trim();
  if (!rawPrimaryCodePayload) {
    throw new Error(`No verified code payload available for "${paramName}".`);
  }

  const rawParsedArtifacts = parseAndValidateCodeArtifacts(rawPrimaryCodePayload);
  if (!rawParsedArtifacts.syntax_verified) {
    throw new Error(`No-Fault Verification Gate blocked "${paramName}": ${rawParsedArtifacts.errors.join('; ') || 'Code syntax check failed'}`);
  }

  const formattedCandidate = formatReadableCodeSnippet(rawPrimaryCodePayload);
  const formattedParsed = formattedCandidate !== rawPrimaryCodePayload
    ? parseAndValidateCodeArtifacts(formattedCandidate)
    : rawParsedArtifacts;
  const primaryCodePayload = formattedParsed.syntax_verified ? formattedCandidate : rawPrimaryCodePayload;
  const parsedArtifacts = formattedParsed.syntax_verified ? formattedParsed : rawParsedArtifacts;

  const blueprintExampleSnippet = rawBlueprintExampleSnippet
    ? formatReadableCodeSnippet(rawBlueprintExampleSnippet)
    : '';
  const exampleCodeTitle = String(
    parameter.example_title || `Reference Example Blueprint for ${paramName}`
  ).trim();

  const isTemplateDraft = Boolean(
    solution?.is_template_draft ||
    parameter?.is_template_draft ||
    parameter?.solution?.is_template_draft ||
    paramId === 'information_gain' ||
    /\[Insert your verified|\[ADD YOUR|\[ADD OFFICIAL|\[ADD SOURCE|DRAFT TEMPLATE:/i.test(primaryCodePayload)
  );

  const verifiedFacts = extractVerifiedGroundTruthFacts({
    report,
    cleanHost,
    canonicalUrl,
    companyName,
    logoUrl,
  });

  const verificationEvidence = buildVerificationEvidence({
    report,
    parameter,
    solution,
    parsedArtifacts,
    isTemplateDraft,
  });

  const userConfirmationItems = buildUserConfirmationItems({
    companyName,
    cleanHost,
    verifiedFacts,
    primaryCodePayload,
    solution,
    isTemplateDraft,
    paramId,
  });

  const stepsList = Array.isArray(parameter.implementation_steps) && parameter.implementation_steps.length > 0
    ? parameter.implementation_steps.filter(Boolean)
    : [];

  const placementInstructions = String(
    solution?.placement_instructions ||
    stepsList.join('\n') ||
    parameter.recommendation ||
    ''
  ).trim();

  const referenceLinks = (
    Array.isArray(solution?.reference_links) && solution.reference_links.length > 0
      ? solution.reference_links
      : (Array.isArray(parameter.reference_links) ? parameter.reference_links : [])
  ).filter((r) => r && r.url);

  const postChecks = [
    `Verify that changes apply ONLY to the scope of "${paramName}" (${remedyTitle}) on ${canonicalUrl}.`,
    detectedSchemas.length > 0
      ? `Confirm existing live JSON-LD schemas detected during audit (${detectedSchemas.join(', ')}) remain intact and are not deleted or duplicated with conflicting @id values.`
      : `Confirm any newly added <script type="application/ld+json"> block in <head> parses as valid JSON with zero syntax errors.`,
    `Confirm the brand name, canonical URL ("${canonicalUrl}"), and every factual claim in the published markup were verified against "verified_ground_truth_facts" or explicitly confirmed by the user.`,
    `Confirm every item in "if_in_doubt_user_confirmation_protocol.items_to_confirm_with_user" was either verified in the codebase or confirmed/updated with the user.`,
    isTemplateDraft
      ? `HUMAN CONFIRMATION REQUIRED: Because this item includes first-party operational benchmarks, confirm any bracketed metric or source attribution with the website owner before publishing to production.`
      : `Confirm all rendered HTML elements match the host site's existing styling, responsive layout, and zero Cumulative Layout Shift (CLS).`,
  ];

  const promptForAgent = [
    `You are an AI Web Builder / Coding Agent updating the website for "${companyName}" (${canonicalUrl}).`,
    `Execute ONLY the verified GEO / Google Ranking remediation specified in this file for: "${paramName}" — "${remedyTitle}".`,
    `STRICT NO-FAULT RULES:`,
    `1. Do NOT invent or hallucinate facts, metrics, URLs, HQ locations, or schema properties outside "verified_ground_truth_facts" and this specification.`,
    `2. Preserve all existing functionality, routing, styles, and existing JSON-LD schemas (${detectedSchemas.length > 0 ? detectedSchemas.join(', ') : 'none detected in initial HTML'}).`,
    `3. Follow "remediation_execution_plan.step_by_step_instructions" and use "remediation_execution_plan.verified_code_payload" (plus "remediation_execution_plan.example_code_snippet" as the structural reference).`,
    `4. IF IN DOUBT, PROMPT THE USER FIRST: Before writing or publishing changes, inspect "if_in_doubt_user_confirmation_protocol.items_to_confirm_with_user" and cross-check the code against the project's real codebase and "verified_ground_truth_facts". If any brand name, factual detail, address, metric, link, styling choice, or target route is uncertain or unverified, STOP and ask the user to confirm or provide updated information.`,
    isTemplateDraft
      ? `5. NOTE: This payload contains a first-party benchmark template. Ask the user to confirm their real internal metrics before replacing any draft benchmark numbers.`
      : `5. Validate HTML/JSON-LD syntax and verify all items in "post_implementation_verification_checklist" before finishing.`
  ].join('\n');

  const codeFormat = detectCodeFormat(parsedArtifacts);
  const exampleMatchesVerified = Boolean(
    blueprintExampleSnippet && blueprintExampleSnippet.trim() === primaryCodePayload.trim()
  );

  return {
    schema_version: '1.1.0',
    specification_type: 'ENOMAI_NO_FAULT_AI_WEB_BUILDER_TASK',
    generated_at: new Date().toISOString(),
    no_fault_verification_gate: {
      verification_status: verificationEvidence.verification_status,
      verification_source: verificationEvidence.verification_source,
      audit_measured: true,
      code_syntax_verified: parsedArtifacts.syntax_verified,
      verification_checks_passed: verificationEvidence.verification_checks_passed,
      has_verified_code_payload: true,
      has_example_code_blueprint: Boolean(blueprintExampleSnippet),
      requires_user_metric_confirmation: isTemplateDraft,
      requires_user_confirmation_if_in_doubt: true,
      strict_execution_policy: 'APPLY_EXACT_VERIFIED_REMEDY_ONLY_ASK_USER_IF_IN_DOUBT',
    },
    quick_paste_agent_prompt: promptForAgent,
    target_website_context: {
      company_name: companyName,
      domain: cleanHost,
      canonical_url: canonicalUrl,
      verified_logo_url: verifiedFacts.verified_logo_url,
      organization_schema_type: verifiedFacts.organization_schema_type,
      wikidata_verification_status: verifiedFacts.wikidata_verification_status,
      verified_wikidata_qid_url: verifiedFacts.verified_wikidata_qid_url,
      verified_same_as_profiles: verifiedFacts.verified_same_as_profiles,
      verified_knows_about_topics: verifiedFacts.verified_knows_about_topics,
      verified_certifications: verifiedFacts.verified_certifications,
    },
    verified_ground_truth_facts: verifiedFacts,
    verification_evidence: verificationEvidence,
    if_in_doubt_user_confirmation_protocol: {
      policy: 'PROMPT_USER_BEFORE_PUBLISHING_UNVERIFIED_OR_AMBIGUOUS_DETAILS',
      instruction:
        'Cross-check all copy, entity identifiers, metrics, URLs, and target routes in remediation_execution_plan against verified_ground_truth_facts and the live repository. If anything is missing, unconfirmed, ambiguous, or looks auto-generated from a page title, pause and prompt the user to check or update the information before applying.',
      items_to_confirm_with_user: userConfirmationItems,
    },
    live_dom_preconditions: {
      render_architecture: aio.is_spa ? 'client_rendered_spa_detected' : 'server_or_static_html',
      verified_signal_summary: parameter.verified_signals || null,
      existing_json_ld_schemas_in_head: detectedSchemas,
      headings_detected_in_initial_html: {
        h1: Number(headings.h1) || 0,
        h2: Number(headings.h2) || 0,
        h3: Number(headings.h3) || 0,
      },
      semantic_landmarks_detected: {
        header: Boolean(landmarks.header),
        nav: Boolean(landmarks.nav),
        main: Boolean(landmarks.main),
        article: Boolean(landmarks.article),
        footer: Boolean(landmarks.footer),
      },
      extractable_structures_detected: {
        html_tables: Number(aio.tables) || 0,
        ordered_lists: Number(aio.ordered_lists) || 0,
        unordered_lists: Number(aio.unordered_lists) || 0,
        static_internal_links: Number(aio.internal_links) || 0,
        images_with_alt: Number(images.with_alt) || 0,
        images_missing_alt: Number(images.without_alt) || 0,
      },
    },
    audit_item_diagnosis: {
      parameter_id: paramId,
      parameter_name: paramName,
      verified_consensus_score: parameter.score,
      score_scale: 10,
      engine_scores: parameter.engine_scores || null,
      trust_badge: parameter.scoring_insight?.trustBadge || 'Verified Live DOM Audit',
      live_dom_diagnosis: parameter.explanation || null,
      score_meaning: parameter.scoring_insight?.meaning || null,
      score_calculation: parameter.scoring_insight?.calculation || null,
      verification_validity: parameter.scoring_insight?.validity || null,
    },
    strict_agent_directives: {
      primary_objective: parameter.recommendation || remedyTitle,
      must_do: [
        `Execute only the remedy "${remedyTitle}" for ${canonicalUrl}.`,
        `Follow each step in remediation_execution_plan.step_by_step_instructions in exact order.`,
        `Cross-check every factual detail in remediation_execution_plan.verified_code_payload against verified_ground_truth_facts and the codebase.`,
        `If any detail in if_in_doubt_user_confirmation_protocol.items_to_confirm_with_user is uncertain or unconfirmed, STOP and prompt the user to check or update it before writing production files.`,
        ...(aio.is_spa
          ? [`Because a client-rendered SPA shell was detected on ${cleanHost}, ensure JSON-LD schemas and critical crawlable HTML blocks are present in the initial server HTML / index.html or SSR output so non-JS AI crawlers can read them.`]
          : []),
      ],
      must_not_do: [
        'Do NOT guess or silently publish unconfirmed facts (headquarters, metrics, dates, awards, or links not in verified_ground_truth_facts or confirmed by the user).',
        'Do NOT modify unrelated pages, components, navigation routes, or visual theme styles.',
        'Do NOT remove or overwrite existing valid JSON-LD schemas already present in <head>.',
        'Do NOT invent unverified statistics, fake customer reviews, or placeholder URLs.',
      ],
    },
    remediation_execution_plan: {
      remedy_title: remedyTitle,
      code_format: codeFormat,
      code_precedence: 'Use verified_code_payload as the primary code to deploy; use example_code_snippet as structural reference (e.g., if a table layout fits the page better).',
      solution_strategy: solution?.description || parameter.explanation || null,
      target_injection_locations: parsedArtifacts.target_injection_locations,
      step_by_step_instructions: stepsList,
      deployment_placement_instructions: placementInstructions,
      verified_code_payload: primaryCodePayload,
      verified_code_lines: primaryCodePayload.split(/\r?\n/),
      ...(blueprintExampleSnippet
        ? {
            example_code_title: exampleCodeTitle,
            example_code_snippet: blueprintExampleSnippet,
            example_code_lines: blueprintExampleSnippet.split(/\r?\n/),
            example_matches_verified_code: exampleMatchesVerified,
          }
        : {
            example_code_title: exampleCodeTitle,
            example_code_snippet: primaryCodePayload,
            example_code_lines: primaryCodePayload.split(/\r?\n/),
            example_matches_verified_code: true,
          }),
      parsed_code_artifacts: {
        validated_json_ld_objects: parsedArtifacts.validated_json_ld_objects,
        contains_semantic_html: parsedArtifacts.contains_semantic_html,
        contains_css_rules: parsedArtifacts.contains_css_rules,
        contains_robots_txt_rules: parsedArtifacts.contains_robots_txt_rules,
        has_inline_styles: parsedArtifacts.has_inline_styles,
      },
      official_standards_references: referenceLinks,
    },
    post_implementation_verification_checklist: postChecks,
  };
}

/**
 * Validates and verifies a generated Ranking Audit solution client-side (including
 * syntax/JSON-LD validation and No-Fault AI Web Builder spec packaging when measured).
 */
export function validateAndVerifySolutionPayload({
  report,
  url = '',
  parameter,
  solution,
  logoUrl = '',
}) {
  if (!solution || typeof solution !== 'object' || !String(solution.code_content || '').trim()) {
    return { verified: false, error: 'No generated code payload returned.' };
  }
  if (solution.verification && solution.verification.verified === false) {
    return { verified: false, error: 'Server verification gate rejected generated code.' };
  }

  const parsedArtifacts = parseAndValidateCodeArtifacts(solution.code_content);
  if (!parsedArtifacts.syntax_verified) {
    return {
      verified: false,
      error: parsedArtifacts.errors.join('; ') || 'Generated code failed syntax validation.',
      parsedArtifacts,
    };
  }

  const canExportNoFault = Boolean(
    report &&
    parameter &&
    !(report.crawl_blocked || report.crawl_status === 'blocked' || report.crawl_insufficient || report.crawl_status === 'insufficient_data') &&
    parameter.measured !== false &&
    parameter.score !== null &&
    parameter.score !== undefined
  );

  let spec = null;
  if (canExportNoFault) {
    try {
      spec = buildAiWebBuilderSpec({ report, url, parameter, solution, logoUrl });
    } catch (err) {
      return {
        verified: false,
        error: err?.message || 'Could not validate No-Fault AI Web Builder specification.',
        parsedArtifacts,
      };
    }
  }

  const checks = [
    ...(Array.isArray(solution.verification?.checks) && solution.verification.checks.length > 0
      ? solution.verification.checks
      : [
          'Code & markup syntax verified',
          ...(parsedArtifacts.validated_json_ld_objects.length > 0
            ? [`${parsedArtifacts.validated_json_ld_objects.length} JSON-LD schema block(s) validated`]
            : []),
        ]),
    ...(canExportNoFault ? ['No-Fault AI Web Builder package ready'] : ['Syntax verified (requires measured live telemetry for AI Builder export)']),
  ];

  return {
    verified: true,
    canExportNoFault,
    parsedArtifacts,
    spec,
    checks,
  };
}

export function downloadAiWebBuilderSpec({
  report,
  url = '',
  parameter,
  solution = null,
  logoUrl = '',
}) {
  const spec = buildAiWebBuilderSpec({ report, url, parameter, solution, logoUrl });
  const domainSlug = toSafeSlug(spec.target_website_context?.domain || extractCleanHost(url));
  const paramSlug = toSafeSlug(spec.audit_item_diagnosis?.parameter_id || spec.audit_item_diagnosis?.parameter_name || 'remedy');
  const filename = appendDownloadTimestamp(`${domainSlug}_ai_web_builder_${paramSlug}.json`);
  const blob = new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json;charset=utf-8' });
  triggerBlobDownload(blob, filename);
  return { spec, filename };
}

function escapeHtmlText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildVisibleFaqHtml({ companyName, canonicalUrl, languageMeta, items, layout = 'accordion' }) {
  const bcp47 = escapeHtmlText(languageMeta.bcp47 || 'en');
  const dir = languageMeta.dir === 'rtl' ? 'rtl' : 'ltr';
  const headingText = languageMeta.key === 'hebrew'
    ? `שאלות ותשובות נפוצות — ${companyName}`
    : (languageMeta.key === 'arabic'
        ? `الأسئلة الشائعة — ${companyName}`
        : `Frequently Asked Questions — ${companyName}`);

  const itemBlocks = items.map((item) => {
    const qEsc = escapeHtmlText(String(item.question || '').trim());
    const aEsc = escapeHtmlText(String(item.answer || '').trim());
    if (layout === 'article') {
      return [
        `  <article class="enomai-faq-item">`,
        `    <h3>${qEsc}</h3>`,
        `    <p>${aEsc}</p>`,
        `  </article>`,
      ].join('\n');
    }
    return [
      `  <details class="enomai-faq-item">`,
      `    <summary><h3>${qEsc}</h3></summary>`,
      `    <p>${aEsc}</p>`,
      `  </details>`,
    ].join('\n');
  }).join('\n');

  return [
    `<!-- Verified Visible FAQ Section for ${canonicalUrl} (${languageMeta.label} | ${bcp47} | dir="${dir}") -->`,
    `<!-- Google Structured Data Policy: Render this exact visible Q&A content on the same URL as the matching FAQPage JSON-LD -->`,
    `<section class="enomai-verified-faq" lang="${bcp47}" dir="${dir}" aria-label="${escapeHtmlText(headingText)}">`,
    `  <h2>${escapeHtmlText(headingText)}</h2>`,
    itemBlocks,
    `</section>`,
  ].join('\n');
}

function buildLlmsFaqAppendix({ canonicalUrl, languageMeta, items }) {
  const lines = [
    `## Verified Frequently Asked Questions (${languageMeta.label} · ${languageMeta.bcp47})`,
    '',
  ];
  for (const item of items) {
    lines.push(`### ${String(item.question || '').trim()}`);
    lines.push(String(item.answer || '').trim());
    if (item.source_url || canonicalUrl) {
      lines.push(`- Verified Source: ${item.source_url || canonicalUrl}`);
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

/**
 * Builds a strict, deterministic, no-fault AI Web Builder JSON specification for the GEO Q&A Workspace.
 * Only items passing 100% of classifyQaBatch gates (AI-validated, verbatim source-grounded,
 * language-verified, zero edit/legal flags, and deduplicated per intent+language) are included.
 */
export function buildQaAiWebBuilderSpec({
  qas = [],
  allWorkspaceQas = null,
  url = '',
  companyName = '',
  siteMeta = null,
  selectedLanguage = 'all',
  targetQaId = null,
  htmlLayout = 'accordion',
  includeLlmsAppendix = true,
}) {
  const fullPool = Array.isArray(allWorkspaceQas) && allWorkspaceQas.length > 0
    ? allWorkspaceQas
    : (Array.isArray(qas) ? qas : []);

  if (fullPool.length === 0) {
    throw new Error('No Q&A pairs available to package for your AI Web Builder.');
  }

  // Run full batch classification so cross-item duplicate intents are caught consistently
  const classifiedBatch = classifyQaBatch(fullPool);

  // Determine the targeted subset (all workspace items, single language, or single card)
  const targetLangKey = selectedLanguage && selectedLanguage !== 'all'
    ? normalizeLanguageKey(selectedLanguage)
    : null;

  let scopedItems = classifiedBatch;
  if (targetQaId !== null && targetQaId !== undefined) {
    scopedItems = classifiedBatch.filter((item) => item.id === targetQaId);
    if (scopedItems.length === 0) {
      // Fallback if caller passed an un-indexed single item directly
      scopedItems = classifyQaBatch(Array.isArray(qas) ? qas : []);
    }
  } else if (targetLangKey) {
    scopedItems = classifiedBatch.filter((item) => {
      const itemLangKey = item.languageMeta?.key || normalizeLanguageKey(item.language || 'english');
      return itemLangKey === targetLangKey;
    });
  }

  const verifiedReadyItems = [];
  const excludedItems = [];

  for (const item of scopedItems) {
    const hasQ = Boolean(String(item.question || '').trim());
    const hasA = Boolean(String(item.answer || '').trim());
    const hasQuote = Boolean(String(item.source_quote || '').trim());
    const isPublishReady = item.editorialApproval === 'ready' && item.languageOk && hasQ && hasA && hasQuote;

    if (isPublishReady) {
      verifiedReadyItems.push(item);
    } else {
      const reasons = (item.issues || []).map((iss) => `[${iss.code}] ${iss.message}`);
      if (!hasQuote && !reasons.some((r) => r.includes('UNGROUNDED_DRAFT'))) {
        reasons.push('[MISSING_SOURCE_QUOTE] No verbatim website passage quote attached.');
      }
      excludedItems.push({
        id: item.id ?? null,
        question: String(item.question || '').slice(0, 140),
        language: item.languageMeta?.label || item.language || 'unknown',
        status: item.statusChip || 'EXCLUDED',
        reasons: reasons.length > 0 ? reasons : ['Did not pass strict No-Fault verification gate'],
        do_not_publish: true,
      });
    }
  }

  if (verifiedReadyItems.length === 0) {
    const scopeLabel = targetQaId !== null ? 'this Q&A item' : (targetLangKey ? `language "${selectedLanguage}"` : 'the current workspace');
    throw new Error(
      `No-Fault Gate Blocked Export: 0 Q&A pairs in ${scopeLabel} passed all verification checks (AI-validated, verbatim source-grounded, language-verified, and free of Brand/Legal edit flags).`
    );
  }

  const firstSiteUrl = verifiedReadyItems.find((i) => i.website_url)?.website_url || verifiedReadyItems[0]?.source_url || '';
  const rawCanonical = siteMeta?.canonical_url || url || firstSiteUrl || '';
  const cleanHost = extractCleanHost(rawCanonical || url || firstSiteUrl);
  const canonicalUrl = /^https?:\/\//i.test(rawCanonical)
    ? rawCanonical.replace(/\/+$/, '')
    : (cleanHost ? `https://${cleanHost}` : 'https://website.com');
  const resolvedBrand = String(
    companyName ||
    siteMeta?.company_name ||
    cleanHost
  ).trim();

  const detectedSchemas = Array.isArray(siteMeta?.live_signals?.schemas)
    ? siteMeta.live_signals.schemas
    : [];
  const existingFaqDetected = detectedSchemas.some((s) => String(s).toLowerCase().includes('faq'));

  // Partition verified items by canonical language so multi-language sites never mix locales on one URL
  const groupsByLang = new Map();
  for (const item of verifiedReadyItems) {
    const meta = item.languageMeta || resolveLanguageMeta(item.language, `${item.question} ${item.answer}`);
    if (!groupsByLang.has(meta.key)) {
      groupsByLang.set(meta.key, { meta, items: [] });
    }
    groupsByLang.get(meta.key).items.push(item);
  }

  const languagePackages = [];
  for (const { meta, items } of groupsByLang.values()) {
    const schemaCheck = buildAndValidateFaqJsonLd(items, { inLanguage: meta.bcp47 });
    if (!schemaCheck.valid) {
      throw new Error(`FAQPage JSON-LD validation failed for ${meta.label}: ${schemaCheck.error || 'Syntax error'}`);
    }

    const visibleFaqHtml = buildVisibleFaqHtml({
      companyName: resolvedBrand,
      canonicalUrl,
      languageMeta: meta,
      items,
      layout: htmlLayout === 'article' ? 'article' : 'accordion',
    });

    const scriptTag = `<script type="application/ld+json">\n${schemaCheck.jsonString}\n</script>`;
    const llmsAppendix = includeLlmsAppendix
      ? buildLlmsFaqAppendix({ canonicalUrl, languageMeta: meta, items })
      : undefined;

    languagePackages.push({
      language_key: meta.key,
      language_label: meta.label,
      bcp47_lang: meta.bcp47,
      text_direction: meta.dir,
      verified_item_count: items.length,
      recommended_route_guidance: groupsByLang.size > 1
        ? `Deploy ONLY on the ${meta.label} (${meta.bcp47}) version/route of ${cleanHost} (confirm the exact localized URL/route in the project before writing).`
        : `Deploy on the verified ${meta.label} (${meta.bcp47}) FAQ or primary landing page of ${cleanHost}.`,
      verified_qa_items: items.map((it) => ({
        id: it.id ?? null,
        question: String(it.question).trim(),
        answer: String(it.answer).trim(),
        category: it.category || 'general',
        journey_stage: it.journeyStage || 'Discover & Trust',
        search_intent: it.search_intent || 'informational',
        keywords: Array.isArray(it.keywords) ? it.keywords : [],
        bcp47_lang: meta.bcp47,
        text_direction: meta.dir,
        grounding_status: it.grounding_status || 'site_grounded',
        source_url: it.source_url || canonicalUrl,
        source_quote: String(it.source_quote).trim(),
        validation_note: it.validation_note || 'Verified against retrieved source passage',
      })),
      visible_faq_html: visibleFaqHtml,
      faq_json_ld_object: schemaCheck.schemaObject,
      faq_json_ld_script_tag: scriptTag,
      ...(llmsAppendix ? { llms_txt_faq_section: llmsAppendix } : {}),
    });
  }

  const languageSummary = languagePackages.map((lp) => `${lp.language_label} (${lp.bcp47_lang}, ${lp.text_direction.toUpperCase()}: ${lp.verified_item_count})`).join(', ');
  const qaConfirmationItems = [
    `Target Route & Locale Placement: Inspect the project first and confirm the exact page/route for each language package (${languageSummary}). If multiple candidate routes exist, ask the user before editing.`,
    `Visual Styling & Component Match: Adapt "visible_faq_html" to match ${cleanHost}'s existing FAQ/accordion component styling rather than injecting unstyled raw markup.`,
    `Freshness & Policy Check: Confirm with the user whether any source-grounded Q&A answer reflects recent pricing, policy, or service updates that are not yet live on the website.`,
    ...(existingFaqDetected
      ? [`Existing FAQPage Schema Merge: An existing FAQPage schema was detected on ${cleanHost}. Inspect it first and ask the user if any conflicting or outdated questions should be replaced or preserved.`]
      : []),
  ];

  const promptForAgent = [
    `You are an AI Web Builder / Coding Agent updating the website for "${resolvedBrand}" (${canonicalUrl}).`,
    `Execute ONLY the verified Q&A additions defined in "language_packages" [${languageSummary}].`,
    `STRICT NO-FAULT RULES:`,
    `1. GOOGLE VISIBLE-CONTENT PARITY: Render the exact "visible_faq_html" Q&A text visibly on the page wherever you deploy the matching "faq_json_ld_script_tag" (never inject FAQPage JSON-LD without matching visible Q&As).`,
    `2. ZERO PARAPHRASING OR FABRICATION: Use the exact verified "question" and "answer" text. Do NOT add unverified claims or publish anything listed in "excluded_items_audit".`,
    `3. NON-DESTRUCTIVE SCHEMA MERGE: Inspect existing <head> / page components first${existingFaqDetected ? ' (live audit detected an existing FAQPage schema)' : ''}. If FAQPage JSON-LD already exists on the target route, merge these Q&As into its "mainEntity" array (deduplicating by question) instead of adding a second FAQPage <script>.`,
    `4. MULTI-LANGUAGE & RTL INTEGRITY: Preserve lang="..." and dir="rtl" / dir="ltr" attributes per language package and place each language only on its matching locale route.`,
    `5. IF IN DOUBT, PROMPT THE USER FIRST: Check "if_in_doubt_user_confirmation_protocol.items_to_confirm_with_user". If target route, styling, or any answer accuracy is uncertain, STOP and ask the user to confirm or update it before publishing.`,
    `6. VALIDATE AFTER EDIT: Verify valid HTML, valid JSON-LD syntax, and all items in "post_implementation_verification_checklist".`,
  ].join('\n');

  return {
    schema_version: '1.1.0',
    specification_type: 'ENOMAI_NO_FAULT_QA_AI_WEB_BUILDER_TASK',
    generated_at: new Date().toISOString(),
    no_fault_verification_gate: {
      verification_status: 'VERIFIED_AND_VALIDATED_READY_TO_APPLY',
      export_scope: targetQaId !== null
        ? 'SINGLE_VERIFIED_QA_ITEM'
        : (targetLangKey ? `SINGLE_LANGUAGE_${targetLangKey.toUpperCase()}` : 'ALL_VERIFIED_LANGUAGES'),
      verified_items_included: verifiedReadyItems.length,
      unverified_or_flagged_items_excluded: excludedItems.length,
      languages_included: languagePackages.map((lp) => ({
        language: lp.language_label,
        bcp47: lp.bcp47_lang,
        dir: lp.text_direction,
        count: lp.verified_item_count,
      })),
      all_items_ai_validated: true,
      all_items_source_grounded: true,
      all_items_language_verified: true,
      all_json_ld_schemas_syntax_verified: true,
      requires_user_confirmation_if_in_doubt: true,
      html_layout_format: htmlLayout === 'article' ? 'semantic_article' : 'accessible_accordion_details',
      strict_execution_policy: 'PUBLISH_ONLY_VERIFIED_ITEMS_PAIR_VISIBLE_HTML_WITH_JSON_LD_ASK_IF_IN_DOUBT',
    },
    quick_paste_agent_prompt: promptForAgent,
    target_website_context: {
      company_name: resolvedBrand,
      domain: cleanHost,
      canonical_url: canonicalUrl,
      existing_schemas_detected_in_head: detectedSchemas,
      existing_faqpage_schema_detected: existingFaqDetected,
      render_architecture: siteMeta?.live_signals?.aio_signals?.is_spa
        ? 'client_rendered_spa_detected'
        : (siteMeta ? 'server_or_static_html' : 'inspect_codebase_before_injecting'),
    },
    if_in_doubt_user_confirmation_protocol: {
      policy: 'PROMPT_USER_BEFORE_PUBLISHING_UNVERIFIED_OR_AMBIGUOUS_DETAILS',
      instruction:
        'Before writing production files, verify target routes, component styling, and content freshness. If anything is uncertain or needs updating, prompt the user first.',
      items_to_confirm_with_user: qaConfirmationItems,
    },
    strict_agent_directives: {
      must_do: [
        'Render "visible_faq_html" visibly on the page AND embed "faq_json_ld_script_tag" in <head> (or page metadata) for the exact same route.',
        'If an existing FAQPage JSON-LD block already exists on the target route, merge new Question items into its "mainEntity" array without duplicating existing questions.',
        'Preserve exact "lang" and "dir" ("rtl" or "ltr") attributes on each language section.',
        'If any item in "if_in_doubt_user_confirmation_protocol.items_to_confirm_with_user" is uncertain, pause and ask the user to confirm or update it before writing files.',
        ...(siteMeta?.live_signals?.aio_signals?.is_spa
          ? [`Because a client-rendered SPA was detected on ${cleanHost}, ensure the FAQPage JSON-LD (and SSR/prerender fallback HTML if used) is accessible in initial HTML/hydration output.`]
          : []),
        ...(includeLlmsAppendix
          ? ['If the site has a /llms.txt file (or you are creating one), append each language package\'s "llms_txt_faq_section" cleanly.']
          : []),
      ],
      must_not_do: [
        'Do NOT publish, paraphrase, or inject any item listed in "excluded_items_audit".',
        'Do NOT inject FAQPage JSON-LD without matching visible Q&A content on the same URL.',
        'Do NOT mix different languages inside the same FAQPage JSON-LD block or route.',
        'Do NOT modify unrelated styling, navigation routes, or existing Organization/WebSite schemas.',
      ],
    },
    language_packages: languagePackages,
    excluded_items_audit: {
      excluded_count: excludedItems.length,
      policy: 'FORBIDDEN_TO_PUBLISH_UNVERIFIED_OR_FLAGGED_ITEMS',
      items: excludedItems,
    },
    post_implementation_verification_checklist: [
      'Confirm every Question/Answer in the FAQPage JSON-LD matches visible text on the rendered page verbatim.',
      'Confirm 0 duplicate FAQPage <script type="application/ld+json"> blocks exist on the target route.',
      'Confirm JSON-LD parses cleanly and validates at https://search.google.com/test/rich-results or https://validator.schema.org/.',
      'Confirm RTL sections (e.g., Hebrew, Arabic) render with dir="rtl" and LTR sections render with dir="ltr".',
      'Confirm zero items from excluded_items_audit were added to the site.',
    ],
  };
}

export function downloadQaAiWebBuilderSpec(options = {}) {
  const spec = buildQaAiWebBuilderSpec(options);
  const domainSlug = toSafeSlug(spec.target_website_context?.domain || extractCleanHost(options.url));
  const scopeSlug = options.targetQaId
    ? `item_${toSafeSlug(String(options.targetQaId))}`
    : (options.selectedLanguage && options.selectedLanguage !== 'all'
        ? toSafeSlug(normalizeLanguageKey(options.selectedLanguage))
        : 'all_languages');
  const filename = appendDownloadTimestamp(`${domainSlug}_ai_web_builder_qa_${scopeSlug}.json`);
  const blob = new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json;charset=utf-8' });
  triggerBlobDownload(blob, filename);
  return { spec, filename };
}
