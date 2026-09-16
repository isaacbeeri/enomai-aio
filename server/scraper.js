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

    // Extract Brand Name
    const ogSiteName = $('meta[property="og:site_name"]').attr('content');
    // --- LIVE PAGE SIGNALS EXTRACTION (NEW) ---
    const extracted_schemas = [];
    let jsonLdName = null;
    let jsonLdLogo = null;

    const jsonLdScripts = $('script[type="application/ld+json"]');
    jsonLdScripts.each((_, script) => {
      try {
        const json = JSON.parse($(script).html().trim());
        const items = Array.isArray(json) ? json : [json];
        
        items.forEach(item => {
          if (!item || !item['@type']) return;
          extracted_schemas.push(item['@type']);
          
          if (item['@type'] === 'Organization' || item['@type'] === 'WebSite' || item['@type'] === 'NGO') {
            if (!jsonLdName && item.name) jsonLdName = item.name;
            if (!jsonLdLogo && item.logo) {
              jsonLdLogo = typeof item.logo === 'string' ? item.logo : (item.logo?.url || null);
            }
          }
        });
      } catch (_) {}
    });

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

    const cleanText = $('body').text()
      .replace(/\s+/g, ' ')
      .trim()
      .substring(0, 3000); 

    result.live_signals = {
      schemas: [...new Set(extracted_schemas)],
      headings,
      landmarks,
      images: { with_alt: imagesWithAlt, without_alt: imagesWithoutAlt },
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