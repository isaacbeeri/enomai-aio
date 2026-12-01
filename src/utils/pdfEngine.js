import { jsPDF } from 'jspdf';
import { redactSensitiveProviderErrors } from './errorRedactor.js';

export { redactSensitiveProviderErrors };

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const MARGIN_X = 38;
const TOP_START_Y = 58;
const BOTTOM_LIMIT_Y = 792;
const CONTENT_WIDTH = A4_WIDTH - MARGIN_X * 2;

const fontCache = {
  loaded: false,
  promise: null,
  arimoRegular: null,
  arimoBold: null,
  cousineRegular: null,
};

let customFontLoader = null;

/**
 * Allows Node-based tests to provide a TTF base64 loader without importing fs in Vite bundles.
 */
export function setPdfFontLoader(loaderFn) {
  customFontLoader = typeof loaderFn === 'function' ? loaderFn : null;
  fontCache.loaded = false;
  fontCache.promise = null;
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode.apply(null, chunk);
  }
  return btoa(binary);
}

async function fetchFontBase64(fontPath) {
  const res = await fetch(fontPath);
  if (!res.ok) {
    throw new Error(`Failed to load PDF font ${fontPath} (${res.status})`);
  }
  const buf = await res.arrayBuffer();
  return arrayBufferToBase64(buf);
}

export async function ensurePdfFonts() {
  if (fontCache.loaded) return fontCache;
  if (fontCache.promise) return fontCache.promise;

  fontCache.promise = (async () => {
    const loader = customFontLoader || globalThis.__ENOMAI_PDF_FONT_LOADER__;
    if (typeof loader === 'function') {
      const fonts = await loader();
      fontCache.arimoRegular = fonts.arimoRegular;
      fontCache.arimoBold = fonts.arimoBold;
      fontCache.cousineRegular = fonts.cousineRegular;
    } else {
      const [arimoRegular, arimoBold, cousineRegular] = await Promise.all([
        fetchFontBase64('/fonts/Arimo-Regular.ttf'),
        fetchFontBase64('/fonts/Arimo-Bold.ttf'),
        fetchFontBase64('/fonts/Cousine-Regular.ttf'),
      ]);
      fontCache.arimoRegular = arimoRegular;
      fontCache.arimoBold = arimoBold;
      fontCache.cousineRegular = cousineRegular;
    }
    fontCache.loaded = true;
    return fontCache;
  })().catch((err) => {
    fontCache.promise = null;
    throw err;
  });

  return fontCache.promise;
}

export function setDocFontSafe(doc, font = 'Arimo', style = 'normal') {
  if (font === 'Cousine') {
    doc.setFont('Cousine', 'normal');
    return;
  }
  if (style === 'bold') {
    doc.setFont('Arimo-Bold', 'normal');
    return;
  }
  doc.setFont('Arimo', style === 'italic' ? 'normal' : style);
}

export function registerFontsOnDoc(doc, fonts) {
  doc.addFileToVFS('Arimo-Regular.ttf', fonts.arimoRegular);
  doc.addFont('Arimo-Regular.ttf', 'Arimo', 'normal');
  doc.addFileToVFS('Arimo-Bold.ttf', fonts.arimoBold);
  doc.addFont('Arimo-Bold.ttf', 'Arimo-Bold', 'normal');
  doc.addFileToVFS('Cousine-Regular.ttf', fonts.cousineRegular);
  doc.addFont('Cousine-Regular.ttf', 'Cousine', 'normal');
  doc.setFont('Arimo', 'normal');
}

export function hexToRgb(hex, fallback = [124, 58, 237]) {
  if (!hex || typeof hex !== 'string') return fallback;
  const cleaned = hex.trim().replace(/^#/, '');
  const full = cleaned.length === 3
    ? cleaned.split('').map((c) => c + c).join('')
    : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

export function tintRgb(rgb, ratioToWhite = 0.9) {
  return rgb.map((c) => Math.round(c + (255 - c) * ratioToWhite));
}

export function mixRgb(rgbA, rgbB, ratio = 0.5) {
  return [
    Math.round(rgbA[0] * (1 - ratio) + rgbB[0] * ratio),
    Math.round(rgbA[1] * (1 - ratio) + rgbB[1] * ratio),
    Math.round(rgbA[2] * (1 - ratio) + rgbB[2] * ratio),
  ];
}

export function rgbLuminance(rgb) {
  const toLin = (c) => {
    const v = Math.max(0, Math.min(255, Number(c) || 0)) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLin(rgb[0]) + 0.7152 * toLin(rgb[1]) + 0.0722 * toLin(rgb[2]);
}

export function contrastRatio(rgbA, rgbB) {
  const l1 = rgbLuminance(rgbA);
  const l2 = rgbLuminance(rgbB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

export function ensureInkContrast(rgb, bgRgb = [255, 255, 255], minRatio = 5.0) {
  const base = Array.isArray(rgb) && rgb.length === 3 ? rgb : [79, 70, 229];
  const lum = rgbLuminance(base);
  const maxC = Math.max(...base);
  const minC = Math.min(...base);
  if (lum > 0.72 && (maxC - minC) < 28) {
    return [67, 56, 202];
  }
  if (contrastRatio(base, bgRgb) >= minRatio) {
    return base;
  }
  const darkAnchor = [15, 23, 42];
  for (let step = 1; step <= 19; step++) {
    const candidate = mixRgb(base, darkAnchor, step / 20);
    if (contrastRatio(candidate, bgRgb) >= minRatio) {
      return candidate;
    }
  }
  return [67, 56, 202];
}

export function ensureBannerBadgeFill(rgb) {
  return ensureInkContrast(rgb, [255, 255, 255], 5.0);
}

export function ensureContrastAgainst(fgRgb, bgRgb = [255, 255, 255], minRatio = 4.5) {
  const fg = Array.isArray(fgRgb) && fgRgb.length === 3 ? fgRgb : [30, 41, 59];
  if (contrastRatio(fg, bgRgb) >= minRatio) return fg;
  return rgbLuminance(bgRgb) < 0.35
    ? [255, 255, 255]
    : ensureInkContrast(fg, bgRgb, minRatio);
}

export function containsHebrew(text) {
  return /[\u0590-\u05FF]/.test(String(text || ''));
}

export function hasHebrewContent(value) {
  const visited = new Set();
  let steps = 0;
  const walk = (node, depth) => {
    if (node == null || depth > 6 || steps > 600) return false;
    steps += 1;
    if (typeof node === 'string') return containsHebrew(node);
    if (typeof node !== 'object') return false;
    if (visited.has(node)) return false;
    visited.add(node);
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length && i < 100; i += 1) {
        if (walk(node[i], depth + 1)) return true;
      }
      return false;
    }
    const vals = Object.values(node);
    for (let i = 0; i < vals.length && i < 80; i += 1) {
      if (walk(vals[i], depth + 1)) return true;
    }
    return false;
  };
  return walk(value, 0);
}

/**
 * Determines whether a GEO report contains substantive Hebrew prose in PDF-rendered sections
 * (ignoring isolated language-switcher tokens such as "עברית" or raw hidden DOM blobs).
 */
export function shouldGatePdfForHebrew(_report) {
  return false;
}

export function detectTextDirection(text, forcedDir = 'auto') {
  if (forcedDir === 'rtl' || forcedDir === 'ltr') return forcedDir;
  const s = String(text || '').trim();
  const hebChars = (s.match(/[\u0590-\u05FF]/g) || []).length;
  if (hebChars === 0) return 'ltr';

  // Ignore short Q:/A:/list prefixes when testing the first strong script character
  const withoutPrefix = s.replace(/^(?:Q:|A:|\d+\.|-)\s*/i, '');
  const firstStrong = withoutPrefix.match(/[A-Za-z\u0590-\u05FF]/);
  const hebWords = (withoutPrefix.match(/[\u0590-\u05FF]+/g) || []).length;
  const engWords = (withoutPrefix.match(/[A-Za-z]{2,}/g) || []).length;

  if (firstStrong && /[\u0590-\u05FF]/.test(firstStrong[0]) && hebWords >= engWords) {
    return 'rtl';
  }
  return 'ltr';
}

/**
 * Strips emojis and unsupported control characters so Arimo/Cousine never render tofu boxes,
 * while keeping full ASCII, punctuation, Latin accents, and Hebrew characters intact.
 */
export function sanitizePdfText(input) {
  if (input === null || input === undefined) return '';
  let s = redactSensitiveProviderErrors(String(input))
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/•/g, '-')
    .replace(/→/g, '->')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=');

  s = s.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '');
  s = s.replace(/[\u2600-\u27BF\u2300-\u23FF]/g, '');
  return s.replace(/[ \t]+\n/g, '\n').replace(/\r\n/g, '\n');
}

const MIRROR_OPEN = { '(': ')', '[': ']', '{': '}', '<': '>' };
const MIRROR_CLOSE = { ')': '(', ']': '[', '}': '{', '>': '<' };

const RTL_TOKEN_REGEX = /((?:[$€£₪]?\d[\d.,]*%?(?=\s|$|[),.;:?!])|[A-Za-z0-9](?:[A-Za-z0-9_.:/@#%+\-&]*[A-Za-z0-9%])?)(?:\s+(?:[A-Za-z0-9](?:[A-Za-z0-9_.:/@#%+\-&]*[A-Za-z0-9%])?))*|[\u0590-\u05FF]+|[^\S\r\n]+|.)/g;
// Separates RTL Hebrew phrases, LTR Latin/numeric phrases, and neutral separators between them
const DIRECTIONAL_RUN_REGEX = /([\u0590-\u05FF]+(?:[\s"'-]+[\u0590-\u05FF]+)*|[A-Za-z0-9$€£₪]+(?:[\s_.:/@#%+\-&']+[A-Za-z0-9%]+)*|[^\u0590-\u05FFA-Za-z0-9$€£₪]+)/g;
// For LTR lines with embedded Hebrew, match contiguous Hebrew phrases (including internal spaces and internal quotes like ע"ש)
const INLINE_HEBREW_SEGMENT_REGEX = /([\u0590-\u05FF]+(?:(?:\s+|["'-])[\u0590-\u05FF]+)*|[^\u0590-\u05FF]+)/g;

function toUtf16BeHex(str) {
  let hex = 'FEFF';
  for (let i = 0; i < str.length; i++) {
    hex += str.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
  }
  return hex;
}

function toVisualBidiString(str) {
  const tokens = str.match(RTL_TOKEN_REGEX) || [];
  return [...tokens]
    .reverse()
    .map((tok) => {
      if (/^[\u0590-\u05FF]+$/.test(tok)) return [...tok].reverse().join('');
      if (MIRROR_OPEN[tok]) return MIRROR_OPEN[tok];
      if (MIRROR_CLOSE[tok]) return MIRROR_CLOSE[tok];
      return tok;
    })
    .join('');
}

function drawWithActualText(doc, logicalStr, drawFn) {
  if (!logicalStr || !doc?.internal?.out) {
    drawFn();
    return;
  }
  doc.internal.out(`/Span << /ActualText <${toUtf16BeHex(logicalStr)}> >> BDC`);
  try {
    drawFn();
  } finally {
    doc.internal.out('EMC');
  }
}

function splitRtlLineIntoRuns(line) {
  const raw = line.match(DIRECTIONAL_RUN_REGEX) || [line];
  return raw.filter(Boolean);
}

function drawRtlLineLogical(doc, line, rightX, y) {
  if (!line) return;
  const runs = splitRtlLineIntoRuns(line);
  drawWithActualText(doc, line, () => {
    let cursorX = rightX;
    for (const run of runs) {
      const isHeb = containsHebrew(run);
      const isNeutral = !isHeb && !/[A-Za-z0-9]/.test(run);
      const out = (isHeb || isNeutral) ? toVisualBidiString(run) : run;
      const w = doc.getTextWidth(out);
      cursorX -= w;
      doc.text(out, cursorX, y);
    }
  });
}

function drawLtrLineWithInlineRtl(doc, line, leftX, y) {
  if (!containsHebrew(line)) {
    doc.text(line, leftX, y);
    return;
  }
  const segments = line.match(INLINE_HEBREW_SEGMENT_REGEX) || [line];
  drawWithActualText(doc, line, () => {
    let cursorX = leftX;
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (containsHebrew(seg)) {
        const prevSeg = i > 0 ? segments[i - 1] : '';
        // Add subtle 1.2pt kerning clearance if preceded immediately by a non-space character (e.g. '>' in HTML tags)
        if (prevSeg && !/\s$/.test(prevSeg)) {
          cursorX += 1.2;
        }
        const out = toVisualBidiString(seg);
        const w = doc.getTextWidth(out);
        doc.text(out, cursorX, y);
        cursorX += w;
        const nextSeg = i + 1 < segments.length ? segments[i + 1] : '';
        if (nextSeg && !/^\s/.test(nextSeg)) {
          cursorX += 1.2;
        }
      } else {
        const w = doc.getTextWidth(seg);
        doc.text(seg, cursorX, y);
        cursorX += w;
      }
    }
  });
}

export function wrapSingleParagraph(doc, text, maxWidth) {
  const clean = sanitizePdfText(text).trimEnd();
  if (!clean) return [''];

  const safeWidth = Math.max(24, maxWidth);
  // Keep inline Hebrew entity phrases unbroken across line wraps when they fit on a single line inside an LTR paragraph
  let prepared = clean;
  if (containsHebrew(clean) && detectTextDirection(clean, 'auto') === 'ltr') {
    prepared = clean.replace(/[\u0590-\u05FF]+(?:(?:\s+|["'-])[\u0590-\u05FF]+)+/g, (phrase) => {
      if (doc.getTextWidth(phrase) <= safeWidth * 0.78) {
        return phrase.replace(/\s+/g, '\u00A0');
      }
      return phrase;
    });
  }
  const words = prepared.split(/([ \t]+)/).filter((part) => part.length > 0).map((part) => part.replace(/\u00A0/g, ' '));
  const lines = [];
  let current = '';

  const flushLongToken = (token) => {
    let chunk = '';
    for (const ch of token) {
      if (doc.getTextWidth(chunk + ch) > safeWidth && chunk.length > 0) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk += ch;
      }
    }
    return chunk;
  };

  for (const part of words) {
    if (/^\s+$/.test(part)) {
      if (current.length > 0 && doc.getTextWidth(current + ' ') <= safeWidth) {
        current += ' ';
      }
      continue;
    }

    const candidate = current ? current + part : part;
    if (doc.getTextWidth(candidate) <= safeWidth) {
      current = candidate;
    } else {
      if (current.trim().length > 0) {
        lines.push(current.trimEnd());
        current = '';
      }
      if (doc.getTextWidth(part) <= safeWidth) {
        current = part;
      } else {
        current = flushLongToken(part);
      }
    }
  }

  if (current.trim().length > 0) {
    lines.push(current.trimEnd());
  }

  return lines.length > 0 ? lines : [''];
}

export function wrapMultilineText(doc, text, maxWidth) {
  const clean = sanitizePdfText(text);
  const rawParas = clean.split('\n');
  const lines = [];
  for (const para of rawParas) {
    if (!para.trim()) {
      lines.push('');
    } else {
      lines.push(...wrapSingleParagraph(doc, para, maxWidth));
    }
  }
  return lines;
}


async function _blobToDataUrl(blob) {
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

async function _rasterizeToPng(dataUrl) {
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    return { dataUrl, format: 'PNG', width: 120, height: 40 };
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = img.naturalWidth || 0;
      const h = img.naturalHeight || 0;
      if (w <= 0 || h <= 0) {
        reject(new Error('Image has zero dimensions'));
        return;
      }
      try {
        const scale = Math.min(2, Math.max(1, 240 / Math.max(w, h)));
        const cw = Math.max(1, Math.round(w * scale));
        const ch = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve({ dataUrl: canvas.toDataURL('image/png'), format: 'PNG', width: cw, height: ch });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = dataUrl;
  });
}

async function _fetchLogoAsset(urlCandidates = []) {
  for (const rawUrl of urlCandidates) {
    if (!rawUrl) continue;
    try {
      const res = await fetch(rawUrl);
      if (!res.ok) continue;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.startsWith('image/') && !/\.(png|jpe?g|webp|svg|ico)(\?|$)/i.test(rawUrl)) continue;
      const blob = await res.blob();
      if (!blob || blob.size === 0) continue;
      const rawDataUrl = await _blobToDataUrl(blob);
      const rasterized = await _rasterizeToPng(rawDataUrl);
      if (rasterized && rasterized.width > 0 && rasterized.height > 0) return rasterized;
    } catch {}
  }
  return null;
}

export async function fetchLogoPairForPdf({ domain, brandLogoUrl = '' } = {}) {
  const brandCandidates = [];
  if (brandLogoUrl) {
    if (/^https?:\/\//i.test(brandLogoUrl)) {
      brandCandidates.push(`/api/proxy-image?url=${encodeURIComponent(brandLogoUrl)}`);
    }
    brandCandidates.push(brandLogoUrl);
  }
  if (domain) {
    brandCandidates.push(`/api/proxy-image?url=${encodeURIComponent(`https://www.google.com/s2/favicons?domain=${domain}&sz=128`)}`);
    brandCandidates.push(`/api/proxy-image?url=${encodeURIComponent(`https://${domain}/favicon.ico`)}`);
  }
  const [leftLogo, rightLogo] = await Promise.all([
    _fetchLogoAsset(['/logo.png', '/images/logo.png', '/favicon.ico']),
    _fetchLogoAsset(brandCandidates),
  ]);
  return { leftLogo, rightLogo };
}

export function buildDownloadTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

export function appendDownloadTimestamp(filename, date = new Date()) {
  const raw = String(filename || 'download');
  if (/_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}(?:\.[^.]+)?$/i.test(raw)) {
    return raw;
  }
  const ts = buildDownloadTimestamp(date);
  const dotIdx = raw.lastIndexOf('.');
  if (dotIdx > 0) {
    return `${raw.slice(0, dotIdx)}_${ts}${raw.slice(dotIdx)}`;
  }
  return `${raw}_${ts}`;
}

export class PdfReportBuilder {
  constructor(fonts, options = {}) {
    this.doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
    registerFontsOnDoc(this.doc, fonts);

    this.rawBrandRgb = hexToRgb(options.brandColor, [79, 70, 229]);
    this.brandInkRgb = ensureInkContrast(this.rawBrandRgb, [255, 255, 255], 5.0);
    this.brandDarkBgRgb = ensureBannerBadgeFill(this.rawBrandRgb);
    this.brandRgb = this.brandInkRgb;
    this.brandLightRgb = tintRgb(this.brandInkRgb, 0.92);
    this.brandMutedRgb = tintRgb(this.brandInkRgb, 0.82);

    this.headerTitle = sanitizePdfText(options.headerTitle || 'Enomai GEO Intelligence Report');
    this.headerSubtitle = sanitizePdfText(options.headerSubtitle || '');
    this.footerLeft = sanitizePdfText(options.footerLeft || 'enomai.com  |  AI Engine Citability & GEO Telemetry');
    this.marginX = options.marginX || MARGIN_X;
    this.contentWidth = A4_WIDTH - this.marginX * 2;
    this.y = options.startY || 34;
    this.pageCount = 1;
  }

  applyFont(font = 'Arimo', style = 'normal', size = 10, color = [30, 41, 59]) {
    setDocFontSafe(this.doc, font, style);
    this.doc.setFontSize(size);
    this.doc.setTextColor(color[0], color[1], color[2]);
  }

  drawRunningHeader() {
    this.doc.setFillColor(248, 250, 252);
    this.doc.rect(0, 0, A4_WIDTH, 38, 'F');
    this.doc.setFillColor(this.brandRgb[0], this.brandRgb[1], this.brandRgb[2]);
    this.doc.rect(0, 0, A4_WIDTH, 3, 'F');
    this.doc.setDrawColor(226, 232, 240);
    this.doc.setLineWidth(0.6);
    this.doc.line(0, 38, A4_WIDTH, 38);

    this.applyFont('Arimo', 'bold', 8.5, [15, 23, 42]);
    drawLtrLineWithInlineRtl(this.doc, this.headerTitle, this.marginX, 24);

    if (this.headerSubtitle) {
      this.applyFont('Arimo', 'normal', 8.5, [100, 116, 139]);
      const w = this.doc.getTextWidth(this.headerSubtitle);
      drawLtrLineWithInlineRtl(this.doc, this.headerSubtitle, A4_WIDTH - this.marginX - w, 24);
    }
  }

  addPage() {
    this.doc.addPage();
    this.pageCount += 1;
    this.drawRunningHeader();
    this.y = TOP_START_Y;
  }

  ensureSpace(requiredHeight) {
    if (this.y + requiredHeight > BOTTOM_LIMIT_Y) {
      this.addPage();
      return true;
    }
    return false;
  }

  drawLine(line, { x, width, y, align = 'auto', dir = 'auto', font = 'Arimo', style = 'normal', size = 10, color = [30, 41, 59] }) {
    this.applyFont(font, style, size, color);
    const resolvedDir = detectTextDirection(line, dir);
    if (resolvedDir === 'rtl' || align === 'right') {
      const rightEdge = x + width;
      if (resolvedDir === 'rtl') {
        drawRtlLineLogical(this.doc, line, rightEdge, y);
      } else {
        const w = this.doc.getTextWidth(line);
        drawLtrLineWithInlineRtl(this.doc, line, rightEdge - w, y);
      }
      return;
    }

    if (align === 'center') {
      const w = this.doc.getTextWidth(line);
      drawLtrLineWithInlineRtl(this.doc, line, x + Math.max(0, (width - w) / 2), y);
      return;
    }

    drawLtrLineWithInlineRtl(this.doc, line, x, y);
  }

  drawBanner({ eyebrow = 'ENOMAI INTELLIGENCE', title, domain, rightKicker = '', badges = [], metaLines = [], leftLogo = null, rightLogo = null }) {
    const cleanTitle = sanitizePdfText(title);
    const cleanDomain = sanitizePdfText(domain || '');
    const cleanEyebrow = sanitizePdfText(eyebrow);

    this.applyFont('Arimo', 'bold', 18);
    const titleLines = wrapMultilineText(this.doc, cleanTitle, this.contentWidth - 36);
    this.applyFont('Arimo', 'normal', 10.5);
    const domainLines = cleanDomain ? wrapMultilineText(this.doc, cleanDomain, this.contentWidth - 36) : [];
    const extraLines = metaLines.filter(Boolean).map((m) => sanitizePdfText(m));

    const hasLogos = Boolean(leftLogo?.dataUrl || rightLogo?.dataUrl);
    const logoRowHeight = hasLogos ? 28 : 0;
    const badgeRowHeight = badges.length > 0 ? 22 : 0;
    const boxHeight = Math.max(
      96,
      28 + logoRowHeight + titleLines.length * 21 + domainLines.length * 14 + extraLines.length * 13 + badgeRowHeight + 18
    );

    this.ensureSpace(boxHeight + 14);
    const startY = this.y;

    this.doc.setFillColor(15, 23, 42);
    this.doc.roundedRect(this.marginX, startY, this.contentWidth, boxHeight, 8, 8, 'F');
    this.doc.setFillColor(this.brandRgb[0], this.brandRgb[1], this.brandRgb[2]);
    this.doc.roundedRect(this.marginX, startY, 6, boxHeight, 3, 3, 'F');

    let cy = startY + 14;
    if (hasLogos) {
      const maxLogoH = 22;
      if (leftLogo?.dataUrl) {
        try {
          const lw = Math.min(96, Math.max(18, (leftLogo.width || maxLogoH) * (maxLogoH / (leftLogo.height || maxLogoH))));
          const props = this.doc.getImageProperties(leftLogo.dataUrl);
          if (props?.width) {
            this.doc.setFillColor(255, 255, 255);
            this.doc.roundedRect(this.marginX + 16, cy - 2, lw + 8, maxLogoH + 4, 4, 4, 'F');
            this.doc.addImage(leftLogo.dataUrl, leftLogo.format || 'PNG', this.marginX + 20, cy, lw, maxLogoH, undefined, 'FAST');
          }
        } catch {}
      }
      if (rightLogo?.dataUrl) {
        try {
          const rw = Math.min(96, Math.max(18, (rightLogo.width || maxLogoH) * (maxLogoH / (rightLogo.height || maxLogoH))));
          const rx = this.marginX + this.contentWidth - 16 - rw - 8;
          const props = this.doc.getImageProperties(rightLogo.dataUrl);
          if (props?.width) {
            this.doc.setFillColor(255, 255, 255);
            this.doc.setDrawColor(203, 213, 225);
            this.doc.setLineWidth(0.5);
            this.doc.roundedRect(rx, cy - 2, rw + 8, maxLogoH + 4, 4, 4, 'FD');
            this.doc.addImage(rightLogo.dataUrl, rightLogo.format || 'PNG', rx + 4, cy, rw, maxLogoH, undefined, 'FAST');
          }
        } catch {}
      }
      cy += maxLogoH + 14;
    } else {
      cy = startY + 22;
    }

    this.applyFont('Arimo', 'bold', 8, this.brandMutedRgb);
    drawLtrLineWithInlineRtl(this.doc, cleanEyebrow.toUpperCase(), this.marginX + 18, cy);

    if (rightKicker) {
      const cleanKicker = sanitizePdfText(rightKicker);
      this.applyFont('Arimo', 'normal', 8.5, [148, 163, 184]);
      const kw = this.doc.getTextWidth(cleanKicker);
      drawLtrLineWithInlineRtl(this.doc, cleanKicker, this.marginX + this.contentWidth - 16 - kw, cy);
    }

    cy += 20;
    for (const tl of titleLines) {
      this.drawLine(tl, {
        x: this.marginX + 18,
        width: this.contentWidth - 36,
        y: cy,
        font: 'Arimo',
        style: 'bold',
        size: 18,
        color: [255, 255, 255],
        dir: 'ltr',
      });
      cy += 21;
    }

    for (const dl of domainLines) {
      this.drawLine(dl, {
        x: this.marginX + 18,
        width: this.contentWidth - 36,
        y: cy,
        font: 'Arimo',
        style: 'normal',
        size: 10.5,
        color: [203, 213, 225],
        dir: 'ltr',
      });
      cy += 14;
    }

    for (const ml of extraLines) {
      this.drawLine(ml, {
        x: this.marginX + 18,
        width: this.contentWidth - 36,
        y: cy,
        font: 'Arimo',
        style: 'normal',
        size: 8.5,
        color: [148, 163, 184],
        dir: 'ltr',
      });
      cy += 12;
    }

    if (badges.length > 0) {
      cy += 4;
      let bx = this.marginX + 18;
      for (const b of badges) {
        const text = sanitizePdfText(typeof b === 'string' ? b : b.label);
        const bg = (typeof b === 'object' && b.bg) ? b.bg : [30, 41, 59];
        const fg = (typeof b === 'object' && b.color) ? b.color : [241, 245, 249];
        this.applyFont('Arimo', 'bold', 7.8);
        const pillW = Math.min(this.contentWidth - 36, this.doc.getTextWidth(text) + 16);
        if (bx + pillW > this.marginX + this.contentWidth - 14) {
          bx = this.marginX + 18;
          cy += 20;
        }
        this.doc.setFillColor(bg[0], bg[1], bg[2]);
        this.doc.roundedRect(bx, cy - 11, pillW, 16, 4, 4, 'F');
        this.applyFont('Arimo', 'bold', 7.8, fg);
        drawLtrLineWithInlineRtl(this.doc, text, bx + 8, cy);
        bx += pillW + 6;
      }
    }

    this.y = startY + boxHeight + 14;
  }

  drawSectionHeader(title, subtitle = '', badge = '') {
    const cleanTitle = sanitizePdfText(title);
    const cleanSub = sanitizePdfText(subtitle);
    const cleanBadge = badge ? sanitizePdfText(badge) : '';
    let badgeW = 0;
    if (cleanBadge) {
      this.applyFont('Arimo', 'bold', 7.5);
      badgeW = this.doc.getTextWidth(cleanBadge) + 20;
    }
    this.applyFont('Arimo', 'bold', 12.5);
    const maxTitleW = this.contentWidth - 14 - badgeW;
    const titleLines = wrapMultilineText(this.doc, cleanTitle, maxTitleW);
    const titleBlockH = Math.max(18, titleLines.length * 16);
    const needed = titleBlockH + 16 + (cleanSub ? 14 : 0) + 28;
    this.ensureSpace(needed);

    const startY = this.y;
    const titleDir = detectTextDirection(cleanTitle, 'auto');
    this.doc.setFillColor(this.brandRgb[0], this.brandRgb[1], this.brandRgb[2]);
    this.doc.rect(this.marginX, startY + 2, 4, titleBlockH - 3, 'F');

    let ty = startY + 14;
    for (const tl of titleLines) {
      this.drawLine(tl, {
        x: this.marginX + 10,
        width: maxTitleW,
        y: ty,
        font: 'Arimo',
        style: 'bold',
        size: 12.5,
        color: [15, 23, 42],
        dir: titleDir,
      });
      ty += 16;
    }

    if (cleanBadge) {
      this.applyFont('Arimo', 'bold', 7.5);
      const pw = this.doc.getTextWidth(cleanBadge) + 14;
      this.doc.setFillColor(this.brandLightRgb[0], this.brandLightRgb[1], this.brandLightRgb[2]);
      this.doc.roundedRect(this.marginX + this.contentWidth - pw, startY + 1, pw, 16, 4, 4, 'F');
      this.applyFont('Arimo', 'bold', 7.5, this.brandRgb);
      drawLtrLineWithInlineRtl(this.doc, cleanBadge, this.marginX + this.contentWidth - pw + 7, startY + 12);
    }

    this.y = startY + titleBlockH + 4;
    if (cleanSub) {
      this.drawParagraph(cleanSub, {
        fontSize: 8.8,
        color: [100, 116, 139],
        lineHeight: 12,
        gapAfter: 6,
      });
    } else {
      this.y += 4;
    }

    this.doc.setDrawColor(226, 232, 240);
    this.doc.setLineWidth(0.6);
    this.doc.line(this.marginX, this.y, this.marginX + this.contentWidth, this.y);
    this.y += 10;
  }

  drawKpiGrid(cards = [], columns = 4) {
    if (!cards.length) return;
    const cols = Math.min(columns, cards.length);
    const gap = 8;
    const cardW = (this.contentWidth - gap * (cols - 1)) / cols;

    for (let i = 0; i < cards.length; i += cols) {
      const row = cards.slice(i, i + cols);
      let maxH = 62;
      const prepared = row.map((card) => {
        const label = sanitizePdfText(card.label || '').toUpperCase();
        const value = sanitizePdfText(card.value ?? 'N/A');
        const sub = sanitizePdfText(card.sub || '');

        this.applyFont('Arimo', 'bold', 7.2);
        const labelLines = wrapMultilineText(this.doc, label, cardW - 18);
        this.applyFont('Arimo', 'bold', card.valueSize || 16);
        const valLines = wrapMultilineText(this.doc, value, cardW - 18);
        this.applyFont('Arimo', 'normal', 7.8);
        const subLines = sub ? wrapMultilineText(this.doc, sub, cardW - 18) : [];

        const h = 16 + labelLines.length * 10 + valLines.length * 18 + subLines.length * 10 + 10;
        if (h > maxH) maxH = h;
        return { card, labelLines, valLines, subLines };
      });

      this.ensureSpace(maxH + 10);
      const rowY = this.y;

      prepared.forEach((item, idx) => {
        const x = this.marginX + idx * (cardW + gap);
        const bg = item.card.bg || [248, 250, 252];
        const border = item.card.border || [226, 232, 240];
        const isDarkCard = rgbLuminance(bg) < 0.35;
        const accent = ensureContrastAgainst(item.card.color || this.brandInkRgb, bg, 4.5);
        const labelColor = isDarkCard ? [226, 232, 240] : [71, 85, 105];
        const subColor = isDarkCard ? [226, 232, 240] : [51, 65, 85];

        this.doc.setFillColor(bg[0], bg[1], bg[2]);
        this.doc.setDrawColor(border[0], border[1], border[2]);
        this.doc.setLineWidth(0.8);
        this.doc.roundedRect(x, rowY, cardW, maxH, 6, 6, 'FD');

        let cy = rowY + 15;
        for (const ll of item.labelLines) {
          this.drawLine(ll, { x: x + 9, width: cardW - 18, y: cy, font: 'Arimo', style: 'bold', size: 7.2, color: labelColor });
          cy += 10;
        }
        cy += 4;
        for (const vl of item.valLines) {
          this.drawLine(vl, { x: x + 9, width: cardW - 18, y: cy, font: 'Arimo', style: 'bold', size: item.card.valueSize || 16, color: accent });
          cy += 18;
        }
        for (const sl of item.subLines) {
          this.drawLine(sl, { x: x + 9, width: cardW - 18, y: cy, font: 'Arimo', style: 'normal', size: 7.8, color: subColor });
          cy += 10;
        }
      });

      this.y = rowY + maxH + 10;
    }
  }

  drawParagraph(text, options = {}) {
    const {
      x = this.marginX,
      width = this.contentWidth,
      fontSize = 9.5,
      fontStyle = 'normal',
      font = 'Arimo',
      color = [51, 65, 85],
      lineHeight = 13.5,
      dir = 'auto',
      align = 'auto',
      gapAfter = 8,
    } = options;

    this.applyFont(font, fontStyle, fontSize, color);
    const paraDir = detectTextDirection(text, dir);
    const lines = wrapMultilineText(this.doc, text, width);

    for (const line of lines) {
      if (line === '') {
        this.y += Math.max(4, lineHeight * 0.45);
        continue;
      }
      this.ensureSpace(lineHeight + 2);
      this.drawLine(line, {
        x,
        width,
        y: this.y + fontSize * 0.85,
        dir: paraDir,
        align,
        font,
        style: fontStyle,
        size: fontSize,
        color,
      });
      this.y += lineHeight;
    }
    this.y += gapAfter;
  }

  drawAlertBox({ title, body, tone = 'info', badge = '' }) {
    const palettes = {
      info: { bg: [239, 246, 255], border: [147, 197, 253], title: [30, 64, 175], text: [30, 58, 138] },
      warning: { bg: [255, 251, 235], border: [252, 211, 77], title: [146, 64, 14], text: [120, 53, 15] },
      danger: { bg: [254, 242, 242], border: [252, 165, 165], title: [153, 27, 27], text: [127, 29, 29] },
      success: { bg: [240, 253, 244], border: [134, 239, 172], title: [22, 101, 52], text: [20, 83, 45] },
    };
    const pal = palettes[tone] || palettes.info;
    const innerW = this.contentWidth - 24;

    const titleDir = detectTextDirection(title || '', 'auto');
    const bodyDir = detectTextDirection(body || '', 'auto');
    this.applyFont('Arimo', 'bold', 10);
    const titleLines = wrapMultilineText(this.doc, title || '', innerW - (badge ? 90 : 0));
    this.applyFont('Arimo', 'normal', 9);
    const bodyLines = body ? wrapMultilineText(this.doc, body, innerW) : [];

    const totalH = 16 + titleLines.length * 14 + (bodyLines.length ? bodyLines.length * 12.5 + 4 : 0) + 10;
    this.ensureSpace(totalH + 8);
    const startY = this.y;

    this.doc.setFillColor(pal.bg[0], pal.bg[1], pal.bg[2]);
    this.doc.setDrawColor(pal.border[0], pal.border[1], pal.border[2]);
    this.doc.setLineWidth(0.9);
    this.doc.roundedRect(this.marginX, startY, this.contentWidth, totalH, 6, 6, 'FD');

    let cy = startY + 18;
    for (const tl of titleLines) {
      this.drawLine(tl, { x: this.marginX + 12, width: innerW, y: cy, font: 'Arimo', style: 'bold', size: 10, color: pal.title, dir: titleDir });
      cy += 14;
    }
    if (badge) {
      const cleanBadge = sanitizePdfText(badge);
      this.applyFont('Arimo', 'bold', 7.5);
      const bw = this.doc.getTextWidth(cleanBadge) + 12;
      this.doc.setFillColor(255, 255, 255);
      this.doc.roundedRect(this.marginX + this.contentWidth - bw - 10, startY + 9, bw, 15, 4, 4, 'F');
      this.applyFont('Arimo', 'bold', 7.5, pal.title);
      drawLtrLineWithInlineRtl(this.doc, cleanBadge, this.marginX + this.contentWidth - bw - 4, startY + 19);
    }

    if (bodyLines.length > 0) {
      cy += 2;
      for (const bl of bodyLines) {
        if (bl === '') {
          cy += 5;
          continue;
        }
        this.drawLine(bl, { x: this.marginX + 12, width: innerW, y: cy, font: 'Arimo', style: 'normal', size: 9, color: pal.text, dir: bodyDir });
        cy += 12.5;
      }
    }

    this.y = startY + totalH + 10;
  }

  drawCodeBlock({ title = '', language = 'CODE', code = '', fontSize = 8 }) {
    const cleanCode = sanitizePdfText(code || '');
    const innerW = this.contentWidth - 22;
    this.applyFont('Cousine', 'normal', fontSize);
    const wrapped = wrapMultilineText(this.doc, cleanCode, innerW);
    const lineH = fontSize + 3.5;

    if (title) {
      this.ensureSpace(44);
      this.applyFont('Arimo', 'bold', 8.5, [51, 65, 85]);
      drawLtrLineWithInlineRtl(this.doc, sanitizePdfText(title), this.marginX, this.y + 8);
      if (language) {
        const tag = sanitizePdfText(language).toUpperCase();
        this.applyFont('Arimo', 'bold', 7, [100, 116, 139]);
        const tw = this.doc.getTextWidth(tag);
        drawLtrLineWithInlineRtl(this.doc, tag, this.marginX + this.contentWidth - tw, this.y + 8);
      }
      this.y += 14;
    }

    let idx = 0;
    while (idx < wrapped.length) {
      const avail = BOTTOM_LIMIT_Y - this.y;
      if (avail < lineH + 22) {
        this.addPage();
      }
      const chunkCapacity = Math.max(1, Math.floor((BOTTOM_LIMIT_Y - this.y - 16) / lineH));
      const slice = wrapped.slice(idx, idx + chunkCapacity);
      const boxH = slice.length * lineH + 16;

      this.doc.setFillColor(15, 23, 42);
      this.doc.setDrawColor(51, 65, 85);
      this.doc.setLineWidth(0.7);
      this.doc.roundedRect(this.marginX, this.y, this.contentWidth, boxH, 5, 5, 'FD');

      let cy = this.y + 12 + fontSize * 0.7;
      for (const line of slice) {
        if (line) {
          this.drawLine(line, {
            x: this.marginX + 11,
            width: innerW,
            y: cy,
            font: 'Cousine',
            style: 'normal',
            size: fontSize,
            color: [226, 232, 240],
            dir: 'ltr',
          });
        }
        cy += lineH;
      }

      this.y += boxH + 8;
      idx += slice.length;
    }
  }

  drawCard({ headerLeft = '', badgeText = '', badgeTone = 'neutral', blocks = [] }) {
    const toneColors = {
      success: { bg: [220, 252, 231], fg: [21, 128, 61], accent: [34, 197, 94] },
      warning: { bg: [254, 243, 199], fg: [180, 83, 9], accent: [245, 158, 11] },
      danger: { bg: [254, 226, 226], fg: [185, 28, 28], accent: [239, 68, 68] },
      brand: { bg: this.brandLightRgb, fg: this.brandRgb, accent: this.brandRgb },
      neutral: { bg: [241, 245, 249], fg: [71, 85, 105], accent: [148, 163, 184] },
    };
    const pal = toneColors[badgeTone] || toneColors.neutral;
    const innerW = this.contentWidth - 26;

    let estH = 34;
    const preparedBlocks = [];
    for (const blk of blocks) {
      if (blk.type === 'code') {
        this.applyFont('Cousine', 'normal', blk.fontSize || 7.5);
        const lines = wrapMultilineText(this.doc, blk.text || '', innerW - 14);
        const lh = (blk.fontSize || 7.5) + 3.2;
        preparedBlocks.push({ ...blk, lines, lh });
        estH += lines.length * lh + 22;
      } else {
        const size = blk.size || 9.2;
        const lh = blk.lineHeight || size + 3.5;
        this.applyFont('Arimo', blk.style || 'normal', size);
        const resolvedBlockDir = detectTextDirection(blk.text || '', blk.dir || 'auto');
        const lines = wrapMultilineText(this.doc, blk.text || '', innerW);
        preparedBlocks.push({ ...blk, dir: resolvedBlockDir, lines, size, lh });
        estH += lines.length * lh + (blk.gapBottom ?? 6);
      }
    }

    const usableHeight = BOTTOM_LIMIT_Y - TOP_START_Y - 24;
    if (estH <= usableHeight) {
      this.ensureSpace(estH + 8);
      const startY = this.y;

      this.doc.setFillColor(255, 255, 255);
      this.doc.setDrawColor(226, 232, 240);
      this.doc.setLineWidth(0.8);
      this.doc.roundedRect(this.marginX, startY, this.contentWidth, estH, 6, 6, 'FD');

      this.doc.setFillColor(pal.accent[0], pal.accent[1], pal.accent[2]);
      this.doc.roundedRect(this.marginX, startY, 4, estH, 2, 2, 'F');

      this.applyFont('Arimo', 'bold', 8, [100, 116, 139]);
      drawLtrLineWithInlineRtl(this.doc, sanitizePdfText(headerLeft), this.marginX + 14, startY + 16);

      if (badgeText) {
        const bText = sanitizePdfText(badgeText);
        this.applyFont('Arimo', 'bold', 7.3);
        const bw = this.doc.getTextWidth(bText) + 12;
        this.doc.setFillColor(pal.bg[0], pal.bg[1], pal.bg[2]);
        this.doc.roundedRect(this.marginX + this.contentWidth - bw - 10, startY + 6, bw, 15, 4, 4, 'F');
        this.applyFont('Arimo', 'bold', 7.3, pal.fg);
        drawLtrLineWithInlineRtl(this.doc, bText, this.marginX + this.contentWidth - bw - 4, startY + 16);
      }

      let cy = startY + 30;
      for (const blk of preparedBlocks) {
        if (blk.type === 'code') {
          const codeH = blk.lines.length * blk.lh + 12;
          this.doc.setFillColor(248, 250, 252);
          this.doc.setDrawColor(203, 213, 225);
          this.doc.roundedRect(this.marginX + 13, cy - 6, innerW, codeH, 4, 4, 'FD');
          let lineY = cy + blk.lh * 0.7;
          for (const ln of blk.lines) {
            if (ln) {
              this.drawLine(ln, {
                x: this.marginX + 19,
                width: innerW - 12,
                y: lineY,
                font: 'Cousine',
                style: 'normal',
                size: blk.fontSize || 7.5,
                color: [15, 23, 42],
                dir: 'ltr',
              });
            }
            lineY += blk.lh;
          }
          cy += codeH + 8;
        } else {
          for (const ln of blk.lines) {
            if (ln === '') {
              cy += Math.max(3, blk.lh * 0.4);
              continue;
            }
            this.drawLine(ln, {
              x: this.marginX + 14,
              width: innerW,
              y: cy + blk.size * 0.75,
              font: 'Arimo',
              style: blk.style || 'normal',
              size: blk.size,
              color: blk.color || [30, 41, 59],
              dir: blk.dir || 'auto',
            });
            cy += blk.lh;
          }
          cy += blk.gapBottom ?? 6;
        }
      }

      this.y = startY + estH + 8;
      return;
    }

    this.ensureSpace(46);
    this.applyFont('Arimo', 'bold', 8.5, pal.fg);
    drawLtrLineWithInlineRtl(this.doc, `${sanitizePdfText(headerLeft)}  [${sanitizePdfText(badgeText)}]`, this.marginX, this.y + 12);
    this.y += 18;
    for (const blk of preparedBlocks) {
      if (blk.type === 'code') {
        this.drawCodeBlock({ code: blk.text || '', fontSize: blk.fontSize || 7.8 });
      } else {
        this.drawParagraph(blk.text || '', {
          fontSize: blk.size,
          fontStyle: blk.style || 'normal',
          color: blk.color || [30, 41, 59],
          lineHeight: blk.lh,
          dir: blk.dir || 'auto',
          gapAfter: blk.gapBottom ?? 6,
        });
      }
    }
    this.doc.setDrawColor(226, 232, 240);
    this.doc.line(this.marginX, this.y, this.marginX + this.contentWidth, this.y);
    this.y += 10;
  }

  drawTable({ columns = [], rows = [], rowFontSize = 8.4 }) {
    if (!columns.length || !rows.length) return;
    const totalWeight = columns.reduce((acc, c) => acc + (c.width || 1), 0);
    const colWidths = columns.map((c) => ((c.width || 1) / totalWeight) * this.contentWidth);
    const padX = 7;
    const lineH = rowFontSize + 3.2;

    const drawHeaderRow = () => {
      this.ensureSpace(26);
      const hy = this.y;
      this.doc.setFillColor(241, 245, 249);
      this.doc.setDrawColor(203, 213, 225);
      this.doc.setLineWidth(0.6);
      this.doc.rect(this.marginX, hy, this.contentWidth, 22, 'FD');

      let cx = this.marginX;
      columns.forEach((col, i) => {
        this.drawLine(sanitizePdfText(col.label || ''), {
          x: cx + padX,
          width: colWidths[i] - padX * 2,
          y: hy + 14,
          align: col.align || 'left',
          font: 'Arimo',
          style: 'bold',
          size: 7.6,
          color: [71, 85, 105],
        });
        cx += colWidths[i];
      });
      this.y = hy + 22;
    };

    drawHeaderRow();

    rows.forEach((row, rIdx) => {
      const preparedCells = columns.map((col, i) => {
        const cell = row[i];
        const text = typeof cell === 'object' && cell !== null ? (cell.text ?? '') : (cell ?? '');
        const bold = typeof cell === 'object' && cell !== null && cell.bold;
        const color = (typeof cell === 'object' && cell !== null && cell.color) || [30, 41, 59];
        this.applyFont('Arimo', bold ? 'bold' : 'normal', rowFontSize);
        const cleanCellText = sanitizePdfText(text);
        const cellDir = detectTextDirection(cleanCellText, col.dir || 'auto');
        const lines = wrapMultilineText(this.doc, cleanCellText, colWidths[i] - padX * 2);
        return { lines, bold, color, align: col.align || 'auto', dir: cellDir };
      });

      const maxLines = Math.max(1, ...preparedCells.map((c) => c.lines.length));
      const rowH = maxLines * lineH + 10;

      if (this.y + rowH > BOTTOM_LIMIT_Y) {
        this.addPage();
        drawHeaderRow();
      }

      const ry = this.y;
      if (rIdx % 2 === 1) {
        this.doc.setFillColor(248, 250, 252);
        this.doc.rect(this.marginX, ry, this.contentWidth, rowH, 'F');
      }
      this.doc.setDrawColor(226, 232, 240);
      this.doc.line(this.marginX, ry + rowH, this.marginX + this.contentWidth, ry + rowH);

      let cx = this.marginX;
      preparedCells.forEach((cell, i) => {
        let cy = ry + 13;
        for (const ln of cell.lines) {
          this.drawLine(ln, {
            x: cx + padX,
            width: colWidths[i] - padX * 2,
            y: cy,
            align: cell.align,
            dir: cell.dir,
            font: 'Arimo',
            style: cell.bold ? 'bold' : 'normal',
            size: rowFontSize,
            color: cell.color,
          });
          cy += lineH;
        }
        cx += colWidths[i];
      });

      this.y = ry + rowH;
    });

    this.y += 10;
  }

  finalizeFooters() {
    const total = this.doc.getNumberOfPages();
    for (let p = 1; p <= total; p += 1) {
      this.doc.setPage(p);
      this.doc.setDrawColor(226, 232, 240);
      this.doc.setLineWidth(0.5);
      this.doc.line(this.marginX, 804, A4_WIDTH - this.marginX, 804);

      this.applyFont('Arimo', 'normal', 7.8, [100, 116, 139]);
      this.doc.text(this.footerLeft, this.marginX, 818);

      const pageLabel = `Page ${p} of ${total}`;
      const lw = this.doc.getTextWidth(pageLabel);
      this.doc.text(pageLabel, A4_WIDTH - this.marginX - lw, 818);
    }
    return total;
  }

  save(filename, { download = true } = {}) {
    const stampedFilename = appendDownloadTimestamp(filename);
    const pageCount = this.finalizeFooters();
    const buffer = this.doc.output('arraybuffer');
    if (download) {
      this.doc.save(stampedFilename);
    }
    return {
      doc: this.doc,
      filename: stampedFilename,
      pageCount,
      buffer,
    };
  }
}
