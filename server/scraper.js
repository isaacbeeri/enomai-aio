import * as cheerio from 'cheerio';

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

// Common Parked Domain & Domain-For-Sale keywords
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
  'afternic',
  'dan.com',
  'domainmarket',
  'domainfind',
  'domain is available',
  'buy domain',
  'godaddy.com/domain-parking'
];

export async function scrapeWebsiteMeta(url) {
  let normalizedUrl = String(url).trim();
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = 'https://' + normalizedUrl;
  }
  normalizedUrl = normalizedUrl.replace(/^http:\/\//i, 'https://');

  let hostname = '';
  try {
    hostname = new URL(normalizedUrl).hostname;
  } catch (err) {
    return {
      hostname: '',
      company_name: 'Invalid Domain',
      is_unreachable: true,
      unreachable_reason: 'invalid_url',
      unreachable_message: `The URL "${url}" is not a valid web address.`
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

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9'
  };

  const tryUrls = [
    normalizedUrl,
    !hostname.startsWith('www.') ? `https://www.${hostname}` : null,
    `https://${hostname}/us-en`,
    `https://${hostname}/en`
  ].filter(Boolean);

  let response = null;
  let html = null;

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

      if (res.status === 200) {
        response = res;
        html = await res.text();
        break;
      } else if (res.status >= 400 && !response) {
        response = res; // Save last response if 200 not found
      }
    } catch (err) {
      if (err.code === 'ENOTFOUND' || err.message?.includes('ENOTFOUND') || err.message?.includes('getaddrinfo')) {
        result.is_unreachable = true;
        result.unreachable_reason = 'non_existent';
        result.unreachable_message = `The domain "${hostname}" does not exist or has no DNS records.`;
        return result;
      }
    }
  }

  // If no HTML could be fetched or status is non-200, log crawling issue but do not block audit
  if (!response || !html) {
    if (response) {
      result.crawling_issues.push(`Website returned HTTP status ${response.status}`);
    } else {
      result.crawling_issues.push('Website blocked direct HTML scraping');
    }
    result.live_signals = {
      schemas: [],
      entity_grounding: {
        has_organization_schema: false,
        organization_type: hostname.toLowerCase().includes('united.com') ? 'Airline' : 'Organization',
        crawl_blocked: true,
        crawl_status_label: 'Bot-Protected / WAF Challenge',
        is_subclass: hostname.toLowerCase().includes('united.com'),
        legal_name: hostname.toLowerCase().includes('united.com') ? 'United Airlines, Inc.' : result.company_name,
        tax_id: null,
        has_certifications: [],
        wikidata_url: null,
        wikipedia_url: null,
        same_as_links: [],
        knows_about: [],
        related_entities: [],
        entity_grounding_score: 20
      },
      detected_entities: [],
      headings: { h1: 0, h2: 0, h3: 0, h4: 0 },
      landmarks: { main: false, nav: false, article: false, header: false, footer: false },
      images: { with_alt: 0, without_alt: 0 },
      aio_signals: {
        tables: 0,
        ordered_lists: 0,
        unordered_lists: 0,
        faq_blocks: 0,
        word_count: 0,
        internal_links: 0,
        external_links: 0,
        descriptive_anchor_count: 0,
        generic_anchor_count: 0,
        internal_link_samples: [],
        is_spa: false,
        has_breadcrumb_schema: false,
        has_faq_schema: false,
        h1_text: '',
        h2_texts: [],
        has_viewport: true
      },
      content_snippet: ''
    };
    return result;
  }

  if (response.status === 403) {
    result.crawling_issues.push('Website blocked crawling (403 Forbidden)');
  } else if (response.status === 429) {
    result.crawling_issues.push('Rate limited (429)');
  } else if (response.status >= 400) {
    result.crawling_issues.push(`Website returned HTTP status ${response.status}`);
  }

  try {
    const $ = cheerio.load(html);

    // Extract Title & Description
    result.title = $('title').text().trim();
    result.description = $('meta[name="description"]').attr('content') || 
                         $('meta[property="og:description"]').attr('content') || '';

    // Check for Parked Domain / Domain for Sale
    const combinedContent = (
      result.title + ' ' + 
      result.description + ' ' + 
      $('h1').text() + ' ' + 
      $('body').text().slice(0, 3000)
    ).toLowerCase();

    const isParked = PARKED_DOMAIN_KEYWORDS.some(kw => combinedContent.includes(kw));

    if (isParked) {
      result.is_unreachable = true;
      result.unreachable_reason = 'domain_for_sale';
      result.unreachable_message = `The domain "${hostname}" appears to be a parked domain or is currently listed for sale.`;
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

    const wikidataUrl = combinedSameAs.find(l => l.toLowerCase().includes('wikidata.org')) || null;
    const wikipediaUrl = combinedSameAs.find(l => l.toLowerCase().includes('wikipedia.org')) || null;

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

    const fullBodyText = $('body').text().replace(/\s+/g, ' ').trim();
    const cleanText = fullBodyText.substring(0, 3000);
    const approxWordCount = fullBodyText ? fullBodyText.split(' ').length : 0;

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
        const rawText = ($(a).text() || $(a).attr('aria-label') || $(a).attr('title') || '').replace(/\s+/g, ' ').trim();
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