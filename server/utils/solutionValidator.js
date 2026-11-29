/**
 * Validates and verifies generated GEO / Google Ranking remediation code before
 * returning it to the client or packaging it for AI Web Builders.
 */

const FORBIDDEN_PLACEHOLDER_PATTERNS = [
  /\bYOUR_[A-Z0-9_]{2,}\b/,
  /\bINSERT_[A-Z0-9_]{2,}\b/,
  /\bREPLACE_WITH_[A-Z0-9_]{2,}\b/,
  /\bexample\.com\b/i,
  /\bsampleblog\.org\b/i,
  /\bplaceholder\.com\b/i,
  /\blorem\s+ipsum\b/i,
  /\b123\s+Main\s+St(?:reet)?\b/i,
  /\[Your\s+(?:Company|Brand|Domain|Website|Logo|Phone|Email)\]/i,
];

const AIRLINE_LEAKAGE_PATTERN = /\/mileageplus|\/baggage|\bfrequent\s+flyer\b/i;

export function stripMarkdownCodeFences(raw = '') {
  const trimmed = String(raw || '').trim();
  const fencedMatch = trimmed.match(/^```(?:html|json|jsonld|css|txt|markdown|md)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
  return fencedMatch ? fencedMatch[1].trim() : trimmed;
}

export function extractCleanDomainHost(rawUrl = '') {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
    return new URL(withProto).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return s.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0].toLowerCase();
  }
}

export function inferRankingParamId(paramId = '', actionItem = '') {
  const direct = String(paramId || '').trim().toLowerCase();
  const VALID_IDS = new Set([
    'aio_extractability',
    'information_gain',
    'eeat_knowledge_graph',
    'search_intent_depth',
    'core_web_vitals',
    'technical_crawlability',
    'internal_architecture',
    'keyword_entity_vectors',
    'mobile_usability',
    'structured_schema',
  ]);
  if (VALID_IDS.has(direct)) return direct;

  const lower = String(actionItem || '').toLowerCase();
  if (
    lower.includes('internal') ||
    lower.includes('link equity') ||
    lower.includes('anchor') ||
    lower.includes('hub-and-spoke') ||
    (lower.includes('breadcrumb') && !lower.includes('unified') && !lower.includes('structured schema'))
  ) {
    return 'internal_architecture';
  }
  if (lower.includes('ai overview') || lower.includes('aio') || lower.includes('extractability') || lower.includes('45-word')) {
    return 'aio_extractability';
  }
  if (lower.includes('information gain') || lower.includes('original data') || lower.includes('benchmark')) {
    return 'information_gain';
  }
  if (lower.includes('search intent') || lower.includes('conversational') || lower.includes('sub-question') || lower.includes('q&a')) {
    return 'search_intent_depth';
  }
  if (lower.includes('vitals') || lower.includes('inp') || lower.includes('responsiveness') || lower.includes('content-visibility')) {
    return 'core_web_vitals';
  }
  if (lower.includes('crawlability') || lower.includes('indexation') || lower.includes('robots') || lower.includes('landmark')) {
    return 'technical_crawlability';
  }
  if (lower.includes('keyword') || lower.includes('entity vector') || lower.includes('knowsabout') || lower.includes('h1-h3') || lower.includes('align h1')) {
    return 'keyword_entity_vectors';
  }
  if (lower.includes('mobile') || lower.includes('layout stability') || lower.includes('cls') || lower.includes('alt text') || lower.includes('viewport')) {
    return 'mobile_usability';
  }
  if (lower.includes('e-e-a-t') || lower.includes('eeat') || lower.includes('knowledge graph') || lower.includes('wikidata') || lower.includes('sameas')) {
    return 'eeat_knowledge_graph';
  }
  if (lower.includes('unified') || lower.includes('structured schema') || lower.includes('rich results') || lower.includes('website')) {
    return 'structured_schema';
  }
  return 'structured_schema';
}

export function validateAndVerifyActionSolution(solution, {
  paramId = '',
  actionItem = '',
  url = '',
  companyName = '',
  canonicalUrl = '',
} = {}) {
  if (!solution || typeof solution !== 'object') {
    return { valid: false, errors: ['Missing solution payload'] };
  }

  const resolvedParamId = inferRankingParamId(paramId, actionItem);
  const cleanedCode = stripMarkdownCodeFences(solution.code_content || '');
  const errors = [];

  if (!cleanedCode || cleanedCode.length < 20) {
    errors.push('Generated code payload is empty or too short');
  }

  // Check balanced <script> and <style> tags
  const scriptOpenCount = (cleanedCode.match(/<script\b[^>]*>/gi) || []).length;
  const scriptCloseCount = (cleanedCode.match(/<\/script>/gi) || []).length;
  if (scriptOpenCount !== scriptCloseCount) {
    errors.push('Unbalanced <script> / </script> tags');
  }
  const styleOpenCount = (cleanedCode.match(/<style\b[^>]*>/gi) || []).length;
  const styleCloseCount = (cleanedCode.match(/<\/style>/gi) || []).length;
  if (styleOpenCount !== styleCloseCount) {
    errors.push('Unbalanced <style> / </style> tags');
  }

  // Validate embedded or standalone JSON-LD blocks
  const jsonLdBlocks = [];
  const scriptRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRegex.exec(cleanedCode)) !== null) {
    const inner = String(match[1] || '').trim();
    if (!inner) {
      errors.push('Empty JSON-LD <script> block');
      continue;
    }
    try {
      const parsed = JSON.parse(inner);
      if (!parsed || typeof parsed !== 'object') {
        errors.push('JSON-LD block must parse to an object or array');
      } else {
        const ctx = parsed['@context'];
        const hasValidContext = typeof ctx === 'string' && /schema\.org/i.test(ctx);
        const hasTypeOrGraph = Boolean(parsed['@type']) || (Array.isArray(parsed['@graph']) && parsed['@graph'].length > 0);
        if (!hasValidContext || !hasTypeOrGraph) {
          errors.push('JSON-LD block missing valid Schema.org @context or @type/@graph');
        } else {
          jsonLdBlocks.push(parsed);
        }
      }
    } catch (err) {
      errors.push(`Invalid JSON-LD syntax: ${err?.message || 'parse error'}`);
    }
  }

  if (jsonLdBlocks.length === 0 && (cleanedCode.startsWith('{') || cleanedCode.startsWith('['))) {
    try {
      const parsed = JSON.parse(cleanedCode);
      if (parsed && typeof parsed === 'object') {
        jsonLdBlocks.push(parsed);
      }
    } catch (err) {
      errors.push(`Invalid JSON payload syntax: ${err?.message || 'parse error'}`);
    }
  }

  // Check forbidden dummy placeholders (intentional [ADD YOUR ...] draft slots are allowed for template drafts)
  for (const re of FORBIDDEN_PLACEHOLDER_PATTERNS) {
    if (re.test(cleanedCode)) {
      errors.push(`Contains unverified placeholder matching ${re}`);
      break;
    }
  }

  if (resolvedParamId === 'information_gain') {
    const infoGainForbiddenPatterns = [
      { re: /verified key facts/i, msg: 'Information Gain draft cannot claim "Verified Key Facts"' },
      { re: /source:\s*[^<\n]{0,80}official data/i, msg: 'Information Gain draft cannot fabricate an "official data" source line' },
      { re: /last verified\s*[:\s]/i, msg: 'Information Gain draft cannot stamp an unverified "last verified" date' },
      { re: /free trial offered on all/i, msg: 'Information Gain draft cannot invent unverified trial terms' },
      { re: /\b\d+\+?\s*(?:regional offices|offices worldwide|countries|customers|clients|employees)\b/i, msg: 'Information Gain draft cannot invent ungrounded organizational counts' },
    ];
    for (const { re, msg } of infoGainForbiddenPatterns) {
      if (re.test(cleanedCode)) {
        errors.push(msg);
        break;
      }
    }
  }

  const cleanHost = extractCleanDomainHost(canonicalUrl || url);
  const isAirlineDomain = /united|airline|airways|flight|aviation|delta|lufthansa|elal/i.test(cleanHost);
  if (!isAirlineDomain && AIRLINE_LEAKAGE_PATTERN.test(cleanedCode)) {
    errors.push('Contains cross-industry airline template leakage');
  }

  // Parameter-specific structural checks so every ranking audit item yields deployable artifacts
  if (resolvedParamId === 'internal_architecture') {
    const hasNavOrAnchor = /<nav\b|<a\s+href=/i.test(cleanedCode);
    const hasBreadcrumb = /BreadcrumbList/i.test(cleanedCode) && jsonLdBlocks.length > 0;
    if (!hasNavOrAnchor || !hasBreadcrumb) {
      errors.push('Internal architecture remedy must include both crawlable navigation HTML and valid BreadcrumbList JSON-LD');
    }
  } else if (resolvedParamId === 'search_intent_depth') {
    const hasQaHtml = /<(?:section|article|details|h2|h3)\b/i.test(cleanedCode);
    const hasFaqSchema = /FAQPage/i.test(cleanedCode) && jsonLdBlocks.length > 0;
    if (!hasQaHtml || !hasFaqSchema) {
      errors.push('Search intent remedy must include visible Q&A HTML and valid FAQPage JSON-LD');
    }
  } else if (resolvedParamId === 'eeat_knowledge_graph' || resolvedParamId === 'structured_schema') {
    if (jsonLdBlocks.length === 0) {
      errors.push('Schema/entity remedy must include at least one valid JSON-LD block');
    }
  } else if (resolvedParamId === 'technical_crawlability') {
    const hasRobotsOrLandmarks = /User-agent:/i.test(cleanedCode) || /<(?:header|nav|main|article|footer)\b/i.test(cleanedCode);
    if (!hasRobotsOrLandmarks) {
      errors.push('Technical crawlability remedy must include robots.txt directives or HTML5 landmarks');
    }
  } else if (resolvedParamId === 'aio_extractability') {
    const hasAnswerStructure = /<(?:section|article|table|ol|ul|p|h2)\b/i.test(cleanedCode);
    if (!hasAnswerStructure) {
      errors.push('AIO extractability remedy must include structured semantic HTML');
    }
  } else if (resolvedParamId === 'core_web_vitals') {
    const hasPerfArtifact = /content-visibility|<style\b|\bdefer\b|\basync\b|<img\b|width=/i.test(cleanedCode);
    if (!hasPerfArtifact) {
      errors.push('Core Web Vitals remedy must include script deferral, CSS containment, or sized image markup');
    }
  } else if (resolvedParamId === 'mobile_usability') {
    const hasMobileOrMedia = /<img\b|viewport|aspect-ratio|\balt=|width=/i.test(cleanedCode);
    if (!hasMobileOrMedia) {
      errors.push('Mobile usability remedy must include viewport, aspect-ratio, or accessible image markup');
    }
  }

  // Verify domain or brand grounding in code payload
  const brandToken = String(companyName || '').trim().toLowerCase();
  const brandRoot = brandToken.split(/[\s,|—-]+/)[0] || '';
  const hostRoot = cleanHost ? cleanHost.split('.')[0] : '';
  const lowerCode = cleanedCode.toLowerCase();
  const domainGrounded = Boolean(
    (cleanHost && lowerCode.includes(cleanHost)) ||
    (brandToken && brandToken.length >= 2 && lowerCode.includes(brandToken)) ||
    (brandRoot && brandRoot.length >= 3 && lowerCode.includes(brandRoot)) ||
    (hostRoot && hostRoot.length >= 3 && lowerCode.includes(hostRoot))
  );
  const requiresExplicitDomainGrounding =
    resolvedParamId !== 'core_web_vitals' && resolvedParamId !== 'mobile_usability';
  if (requiresExplicitDomainGrounding && !domainGrounded && cleanHost) {
    errors.push(`Code payload does not reference target domain (${cleanHost}) or brand`);
  }

  const isTemplateDraft = Boolean(
    solution.is_template_draft ||
    resolvedParamId === 'information_gain' ||
    /\[Insert your verified|\[ADD YOUR|\[ADD OFFICIAL|\[ADD SOURCE|DRAFT TEMPLATE:/i.test(cleanedCode)
  );

  const checks = [
    'Code & markup syntax verified',
    ...(jsonLdBlocks.length > 0 ? [`${jsonLdBlocks.length} Schema.org JSON-LD block(s) validated`] : []),
    ...(domainGrounded ? ['Canonical domain & brand entity grounded'] : ['Markup structure grounded']),
    isTemplateDraft
      ? 'Draft template structure checked (fill in your own verified figures before deploying)'
      : 'Zero dummy placeholders verified',
  ];

  return {
    valid: errors.length === 0,
    errors,
    cleanedCode,
    paramId: resolvedParamId,
    isTemplateDraft,
    jsonLdCount: jsonLdBlocks.length,
    domainGrounded,
    checks,
  };
}