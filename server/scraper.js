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
    throw new Error('Invalid URL format');
  }

  const result = {
    hostname,
    company_name: hostname.replace(/^www\./, ''),
    logo_url: `https://www.google.com/s2/favicons?domain=${hostname}&sz=128`,
    primary_color: '#0f172a', // Default Slate-900
    description: '',
    title: '',
    crawling_issues: []
  };

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    
    const response = await fetch(normalizedUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; GEO-OptiQA-Analyzer/1.0; +http://localhost:5173)'
      },
      redirect: 'follow'
    });
    
    clearTimeout(timeoutId);

    if (response.status === 403) {
      result.crawling_issues.push('Website blocked crawling (403 Forbidden)');
    } else if (response.status === 429) {
      result.crawling_issues.push('Rate limited (429)');
    } else if (response.status >= 400) {
      result.crawling_issues.push(`Website returned HTTP error ${response.status}`);
    }

    if (!response.ok) {
      return result; // return favicon fallbacks
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    // Extract Title
    result.title = $('title').text().trim();

    // Extract Meta Description
    result.description = $('meta[name="description"]').attr('content') || 
                         $('meta[property="og:description"]').attr('content') || '';

    // Extract Brand Name
    const ogSiteName = $('meta[property="og:site_name"]').attr('content');
    const jsonLdScripts = $('script[type="application/ld+json"]');
    let jsonLdName = null;
    let jsonLdLogo = null;

    jsonLdScripts.each((_, script) => {
      try {
        const json = JSON.parse($(script).html().trim());
        if (Array.isArray(json)) {
          for (const item of json) {
            if (item && (item['@type'] === 'Organization' || item['@type'] === 'WebSite')) {
              jsonLdName = item.name || null;
              jsonLdLogo = typeof item.logo === 'string' ? item.logo : (item.logo?.url || null);
            }
          }
        } else if (json && (json['@type'] === 'Organization' || json['@type'] === 'WebSite')) {
          jsonLdName = json.name || null;
          jsonLdLogo = typeof json.logo === 'string' ? json.logo : (json.logo?.url || null);
        }
      } catch (_) {}
    });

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

    const logoCandidates = [jsonLdLogo, ogImage, iconHref].filter(Boolean).map(resolveUrl);
    result.logo_url = logoCandidates.find(Boolean) || result.logo_url;

    // --- BRAND COLOR EXTRACTION ---
    // 1. Check meta theme-color
    const themeColor = $('meta[name="theme-color"]').attr('content');
    if (themeColor && themeColor.trim().startsWith('#')) {
      result.primary_color = themeColor.trim();
    } else {
      // 2. Scan inline styles and internal style sheets for common colors
      const colorCounts = {};
      
      // Extract color codes from style tags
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

      // Find the most frequent color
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
    result.crawling_issues.push(err.name === 'AbortError' ? 'Website timeout' : `Connection error: ${err.message}`);
    return result;
  }
}
