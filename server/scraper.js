import * as cheerio from 'cheerio';
import dns from 'node:dns/promises';
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import { fetchPageSpeedInsights } from './services/psiService.js';
import { renderSpaHtml } from './services/spaRenderer.js';
import { assertPublicUrl, isPrivateOrReservedIp, createPinnedLookup } from './utils/ssrfGuard.js';

const MAX_SCRAPE_BYTES = 4 * 1024 * 1024;

const MULTI_PART_TLDS = new Set([
  'co.il', 'org.il', 'net.il', 'ac.il', 'gov.il', 'muni.il', 'idf.il',
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'org.au',
  'co.jp', 'co.nz', 'co.za', 'com.br', 'com.mx', 'com.sg', 'co.in',
]);

function getRegistrableDomain(hostname = '') {
  const parts = String(hostname || '').toLowerCase().replace(/^www\./, '').split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  if (MULTI_PART_TLDS.has(lastTwo) && parts.length >= 3) {
    return `${parts[parts.length - 3]}.${lastTwo}`;
  }
  return lastTwo;
}

function storeSetCookiesInJar(cookieJar, setCookieHeader, regDomain) {
  if (!cookieJar || !setCookieHeader || !regDomain) return;
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  for (const rawCookie of list) {
    const firstPart = String(rawCookie || '').split(';')[0].trim();
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = firstPart.slice(0, eqIdx).trim();
    const value = firstPart.slice(eqIdx + 1).trim();
    if (!name) continue;
    cookieJar.set(`${regDomain}::${name}`, `${name}=${value}`);
  }
}

function buildCookieHeaderFromJar(cookieJar, regDomain, callerCookie = '') {
  const pairs = [];
  const seenNames = new Set();
  if (callerCookie) {
    for (const part of String(callerCookie).split(';')) {
      const trimmed = part.trim();
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx > 0) {
        const name = trimmed.slice(0, eqIdx).trim();
        seenNames.add(name);
        pairs.push(trimmed);
      }
    }
  }
  if (cookieJar && regDomain) {
    const prefix = `${regDomain}::`;
    for (const [k, v] of cookieJar.entries()) {
      if (!k.startsWith(prefix)) continue;
      const name = k.slice(prefix.length);
      if (!seenNames.has(name)) {
        seenNames.add(name);
        pairs.push(v);
      }
    }
  }
  return pairs.join('; ');
}

function isHttpParserError(err) {
  const code = String(err?.code || '').toUpperCase();
  const msg = String(err?.message || '').toUpperCase();
  return code.startsWith('HPE_') || msg.includes('HPE_');
}

export function decodeHtmlBuffer(buf, contentTypeHeader = '') {
  if (!buf || buf.length === 0) return '';
  let charset = '';
  const headerMatch = String(contentTypeHeader || '').match(/charset\s*=\s*["']?([^;\s"']+)/i);
  if (headerMatch?.[1]) {
    charset = headerMatch[1].trim().toLowerCase();
  } else {
    const headLatin1 = buf.subarray(0, 2048).toString('latin1');
    const metaMatch = headLatin1.match(/<meta[^>]+charset\s*=\s*["']?([^"'\s/>;]+)/i)
      || headLatin1.match(/content\s*=\s*["'][^"']*charset\s*=\s*([^"'\s;]+)/i);
    if (metaMatch?.[1]) {
      charset = metaMatch[1].trim().toLowerCase();
    }
  }
  if (charset && charset !== 'utf-8' && charset !== 'utf8') {
    try {
      return new TextDecoder(charset, { fatal: false }).decode(buf);
    } catch {
      // Fall back to utf8 if TextDecoder does not recognize the charset label
    }
  }
  return buf.toString('utf8');
}

async function safeHttpGet(targetUrl, headers = {}, timeoutMs = 7000, redirectsLeft = 8, deadlineAt = Date.now() + timeoutMs, cookieJar = new Map(), allowInsecureHttpParser = false) {
  const remainingCheck = deadlineAt - Date.now();
  if (remainingCheck <= 0) {
    throw new Error('Request timeout');
  }
  const validated = await assertPublicUrl(targetUrl);
  const parsed = validated.url;
  const pinnedLookup = createPinnedLookup(validated.address, validated.family);

  return new Promise((resolve, reject) => {
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs <= 0) {
      return reject(new Error('Request timeout'));
    }
    const regDomain = getRegistrableDomain(parsed.hostname);
    let settled = false;
    let req = null;
    const overallTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { req?.destroy(new Error('Request timeout')); } catch (_) {}
      reject(new Error('Request timeout'));
    }, remainingMs);

    const finishResolve = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(overallTimer);
      resolve(val);
    };
    const finishReject = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(overallTimer);
      reject(err);
    };

    const cookieHeader = buildCookieHeaderFromJar(cookieJar, regDomain, headers?.Cookie || headers?.cookie || '');
    const lib = parsed.protocol === 'https:' ? https : http;
    req = lib.get(
      targetUrl,
      {
        lookup: pinnedLookup,
        insecureHTTPParser: allowInsecureHttpParser,
        headers: {
          ...headers,
          ...(cookieHeader ? { Cookie: cookieHeader } : {}),
          'Accept-Encoding': 'gzip, deflate, br',
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        storeSetCookiesInJar(cookieJar, res.headers['set-cookie'], regDomain);
        if (status >= 300 && status < 400 && res.headers.location && redirectsLeft > 0) {
          res.resume();
          clearTimeout(overallTimer);
          settled = true;
          try {
            const nextUrl = new URL(res.headers.location, targetUrl).href;
            return resolve(safeHttpGet(nextUrl, headers, timeoutMs, redirectsLeft - 1, deadlineAt, cookieJar, allowInsecureHttpParser));
          } catch (err) {
            return reject(err);
          }
        }
        const chunks = [];
        let totalBytes = 0;
        let truncated = false;
        res.on('data', (chunk) => {
          if (settled || truncated) return;
          totalBytes += chunk.length;
          if (totalBytes > MAX_SCRAPE_BYTES) {
            truncated = true;
            chunks.push(chunk.subarray(0, Math.max(0, chunk.length - (totalBytes - MAX_SCRAPE_BYTES))));
            try { res.destroy(); } catch (_) {}
            return;
          }
          chunks.push(chunk);
        });
        const finalizeBody = () => {
          let buf = Buffer.concat(chunks);
          const enc = String(res.headers['content-encoding'] || '').toLowerCase();
          try {
            if (enc.includes('br')) buf = zlib.brotliDecompressSync(buf);
            else if (enc.includes('gzip')) buf = zlib.gunzipSync(buf);
            else if (enc.includes('deflate')) buf = zlib.inflateSync(buf);
          } catch {
            // Fall back to raw buffer if decompression fails
          }
          const headerMap = new Map(Object.entries(res.headers || {}).map(([k, v]) => [k.toLowerCase(), Array.isArray(v) ? v.join(', ') : String(v || '')]));
          const decodedText = decodeHtmlBuffer(buf, headerMap.get('content-type') || '');
          finishResolve({
            status,
            url: targetUrl,
            headers: { get: (k) => headerMap.get(String(k || '').toLowerCase()) || null },
            text: async () => decodedText,
          });
        };
        res.on('end', finalizeBody);
        res.on('close', () => {
          if (!settled && truncated) finalizeBody();
        });
        res.on('error', (err) => {
          if (truncated) finalizeBody();
          else finishReject(err);
        });
      }
    );
    req.setTimeout(remainingMs, () => {
      try { req.destroy(new Error('Request timeout')); } catch (_) {}
    });
    req.on('error', (err) => {
      if (!settled && !allowInsecureHttpParser && isHttpParserError(err) && (deadlineAt - Date.now()) > 250) {
        settled = true;
        clearTimeout(overallTimer);
        return resolve(safeHttpGet(targetUrl, headers, timeoutMs, redirectsLeft, deadlineAt, cookieJar, true));
      }
      finishReject(err);
    });
  });
}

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
  const bareHost = (hostname || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0].split(':')[0];
  const hostRoot = bareHost.split('.')[0] || '';
  
  const parts = title.split(/\s+[|\-—–·•]\s+|\s*\|\s*|\s*:\s+/).map(p => p.trim()).filter(Boolean);
  
  if (parts.length > 1) {
    if (hostRoot && hostRoot.length >= 3) {
      const hostRegex = new RegExp(`\\b${hostRoot}\\b`, 'i');
      for (const part of parts) {
        if (hostRegex.test(part)) {
          const cleaned = part
            .replace(/\b(Official\s+Site|Official\s+Website|Official|Website|Home|Portal|US|USA|Inc|LLC|Ltd|Global)\b/gi, '')
            .trim();
          if (cleaned.length >= 2) return cleaned;
        }
      }
    }
    
    if ((parts[0].length > 30 || parts[0].includes(',')) && parts.length > 1) {
      for (let i = 1; i < parts.length; i++) {
        if (parts[i].length >= 2 && parts[i].length <= 25 && !parts[i].includes(',')) {
          return parts[i];
        }
      }
    }
  }

  const GENERIC_TITLE_BRAND_RE = /^(?:home|homepage|welcome|index|main|default|portal|official\s+(?:site|website)|דף הבית|ראשי)$/i;
  let t = title.replace(/\s*[|\-·—–].*$/, '').trim();
  if (GENERIC_TITLE_BRAND_RE.test(t) && parts.length > 1) {
    const nonGeneric = parts.find(p => !GENERIC_TITLE_BRAND_RE.test(p) && p.length >= 2 && p.length <= 40);
    if (nonGeneric) t = nonGeneric;
  }
  if (!t || GENERIC_TITLE_BRAND_RE.test(t) || t.length > 40 || t.includes(',')) {
    const cleanParts = bareHost.split('.').filter(Boolean);
    const chosenRoot = (GENERIC_TITLE_BRAND_RE.test(cleanParts[0] || '') && cleanParts.length >= 2) ? cleanParts[1] : hostRoot;
    if (chosenRoot) {
      return chosenRoot.charAt(0).toUpperCase() + chosenRoot.slice(1);
    }
    t = bareHost;
  }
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

const ERROR_PAGE_TITLE_REGEX = /^(404|500|502|503|504|page not found|site not found|not found|404 not found|error 404|404 error|bad gateway|service unavailable|domain not found|website not found|account suspended|default web site page)$/i;

function detectWafOrBotProtection(status, htmlText = '', resHeaders = null) {
  const lower = (htmlText || '').toLowerCase();
  const xIinfo = String(resHeaders?.get?.('x-iinfo') || '').toLowerCase();
  const setCookie = String(resHeaders?.get?.('set-cookie') || '').toLowerCase();
  const hasIncapsulaSignals = Boolean(
    xIinfo ||
    setCookie.includes('incap_ses_') ||
    setCookie.includes('visid_incap_') ||
    lower.includes('incapsula') ||
    lower.includes('imperva')
  );

  if (status >= 300 && status < 400) {
    const reason = hasIncapsulaSignals
      ? `Imperva Incapsula WAF / Cookie-Redirect Shield (HTTP ${status})`
      : `HTTP ${status} Redirect Loop / Anti-Bot Cookie Gate`;
    return { isBotProtected: true, reason, status };
  }

  const WAF_STATUS_CODES = new Set([401, 403, 406, 409, 412, 418, 421, 423, 429, 444, 451, 503, 520, 521, 522, 523, 524, 525, 526]);
  if (WAF_STATUS_CODES.has(status)) {
    let name = `WAF Edge Firewall (HTTP ${status})`;
    const lower = (htmlText || '').toLowerCase();
    const serverHeader = String(resHeaders?.get?.('server') || '').toLowerCase();
    const serverTiming = String(resHeaders?.get?.('server-timing') || '').toLowerCase();
    if (lower.includes('akamai') || lower.includes('edgesuite') || serverTiming.includes('ak_p') || lower.includes('sec-if-cpt-container')) {
      name = `Akamai Bot Manager (HTTP ${status} Access Denied)`;
    } else if (lower.includes('cloudflare') || serverHeader.includes('cloudflare') || lower.includes('cf-browser-verification') || lower.includes('cf-challenge')) {
      name = `Cloudflare Turnstile / Challenge (HTTP ${status})`;
    } else if (lower.includes('datadome')) {
      name = `DataDome Bot Shield (HTTP ${status})`;
    } else if (lower.includes('perimeterx') || lower.includes('px-captcha')) {
      name = `PerimeterX / HUMAN (HTTP ${status})`;
    } else if (lower.includes('incapsula') || lower.includes('imperva')) {
      name = `Imperva Incapsula WAF (HTTP ${status})`;
    } else if (lower.includes('awswaf') || lower.includes('aws-waf-token')) {
      name = `AWS WAF Challenge (HTTP ${status})`;
    } else if (lower.includes('imunify360') || lower.includes('i360')) {
      name = `Imunify360 Bot Shield (HTTP ${status})`;
    } else if (lower.includes('sucuri') || lower.includes('cloudproxy') || resHeaders?.get?.('x-sucuri-id')) {
      name = `Sucuri CloudProxy WAF (HTTP ${status})`;
    } else if (lower.includes('wordfence') || lower.includes('wfwaf')) {
      name = `Wordfence WAF (HTTP ${status})`;
    } else if (status === 403) {
      name = 'HTTP 403 Forbidden / Bot Shield';
    } else if (status === 429) {
      name = 'HTTP 429 Too Many Requests';
    }
    return { isBotProtected: true, reason: name, status };
  }

  if (
    (lower.includes('_incapsula_resource') && !/<(?:h1|h2|main|article)\b/i.test(lower) && lower.length < 4000) ||
    lower.includes('incapsula incident id') ||
    lower.includes('sec-if-cpt-container') ||
    lower.includes('scf-akamai-logo') ||
    lower.includes('errors.edgesuite.net') ||
    lower.includes('cf-browser-verification') ||
    lower.includes('cf_chl_prog') ||
    lower.includes('challenge-platform') ||
    lower.includes('geo.captcha-delivery.com') ||
    lower.includes('datadome') ||
    lower.includes('px-captcha') ||
    lower.includes('perimeterx') ||
    lower.includes('attention required! | cloudflare') ||
    lower.includes('<title>just a moment...</title>') ||
    lower.includes('imunify360') ||
    lower.includes('sgcaptcha') ||
    lower.includes('.well-known/sgcaptcha') ||
    lower.includes('wfwaf-authcookie') ||
    lower.includes('sucuri_cloudproxy') ||
    lower.includes('bitninja') ||
    (lower.includes('<title>access denied</title>') && lower.includes("you don't have permission"))
  ) {
    let name = 'WAF JavaScript Challenge';
    if (lower.includes('akamai') || lower.includes('edgesuite') || lower.includes('sec-if-cpt-container')) {
      name = 'Akamai Bot Manager Challenge';
    } else if (lower.includes('cloudflare') || lower.includes('cf_chl') || lower.includes('just a moment')) {
      name = 'Cloudflare Security Challenge';
    } else if (lower.includes('datadome')) {
      name = 'DataDome Bot Challenge';
    } else if (lower.includes('perimeterx') || lower.includes('px-captcha')) {
      name = 'PerimeterX Security Challenge';
    } else if (lower.includes('imunify360')) {
      name = 'Imunify360 JavaScript Challenge';
    } else if (lower.includes('sgcaptcha')) {
      name = 'SiteGround Bot Captcha';
    } else if (lower.includes('sucuri')) {
      name = 'Sucuri CloudProxy Challenge';
    } else if (lower.includes('wfwaf')) {
      name = 'Wordfence Security Challenge';
    }
    return { isBotProtected: true, reason: name, status: status || 200 };
  }

  // Detect generic JS/cookie anti-bot interstitials on HTTP 200 with no real content
  if (
    status >= 200 &&
    status < 300 &&
    lower.length > 0 &&
    lower.length < 8000 &&
    !lower.includes('<h1') &&
    !lower.includes('<main') &&
    !lower.includes('<article') &&
    (
      (lower.includes('document.cookie') && (lower.includes('location.reload') || lower.includes('window.location') || lower.includes('location.href'))) ||
      (lower.includes('<script') && !lower.includes('<title>') && !lower.includes('</p>'))
    )
  ) {
    return { isBotProtected: true, reason: 'Anti-Bot JavaScript / Cookie Challenge', status };
  }

  return { isBotProtected: false, reason: null, status };
}

async function fetchGoogleSerpInfo(query, num = 2) {
  const apiKey = process.env.SERPER_API_KEY;
  if (!apiKey || !query) return null;
  try {
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ q: query, num }),
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  }
}

const SHARED_PLATFORM_HOSTS = new Set([
  'github.com', 'gitlab.com', 'wordpress.com', 'blogspot.com', 'medium.com', 'substack.com',
  'twitter.com', 'x.com', 'facebook.com', 'linkedin.com', 'instagram.com', 'youtube.com',
  'wikipedia.org', 'wikidata.org', 'wixsite.com', 'squarespace.com', 'shopify.com'
]);

const WIKIDATA_CONCEPT_DISQUALIFIERS = /\b(rail|railway|railroad|locomotive|coupling|buffer stop|train|rolling stock|station|chemistry|chemical|solution|reagent|compound|mineral|genus|species|theorem|concept|abstract|disambiguation|wikimedia|mechanical|computing buffer|data buffer|memory buffer)\b/i;
const WIKIDATA_DISQUALIFIED_P31 = new Set([
  'Q35120',   // entity
  'Q151885',  // concept
  'Q4167410', // Wikimedia disambiguation page
  'Q13406463',// Wikimedia list article
  'Q11266439',// Wikimedia template
  'Q101352'   // family name
]);

function normalizeHostValue(raw) {
  return String(raw || '').trim().replace(/^https?:\/\//i, '').split(/[/?#]/)[0].replace(/^www\./i, '').toLowerCase();
}

export function hostsMatchStrict(a, b, { allowSharedRoot = false } = {}) {
  if (!a || !b || !a.includes('.') || !b.includes('.')) return false;
  if (SHARED_PLATFORM_HOSTS.has(a) || SHARED_PLATFORM_HOSTS.has(b)) {
    if (allowSharedRoot && a === b) return true;
    return false;
  }
  return a === b || a.endsWith('.' + b) || b.endsWith('.' + a);
}

function extractSocialHandles(urls = []) {
  const handles = { x: new Set(), github: new Set(), instagram: new Set(), linkedin: new Set(), facebook: new Set() };
  for (const raw of urls) {
    try {
      const u = new URL(String(raw));
      const host = u.hostname.replace(/^www\./i, '').toLowerCase();
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts.length === 0) continue;
      if (host === 'twitter.com' || host === 'x.com') handles.x.add(parts[0].replace(/^@/, '').toLowerCase());
      else if (host === 'github.com') handles.github.add(parts[0].toLowerCase());
      else if (host === 'instagram.com') handles.instagram.add(parts[0].replace(/^@/, '').toLowerCase());
      else if (host === 'facebook.com') handles.facebook.add(parts[0].toLowerCase());
      else if (host === 'linkedin.com' && (parts[0] === 'company' || parts[0] === 'school') && parts[1]) {
        handles.linkedin.add(parts[1].toLowerCase());
      }
    } catch {}
  }
  return handles;
}

function getClaimStrings(claims, prop) {
  return (claims?.[prop] || [])
    .map(c => c?.mainsnak?.datavalue?.value)
    .filter(v => typeof v === 'string' && v.trim().length > 0)
    .map(v => v.trim());
}

function getClaimQids(claims, prop) {
  return (claims?.[prop] || [])
    .map(c => c?.mainsnak?.datavalue?.value?.id)
    .filter(Boolean)
    .map(id => String(id).toUpperCase());
}

function canonicalizeSameAsUrl(raw) {
  try {
    const u = new URL(String(raw).trim());
    if (!/^https?:$/i.test(u.protocol)) return null;
    u.hash = '';
    u.search = '';
    u.protocol = 'https:';
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'twitter.com' || host === 'mobile.twitter.com' || host === 'x.com' || host === 'mobile.x.com') {
      u.hostname = 'x.com';
    } else {
      u.hostname = u.hostname.toLowerCase();
    }
    return u.href.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function dedupeSameAsLinks(urls = [], allowWikidata = false) {
  const seen = new Map();
  for (const raw of urls) {
    const canon = canonicalizeSameAsUrl(raw);
    if (!canon) continue;
    const key = canon.replace(/^https:\/\/www\./i, 'https://').toLowerCase();
    if (!allowWikidata && key.includes('wikidata.org')) continue;
    if (!seen.has(key)) {
      seen.set(key, canon);
    }
  }
  return Array.from(seen.values());
}

async function lookupWikidataEntity(searchTerms = [], candidateHosts = [], knownSameAs = [], { isRootAudit = false } = {}) {
  try {
    const cleanHosts = [...new Set(candidateHosts.map(normalizeHostValue).filter(Boolean))];
    const baseTerms = searchTerms.map(t => String(t || '').trim()).filter(t => t.length >= 2);
    const validTerms = [...new Set([...baseTerms, ...cleanHosts.slice(0, 1)])];
    const siteHandles = extractSocialHandles(knownSameAs);

    for (const term of validTerms) {
      const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(term)}&language=en&format=json&limit=10`;
      const res = await fetch(searchUrl, { headers: { 'User-Agent': 'Enomai-GEO-Audit/1.0 (https://enomai.com)' }, signal: AbortSignal.timeout(3500) });
      if (!res.ok) continue;
      const data = await res.json();
      const hits = data?.search || [];
      if (hits.length === 0) continue;

      const ids = hits.map(h => h.id).slice(0, 10).join('|');
      const entUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids}&props=labels|descriptions|claims|sitelinks&languages=en&format=json`;
      const entRes = await fetch(entUrl, { headers: { 'User-Agent': 'Enomai-GEO-Audit/1.0 (https://enomai.com)' }, signal: AbortSignal.timeout(3500) });
      if (!entRes.ok) continue;
      const entData = await entRes.json();
      const entities = entData?.entities || {};

      const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const brandTargets = baseTerms.map(norm).filter(Boolean);
      let bestCandidate = null;

      for (const id of hits.map(h => h.id)) {
        const ent = entities[id];
        if (!ent) continue;
        const claims = ent.claims || {};
        const rawOfficialUrls = getClaimStrings(claims, 'P856');
        const officialUrls = rawOfficialUrls.map(normalizeHostValue).filter(Boolean);
        const label = ent.labels?.en?.value || '';
        const normLabel = norm(label);
        const description = (ent.descriptions?.en?.value || '').toLowerCase();
        const p31Qids = getClaimQids(claims, 'P31');
        const enwiki = ent.sitelinks?.enwiki?.title;
        const wikipediaUrl = enwiki ? `https://en.wikipedia.org/wiki/${encodeURIComponent(enwiki.replace(/ /g, '_'))}` : null;

        const hasRootP856 = rawOfficialUrls.some(u => /^https?:\/\/[^/]+\/?$/i.test(String(u || '').trim()));
        const hostMatches = officialUrls.some(u => cleanHosts.some(ch => hostsMatchStrict(u, ch, { allowSharedRoot: isRootAudit && hasRootP856 })));
        const xMatch = getClaimStrings(claims, 'P2002').some(h => siteHandles.x.has(h.toLowerCase()));
        const ghMatch = getClaimStrings(claims, 'P2037').some(h => siteHandles.github.has(h.toLowerCase()));
        const igMatch = getClaimStrings(claims, 'P2003').some(h => siteHandles.instagram.has(h.toLowerCase()));
        const liMatch = getClaimStrings(claims, 'P4264').some(h => siteHandles.linkedin.has(h.toLowerCase()));
        const fbMatch = getClaimStrings(claims, 'P2013').some(h => siteHandles.facebook.has(h.toLowerCase()));
        const socialMatches = xMatch || ghMatch || igMatch || liMatch || fbMatch;

        const hasDisqualifiedClass = p31Qids.some(q => WIKIDATA_DISQUALIFIED_P31.has(q));
        const hasDisqualifiedDesc = WIKIDATA_CONCEPT_DISQUALIFIERS.test(description);
        if (!hostMatches && (hasDisqualifiedClass || hasDisqualifiedDesc)) {
          continue;
        }

        const conflictingOfficialSite = officialUrls.length > 0 && !hostMatches;
        if (!(hostMatches || (socialMatches && !conflictingOfficialSite))) {
          continue;
        }

        let score = 0;
        if (hostMatches) score += 60;
        if (socialMatches && !conflictingOfficialSite) score += 25;
        const exactLabelMatch = brandTargets.some(bt => bt && normLabel === bt);
        const partialLabelMatch = !exactLabelMatch && brandTargets.some(bt => bt && (normLabel.includes(bt) || bt.includes(normLabel)));
        if (exactLabelMatch) score += 40;
        else if (partialLabelMatch) score += 15;
        else if (brandTargets.length > 0) score -= 45; // Penalize sister/sub-brand mismatch (e.g. More4 vs Channel 4)

        if (hasRootP856 && hostMatches) score += 10;

        if (score >= 45 && (!bestCandidate || score > bestCandidate.score)) {
          const confidence = score >= 90 ? 'High' : (score >= 65 ? 'Medium' : 'Low');
          const matchMethod = hostMatches
            ? (exactLabelMatch ? 'official_website_p856+exact_label' : 'official_website_p856')
            : 'official_social_handle';
          bestCandidate = {
            score,
            qid: id.toUpperCase(),
            wikidataUrl: `https://www.wikidata.org/wiki/${id.toUpperCase()}`,
            label,
            description,
            wikipediaUrl,
            officialUrls,
            matchMethod,
            confidence,
          };
        }
      }

      if (bestCandidate) {
        return bestCandidate;
      }
    }
  } catch (err) {
    // Graceful non-blocking failure on Wikidata API timeouts
  }
  return null;
}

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

function isTimeoutOrResetFetchError(err) {
  const { codes, combinedMessage } = extractFetchErrorCodes(err);
  const isDns =
    codes.some(c => ['ENOTFOUND', 'EAI_AGAIN', 'ENODATA', 'ESERVFAIL', 'EBADNAME'].includes(c)) ||
    /ENOTFOUND|getaddrinfo|EAI_AGAIN/i.test(combinedMessage);
  if (isDns) return false;
  return (
    codes.some(c => ['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'UND_ERR_CONNECT_TIMEOUT', 'EPIPE', 'EHOSTUNREACH'].includes(c)) ||
    /Request timeout|ETIMEDOUT|ECONNRESET|ECONNREFUSED|UND_ERR_CONNECT_TIMEOUT|socket hang up/i.test(combinedMessage)
  );
}

function isInvalidOrSinkholeIp(ip) {
  return isPrivateOrReservedIp(ip);
}

const SKIP_LINK_CLEANER_REGEX = /^(?:skip to (?:main |primary )?content|skip navigation|jump to content|back to top|דלג לתוכן(?: העיקרי)?|מעבר לתוכן(?: העיקרי)?)\s*[:\-|\u2013\u2014]?\s*/i;

export function cleanExtractedText(raw) {
  let text = String(raw || '').replace(/\s+/g, ' ').trim();
  while (SKIP_LINK_CLEANER_REGEX.test(text)) {
    text = text.replace(SKIP_LINK_CLEANER_REGEX, '').trim();
  }
  return text;
}

export function normalizeCertificationLabel(cert) {
  if (!cert) return '';
  if (typeof cert === 'string') return cert.trim();
  if (typeof cert === 'object') {
    const label = cert.name || cert.title || cert.label || cert.certificationIdentification || cert.type || cert['@type'] || '';
    return String(label).trim();
  }
  return '';
}

const CHROME_STRIP_SELECTOR = [
  'script', 'style', 'noscript', 'svg', 'nav', 'header', 'footer',
  '[role="navigation"]', '[role="banner"]', '[role="contentinfo"]', 'menu', 'aside',
  '[aria-label*="navigation" i]',
  'a[href^="#"]', '.skip-link', '.skip-to-content', '.skiplink',
  '[class*="skip-link" i]', '[class*="skip-to-" i]', '[id*="skip-link" i]', '[id*="skip-to-" i]',
  '.sr-only', '.visually-hidden', '.screen-reader-text', '[aria-hidden="true"]',
  '[role="dialog"]', '[role="alertdialog"]', '[id*="cookie" i]', '[class*="cookie" i]',
  '[id*="consent" i]', '[class*="consent" i]', '[aria-label*="cookie" i]', '[aria-label*="consent" i]',
  '[id*="CybotCookiebot" i]', '[class*="CybotCookiebot" i]', '[class*="gdpr" i]', '[id*="gdpr" i]',
  '[id*="onetrust" i]', '[class*="onetrust" i]', '.ot-sdk-container'
].join(', ');

const BOILERPLATE_PASSAGE_RE = /(?:accept all cookies|reject all cookies|manage cookie(?:s| preferences| settings)?|we use cookies to|this (?:website|site) uses cookies|your privacy choices|strictly necessary cookies|targeting cookies|cookie consent|save & accept|sign in to continue|log in to continue|already have an account\?|create a free account|forgot your password|enable javascript to run|browser is no longer supported)/i;

export function isBoilerplateText(text) {
  const s = String(text || '').trim();
  if (!s) return true;
  if (BOILERPLATE_PASSAGE_RE.test(s)) return true;
  // Reject login / nav stub phrases masquerading as content
  if (s.length < 45 && /^(?:sign in|log in|get started|learn more|read more|contact us|privacy policy|terms of service|cookie policy)$/i.test(s)) {
    return true;
  }
  return false;
}

export function extractStructuredPassages($, pageUrl, companyName = '', maxPassages = 20) {
  const clone = $('body').length ? $('body').clone() : $.root().clone();
  clone.find(CHROME_STRIP_SELECTOR).remove();

  const passages = [];
  const seen = new Set();
  let currentSection = companyName ? `${companyName} Overview` : 'Main Content';

  clone.find('h1, h2, h3, h4, p, li, blockquote, dt, dd').each((_, el) => {
    const tag = (el.tagName || el.name || '').toLowerCase();
    if ((tag === 'li' || tag === 'blockquote' || tag === 'dd') && $(el).find('h1, h2, h3, h4, p, div').length > 0) {
      return;
    }
    const raw = $(el).text();
    const text = cleanExtractedText(raw);
    if (!text || text.length < 25 || text.length > 650) return;
    if (isBoilerplateText(text)) return;

    if (/^h[1-4]$/.test(tag)) {
      currentSection = text.substring(0, 120);
    }

    const dedupeKey = text.toLowerCase().slice(0, 140);
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);

    passages.push({
      url: pageUrl,
      section: currentSection,
      text,
      type: tag || 'p',
    });

    if (passages.length >= maxPassages) return false;
  });

  return passages;
}

const SKIP_SUBPAGE_PATH_RE = /\/(?:login|signin|sign-in|signup|register|cart|checkout|wp-login|wp-admin|privacy|cookies|terms|legal|accessibility-statement|feed|rss)(?:\/|$)/i;
const SKIP_SUBPAGE_EXT_RE = /\.(?:pdf|png|jpe?g|webp|gif|svg|css|js|xml|json|zip|mp4|mp3|ico|woff2?)$/i;

function classifySiteUrl(pathname = '') {
  const p = decodeURIComponent(String(pathname || '')).toLowerCase();
  if (!p || p === '/' || /^\/(?:he|en|ar|fr|es|de)\/?$/.test(p)) return 'homepage';
  if (/\/(?:pricing|plans|packages|tariffs|fees|rates|עמלות|תעריפים|מסלולים)(?:\/|$)/i.test(p)) return 'pricing_plans';
  if (/\/(?:faq|help|support|contact|customer-service|branches|תמיכה|שאלות|צור-קשר|סניפים|שירות)(?:\/|$)/i.test(p)) return 'support_faq';
  if (/\/(?:about|company|mission|team|leadership|investors|press|news|trust|security|אודות|משקיעים|קריירה)(?:\/|$)/i.test(p)) return 'about_trust';
  if (/\/(?:product|products|solutions|services|features|platform|mortgage|mortgages|loan|loans|credit|cards|deposit|deposits|savings|business|biz|commercial|private|personal|משכנתא|משכנתאות|הלוואות|הלוואה|פיקדונות|פקדונות|חסכונות|אשראי|כרטיסי|עסקים|פרטיים|השקעות|מט.?ח|עו.?ש|מוצרים|שירותים)(?:\/|$)/i.test(p)) return 'product_service';
  if (/\/(?:category|categories|topic|topics|hub|guide|guides|articles|blog|resources|catalog|קטגוריות|מדריכים|מאמרים)(?:\/|$)/i.test(p)) return 'category_hub';
  return 'other';
}

function scoreSubpageCandidate(pathname = '', category = 'other') {
  const p = decodeURIComponent(String(pathname || '')).toLowerCase();
  const depth = p.split('/').filter(Boolean).length;
  let score = 10;
  if (category === 'product_service') score = 45;
  else if (category === 'pricing_plans') score = 40;
  else if (category === 'category_hub') score = 35;
  else if (category === 'support_faq') score = 32;
  else if (category === 'about_trust') score = 28;
  // Prefer cleaner, shallower hub/product URLs over deep archive URLs
  score -= Math.max(0, depth - 3) * 4;
  return score;
}

function collectHighValueSubpageUrls($, baseUrl, allowedHost) {
  const baseBare = String(allowedHost || '').replace(/^www\./i, '').toLowerCase();
  const scored = [];
  const seen = new Set([baseUrl.replace(/\/+$/, '')]);

  $('a[href]').each((_, el) => {
    const href = ($(el).attr('href') || '').trim();
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return;
    try {
      const resolved = new URL(href, baseUrl);
      if (!/^https?:$/i.test(resolved.protocol)) return;
      const targetBare = resolved.hostname.replace(/^www\./i, '').toLowerCase();
      if (targetBare !== baseBare) return;
      if (SKIP_SUBPAGE_EXT_RE.test(resolved.pathname) || SKIP_SUBPAGE_PATH_RE.test(resolved.pathname)) return;
      resolved.hash = '';
      resolved.search = '';
      const canonical = resolved.href.replace(/\/+$/, '');
      if (seen.has(canonical) || resolved.pathname === '/' || resolved.pathname === '') return;
      seen.add(canonical);
      const category = classifySiteUrl(resolved.pathname);
      if (category === 'homepage') return;
      const priority = scoreSubpageCandidate(resolved.pathname, category);
      scored.push({ url: resolved.href, category, priority, source: 'homepage_link' });
    } catch (_) {}
  });

  scored.sort((a, b) => b.priority - a.priority);
  return scored.slice(0, 30).map(s => s.url);
}

function parseRobotsTxtForAiBots(robotsText = '') {
  const lines = String(robotsText || '').split(/\r?\n/);
  const agents = new Map();
  let currentAgents = [];
  const sitemaps = [];

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    if (key === 'sitemap' && val) {
      if (!sitemaps.includes(val)) sitemaps.push(val);
    } else if (key === 'user-agent') {
      const agent = val.toLowerCase();
      if (!agents.has(agent)) agents.set(agent, { allow: [], disallow: [] });
      currentAgents = [agent];
    } else if ((key === 'disallow' || key === 'allow') && currentAgents.length > 0) {
      for (const ag of currentAgents) {
        agents.get(ag)[key].push(val);
      }
    }
  }

  const evalBot = (botName) => {
    const rule = agents.get(botName.toLowerCase()) || agents.get('*');
    if (!rule) return 'not_specified';
    if (rule.disallow.includes('/')) {
      return rule.allow.length > 0 ? 'partial' : 'disallowed';
    }
    if (rule.disallow.length > 0) return 'partial';
    return 'allowed';
  };

  return {
    sitemaps: sitemaps.slice(0, 5),
    ai_crawlers: {
      Googlebot: evalBot('Googlebot'),
      'Google-Extended': evalBot('Google-Extended'),
      GPTBot: evalBot('GPTBot'),
      'OAI-SearchBot': evalBot('OAI-SearchBot'),
      ClaudeBot: evalBot('ClaudeBot'),
      PerplexityBot: evalBot('PerplexityBot'),
      '*': evalBot('*'),
    },
  };
}

async function fetchRobotsAndSitemaps(originUrl, allowedHost, preferredUa = null) {
  const baseBare = String(allowedHost || '').replace(/^www\./i, '').toLowerCase();
  const origin = new URL(originUrl).origin;
  const headers = {
    'User-Agent': preferredUa || 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
    'Accept': 'text/plain,application/xml,text/xml,*/*;q=0.8',
  };

  let robotsPolicy = { found: false, url: `${origin}/robots.txt`, sitemap_urls: [], ai_crawlers: {} };
  try {
    const rRes = await safeHttpGet(`${origin}/robots.txt`, headers, 3500);
    if (rRes.status >= 200 && rRes.status < 300) {
      const rText = await rRes.text();
      if (rText && !/<html/i.test(rText.slice(0, 300))) {
        const parsed = parseRobotsTxtForAiBots(rText);
        robotsPolicy = {
          found: true,
          url: rRes.url || `${origin}/robots.txt`,
          sitemap_urls: parsed.sitemaps,
          ai_crawlers: parsed.ai_crawlers,
        };
      }
    }
  } catch (_) {}

  const candidateSitemaps = [
    ...robotsPolicy.sitemap_urls,
    `${origin}/sitemap.xml`,
    `${origin}/sitemap_index.xml`,
    `${origin}/wp-sitemap.xml`,
  ].filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 4);

  const discoveredUrls = [];
  let sitemapFoundUrl = null;

  const extractLocs = (xmlText) => {
    const locs = [];
    const re = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
    let m;
    while ((m = re.exec(xmlText)) !== null) {
      locs.push(m[1].trim());
      if (locs.length >= 250) break;
    }
    return locs;
  };

  for (const smUrl of candidateSitemaps) {
    if (!/^https?:\/\//i.test(String(smUrl || ''))) continue;
    try {
      const smRes = await safeHttpGet(smUrl, headers, 4000);
      if (smRes.status < 200 || smRes.status >= 300) continue;
      const xml = await smRes.text();
      if (!xml || !/<(?:urlset|sitemapindex)/i.test(xml)) continue;
      sitemapFoundUrl = smRes.url || smUrl;

      if (/<sitemapindex/i.test(xml)) {
        const childSitemaps = extractLocs(xml).slice(0, 2);
        for (const childUrl of childSitemaps) {
          if (!/^https?:\/\//i.test(String(childUrl || ''))) continue;
          try {
            const cRes = await safeHttpGet(childUrl, headers, 3500);
            if (cRes.status >= 200 && cRes.status < 300) {
              const cXml = await cRes.text();
              discoveredUrls.push(...extractLocs(cXml));
            }
          } catch (_) {}
        }
      } else {
        discoveredUrls.push(...extractLocs(xml));
      }
      if (discoveredUrls.length > 0) break;
    } catch (_) {}
  }

  const cleanSitemapUrls = [];
  const seen = new Set();
  for (const raw of discoveredUrls) {
    try {
      const u = new URL(raw);
      if (!/^https?:$/i.test(u.protocol)) continue;
      const bare = u.hostname.replace(/^www\./i, '').toLowerCase();
      if (bare !== baseBare) continue;
      if (SKIP_SUBPAGE_EXT_RE.test(u.pathname) || SKIP_SUBPAGE_PATH_RE.test(u.pathname)) continue;
      u.hash = '';
      u.search = '';
      const canon = u.href.replace(/\/+$/, '');
      if (seen.has(canon) || u.pathname === '/' || u.pathname === '') continue;
      seen.add(canon);
      cleanSitemapUrls.push(u.href);
    } catch (_) {}
  }

  return {
    robotsPolicy,
    sitemapDiscovery: {
      found: Boolean(sitemapFoundUrl),
      sitemap_url: sitemapFoundUrl,
      total_urls_discovered: cleanSitemapUrls.length,
    },
    sitemapUrls: cleanSitemapUrls,
  };
}

export function detectRequestedSubpageIntents(targetQuestions = [], focusAreas = [], originUrl = '') {
  const combined = [
    ...(Array.isArray(targetQuestions) ? targetQuestions : [targetQuestions]),
    ...(Array.isArray(focusAreas) ? focusAreas : [focusAreas]),
  ]
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .join(' ');

  const priorityBuckets = [];
  const probePaths = [];

  if (/(?:pricing|price|cost|plan|plans|tier|subscription|billing|free trial|מחיר|תמחור|עלות|מחירון|מסלול|עמלות|תעריף)/i.test(combined)) {
    priorityBuckets.push('pricing_plans');
    probePaths.push('/pricing', '/plans');
  }
  if (/(?:faq|help|support|docs|documentation|api|guide|contact|שאלות|תמיכה|עזרה|מדריך|צור-קשר|שירות)/i.test(combined)) {
    priorityBuckets.push('support_faq');
    probePaths.push('/faq', '/help', '/docs', '/support');
  }
  if (/(?:product|products|feature|features|solution|solutions|platform|service|services|מוצר|מוצרים|שירות|שירותים|פתרונות)/i.test(combined)) {
    priorityBuckets.push('product_service');
    probePaths.push('/products', '/features');
  }
  if (/(?:about|company|security|trust|compliance|privacy|אודות|חברה|אבטחה)/i.test(combined)) {
    priorityBuckets.push('about_trust');
    probePaths.push('/about');
  }

  const probeUrls = [];
  if (originUrl) {
    try {
      const origin = new URL(originUrl).origin;
      for (const p of [...new Set(probePaths)]) {
        probeUrls.push(`${origin}${p}`);
      }
    } catch (_) {}
  }

  return {
    priorityBuckets: [...new Set(priorityBuckets)],
    probeUrls,
  };
}

export function selectBalancedSiteUrls(homepageCandidates = [], sitemapUrls = [], canonicalHomeUrl = '', maxSubpages = 14, priorityBuckets = []) {
  const seen = new Set([String(canonicalHomeUrl || '').replace(/\/+$/, '')]);
  const pool = [];
  const prioritySet = new Set(Array.isArray(priorityBuckets) ? priorityBuckets : []);

  for (const u of [...homepageCandidates, ...sitemapUrls]) {
    try {
      const parsed = new URL(u);
      const canon = parsed.href.replace(/\/+$/, '');
      if (seen.has(canon)) continue;
      const category = classifySiteUrl(parsed.pathname);
      if (category === 'homepage') continue;
      seen.add(canon);
      const boost = prioritySet.has(category) ? 60 : 0;
      pool.push({
        url: parsed.href,
        category,
        priority: scoreSubpageCandidate(parsed.pathname, category) + boost,
      });
    } catch (_) {}
  }

  pool.sort((a, b) => b.priority - a.priority);

  // Pick balanced coverage across product_service, category_hub, pricing_plans, support_faq, about_trust, other
  // Any intent-matched priorityBuckets are placed FIRST so they are crawled before subpage deadlines.
  const selected = [];
  const selectedSet = new Set();
  const baseBuckets = ['product_service', 'category_hub', 'pricing_plans', 'support_faq', 'about_trust', 'other'];
  const buckets = [
    ...Array.from(prioritySet).filter((b) => baseBuckets.includes(b)),
    ...baseBuckets.filter((b) => !prioritySet.has(b)),
  ];
  const bucketCaps = {
    product_service: prioritySet.has('product_service') ? 6 : 5,
    category_hub: 3,
    pricing_plans: prioritySet.has('pricing_plans') ? 4 : 2,
    support_faq: prioritySet.has('support_faq') ? 4 : 2,
    about_trust: prioritySet.has('about_trust') ? 3 : 2,
    other: 2,
  };

  for (const bucket of buckets) {
    let taken = 0;
    for (const item of pool) {
      if (selected.length >= maxSubpages) break;
      if (item.category === bucket && !selectedSet.has(item.url) && taken < bucketCaps[bucket]) {
        selected.push(item.url);
        selectedSet.add(item.url);
        taken++;
      }
    }
  }

  for (const item of pool) {
    if (selected.length >= maxSubpages) break;
    if (!selectedSet.has(item.url)) {
      selected.push(item.url);
      selectedSet.add(item.url);
    }
  }

  return selected;
}

export function detectLoginWallOrAuthGate($, finalUrl = '', rawHtml = '', approxWordCount = 0, homePassages = []) {
  try {
    const pathname = new URL(String(finalUrl || 'https://example.com')).pathname.toLowerCase();
    if (/\/(?:accounts\/login|login|signin|sign-in|authwall|checkpoint|challenge)(?:\/|$)/i.test(pathname)) {
      return `Redirected to authentication / login wall (${pathname})`;
    }
  } catch {}
  const lower = String(rawHtml || '').toLowerCase();
  const bodyText = ($ ? $('body').text() : '').replace(/\s+/g, ' ').trim().toLowerCase();
  const hasPasswordInput = ($ ? $('input[type="password"]').length > 0 : false) || lower.includes('type="password"') || lower.includes("type='password'");
  const hasAuthWallCopy =
    /(?:log in to|sign up to see|sign in to continue|create an account to|continue with facebook|forgot password\?|don't have an account\? sign up|we're sorry, but instagram|enable javascript to run)/i.test(bodyText) ||
    /(?:"login_page"|accounts\/login|loginform)/i.test(lower);
  const isThinContent = approxWordCount < 100 && (!Array.isArray(homePassages) || homePassages.length <= 1);
  if (isThinContent && (hasPasswordInput || hasAuthWallCopy)) {
    return 'Login wall or authentication-gated JS shell returned minimal public HTML content';
  }
  return null;
}

export function evaluateCrawlSufficiency({
  loginWallReason = null,
  homeWordCount = 0,
  totalWords = 0,
  passagesCount = 0,
  pagesAudited = 1,
  headingsCount = 0,
  schemasFound = 0,
  groundingHealth = 0,
  httpStatus = 200,
} = {}) {
  if (loginWallReason) {
    return { insufficient: true, reason: loginWallReason };
  }
  if (homeWordCount < 40 && passagesCount === 0 && totalWords < 60 && headingsCount === 0) {
    return {
      insufficient: true,
      reason: `Empty or client-rendered static HTML shell (${homeWordCount} visible words, 0 extracted passages, 0 headings across ${pagesAudited} page(s); HTTP ${httpStatus || 200}).`,
    };
  }
  if (homeWordCount < 50 && passagesCount <= 1 && totalWords < 100 && headingsCount === 0 && schemasFound === 0) {
    return {
      insufficient: true,
      reason: `Static HTML crawl yielded insufficient public content (${homeWordCount} words, ${passagesCount} passage(s), 0 headings, 0 schemas).`,
    };
  }
  if (pagesAudited <= 1 && homeWordCount < 80 && passagesCount <= 1 && groundingHealth < 25) {
    return {
      insufficient: true,
      reason: `Crawl yield and grounding health below minimum threshold (${homeWordCount} words, ${passagesCount} passage(s), ${groundingHealth}% grounding health on 1 page).`,
    };
  }
  return { insufficient: false, reason: null };
}

async function fetchSubpagePassages(urls, companyName, originHost, preferredUa = null, acceptLanguage = 'en-US,en;q=0.9', deadlineAt = Date.now() + 18000) {
  const cheerioMod = await import('cheerio');
  const cheerioLoad = cheerioMod.load || cheerioMod.default?.load;
  const subPassages = [];
  const crawledPages = [];
  const concurrency = 4;

  for (let i = 0; i < urls.length; i += concurrency) {
    const remaining = deadlineAt - Date.now();
    if (remaining <= 1000) break;
    const perReqTimeout = Math.min(5500, remaining);
    const batch = urls.slice(i, i + concurrency);
    await Promise.all(batch.map(async (subUrl) => {
      try {
        const res = await safeHttpGet(
          subUrl,
          {
            'User-Agent': preferredUa || 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': acceptLanguage,
          },
          perReqTimeout
        );
        if (res.status < 200 || res.status >= 300) return;
        const finalUrl = res.url || subUrl;
        const finalParsed = new URL(finalUrl);
        const finalHost = finalParsed.hostname.replace(/^www\./i, '').toLowerCase();
        if (finalHost !== String(originHost || '').replace(/^www\./i, '').toLowerCase()) return;
        const html = await res.text();
        if (!html || html.length < 200) return;
        const sub$ = cheerioLoad(html);
        const pageTitle = sub$('title').text().replace(/\s+/g, ' ').trim();
        const h1Text = sub$('h1').first().text().replace(/\s+/g, ' ').trim();
        const bodyText = sub$('body').text().replace(/\s+/g, ' ').trim();
        const wordCount = bodyText ? bodyText.split(' ').filter(Boolean).length : 0;

        const pageSchemas = [];
        sub$('script[type="application/ld+json"]').each((_, el) => {
          try {
            const parsed = JSON.parse(sub$(el).html() || '{}');
            const items = Array.isArray(parsed) ? parsed : (Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed]);
            for (const it of items) {
              const t = it?.['@type'];
              if (Array.isArray(t)) pageSchemas.push(...t);
              else if (typeof t === 'string') pageSchemas.push(t);
            }
          } catch (_) {}
        });

        let imgTotal = 0;
        let imgMissingAlt = 0;
        sub$('img').each((_, img) => {
          imgTotal++;
          if (!sub$(img).attr('alt')) imgMissingAlt++;
        });

        const extracted = extractStructuredPassages(sub$, finalUrl, companyName, 8);
        const category = classifySiteUrl(finalParsed.pathname);
        crawledPages.push({
          url: finalUrl,
          title: pageTitle.slice(0, 90),
          h1: h1Text.slice(0, 90),
          category,
          word_count: wordCount,
          schemas: [...new Set(pageSchemas)],
          has_h1: Boolean(h1Text),
          has_canonical: Boolean(sub$('link[rel="canonical"]').attr('href')),
          images_total: imgTotal,
          missing_alt_count: imgMissingAlt,
          passage_count: extracted.length,
        });
        if (extracted.length > 0) {
          subPassages.push(...extracted);
        }
      } catch (_) {}
    }));
  }

  return { subPassages, crawledPages };
}


async function runPsiFallbackEnrichment({
  result,
  normalizedUrl,
  hostname,
  bareHost,
  destinationHost,
  formattedBrand,
  candidateHosts,
  botReason,
  enablePsiFallback = true,
  psiTimeoutMs = 75000,
  onProgress = null,
  isThinShell = false,
}) {
    let psiTargetUrl = normalizedUrl;
    try {
      const candObj = new URL(result.canonical_url);
      const candHost = candObj.hostname.toLowerCase();
      const sameDomain =
        hostsMatchStrict(candHost, hostname, { allowSharedRoot: true }) ||
        hostsMatchStrict(candHost, bareHost, { allowSharedRoot: true });
      if (sameDomain && !/\/(?:cdn-cgi|error|blocked)(?:\/|$)/i.test(candObj.pathname)) {
        psiTargetUrl = candObj.href;
      }
    } catch {}

    onProgress?.(isThinShell ? 'Static HTML was empty/client-rendered — running Google PageSpeed Insights / Lighthouse fallback...' : 'Direct HTML blocked by WAF — running Google PageSpeed Insights / Lighthouse fallback...', 'Google PageSpeed Insights');

    // Run Google PSI fallback, SERP index enrichment, and robots/sitemap checks in parallel
    const [psiRes, serpInfo, robotsAndSitemaps] = await Promise.all([
      enablePsiFallback
        ? fetchPageSpeedInsights(psiTargetUrl, { strategy: 'mobile', timeoutMs: psiTimeoutMs })
        : Promise.resolve({ ok: false, skipped: true, error: null }),
      (async () => {
        let s = await fetchGoogleSerpInfo(bareHost, 6);
        if (!s?.organic?.[0] && destinationHost !== hostname) {
          s = await fetchGoogleSerpInfo(hostname, 6);
        }
        return s;
      })(),
      fetchRobotsAndSitemaps(psiTargetUrl, destinationHost || hostname).catch(() => ({
        robotsPolicy: { found: false, url: `${new URL(psiTargetUrl).origin}/robots.txt`, sitemap_urls: [], ai_crawlers: {} },
        sitemapDiscovery: { found: false, sitemap_url: null, total_urls_discovered: 0 },
        sitemapUrls: [],
      })),
    ]);

    const organicHit = serpInfo?.organic?.[0];
    if (organicHit) {
      result.title = organicHit.title || '';
      result.description = organicHit.snippet || '';
      const candidateBrand = cleanTitleToName(organicHit.title, bareHost);
      if (candidateBrand && candidateBrand.length >= 2) {
        result.company_name = candidateBrand;
      }
      if (organicHit.link) {
        result.canonical_url = organicHit.link;
      }
    }

    // Live Wikidata lookup for authoritative Knowledge Graph entity
    let isRootAudit = true;
    try {
      const reqPath = new URL(normalizedUrl).pathname;
      isRootAudit = !reqPath || reqPath === '/' || /^\/(?:he|en|ar|fr|es|de)\/?$/.test(reqPath);
    } catch {}
    const searchTerms = [
      result.company_name,
      formattedBrand,
      bareHost.split('.')[0],
      hostname.replace(/^www\./, '').split('.')[0]
    ];
    const wd = await lookupWikidataEntity(searchTerms, candidateHosts, [], { isRootAudit });

    if (wd) {
      result.company_name = wd.label || result.company_name;
      if (!result.description && wd.description) {
        result.description = `${result.company_name} — ${wd.description}.`;
      }
      if (!result.title) {
        result.title = `${result.company_name} — Official Website`;
      }
    }
    result.logo_url = `https://www.google.com/s2/favicons?domain=${bareHost}&sz=128`;

    const orgType = wd
      ? (wd.label.toLowerCase().includes('airline') ? 'Airline' : 'Corporation')
      : (bareHost.includes('airline') || result.company_name.toLowerCase().includes('airline') ? 'Airline' : 'Organization');

    if (psiRes?.ok && psiRes.telemetry) {
      const psi = psiRes.telemetry;
      const serpItems = Array.isArray(serpInfo?.organic) ? serpInfo.organic : [];
      const serpPassages = serpItems
        .filter((o) => o?.snippet && o?.link)
        .slice(0, 6)
        .map((o) => ({
          url: o.link,
          section: String(o.title || result.company_name).slice(0, 120),
          text: cleanExtractedText(o.snippet),
          type: 'serper_snippet',
          source: 'serper_index',
        }));
      const serpTopics = [...new Set(
        serpItems
          .map((o) => String(o?.title || '').split(/[|\-—–]/)[0].trim())
          .filter((t) => t.length >= 3 && t.length <= 55)
      )].slice(0, 8);
      const sameAsLinks = dedupeSameAsLinks([wd?.wikipediaUrl, wd?.wikidataUrl].filter(Boolean), true);
      const entityGroundingScore = Math.min(
        100,
        Math.max(
          15,
          (wd?.wikidataUrl ? 25 : 0) +
          (wd?.wikipediaUrl ? 15 : 0) +
          (psi.seo_audits.has_canonical === true ? 10 : 0) +
          ((psi.categories.seo ?? 0) >= 80 ? 10 : 0) +
          (sameAsLinks.length >= 2 ? 8 : (sameAsLinks.length === 1 ? 4 : 0))
        )
      );

      if (!result.title) {
        result.title = `${result.company_name} — Official Website`;
      }

      result.is_unreachable = false;
      result.is_bot_protected = !isThinShell;
      result.direct_crawl_blocked = true;
      result.direct_crawl_block_reason = botReason;
      result.crawl_blocked = false;
      result.crawl_status = 'psi_fallback';
      result.crawl_insufficient = false;
      result.crawl_insufficient_reason = null;
      result.crawl_quality = 'psi_fallback';
      result.crawl_fallback_used = true;
      result.crawl_fallback_source = 'google_pagespeed_insights';
      result.verified_dom_extracted = false;
      result.verified_psi_extracted = true;
      result.psi_fallback_attempted = true;
      result.http_status = 200;
      result.canonical_url = psi.final_url || organicHit?.link || normalizedUrl;
      result.crawling_issues = [
        `Direct automated HTML fetch encountered ${botReason}; live SEO, Accessibility & Core Web Vitals signals were recovered via Google PageSpeed Insights / Lighthouse (${psi.strategy}).`
      ];

      const snippetParts = [
        `${result.company_name} (${bareHost})`,
        result.description || result.title || '',
        ...serpItems.slice(0, 3).map((o) => o?.snippet || ''),
      ].filter(Boolean);
      const contentSnippet = cleanExtractedText(snippetParts.join(' — ')).slice(0, 2500);

      result.live_signals = {
        verified_dom_extracted: false,
        verified_psi_extracted: true,
        crawl_status: 'psi_fallback',
        is_bot_protected: true,
        extraction_source: 'google_pagespeed_insights',
        schemas_uninspected_psi: true,
        psi_telemetry: psi,
        schemas: [],
        entity_grounding: {
          has_organization_schema: false,
          organization_type: orgType,
          crawl_blocked: false,
          direct_crawl_blocked: true,
          crawl_status_label: isThinShell ? `Thin / Client-Rendered Shell — Recovered via Google PageSpeed Insights (${botReason})` : `WAF Shield on Direct Crawl — Recovered via Google PageSpeed Insights (${botReason})`,
          is_subclass: orgType !== 'Organization',
          legal_name: wd?.label || result.company_name,
          tax_id: null,
          has_certifications: [],
          wikidata_url: wd?.wikidataUrl || null,
          wikidata_qid: wd?.qid || null,
          wikidata_description: wd?.description || null,
          wikidata_in_schema: false,
          wikipedia_url: wd?.wikipediaUrl || null,
          same_as_links: sameAsLinks,
          schema_same_as_count: 0,
          knows_about: [],
          inferred_topics: serpTopics.slice(0, 6),
          related_entities: [],
          entity_grounding_score: entityGroundingScore,
        },
        detected_entities: [{ '@type': orgType, name: result.company_name }],
        headings: { h1: null, h2: null, h3: null, h4: null },
        landmarks: {
          main: psi.seo_audits.has_main_landmark === true,
          nav: null,
          article: null,
          header: null,
          footer: null,
        },
        images: {
          with_alt: null,
          without_alt: psi.seo_audits.missing_alt_count,
          missing_alt_samples: psi.seo_audits.missing_alt_samples,
        },
        aio_signals: {
          tables: null,
          ordered_lists: null,
          unordered_lists: null,
          faq_blocks: null,
          word_count: null,
          internal_links: null,
          external_links: null,
          descriptive_anchor_count: null,
          generic_anchor_count: psi.seo_audits.generic_link_count,
          generic_anchor_samples: psi.seo_audits.generic_anchor_samples,
          internal_link_samples: [],
          is_spa: false,
          has_breadcrumb_schema: false,
          has_faq_schema: false,
          h1_text: '',
          h2_texts: [],
          has_viewport: psi.seo_audits.has_viewport !== false,
          has_canonical: psi.seo_audits.has_canonical !== false,
          has_meta_description: psi.seo_audits.has_meta_description !== false,
          crawlable_anchors_ok: psi.seo_audits.crawlable_anchors_ok,
          descriptive_link_text_ok: psi.seo_audits.descriptive_link_text_ok,
          heading_order_ok: psi.seo_audits.heading_order_ok,
          dom_size_elements: psi.seo_audits.dom_size_elements,
        },
        robots_policy: {
          ...(robotsAndSitemaps?.robotsPolicy || { found: false }),
          psi_is_crawlable: psi.seo_audits.is_crawlable,
          psi_robots_txt_valid: psi.seo_audits.robots_txt_valid,
        },
        sitemap_discovery: robotsAndSitemaps?.sitemapDiscovery || { found: false },
        passages: serpPassages,
        crawled_pages: [
          {
            url: result.canonical_url,
            title: String(result.title || '').slice(0, 90),
            h1: '',
            category: 'homepage',
            status: '200 OK (Google PSI)',
            word_count: null,
            schemas: [],
            has_h1: null,
            has_canonical: psi.seo_audits.has_canonical === true,
            images_total: null,
            missing_alt_count: psi.seo_audits.missing_alt_count,
            passage_count: serpPassages.length,
            source: 'google_pagespeed_insights',
          },
        ],
        site_crawl_summary: {
          pages_audited: 1,
          extraction_source: 'google_pagespeed_insights',
          psi_seo_score: psi.categories.seo,
          psi_performance_score: psi.categories.performance,
          psi_accessibility_score: psi.categories.accessibility,
          dom_size_elements: psi.seo_audits.dom_size_elements,
          total_missing_alts: psi.seo_audits.missing_alt_count,
          discovered_topics: serpTopics.slice(0, 10),
        },
        content_snippet: contentSnippet,
      };

      result.run_provenance = {
        requested_url: normalizedUrl,
        final_url: result.canonical_url,
        fetch_method: 'google_pagespeed_insights',
        render_mode: 'lighthouse_rendered',
        parser: 'pagespeed_v5',
        strategy: psi.strategy,
        lighthouse_version: psi.lighthouse_version,
        direct_waf_reason: botReason,
        captured_at: psi.fetched_at,
        content_hash: crypto
          .createHash('sha256')
          .update(JSON.stringify({ final_url: psi.final_url, categories: psi.categories, cwv: psi.core_web_vitals, seo_audits: psi.seo_audits }))
          .digest('hex')
          .slice(0, 12),
      };

      result.crawl_metrics = {
        http_status: 200,
        extraction_source: 'google_pagespeed_insights',
        dom_size_elements: psi.seo_audits.dom_size_elements,
        psi_seo_score: psi.categories.seo,
        psi_performance_score: psi.categories.performance,
        psi_accessibility_score: psi.categories.accessibility,
        cwv_source: psi.core_web_vitals.source,
        pages_audited: 1,
        grounding_health: entityGroundingScore,
      };

      return { recovered: true, psiRes, wd, orgType };
    }
    result.psi_fallback_attempted = Boolean(enablePsiFallback);
    result.psi_fallback_error = psiRes?.error || null;
    return { recovered: false, psiRes, wd, orgType };
}

export async function scrapeWebsiteMeta(url, options = {}) {
  const previewOnly = Boolean(options?.previewOnly);
  const enablePsiFallback = !previewOnly && options?.enablePsiFallback !== false;
  const psiTimeoutMs = Number(options?.psiTimeoutMs) > 0 ? Number(options.psiTimeoutMs) : 75000;
  const onProgress = typeof options?.onProgress === 'function' ? options.onProgress : null;
  const targetQuestions = Array.isArray(options?.targetQuestions) ? options.targetQuestions : [];
  const focusAreas = Array.isArray(options?.focusAreas) ? options.focusAreas : [];
  const deadlineMs = Number(options?.deadlineMs) > 0 ? Number(options.deadlineMs) : (previewOnly ? 12000 : 28000);
  const deadlineAt = Date.now() + deadlineMs;
  let res = await _scrapeWebsiteMetaCore(url, { previewOnly, deadlineAt, enablePsiFallback, psiTimeoutMs, onProgress, targetQuestions, focusAreas });
  if (!res || typeof res !== 'object') return res;

  if (res.verified_psi_extracted && res.crawl_status === 'psi_fallback') {
    res.crawl_blocked = false;
    res.is_unreachable = false;
    res.crawl_fallback_used = true;
    res.crawl_fallback_source = 'google_pagespeed_insights';
    res.verified_dom_extracted = false;
    res.verified_psi_extracted = true;
    delete res._homePassages;
    delete res._subpageCandidates;
    delete res._htmlLang;
    delete res._htmlDir;
    delete res._ogLocale;
    delete res._loginWallReason;
    return res;
  }

  if (res.is_bot_protected || res.crawl_blocked) {
    const botReason = res.crawl_block_reason || res.crawling_issues?.[0] || 'Origin blocked automated HTTP crawler (WAF / Bot Challenge)';
    res.crawl_blocked = true;
    res.crawl_status = 'blocked';
    res.crawl_block_reason = botReason;
    res.is_bot_protected = true;
    res.verified_dom_extracted = false;
    res.verified_psi_extracted = false;
    res.external_presence = {
      company_name: res.company_name,
      description: res.description || null,
      entity_grounding: res.live_signals?.entity_grounding
        ? { ...res.live_signals.entity_grounding, crawl_blocked: true }
        : { crawl_blocked: true },
    };
    res.live_signals = {
      verified_dom_extracted: false,
      verified_psi_extracted: false,
      crawl_status: 'blocked',
      is_bot_protected: true,
      psi_fallback_attempted: Boolean(res.psi_fallback_attempted),
      psi_fallback_error: res.psi_fallback_error || null,
      title: null,
      description: null,
      has_canonical: null,
      has_viewport: null,
      has_meta_description: null,
      schema_types: [],
      headings: null,
      landmarks: null,
      passages: [],
      crawled_pages: [],
      content_snippet: null,
      entity_grounding: res.external_presence.entity_grounding,
    };
    return res;
  }

  if (res.is_unreachable) {
    res.crawl_status = 'unreachable';
    res.verified_dom_extracted = false;
    return res;
  }

  const computeInitialSufficiency = (candidate) => {
    const wc = Number(candidate?.live_signals?.aio_signals?.word_count || 0);
    const pCount = Array.isArray(candidate?._homePassages) ? candidate._homePassages.length : 0;
    const hCount = Number(candidate?.live_signals?.headings?.h1 || 0) + Number(candidate?.live_signals?.headings?.h2 || 0);
    const sCount = Array.isArray(candidate?.live_signals?.schemas) ? candidate.live_signals.schemas.length : 0;
    const gHealth = Number(candidate?.live_signals?.entity_grounding?.entity_grounding_score || 0);
    return evaluateCrawlSufficiency({
      loginWallReason: candidate?._loginWallReason || null,
      homeWordCount: wc,
      totalWords: wc,
      passagesCount: pCount,
      pagesAudited: 1,
      headingsCount: hCount,
      schemasFound: sCount,
      groundingHealth: gHealth,
      httpStatus: candidate?.http_status || 200,
    });
  };

  let initialSufficiency = computeInitialSufficiency(res);
  if (initialSufficiency.insufficient) {
    res.crawl_insufficient = true;
    res.crawl_insufficient_reason = initialSufficiency.reason;
  }

  if (!previewOnly && initialSufficiency.insufficient && !res._loginWallReason && !res.verified_psi_extracted) {
    let normUrlForSpa = String(res.canonical_url || url || '').trim();
    if (normUrlForSpa && !/^https?:\/\//i.test(normUrlForSpa)) normUrlForSpa = 'https://' + normUrlForSpa;
    normUrlForSpa = normUrlForSpa.replace(/^http:\/\//i, 'https://');
    onProgress?.('Static HTML was empty/client-rendered — rendering live SPA via headless Chromium...', 'Headless Browser');
    const spaRes = await renderSpaHtml(normUrlForSpa, { timeoutMs: 14000 });
    if (spaRes.ok && spaRes.html && spaRes.textLength >= 150 && !detectWafOrBotProtection(200, spaRes.html).isBotProtected) {
      const spaParsed = await _scrapeWebsiteMetaCore(url, {
        previewOnly,
        deadlineAt: Date.now() + 22000,
        enablePsiFallback: false,
        onProgress,
        overrideHtml: spaRes.html,
        overrideFinalUrl: spaRes.finalUrl || normUrlForSpa,
      });
      if (spaParsed && !spaParsed.is_unreachable && !spaParsed.is_bot_protected) {
        const spaSufficiency = computeInitialSufficiency(spaParsed);
        if (!spaSufficiency.insufficient) {
          res = spaParsed;
          res.crawl_blocked = false;
          res.crawl_insufficient = false;
          res.crawl_insufficient_reason = null;
          res.crawl_status = 'ok';
          res.crawl_fallback_used = true;
          res.crawl_fallback_source = 'headless_chromium_spa';
          res.verified_dom_extracted = true;
          initialSufficiency = spaSufficiency;
        }
      }
    }
  }

  if (!previewOnly && enablePsiFallback && initialSufficiency.insufficient && !res._loginWallReason && !res.verified_psi_extracted) {
    let normUrl = String(url || '').trim();
    if (normUrl && !/^https?:\/\//i.test(normUrl)) normUrl = 'https://' + normUrl;
    normUrl = normUrl.replace(/^http:\/\//i, 'https://');
    let host = res.hostname || '';
    try {
      if (!host && normUrl) host = new URL(normUrl).hostname.toLowerCase();
    } catch {}
    const bare = host.replace(/^www\./, '');
    const destHost = (() => {
      try { return new URL(res.canonical_url || normUrl).hostname.toLowerCase(); } catch { return host; }
    })();
    const fmtBrand = res.company_name || (bare ? bare.split('.')[0].charAt(0).toUpperCase() + bare.split('.')[0].slice(1) : 'Brand');
    const candHosts = [...new Set([host, bare, `www.${bare}`, destHost].filter(Boolean))];
    const thinOutcome = await runPsiFallbackEnrichment({
      result: res,
      normalizedUrl: normUrl,
      hostname: host,
      bareHost: bare,
      destinationHost: destHost,
      formattedBrand: fmtBrand,
      candidateHosts: candHosts,
      botReason: res.crawl_insufficient_reason || initialSufficiency.reason || 'Empty or client-rendered static HTML shell',
      enablePsiFallback,
      psiTimeoutMs,
      onProgress,
      isThinShell: true,
    });
    if (thinOutcome.recovered) {
      delete res._homePassages;
      delete res._subpageCandidates;
      delete res._htmlLang;
      delete res._htmlDir;
      delete res._ogLocale;
      delete res._loginWallReason;
      return res;
    }
    if (thinOutcome.psiRes?.error) {
      res.crawling_issues = Array.isArray(res.crawling_issues) ? res.crawling_issues : [];
      res.crawling_issues.push(`Google PageSpeed Insights fallback also failed (${thinOutcome.psiRes.error}).`);
    }
  }
  res.crawl_blocked = false;
  res.crawl_status = res.crawl_insufficient ? 'insufficient_data' : 'ok';
  res.verified_dom_extracted = !res.crawl_insufficient;

  if (previewOnly) {
    delete res._homePassages;
    delete res._subpageCandidates;
    delete res._htmlLang;
    delete res._htmlDir;
    delete res._ogLocale;
    delete res._loginWallReason;
    return res;
  }

  if (res.live_signals && typeof res.live_signals === 'object') {
    res.live_signals.verified_dom_extracted = true;
    res.live_signals.crawl_status = 'ok';
    if (res.live_signals.content_snippet) {
      res.live_signals.content_snippet = cleanExtractedText(res.live_signals.content_snippet);
    }
    const basePassages = Array.isArray(res._homePassages) ? res._homePassages : [];
    const originUrl = res.canonical_url || `https://${res.hostname}`;
    const originHost = new URL(originUrl).hostname;
    const homeWordCount = res.live_signals?.aio_signals?.word_count || 0;
    const homeMissingAlts = res.live_signals?.images?.without_alt || 0;
    const homeTotalImgs = (res.live_signals?.images?.with_alt || 0) + homeMissingAlts;
    let combinedPassages = [...basePassages];
    let crawledPages = [{
      url: originUrl,
      title: String(res.title || '').slice(0, 90),
      h1: String(res.live_signals?.aio_signals?.h1_text || '').slice(0, 90),
      category: 'homepage',
      word_count: homeWordCount,
      schemas: res.live_signals?.schemas || [],
      has_h1: Boolean(res.live_signals?.headings?.h1 > 0 || res.live_signals?.aio_signals?.h1_text),
      has_canonical: Boolean(res.live_signals?.aio_signals?.has_canonical),
      images_total: homeTotalImgs,
      missing_alt_count: homeMissingAlts,
      passage_count: basePassages.length,
    }];

    const preferredUa = res.run_provenance?.user_agent || null;
    const homeLangText = `${res.title || ''} ${res.description || ''} ${res.live_signals?.content_snippet || ''}`;
    const homeHebCount = (homeLangText.match(/[\u0590-\u05FF]/g) || []).length;
    const homeLatCount = (homeLangText.match(/[A-Za-z]/g) || []).length;
    const isIlDomain = /\.il$/i.test(originHost);
    const isHebrewSite = Boolean(
      /^he\b/i.test(res._htmlLang || '') ||
      /^he[_-]/i.test(res._ogLocale || '') ||
      (homeHebCount >= 15 && (homeHebCount / Math.max(1, homeHebCount + homeLatCount)) >= 0.15) ||
      (isIlDomain && homeHebCount >= 4)
    );
    res.detected_language = isHebrewSite ? 'he' : 'en';
    const subpageAcceptLang = isHebrewSite
      ? 'he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7'
      : 'en-US,en;q=0.9';

    const { robotsPolicy, sitemapDiscovery, sitemapUrls } = await fetchRobotsAndSitemaps(originUrl, originHost, preferredUa);
    const { priorityBuckets, probeUrls } = detectRequestedSubpageIntents(targetQuestions, focusAreas, originUrl);
    const targetSubpages = selectBalancedSiteUrls(
      [...probeUrls, ...(Array.isArray(res._subpageCandidates) ? res._subpageCandidates : [])],
      sitemapUrls,
      originUrl,
      14,
      priorityBuckets
    );

    if (targetSubpages.length > 0) {
      const { subPassages, crawledPages: subPages } = await fetchSubpagePassages(
        targetSubpages,
        res.company_name,
        originHost,
        preferredUa,
        subpageAcceptLang,
        Math.max(Date.now() + 8000, deadlineAt)
      );
      if (subPages.length > 0) {
        const seenPageUrls = new Set(crawledPages.map(p => String(p.url || '').replace(/\/+$/, '').toLowerCase()));
        for (const sp of subPages) {
          const norm = String(sp.url || '').replace(/\/+$/, '').toLowerCase();
          if (norm && !seenPageUrls.has(norm)) {
            seenPageUrls.add(norm);
            crawledPages.push(sp);
          }
        }
      }
      if (subPassages.length > 0) {
        const priorityBucketSet = new Set(priorityBuckets);
        const isPriorityPassage = (p) => {
          if (priorityBucketSet.size === 0 || !p?.url) return false;
          try {
            return priorityBucketSet.has(classifySiteUrl(new URL(p.url).pathname));
          } catch {
            return false;
          }
        };
        const prioritizedSub = subPassages.filter(isPriorityPassage);
        const regularSub = subPassages.filter((p) => !isPriorityPassage(p));
        const orderedPassages = priorityBucketSet.size > 0
          ? [...prioritizedSub, ...basePassages, ...regularSub]
          : [...basePassages, ...subPassages];
        const seenText = new Set();
        const deduped = [];
        for (const p of orderedPassages) {
          const k = String(p?.text || '').toLowerCase().slice(0, 140);
          if (!k || seenText.has(k)) continue;
          seenText.add(k);
          deduped.push(p);
          if (deduped.length >= 48) break;
        }
        combinedPassages = deduped;
      }
    }

    const pagesByCategory = {};
    let totalWords = 0;
    let pagesWithSchema = 0;
    let pagesWithH1 = 0;
    let totalMissingAlts = 0;
    let totalImages = 0;
    const discoveredTopics = [];

    for (const pg of crawledPages) {
      const cat = pg.category || 'other';
      pagesByCategory[cat] = (pagesByCategory[cat] || 0) + 1;
      totalWords += Number(pg.word_count || 0);
      if (Array.isArray(pg.schemas) && pg.schemas.length > 0) pagesWithSchema++;
      if (pg.has_h1) pagesWithH1++;
      totalMissingAlts += Number(pg.missing_alt_count || 0);
      totalImages += Number(pg.images_total || 0);
      if (pg.category !== 'homepage') {
        const label = (pg.h1 || pg.title || '').split(/[|\-—–]/)[0].trim();
        if (label && label.length >= 3 && label.length <= 55 && !discoveredTopics.includes(label)) {
          discoveredTopics.push(label);
        }
      }
    }

    const crawledUrls = crawledPages.map(p => p.url).filter(Boolean);
    res.live_signals.passages = combinedPassages;
    res.live_signals.crawled_pages = crawledPages;
    res.live_signals.crawled_urls = crawledUrls;
    res.live_signals.robots_policy = robotsPolicy;
    res.live_signals.sitemap_discovery = sitemapDiscovery;
    res.live_signals.site_crawl_summary = {
      pages_audited: crawledPages.length,
      crawled_urls: crawledUrls,
      pages_by_category: pagesByCategory,
      avg_word_count: crawledPages.length > 0 ? Math.round(totalWords / crawledPages.length) : 0,
      pages_with_schema: pagesWithSchema,
      pages_with_h1: pagesWithH1,
      total_missing_alts: totalMissingAlts,
      total_images: totalImages,
      discovered_topics: discoveredTopics.slice(0, 10),
    };

    const headingsCount = Number(res.live_signals?.headings?.h1 || 0) + Number(res.live_signals?.headings?.h2 || 0);
    const schemasFound = Array.isArray(res.live_signals?.schemas) ? res.live_signals.schemas.length : 0;
    const groundingHealth = Number(res.live_signals?.entity_grounding?.entity_grounding_score || 0);
    const crawlMetrics = {
      http_status: res.http_status || 200,
      static_words: homeWordCount,
      total_crawled_words: totalWords,
      passages_extracted: combinedPassages.length,
      pages_audited: crawledPages.length,
      headings_count: headingsCount,
      schemas_found: schemasFound,
      grounding_health: groundingHealth,
    };
    res.crawl_metrics = crawlMetrics;

    const sufficiency = evaluateCrawlSufficiency({
      loginWallReason: res._loginWallReason || null,
      homeWordCount,
      totalWords,
      passagesCount: combinedPassages.length,
      pagesAudited: crawledPages.length,
      headingsCount,
      schemasFound,
      groundingHealth,
      httpStatus: res.http_status || 200,
    });

    if (sufficiency.insufficient) {
      res.crawl_status = 'insufficient_data';
      res.crawl_insufficient = true;
      res.crawl_insufficient_reason = sufficiency.reason;
      res.verified_dom_extracted = false;
      res.crawl_quality = 'insufficient_data';
      res.live_signals.verified_dom_extracted = false;
      res.live_signals.crawl_status = 'insufficient_data';
      res.external_presence = {
        company_name: res.company_name,
        description: res.description || null,
        entity_grounding: res.live_signals?.entity_grounding || null,
      };
    }
  }

  delete res._homePassages;
  delete res._subpageCandidates;
  delete res._htmlLang;
  delete res._htmlDir;
  delete res._ogLocale;
  delete res._loginWallReason;
  return res;
}

async function _scrapeWebsiteMetaCore(url, { previewOnly = false, deadlineAt = Date.now() + 25000, enablePsiFallback = !previewOnly, psiTimeoutMs = 75000, onProgress = null, overrideHtml = null, overrideFinalUrl = null, targetQuestions = [], focusAreas = [] } = {}) {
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

  const hostParts = hostname.replace(/^www\./, '').split('.').filter(Boolean);
  const GENERIC_SUBDOMAIN_RE = /^(?:home|www|portal|app|shop|store|blog|news|support|help|docs|mail|login)$/i;
  const rawBrand = (GENERIC_SUBDOMAIN_RE.test(hostParts[0] || '') && hostParts.length >= 2) ? hostParts[1] : (hostParts[0] || '');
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
      const records = await dns.lookup(candidateHost, { all: true });
      if (
        Array.isArray(records) &&
        records.length > 0 &&
        records.every((r) => r && r.address && !isPrivateOrReservedIp(r.address))
      ) {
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

  const USER_AGENTS = [
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0'
  ];

  const tryUrls = [
    normalizedUrl,
    !hostname.startsWith('www.') ? `https://www.${hostname}` : `https://${hostname.replace(/^www\./, '')}`,
    `http://${hostname}`,
    !hostname.startsWith('www.') ? `http://www.${hostname}` : null
  ].filter(Boolean);

  let response = null;
  let html = null;
  let lastFetchError = null;
  let destinationHost = hostname;
  let wafDetected = null;

  let fetchProvenance = null;
  if (typeof overrideHtml === 'string' && overrideHtml.length > 0) {
    html = overrideHtml;
    const effUrl = overrideFinalUrl || normalizedUrl;
    response = { status: 200, ok: true, url: effUrl };
    try { destinationHost = new URL(effUrl).hostname.toLowerCase(); } catch {}
    fetchProvenance = {
      fetch_mode: 'headless_chromium_spa',
      user_agent: 'HeadlessChromium/126',
      http_status: 200,
      final_url: effUrl,
      rendered_spa: true,
    };
  }
  const defaultAcceptLang = /\.il$/i.test(hostname)
    ? 'he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7'
    : 'en-US,en;q=0.9';

  for (const targetUrl of (html ? [] : tryUrls)) {
    if (Date.now() >= deadlineAt) break;
    for (const userAgent of USER_AGENTS) {
      const remainingMs = deadlineAt - Date.now();
      if (remainingMs <= 500) break;
      const attemptTimeout = Math.min(previewOnly ? 4500 : 7000, remainingMs);
      try {
        const res = await safeHttpGet(
          targetUrl,
          {
            'User-Agent': userAgent,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
            'Accept-Language': defaultAcceptLang,
            'Sec-Fetch-Dest': 'document',
            'Sec-Fetch-Mode': 'navigate',
            'Sec-Fetch-Site': 'none',
            'Sec-Fetch-User': '?1',
            'Upgrade-Insecure-Requests': '1',
            'Cache-Control': 'max-age=0'
          },
          attemptTimeout,
          8,
          Date.now() + attemptTimeout
        );

        if (res.url) {
          try {
            const destUrlObj = new URL(res.url);
            if (destUrlObj.hostname) {
              destinationHost = destUrlObj.hostname.toLowerCase();
              result.canonical_url = res.url;
            }
          } catch (_) {}
        }

        // Check if redirected to a domain parking / broker / suspended page
        const finalUrlLower = String(res.url || '').toLowerCase();
        if (PARKING_REDIRECT_DOMAINS.some(d => finalUrlLower.includes(d))) {
          result.is_unreachable = true;
          result.unreachable_reason = 'domain_for_sale';
          result.unreachable_message = `The domain "${hostname}" redirects to a parked or unregistered domain page (${res.url}). Audit stopped.`;
          return result;
        }

        const text = await res.text();
        const wafCheck = detectWafOrBotProtection(res.status, text, res.headers);

        if (wafCheck.isBotProtected) {
          wafDetected = wafCheck;
          if (!response) {
            response = res;
            html = text;
          }
          continue;
        }

        if (res.status >= 200 && res.status < 300) {
          const hasUsefulHtml = Boolean(text && text.trim().length >= 40 && /<(title|h1|h2|main|article|p|div|section|meta|script)/i.test(text));
          if (!response || hasUsefulHtml || !html || !html.trim()) {
            response = res;
            html = text;
            wafDetected = null; // Clean HTML obtained!
            fetchProvenance = {
              requested_url: targetUrl,
              final_url: res.url || targetUrl,
              fetch_method: 'http_fetch',
              user_agent: userAgent,
              render_mode: 'static_html',
              parser: 'cheerio',
              captured_at: new Date().toISOString(),
            };
          }
          if (hasUsefulHtml) {
            break;
          }
          // Empty or shell-only 200 response: try next User-Agent / URL variant
          continue;
        } else if (!response) {
          response = res;
          html = text;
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
        // Transport/timeout/TLS failure is host-level, not User-Agent-level — advance to next URL candidate
        break;
      }
    }
    if (response && html && html.trim().length >= 40 && !wafDetected && response.status >= 200 && response.status < 300) {
      break;
    }
  }

  const candidateHosts = [destinationHost, hostname, destinationHost.replace(/^www\./, ''), hostname.replace(/^www\./, '')].filter(Boolean);
  const bareHost = (destinationHost || hostname).replace(/^www\./, '');

  // 1. Explicit 404 / 410 (Dead page without WAF challenge)
  if (response && (response.status === 404 || response.status === 410) && !wafDetected) {
    result.is_unreachable = true;
    result.unreachable_reason = `http_${response.status}`;
    result.unreachable_message = `The website "${hostname}" returned HTTP ${response.status} (Not Found). No active homepage found at this address. Audit stopped.`;
    return result;
  }

  // 2. DNS Resolution or Network Connection completely failed
  let isTarpitTimeout = false;
  if (!response && lastFetchError) {
    const { codes, combinedMessage } = extractFetchErrorCodes(lastFetchError);
    const isDnsError =
      codes.some(c => ['ENOTFOUND', 'EAI_AGAIN', 'ENODATA', 'ESERVFAIL', 'EBADNAME'].includes(c)) ||
      /ENOTFOUND|getaddrinfo|EAI_AGAIN/i.test(combinedMessage);
    if (isDnsError) {
      result.is_unreachable = true;
      result.unreachable_reason = 'non_existent';
      result.unreachable_message = `The domain "${hostname}" does not exist or has no DNS records. Audit stopped.`;
      return result;
    }
    if (!previewOnly && enablePsiFallback && dnsResolved && isTimeoutOrResetFetchError(lastFetchError)) {
      isTarpitTimeout = true;
    } else {
      const errDetail = codes[0] || lastFetchError.message || 'connection failed';
      result.is_unreachable = true;
      result.unreachable_reason = 'connection_error';
      result.unreachable_message = `The website "${hostname}" could not be reached (${errDetail}). Audit stopped.`;
      return result;
    }
  }

  // 3. Bot Protection / WAF Challenge / Scraper Block Handling
  // Active websites protected by Akamai, Cloudflare, PerimeterX, AWS WAF, Imperva Incapsula, Imunify360, etc.
  const isBotBlocked =
    Boolean(wafDetected?.isBotProtected) ||
    Boolean(response && response.status >= 300 && response.status < 400) ||
    Boolean(response && [401, 403, 406, 409, 412, 418, 421, 423, 429, 444, 451, 503, 520, 521, 522, 523, 524, 525, 526].includes(response.status)) ||
    (Boolean(response) && (!html || !html.trim()));

  if (isBotBlocked || isTarpitTimeout) {
    const botReason = isTarpitTimeout
      ? 'Direct datacenter HTTP request timed out / reset (possible edge WAF tarpit)'
      : (wafDetected?.reason || `HTTP ${response?.status || 403} Bot Challenge / WAF Shield`);

    if (!isTarpitTimeout) {
      result.is_unreachable = false;
      result.is_bot_protected = true;
      result.crawling_issues.push(`Website returned ${botReason}. Direct automated HTML crawling was blocked by edge security.`);
    }
    if (previewOnly) {
      result.logo_url = `https://www.google.com/s2/favicons?domain=${bareHost}&sz=128`;
      return result;
    }

    const shouldTryChromiumChallenge =
      isBotBlocked &&
      !overrideHtml &&
      (
        (response && response.status >= 300 && response.status < 400) ||
        /challenge|cookie|redirect|incapsula/i.test(botReason)
      );

    if (shouldTryChromiumChallenge) {
      const spaCandidateUrl = result.canonical_url || normalizedUrl;
      onProgress?.('Cookie/redirect challenge detected — verifying via headless Chromium...', 'Headless Browser');
      const spaRes = await renderSpaHtml(spaCandidateUrl, {
        timeoutMs: 14000,
        acceptLanguage: defaultAcceptLang,
      });
      if (spaRes.ok && spaRes.html && spaRes.textLength >= 150 && !detectWafOrBotProtection(200, spaRes.html).isBotProtected) {
        const spaParsed = await _scrapeWebsiteMetaCore(url, {
          previewOnly,
          deadlineAt: Date.now() + 22000,
          enablePsiFallback: false,
          onProgress,
          overrideHtml: spaRes.html,
          overrideFinalUrl: spaRes.finalUrl || spaCandidateUrl,
        });
        if (spaParsed && !spaParsed.is_unreachable && !spaParsed.is_bot_protected) {
          spaParsed.crawl_blocked = false;
          spaParsed.crawl_fallback_used = true;
          spaParsed.crawl_fallback_source = 'headless_chromium_spa';
          return spaParsed;
        }
      }
    }

    const fallbackOutcome = await runPsiFallbackEnrichment({
      result,
      normalizedUrl,
      hostname,
      bareHost,
      destinationHost,
      formattedBrand,
      candidateHosts,
      botReason,
      enablePsiFallback,
      psiTimeoutMs,
      onProgress,
      isThinShell: false,
    });
    if (fallbackOutcome.recovered) {
      return result;
    }
    const { psiRes, wd, orgType } = fallbackOutcome;

    if (isTarpitTimeout) {
      const { codes } = extractFetchErrorCodes(lastFetchError);
      const errDetail = codes[0] || lastFetchError?.message || 'connection failed';
      result.is_unreachable = true;
      result.unreachable_reason = 'connection_error';
      result.unreachable_message = `The website "${hostname}" could not be reached (${errDetail}) and Google PageSpeed Insights fallback also failed (${psiRes?.error || 'unavailable'}). Audit stopped.`;
      result.psi_fallback_attempted = true;
      result.psi_fallback_error = psiRes?.error || null;
      return result;
    }

    result.psi_fallback_attempted = Boolean(enablePsiFallback);
    result.psi_fallback_error = psiRes?.error || null;
    if (psiRes?.error) {
      result.crawling_issues.push(`Google PageSpeed Insights fallback also failed (${psiRes.error}).`);
    }

    result.live_signals = {
      schemas: [],
      entity_grounding: {
        has_organization_schema: false,
        organization_type: orgType,
        crawl_blocked: true,
        crawl_status_label: `Bot-Protected / WAF Shield (${botReason})`,
        is_subclass: true,
        legal_name: wd?.label ? `${wd.label}, Inc.` : result.company_name,
        tax_id: null,
        has_certifications: [],
        wikidata_url: wd?.wikidataUrl || null,
        wikidata_qid: wd?.qid || null,
        wikidata_description: wd?.description || null,
        wikidata_in_schema: false,
        wikipedia_url: wd?.wikipediaUrl || null,
        same_as_links: [wd?.wikipediaUrl, wd?.wikidataUrl].filter(Boolean),
        schema_same_as_count: 0,
        knows_about: wd ? [wd.label, `${wd.label} Operations`, 'Industry Services'] : [`${result.company_name} Products & Services`],
        inferred_topics: [`${result.company_name} Official Solutions`, 'Customer Support'],
        related_entities: [],
        entity_grounding_score: wd?.wikidataUrl ? 45 : 25
      },
      detected_entities: [{ '@type': orgType, name: result.company_name }],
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
        is_spa: true,
        has_breadcrumb_schema: false,
        has_faq_schema: false,
        h1_text: '',
        h2_texts: [],
        has_viewport: true,
        has_canonical: true,
        has_meta_description: true
      },
      content_snippet: `${result.company_name} (${bareHost}) — ${result.description || result.title}`
    };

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
    const ogTitle = $('meta[property="og:title"]').attr('content') || $('meta[property="og:site_name"]').attr('content') || '';
    if (!result.title && ogTitle) {
      result.title = ogTitle.trim();
    }
    const hasAnyDomStructure =
      Boolean(result.title) ||
      Boolean(result.description) ||
      $('h1, h2, h3, main, article, nav, header, footer, script[type="application/ld+json"], #root, #__next, #__nuxt, #app, #svelte, #gatsby-focus-wrapper, app-root, [data-reactroot], [data-server-rendered], [data-v-app], [ng-app], iframe, frameset, meta[http-equiv="refresh"]').length > 0 ||
      bodyTextSample.length >= 40;

    if (!hasAnyDomStructure) {
      if (response && response.status >= 400) {
        result.is_unreachable = true;
        result.unreachable_reason = `http_${response.status}`;
        result.unreachable_message = `The website "${hostname}" returned HTTP ${response.status} with no auditable page content. Audit stopped.`;
        return result;
      }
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

    const schemaLinks = [...allSchemaSameAs];
    let combinedSameAs = dedupeSameAsLinks([...schemaLinks, ...htmlSameAs], false).slice(0, 15);
    const combinedKnowsAbout = [...allKnowsAbout];

    const primaryEntity = detectedOrgEntity || detectedWebSiteEntity;
    const primaryTypes = detectedOrgEntity
      ? (Array.isArray(detectedOrgEntity['@type']) ? detectedOrgEntity['@type'].join(', ') : detectedOrgEntity['@type'])
      : (detectedSchemas.length > 0 ? [...new Set(detectedSchemas)].slice(0, 2).join(', ') : 'Standard Entity');

    const schemaWikidataUrl = schemaLinks.find(l => l.toLowerCase().includes('wikidata.org/wiki/q') || l.toLowerCase().includes('wikidata.org/entity/q')) || null;
    let wikidataUrl = schemaWikidataUrl;
    let wikidataQid = wikidataUrl ? (wikidataUrl.match(/Q\d+/i)?.[0]?.toUpperCase() || null) : null;
    let wikidataStatus = schemaWikidataUrl ? 'declared_in_schema' : 'unconfirmed';
    let wikidataMatchMethod = schemaWikidataUrl ? 'jsonld_sameas' : null;
    let wikidataConfidence = schemaWikidataUrl ? 'High' : null;
    let wikipediaUrl = combinedSameAs.find(l => l.toLowerCase().includes('wikipedia.org')) || null;

    // Live Wikidata API lookup if not explicitly linked in JSON-LD sameAs
    let isRootAudit = true;
    try {
      const reqPath = new URL(normalizedUrl).pathname;
      isRootAudit = !reqPath || reqPath === '/' || /^\/(?:he|en|ar|fr|es|de)\/?$/.test(reqPath);
    } catch {}
    let wikidataDescription = null;
    if (!wikidataUrl && !previewOnly) {
      const bareHost = (destinationHost || hostname).replace(/^www\./i, '');
      const brandCandidate = (primaryEntity?.legalName || primaryEntity?.name || ogSiteName || bareHost.split('.')[0] || '').trim();
      const wd = await lookupWikidataEntity([brandCandidate, bareHost, bareHost.split('.')[0]], candidateHosts, combinedSameAs, { isRootAudit });
      if (wd) {
        wikidataQid = wd.qid;
        wikidataUrl = wd.wikidataUrl;
        wikidataDescription = wd.description || null;
        wikidataStatus = 'verified';
        wikidataMatchMethod = wd.matchMethod || 'official_website_p856';
        wikidataConfidence = wd.confidence || 'Medium';
        if (!wikipediaUrl && wd.wikipediaUrl) {
          wikipediaUrl = wd.wikipediaUrl;
          combinedSameAs = dedupeSameAsLinks([...combinedSameAs, wd.wikipediaUrl], true).slice(0, 15);
        }
      }
    }

    if (wikidataUrl && wikidataStatus !== 'unconfirmed') {
      combinedSameAs = dedupeSameAsLinks([...combinedSameAs, wikidataUrl], true).slice(0, 15);
    }

    // Deep entity grounding analysis
    const entityGrounding = {
      has_organization_schema: !!detectedOrgEntity,
      organization_type: primaryTypes,
      is_subclass: detectedOrgEntity ? detectedOrgEntity['@type'] !== 'Organization' && KNOWN_ORG_SUBTYPES.has(Array.isArray(detectedOrgEntity['@type']) ? detectedOrgEntity['@type'][0] : detectedOrgEntity['@type']) : false,
      legal_name: primaryEntity?.legalName || primaryEntity?.name || ogSiteName || null,
      tax_id: detectedOrgEntity?.taxID || detectedOrgEntity?.vatID || detectedOrgEntity?.leiCode || detectedOrgEntity?.duns || null,
      has_certifications: (Array.isArray(detectedOrgEntity?.hasCertification)
        ? detectedOrgEntity.hasCertification
        : (detectedOrgEntity?.hasCertification ? [detectedOrgEntity.hasCertification] : []))
        .map(normalizeCertificationLabel)
        .filter(Boolean),
      wikidata_url: wikidataUrl,
      wikidata_description: wikidataDescription,
      wikidata_match_basis: wikidataMatchMethod,
      wikidata_confidence: wikidataConfidence,
      wikidata_qid: wikidataQid,
      wikidata_status: wikidataStatus,
      wikidata_match_method: wikidataMatchMethod,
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
    const missingAltSamples = [];
    $('img').each((_, img) => {
      if ($(img).attr('alt')) {
        imagesWithAlt++;
      } else {
        imagesWithoutAlt++;
        if (missingAltSamples.length < 8) {
          const src = ($(img).attr('src') || $(img).attr('data-src') || '(inline/no src)').trim();
          missingAltSamples.push(src.length > 90 ? src.slice(0, 87) + '...' : src);
        }
      }
    });

    result._homePassages = extractStructuredPassages($, result.canonical_url || normalizedUrl, result.company_name, 20);
    result._subpageCandidates = collectHighValueSubpageUrls($, result.canonical_url || normalizedUrl, destinationHost || hostname);

    const bodyClone = $('body').clone();
    // Strip navigation, header, footer, skip-links, cookie dialogs and screen-reader chrome
    bodyClone.find(CHROME_STRIP_SELECTOR).remove();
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
    const genericAnchorSamples = [];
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
          if (genericAnchorSamples.length < 8) {
            genericAnchorSamples.push({ text: rawText || '(empty)', href: h });
          }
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
      generic_anchor_samples: genericAnchorSamples,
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
      images: { with_alt: imagesWithAlt, without_alt: imagesWithoutAlt, missing_alt_samples: missingAltSamples },
      aio_signals: aioSignals,
      content_snippet: cleanText
    };
    const contentHash = crypto.createHash('sha256').update(fullBodyText || html || '').digest('hex').slice(0, 12);
    result.run_provenance = {
      ...(fetchProvenance || {
        requested_url: normalizedUrl,
        final_url: result.canonical_url || normalizedUrl,
        fetch_method: 'http_fetch',
        render_mode: 'static_html',
        parser: 'cheerio',
        captured_at: new Date().toISOString(),
      }),
      content_hash: contentHash,
    };
    result.crawl_quality = approxWordCount < 50 ? 'inconclusive_thin_dom' : 'adequate';
    result.http_status = response?.status || null;
    result._htmlLang = $('html').attr('lang') || '';
    result._htmlDir = $('html').attr('dir') || '';
    result._ogLocale = $('meta[property="og:locale"]').attr('content') || '';
    result._loginWallReason = detectLoginWallOrAuthGate(
      $,
      result.run_provenance?.final_url || result.canonical_url || normalizedUrl,
      html,
      approxWordCount,
      result._homePassages
    );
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

    // --- BRAND COLOR EXTRACTION (WCAG luminance-guarded against white/pale UI chrome) ---
    const normalizeHex6 = (rawHex) => {
      const s = String(rawHex || '').trim().toLowerCase();
      if (/^#[0-9a-f]{3}$/.test(s)) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
      if (/^#[0-9a-f]{6}$/.test(s)) return s;
      return null;
    };
    const isUsableBrandHex = (hex6) => {
      if (!hex6) return false;
      const r = parseInt(hex6.slice(1, 3), 16) / 255;
      const g = parseInt(hex6.slice(3, 5), 16) / 255;
      const b = parseInt(hex6.slice(5, 7), 16) / 255;
      const lin = c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      return lum <= 0.65 && lum >= 0.008;
    };

    const themeColorHex = normalizeHex6($('meta[name="theme-color"]').attr('content'));
    if (themeColorHex && isUsableBrandHex(themeColorHex)) {
      result.primary_color = themeColorHex;
    } else {
      const colorCounts = {};
      $('style').each((_, style) => {
        const cssText = $(style).html() || '';
        const matches = cssText.match(HEX_COLOR_REGEX) || [];
        matches.forEach(color => {
          const hex6 = normalizeHex6(color);
          if (hex6 && isUsableBrandHex(hex6)) {
            colorCounts[hex6] = (colorCounts[hex6] || 0) + 1;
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
        result.primary_color = topColor;
      }
    }

    return result;

  } catch (err) {
    return result;
  }
}