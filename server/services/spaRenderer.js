import fs from 'node:fs';
import { assertPublicUrl } from '../utils/ssrfGuard.js';

const CANDIDATE_CHROMIUM_PATHS = [
  process.env.PUPPETEER_EXECUTABLE_PATH,
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);

function findChromiumExecutable() {
  for (const p of CANDIDATE_CHROMIUM_PATHS) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {}
  }
  return null;
}

/**
 * Isolated headless Chromium renderer used ONLY as a fallback when static HTTP fetch
 * returns an empty / client-rendered SPA shell (HTTP 200 without a login wall).
 * Never throws; always closes the browser in finally.
 */
export async function renderSpaHtml(targetUrl, { timeoutMs = 14000, acceptLanguage = null } = {}) {
  try {
    await assertPublicUrl(targetUrl);
  } catch (err) {
    return { ok: false, html: null, error: err?.message || 'Blocked non-public URL' };
  }

  const executablePath = findChromiumExecutable();
  if (!executablePath) {
    return { ok: false, html: null, error: 'Headless Chromium binary not found in runtime environment' };
  }

  let puppeteer;
  try {
    const mod = await import('puppeteer-core');
    puppeteer = mod.default || mod;
  } catch (err) {
    return { ok: false, html: null, error: `puppeteer-core unavailable: ${err?.message || 'import failed'}` };
  }

  let browser = null;
  const deadlineAt = Date.now() + Math.max(6000, timeoutMs);
  const hostAllowedCache = new Map();

  try {
    browser = await puppeteer.launch({
      executablePath,
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--no-zygote',
        '--single-process',
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-default-apps',
        '--disable-sync',
        '--no-first-run',
        '--mute-audio',
      ],
    });

    const page = await browser.newPage();
    let isIlHost = false;
    try { isIlHost = /\.il$/i.test(new URL(targetUrl).hostname); } catch {}
    const resolvedAcceptLang = acceptLanguage || (isIlHost ? 'he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7' : 'en-US,en;q=0.9');
    await page.setExtraHTTPHeaders({ 'Accept-Language': resolvedAcceptLang });
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
    );
    await page.setViewport({ width: 1366, height: 900 });

    // Abort heavy binary assets and block SSRF to non-public/internal/metadata origins
    await page.setRequestInterception(true);
    page.on('request', async (req) => {
      const rType = req.resourceType();
      if (rType === 'image' || rType === 'media' || rType === 'font') {
        req.abort().catch(() => {});
        return;
      }
      const reqUrl = req.url();
      let parsedReq;
      try {
        parsedReq = new URL(reqUrl);
      } catch {
        req.abort('blockedbyclient').catch(() => {});
        return;
      }
      if (parsedReq.protocol !== 'http:' && parsedReq.protocol !== 'https:') {
        req.abort('blockedbyclient').catch(() => {});
        return;
      }
      const hostKey = parsedReq.hostname.toLowerCase();
      let allowed = hostAllowedCache.get(hostKey);
      if (allowed === undefined) {
        try {
          await assertPublicUrl(reqUrl);
          allowed = true;
        } catch {
          allowed = false;
        }
        hostAllowedCache.set(hostKey, allowed);
      }
      if (!allowed) {
        req.abort('blockedbyclient').catch(() => {});
        return;
      }
      req.continue().catch(() => {});
    });

    const navTimeout = Math.max(4000, deadlineAt - Date.now() - 2500);
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: navTimeout });

    // Wait briefly for client-side framework (React/Vite/Wix/Vue) hydration
    const hydrationDeadline = Math.min(deadlineAt, Date.now() + 3500);
    while (Date.now() < hydrationDeadline) {
      const textLen = await page.evaluate(() => (document.body?.innerText || '').trim().length).catch(() => 0);
      if (textLen >= 180) break;
      await new Promise((r) => setTimeout(r, 350));
    }

    const html = await page.content();
    const finalUrl = page.url();
    const textLength = await page.evaluate(() => (document.body?.innerText || '').trim().length).catch(() => 0);

    return { ok: true, html, finalUrl, textLength, error: null };
  } catch (err) {
    return { ok: false, html: null, error: err?.message || 'Headless Chromium SPA render failed' };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}
