import * as cheerio from 'cheerio';
import dns from 'node:dns/promises';

function getHostnameFromUrl(url) {
  try {
    const s = String(url || '').trim();
    const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
    return new URL(withProto).hostname;
  } catch {
    return (url || '').replace(/^https?:\/\//, '').split('/')[0];
  }
}

function cleanTitleToName(title, hostname) {
  if (!title) return null;
  let t = title.replace(/\s*[|\-·].*$/, '').trim();
  if (!t) t = hostname.replace(/^www\./, '');
  return t;
}

// Simple CSS Hex Color Regex
const HEX_COLOR_REGEX = /#(?:[0-9a-fA-F]{3,4}){1,2}\b/g;

// Common Parked Domain, Registrar Placeholder, Default Server, Unconfigured Platform & Domain-For-Sale keywords
const PARKED_DOMAIN_KEYWORDS = [
  'domain for sale',
  'buy this domain',
  'this domain is for sale',
  'domain is parked',
  'parked domain',
  'domain available for purchase',
  'inquire about this domain',
  'hugedomains',
  'sedo.com',
  'sedoparking',
  'afternic',
  'dan.com',
  'domainmarket',
  'domainfind',
  'domain is available',
  'buy domain',
  'godaddy.com/domain-parking',
  'parked free, courtesy of',
  'courtesy of godaddy',
  'this domain is registered at',
  'domain name is registered',
  'parkingcrew',
  'bodis.com',
  'domainers',
  'get this domain',
  'make an offer on this domain',
  'this web page is parked',
  'this domain has expired',
  'domain expired',
  'renew this domain',
  'default web site page',
  'cgi-sys/defaultwebpage.cgi',
  'cgi-sys/suspendedpage.cgi',
  'account suspended',
  'this account has been suspended',
  'welcome to nginx!',
  'apache2 ubuntu default page',
  'apache2 debian default page',
  'test page for the apache http server',
  "web server's default page",
  'future home of something quite cool',
  'website coming soon',
  'site is under construction',
  'sorry, this shop is currently unavailable',
  'to finish setting up your new web address, go to your domain settings',
  "looks like this domain isn't connected to a website yet",
  "this domain isn't connected to a website",
  'website expired',
  'domain not claimed',
  'there is no app configured at that hostname',
  'דומיין למכירה',
  'הדומיין למכירה',
  'דומיין זה רשום',
  'דומיין זה נרשם',
  'האתר בבנייה',
  'אתר בבנייה',
  'האתר אינו פעיל'
];

const PARKING_REDIRECT_DOMAINS = [
  'sedo.com',
  'dan.com',
  'afternic.com',
  'hugedomains.com',
  'godaddy.com/domain-parking',
  'bodis.com',
  'parkingcrew.net',
  'domainmarket.com',
  'above.com',
  'undeveloped.com',
  'cgi-sys/defaultwebpage.cgi',
  'cgi-sys/suspendedpage.cgi'
];

const ERROR_PAGE_TITLE_REGEX = /^(404|403|500|502|503|504|error|page not found|site not found|not found|404 not found|error 404|404 error|access denied|forbidden|bad gateway|service unavailable|domain not found|website not found|account suspended|default web site page)$/i;

function extractFetchErrorCodes(err) {
  const codes = new Set();
  const messages = [];
  const inspect = (e) => {
    if (!e || typeof e !== 'object') return;
    if (e.code) codes.add(String(e.code));
    if (e.errno) codes.add(String(e.errno));
    if (e.name && e.name !== 'TypeError' && e.name !== 'Error') codes.add(String(e.name));
    if (e.message) messages.push(String(e.message));
    if (e.cause) inspect(e.cause);
    if (Array.isArray(e.errors)) e.errors.forEach(inspect);
  };
  inspect(err);
  return {
    codes: Array.from(codes),
    combinedMessage: messages.join(' | ')
  };
}

function isInvalidOrSinkholeIp(ip) {
  if (!ip) return true;
  const clean = String(ip).trim();
  return (
    clean === '0.0.0.0' ||
    clean === '127.0.0.1' ||
    clean === '::1' ||
    clean === '::' ||
    clean.startsWith('127.') ||
    clean.startsWith('0.')
  );
}

export async function scrapeWebsiteMeta(url) {
  let normalizedUrl = String(url || '').trim();
  if (!normalizedUrl) {
    return {
      hostname: '',
      company_name: 'Invalid Domain',
      is_unreachable: true,
      unreachable_reason: 'invalid_url',
      unreachable_message: 'Please enter a valid website URL.'
    };
  }
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = 'https://' + normalizedUrl;
  }
  normalizedUrl = normalizedUrl.replace(/^http:\/\//i, 'https://');

  let hostname = '';
  try {
    hostname = new URL(normalizedUrl).hostname.toLowerCase();
  } catch (err) {
    return {
      hostname: '',
      company_name: 'Invalid Domain',
      is_unreachable: true,
      unreachable_reason: 'invalid_url',
      unreachable_message: `The URL "${url}" is not a valid web address.`
    };
  }

  // Validate domain syntax & TLD
  const isValidHostname =
    hostname.includes('.') &&
    /^[a-z0-9.-]+$/i.test(hostname) &&
    !hostname.startsWith('.') &&
    !hostname.endsWith('.') &&
    !hostname.includes('..') &&
    /\.([a-z]{2,}|xn--[a-z0-9]+)$/i.test(hostname);

  if (!isValidHostname) {
    return {
      hostname,
      company_name: 'Invalid Domain',
      is_unreachable: true,
      unreachable_reason: 'invalid_url',
      unreachable_message: `The domain "${hostname || url}" is not a valid domain name.`
    };
  }

  const rawBrand = hostname.replace(/^www\./, '').split('.')[0];
  const formattedBrand = rawBrand.charAt(0).toUpperCase() + rawBrand.slice(1);

  const result = {
    hostname,
    company_name: formattedBrand,
    canonical_url: normalizedUrl,
    logo_url: `https://www.google.com/s2/favicons?domain=${hostname}&sz=128`,
    primary_color: '#0f172a', // Default Slate-900
    description: '',
    title: '',
    crawling_issues: [],
    is_unreachable: false,
    unreachable_reason: null,
    unreachable_message: null
  };

  // 1. Strict DNS Existence & Sinkhole Verification
  let dnsResolved = false;
  const dnsCandidates = [
    hostname,
    !hostname.startsWith('www.') ? `www.${hostname}` : hostname.replace(/^www\./, '')
  ].filter(Boolean);

  for (const candidateHost of dnsCandidates) {
    try {
      const lookupRes = await dns.lookup(candidateHost);
      if (lookupRes && lookupRes.address && !isInvalidOrSinkholeIp(lookupRes.address)) {
        dnsResolved = true;
        break;
      }
    } catch (_) {
      // Try next DNS candidate
    }
  }

  if (!dnsResolved) {
    result.is_unreachable = true;
    result.unreachable_reason = 'non_existent';
    result.unreachable_message = `The domain "${hostname}" does not exist or has no valid DNS records. Audit stopped.`;
    return result;
  }

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9'
  };

  const tryUrls = [
    normalizedUrl,
    !hostname.startsWith('www.') ? `https://www.${hostname}` : `https://${hostname.replace(/^www\./, '')}`,
    `http://${hostname}`,
    !hostname.startsWith('www.') ? `http://www.${hostname}` : null
  ].filter(Boolean);

  let response = null;
  let html = null;
  let lastFetchError = null;

  for (const targetUrl of tryUrls) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      
      const res = await fetch(targetUrl, {
        signal: controller.signal,
        headers,
        redirect: 'follow'
      });
      
      clearTimeout(timeoutId);

      // Check if redirected to a domain parking / broker / suspended page
      const finalUrlLower = String(res.url || '').toLowerCase();
      if (PARKING_REDIRECT_DOMAINS.some(d => finalUrlLower.includes(d))) {
        result.is_unreachable = true;
        result.unreachable_reason = 'domain_for_sale';
        result.unreachable_message = `The domain "${hostname}" redirects to a parked or unregistered domain page (${res.url}). Audit stopped.`;
        return result;
      }

      if (res.status >= 200 && res.status < 300) {
        response = res;
        html = await res.text();
        break;
      } else if (!response) {
        response = res;
      }
    } catch (err) {
      lastFetchError = err;
      const { codes, combinedMessage } = extractFetchErrorCodes(err);
      const isDnsError =
        codes.some(c => ['ENOTFOUND', 'EAI_AGAIN', 'ENODATA', 'ESERVFAIL', 'EBADNAME'].includes(c)) ||
        /ENOTFOUND|getaddrinfo|EAI_AGAIN/i.test(combinedMessage);
      if (isDnsError && targetUrl === tryUrls[tryUrls.length - 1] && !response) {
        result.is_unreachable = true;
        result.unreachable_reason = 'non_existent';
        result.unreachable_message = `The domain "${hostname}" does not exist or has no DNS records. Audit stopped.`;
        return result;
      }
    }
  }

  // Never fabricate audit scores when no valid 2xx HTML page could be retrieved
  if (!response || !html || response.status >= 400) {

    result.is_unreachable = true;
    if (response && response.status >= 400) {
      result.unreachable_reason = `http_${response.status}`;
      result.unreachable_message = `The website "${hostname}" returned HTTP ${response.status} and could not be verified or scraped as an active website. Audit stopped.`;
    } else {
      const { codes } = extractFetchErrorCodes(lastFetchError);
      result.unreachable_reason = 'connection_failed';
      result.unreachable_message = `The website "${hostname}" does not exist or could not be reached (${codes.length ? codes.join(', ') : 'no active web server responded'}). Audit stopped.`;
    }
    return result;
  }

  try {
    const $ = cheerio.load(html);

    // Extract Title & Description
    result.title = $('title').text().trim();
    result.description = $('meta[name="description"]').attr('content') || 
                         $('meta[property="og:description"]').attr('content') || '';

    // Check for Soft-404 / Error Page Title
    if (result.title && ERROR_PAGE_TITLE_REGEX.test(result.title)) {
      result.is_unreachable = true;
      result.unreachable_reason = 'error_page';
      result.unreachable_message = `The website "${hostname}" returned an error page ("${result.title}") and has no active webpage content to audit.`;
      return result;
    }

    // Check for Parked Domain / Domain for Sale / Unconfigured Host
    const bodyTextSample = $('body').text().replace(/\s+/g, ' ').trim();
    const combinedContent = (
      result.title + ' ' + 
      result.description + ' ' + 
      $('h1').text() + ' ' + 
      bodyTextSample.slice(0, 3000)
    ).toLowerCase();

    const isParked = PARKED_DOMAIN_KEYWORDS.some(kw => combinedContent.includes(kw));

    if (isParked) {
      result.is_unreachable = true;
      result.unreachable_reason = 'domain_for_sale';
      result.unreachable_message = `The domain "${hostname}" appears to be a parked, unconfigured, or for-sale domain with no active website. Audit stopped.`;
      return result;
    }

    // Check for completely empty / blank shell domains
    const hasAnyDomStructure =
      Boolean(result.title) ||
      Boolean(result.description) ||
      $('h1, h2, h3, main, article, nav, header, footer, script[type="application/ld+json"], #root, #__next, #app, [data-reactroot]').length > 0 ||
      bodyTextSample.length >= 40;

    if (!hasAnyDomStructure) {
      result.is_unreachable = true;
      result.unreachable_reason = 'empty_site';
      result.unreachable_message = `The domain "${hostname}" returned an empty or blank page with no website content to audit.`;
      return result;
    }

    // Extract Canonical Link
    const rawCanonical = $('link[rel="canonical"]').attr('href');
    result.canonical_url = rawCanonical ? (rawCanonical.startsWith('http') ? rawCanonical : new URL(rawCanonical, normalizedUrl).href) : normalizedUrl;

    // Extract Brand Name
    const ogSiteName = $('meta[property="og:site_name"]').attr('content');

    // --- SCHEMA ONTOLOGY AND ENTITY GROUNDING EXTRACTION ---
    const KNOWN_ORG_SUBTYPES = new Set([
      'Organization',
      'Brand',
      'NGO',
      'NonprofitOrganization',
      'Corporation',
      'LocalBusiness',
      'OnlineBusiness',
      'Store',
      'OnlineStore',
      'MedicalOrganization',
      'Hospital',
      'EducationalOrganization',
      'GovernmentOrganization',
      'PerformingGroup',
      'SportsTeam',
      'FundingScheme',
      'NewsMediaOrganization',
      'Dentist',
      'Physician',
      'DiagnosticLab',
      'CommunityHealth',
      'SoftwareApplication',
      'WebApplication'
    ]);

    // Recursive JSON-LD extractor handling arrays, objects, and @graph nodes
    const extractedEntities = [];
    const jsonLdScripts = $('script[type="application/ld+json"]');
    jsonLdScripts.each((_, script) => {
      try {
        const rawContent = $(script).html();
        if (!rawContent) return;
        const parsed = JSON.parse(rawContent.trim());

        const traverse = (node) => {
          if (!node || typeof node !== 'object') return;
          if (Array.isArray(node)) {
            node.forEach(traverse);
            return;
          }
          if (node['@graph'] && Array.isArray(node['@graph'])) {
            node['@graph'].forEach(traverse);
          }
          if (node['@type']) {
            extractedEntities.push(node);
          }
          // Also inspect nested publisher / author / brand / mainEntity objects
          ['publisher', 'author', 'brand', 'mainEntity', 'sourceOrganization'].forEach(relKey => {
            if (node[relKey] && typeof node[relKey] === 'object') {
              traverse(node[relKey]);
            }
          });
        };

        traverse(parsed);
      } catch (_) {}
    });

    const detectedSchemas = [];
    let detectedOrgEntity = null;
    let detectedWebSiteEntity = null;
    let jsonLdName = null;
    let jsonLdLogo = null;
    const allSchemaSameAs = new Set();
    const allKnowsAbout = new Set();

    extractedEntities.forEach(item => {
      const types = Array.isArray(item['@type']) ? item['@type'] : [item['@type']];
      types.forEach(t => {
        if (t) {
          if (t !== 'Organization' && KNOWN_ORG_SUBTYPES.has(t)) {
            detectedSchemas.push(`${t} (Schema.org Organization Subtype)`);
          } else {
            detectedSchemas.push(t);
          }
        }
      });

      const isOrg = types.some(t => KNOWN_ORG_SUBTYPES.has(t));
      if (isOrg && !detectedOrgEntity) {
        detectedOrgEntity = item;
      }
      if (types.includes('WebSite') && !detectedWebSiteEntity) {
        detectedWebSiteEntity = item;
      }

      // Collect sameAs and knowsAbout across any JSON-LD entity node
      const nodeSameAs = Array.isArray(item.sameAs) ? item.sameAs : (typeof item.sameAs === 'string' ? [item.sameAs] : []);
      nodeSameAs.forEach(link => {
        if (typeof link === 'string' && link.startsWith('http')) allSchemaSameAs.add(link.trim());
      });

      const nodeKnows = Array.isArray(item.knowsAbout) ? item.knowsAbout : (item.knowsAbout ? [item.knowsAbout] : []);
      nodeKnows.forEach(topic => {
        if (typeof topic === 'string') allKnowsAbout.add(topic.trim());
        else if (topic && typeof topic === 'object' && topic.name) allKnowsAbout.add(String(topic.name).trim());
      });

      if (isOrg || types.includes('WebSite') || types.includes('WebPage')) {
        if (!jsonLdName && (item.name || item.legalName)) {
          jsonLdName = item.name || item.legalName;
        }
        if (!jsonLdLogo && item.logo) {
          jsonLdLogo = typeof item.logo === 'string' ? item.logo : (item.logo?.url || null);
        }
      }
    });

    // Also scan HTML anchor links for official social & knowledge graph profiles if not already in JSON-LD sameAs
    const SOCIAL_AUTHORITY_DOMAINS = [
      'wikidata.org/wiki/',
      'wikipedia.org/wiki/',
      'linkedin.com/company/',
      'linkedin.com/in/',
      'twitter.com/',
      'x.com/',
      'facebook.com/',
      'instagram.com/',
      'youtube.com/',
      'tiktok.com/@',
      'crunchbase.com/organization/',
      'github.com/'
    ];
    const htmlSameAs = new Set();
    $('a[href]').each((_, a) => {
      const href = ($(a).attr('href') || '').trim();
      if (!href.startsWith('http')) return;
      const lower = href.toLowerCase();
      if (lower.includes('/intent/') || lower.includes('/share') || lower.includes('sharer.php')) return;
      if (SOCIAL_AUTHORITY_DOMAINS.some(d => lower.includes(d))) {
        htmlSameAs.add(href.split('?')[0]);
      }
    });

    // Extract meta keywords / article tags as fallback topical signals if knowsAbout is empty
    const metaKeywords = ($('meta[name="keywords"]').attr('content') || '')
      .split(',')
      .map(s => s.trim())
      .filter(s => s.length > 2 && s.length < 60);

    const combinedSameAs = [...new Set([...allSchemaSameAs, ...htmlSameAs])].slice(0, 15);
    const combinedKnowsAbout = [...allKnowsAbout];

    const primaryEntity = detectedOrgEntity || detectedWebSiteEntity;
    const primaryTypes = detectedOrgEntity
      ? (Array.isArray(detectedOrgEntity['@type']) ? detectedOrgEntity['@type'].join(', ') : detectedOrgEntity['@type'])
      : (detectedSchemas.length > 0 ? [...new Set(detectedSchemas)].slice(0, 2).join(', ') : 'Standard Entity');

    const schemaWikidataUrl = combinedSameAs.find(l => l.toLowerCase().includes('wikidata.org')) || null;
    let wikidataUrl = schemaWikidataUrl;
    let wikidataQid = wikidataUrl ? (wikidataUrl.match(/Q\d+/i)?.[0]?.toUpperCase() || null) : null;
    const wikipediaUrl = combinedSameAs.find(l => l.toLowerCase().includes('wikipedia.org')) || null;

    // Live Wikidata API lookup if not explicitly linked in HTML/JSON-LD sameAs
    if (!wikidataUrl) {
      try {
        const bareHost = hostname.replace(/^www\./i, '');
        const brandCandidate = (primaryEntity?.legalName || primaryEntity?.name || ogSiteName || bareHost.split('.')[0] || '').trim();
        const searchTerms = [...new Set([brandCandidate, bareHost.split('.')[0]].filter(t => t && t.length >= 2))];
        for (const term of searchTerms) {
          if (wikidataUrl) break;
          const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(term)}&language=en&format=json&limit=5`;
          const wdRes = await fetch(searchUrl, {
            headers: { 'User-Agent': 'Enomai-GEO-Audit/1.0 (https://enomai.com)' },
            signal: AbortSignal.timeout(3000)
          });
          if (!wdRes.ok) continue;
          const wdData = await wdRes.json();
          const ids = (wdData?.search || []).map(item => item.id).filter(Boolean);
          if (ids.length === 0) continue;

          const entUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join('|')}&props=claims|labels&languages=en&format=json`;
          const entRes = await fetch(entUrl, {
            headers: { 'User-Agent': 'Enomai-GEO-Audit/1.0 (https://enomai.com)' },
            signal: AbortSignal.timeout(3000)
          });
          if (!entRes.ok) continue;
          const entData = await entRes.json();
          const entities = entData?.entities || {};

          for (const id of ids) {
            const ent = entities[id];
            const p856 = ent?.claims?.P856 || [];
            const officialUrls = p856
              .map(c => c?.mainsnak?.datavalue?.value)
              .filter(Boolean)
              .map(u => {
                try { return new URL(u).hostname.replace(/^www\./i, '').toLowerCase(); } catch { return String(u).toLowerCase(); }
              });
            if (officialUrls.some(u => u === bareHost.toLowerCase() || u.endsWith('.' + bareHost.toLowerCase()))) {
              wikidataQid = id.toUpperCase();
              wikidataUrl = `https://www.wikidata.org/wiki/${wikidataQid}`;
              break;
            }
          }
        }
      } catch (wdErr) {
        console.warn(`[SCRAPER] Live Wikidata lookup skipped/failed for ${hostname}: ${wdErr.message}`);
      }
    }

    // Deep entity grounding analysis
    const entityGrounding = {
      has_organization_schema: !!detectedOrgEntity,
      organization_type: primaryTypes,
      is_subclass: detectedOrgEntity ? detectedOrgEntity['@type'] !== 'Organization' && KNOWN_ORG_SUBTYPES.has(Array.isArray(detectedOrgEntity['@type']) ? detectedOrgEntity['@type'][0] : detectedOrgEntity['@type']) : false,
      legal_name: primaryEntity?.legalName || primaryEntity?.name || ogSiteName || null,
      tax_id: detectedOrgEntity?.taxID || detectedOrgEntity?.vatID || detectedOrgEntity?.leiCode || detectedOrgEntity?.duns || null,
      has_certifications: Array.isArray(detectedOrgEntity?.hasCertification) 
        ? detectedOrgEntity.hasCertification 
        : (detectedOrgEntity?.hasCertification ? [detectedOrgEntity.hasCertification] : []),
      wikidata_url: wikidataUrl,
      wikidata_qid: wikidataQid,
      wikidata_in_schema: !!schemaWikidataUrl,
      wikipedia_url: wikipediaUrl,
      same_as_links: combinedSameAs,
      schema_same_as_count: allSchemaSameAs.size,
      knows_about: combinedKnowsAbout,
      inferred_topics: metaKeywords.slice(0, 8),
      related_entities: [],
      entity_grounding_score: 0
    };

    if (detectedOrgEntity) {
      if (detectedOrgEntity.parentOrganization) entityGrounding.related_entities.push('parentOrganization');
      if (detectedOrgEntity.subOrganization) entityGrounding.related_entities.push('subOrganization');
      if (detectedOrgEntity.relatedTo) entityGrounding.related_entities.push('relatedTo');
    }

    // Calculate an accurate Entity Grounding Score (0 - 100) across Schema + DOM + Knowledge Graph signals
    let groundingScore = 0;
    if (detectedOrgEntity) {
      groundingScore += 25; // Valid Organization / Subtype JSON-LD schema
      if (entityGrounding.is_subclass) groundingScore += 10; // Specific ontology subclass bonus
    } else if (detectedSchemas.length > 0) {
      groundingScore += 15; // Base structured schema present (e.g. WebSite, WebPage, BreadcrumbList)
    }
    if (rawCanonical || ogSiteName) {
      groundingScore += 10; // Canonical & OpenGraph brand identity signals
    }
    if (entityGrounding.wikidata_url) groundingScore += 25; // Wikidata QID disambiguation
    if (entityGrounding.wikipedia_url) groundingScore += 15; // Wikipedia authority link
    if (entityGrounding.tax_id) groundingScore += 10; // Verified legal/tax identifier
    if (entityGrounding.knows_about.length > 0) {
      groundingScore += 10; // Explicit schema knowsAbout topical vectors
    } else if (metaKeywords.length > 0) {
      groundingScore += 5; // Meta topic declarations
    }
    if (allSchemaSameAs.size >= 2) {
      groundingScore += 10; // Multi-profile JSON-LD sameAs
    } else if (combinedSameAs.length >= 2) {
      groundingScore += 8; // Social authority profiles linked in DOM
    } else if (combinedSameAs.length === 1) {
      groundingScore += 4;
    }
    entityGrounding.entity_grounding_score = Math.min(100, groundingScore);

    const headings = {
      h1: $('h1').length,
      h2: $('h2').length,
      h3: $('h3').length,
      h4: $('h4').length
    };

    const landmarks = {
      main: $('main').length > 0,
      nav: $('nav').length > 0,
      article: $('article').length > 0,
      header: $('header').length > 0,
      footer: $('footer').length > 0
    };

    let imagesWithAlt = 0;
    let imagesWithoutAlt = 0;
    $('img').each((_, img) => {
      if ($(img).attr('alt')) {
        imagesWithAlt++;
      } else {
        imagesWithoutAlt++;
      }
    });

    const bodyClone = $('body').clone();
    // Strip navigation, header, footer, menus and non-content elements to prevent nav dumps in content_snippet
    bodyClone.find('script, style, noscript, svg, nav, header, footer, [role="navigation"], [role="banner"], [role="contentinfo"], menu, aside, [aria-label*="navigation" i]').remove();
    bodyClone.find('p, div, span, a, button, h1, h2, h3, h4, h5, h6, li, td, th, section, article').each((_, el) => {
      $(el).append(' ');
    });
    let fullBodyText = bodyClone.text().replace(/\s+/g, ' ').trim();
    // Fix camelCase glued words (e.g. "FindGet" -> "Find Get", "AutomateKeep" -> "Automate Keep")
    fullBodyText = fullBodyText.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim();
    const cleanText = fullBodyText.substring(0, 3500);
    const approxWordCount = fullBodyText ? fullBodyText.split(' ').filter(w => w.length > 0).length : 0;

    let internalLinksCount = 0;
    let externalLinksCount = 0;
    let descriptiveAnchorCount = 0;
    let genericAnchorCount = 0;
    const internalLinkSamples = [];
    const seenInternalHrefs = new Set();
    const GENERIC_ANCHOR_PATTERNS = /^(click here|read more|learn more|more|here|link|details|view|go|website|page|see more|discover)$/i;

    $('a[href]').each((_, a) => {
      const h = ($(a).attr('href') || '').trim();
      if (!h || h.startsWith('#') || h.startsWith('javascript:') || h.startsWith('mailto:') || h.startsWith('tel:')) return;
      const isInternal = h.startsWith('/') || h.includes(hostname) || (!h.startsWith('http') && !h.includes(':'));
      if (isInternal) {
        internalLinksCount++;
        const clonedAnchor = $(a).clone();
        clonedAnchor.find('style, script, noscript, svg').remove();
        const rawText = (clonedAnchor.text() || $(a).attr('aria-label') || $(a).attr('title') || '').replace(/\s+/g, ' ').trim();
        const isGeneric = !rawText || rawText.length < 3 || GENERIC_ANCHOR_PATTERNS.test(rawText);
        if (isGeneric) {
          genericAnchorCount++;
        } else {
          descriptiveAnchorCount++;
        }
        let resolvedHref = h;
        try {
          resolvedHref = new URL(h, normalizedUrl).href;
        } catch (_) {}
        if (!seenInternalHrefs.has(resolvedHref) && internalLinkSamples.length < 8) {
          seenInternalHrefs.add(resolvedHref);
          internalLinkSamples.push({
            href: resolvedHref,
            text: rawText || '(No anchor text)',
            is_generic: isGeneric
          });
        }
      } else if (h.startsWith('http')) {
        externalLinksCount++;
      }
    });

    const isSpa = $('#root, #__next, #app, [data-reactroot]').length > 0;
    const h1Text = $('h1').first().text().replace(/\s+/g, ' ').trim();
    const h2Texts = [];
    $('h2').each((_, el) => {
      const t = $(el).text().replace(/\s+/g, ' ').trim();
      if (t && h2Texts.length < 6) h2Texts.push(t);
    });
    const uniqueSchemas = [...new Set(detectedSchemas)];
    const hasBreadcrumbSchema = uniqueSchemas.some(s => s.toLowerCase().includes('breadcrumb'));
    const hasFaqSchema = uniqueSchemas.some(s => s.toLowerCase().includes('faq'));

    const aioSignals = {
      tables: $('table').length,
      ordered_lists: $('ol').length,
      unordered_lists: $('ul').length,
      faq_blocks: $('details, [itemtype*="Question"], [itemtype*="FAQPage"], .faq, [id*="faq"]').length,
      word_count: approxWordCount,
      internal_links: internalLinksCount,
      external_links: externalLinksCount,
      descriptive_anchor_count: descriptiveAnchorCount,
      generic_anchor_count: genericAnchorCount,
      internal_link_samples: internalLinkSamples,
      is_spa: isSpa,
      has_breadcrumb_schema: hasBreadcrumbSchema,
      has_faq_schema: hasFaqSchema,
      h1_text: h1Text,
      h2_texts: h2Texts,
      has_viewport: !!$('meta[name="viewport"]').attr('content'),
      has_canonical: !!rawCanonical,
      has_meta_description: !!result.description
    };

    result.live_signals = {
      schemas: [...new Set(detectedSchemas)],
      entity_grounding: entityGrounding,
      detected_entities: extractedEntities.slice(0, 5), // Keep top 5 entities for context
      headings,
      landmarks,
      images: { with_alt: imagesWithAlt, without_alt: imagesWithoutAlt },
      aio_signals: aioSignals,
      content_snippet: cleanText
    };
    // -----------------------------------------

    result.company_name = jsonLdName || ogSiteName || cleanTitleToName(result.title, hostname) || result.company_name;

    // Extract Logo
    const ogImage = $('meta[property="og:image"]').attr('content');
    
    let iconHref = null;
    $('link[rel*="icon"], link[rel="apple-touch-icon"]').each((_, el) => {
      const href = $(el).attr('href');
      if (href) {
        iconHref = href;
        return false; // Break loop
      }
    });

    const resolveUrl = (href) => {
      if (!href) return null;
      try {
        return new URL(href, normalizedUrl).href;
      } catch {
        return null;
      }
    };

    result.og_image = resolveUrl(ogImage);
    const logoCandidates = [jsonLdLogo, iconHref].filter(Boolean).map(resolveUrl);
    result.logo_url = logoCandidates.find(Boolean) || result.logo_url;

    // --- BRAND COLOR EXTRACTION ---
    const themeColor = $('meta[name="theme-color"]').attr('content');
    if (themeColor && themeColor.trim().startsWith('#')) {
      result.primary_color = themeColor.trim();
    } else {
      const colorCounts = {};
      $('style').each((_, style) => {
        const cssText = $(style).html() || '';
        const matches = cssText.match(HEX_COLOR_REGEX) || [];
        matches.forEach(color => {
          const c = color.toLowerCase();
          if (c !== '#ffffff' && c !== '#fff' && c !== '#000000' && c !== '#000') {
            colorCounts[c] = (colorCounts[c] || 0) + 1;
          }
        });
      });

      let topColor = null;
      let maxCount = 0;
      for (const [color, count] of Object.entries(colorCounts)) {
        if (count > maxCount) {
          maxCount = count;
          topColor = color;
        }
      }
      
      if (topColor) {
        if (topColor.length === 4) {
          result.primary_color = '#' + topColor[1] + topColor[1] + topColor[2] + topColor[2] + topColor[3] + topColor[3];
        } else {
          result.primary_color = topColor;
        }
      }
    }

    return result;

  } catch (err) {
    return result;
  }
}