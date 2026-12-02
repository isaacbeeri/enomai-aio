import express from 'express';
import crypto from 'node:crypto';
import { isPrivateOrReservedIp, assertPublicUrl, createPinnedLookup } from '../utils/ssrfGuard.js';
import { encryptField, decryptField, isEncryptedField } from '../utils/cryptoVault.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { GoogleGenerativeAI } from '@google/generative-ai';
import {
  dbRun, dbAll, dbGet, dbTransaction, deductTokenAtomic, refundTokenAtomic,
  recordTokenLedger, deductTokenWithLedger, refundTokenWithLedger,
  getIdempotencyRecord, claimIdempotencyKey, completeIdempotencyKey, failIdempotencyKey,
  findRecentCompletedIdempotency
} from '../db.js';
import { scrapeWebsiteMeta } from '../scraper.js';
import { runGeoJourneyEvidenceProbes } from '../services/geoEvidenceProbeService.js';
import { runGeminiGeoAudit, runGeminiGoogleAudit, normalizeGoogleAuditResult, CANONICAL_GOOGLE_PARAMETERS, generateGeminiQA, generateActionSolution, validateGeminiQAPair, validateGeminiQAPairBatch, checkEngineReferral,
  probeRealEngineReferral, resolveBrandProfileContext, resolveSafeSchemaOrgType, stampAuditDateOnSolution } from '../services/geminiService.js';
import { runOpenAIGeoAudit, runOpenAIGoogleAudit, runOpenAICrossEngineAudit, validateQAPair, validateQAPairBatch, checkOpenAIEngineReferral, generateOpenAIActionSolution } from '../services/openaiService.js';
import { generateMultiEngineQA, isProviderCreditOrAuthError } from '../services/qaService.js';
import { classifyQaItem, detectAbsenceClaim, detectLanguageMatch, resolveLanguageMeta } from '../utils/qaAuditAnalyzer.js';
import { inferRankingParamId, validateAndVerifyActionSolution } from '../utils/solutionValidator.js';
import { runClaudeGeoAudit, runClaudeGoogleAudit, createClaudeMessage, validateClaudeQAPair, validateClaudeQAPairBatch } from '../services/claudeService.js';
import { getCandidateGeminiModels } from '../services/modelRegistry.js';
import { fetchSearchSnippet, fetchWikipediaSummary, simulateEngineSearch } from '../services/searchService.js';
import { logUserAction } from '../services/auditService.js';
import { generateMfaSecret, verifyTotp, buildOtpAuthUrl } from '../services/mfaService.js';
import { getJaccardSimilarity } from '../utils/textDedup.js';

function buildMfaSetupPayload(userId, email, mfaSecret, username, mfaToken = null) {
  return {
    mfa_required: true,
    mfa_setup_required: true,
    userId,
    mfa_secret: mfaSecret,
    otpauth_url: buildOtpAuthUrl(email, mfaSecret),
    email,
    ...(username ? { username } : {}),
    ...(mfaToken ? { mfa_token: mfaToken } : {}),
    message: 'Please scan the QR code or enter the secret key in Microsoft Authenticator or Google Authenticator and submit the 6-digit code to continue.'
  };
}
import { runResearchAgent } from '../services/researchAgent.js';
import { getFacebookAuthUrl, exchangeCodeForFacebookPageTokens, saveFacebookCredentials, getFacebookStatus, publishToFacebook, getFacebookPersonalAuthUrl, exchangeCodeForFacebookPersonalToken, saveFacebookPersonalCredentials, getFacebookPersonalStatus, publishToFacebookPersonal } from '../services/facebookService.js';
import { saveLinkedInCredentials, getLinkedInStatus, publishToLinkedIn } from '../services/linkedinService.js';
import { sendInvitationEmail, sendPasswordResetEmail } from '../services/emailService.js';
import { generateValidatedSocialDraft } from '../services/multiModelDraftService.js';
import { cleanApiKey, createOpenAIClient, formatAiError } from '../services/aiClients.js';

const router = express.Router();

const SESSION_COOKIE_NAME = 'enomai_session';

function parseCookiesHeader(req) {
  const out = {};
  const raw = String(req.headers.cookie || '');
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
    }
  }
  return out;
}

function appendSetCookie(res, cookieStr) {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', [cookieStr]);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieStr]);
  }
}

function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  appendSetCookie(
    res,
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 24 * 60 * 60}${secure}`
  );
}

function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  appendSetCookie(
    res,
    `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`
  );
}

function extractAuthToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const candidate = authHeader.slice(7).trim();
    if (candidate && candidate !== 'null' && candidate !== 'undefined') {
      return candidate;
    }
  }
  const cookies = parseCookiesHeader(req);
  return cookies[SESSION_COOKIE_NAME] || null;
}

function resolvePlainMfaSecret(stored) {
  if (!stored) return generateMfaSecret();
  try {
    const plain = decryptField(stored);
    if (plain && String(plain).length >= 16) return String(plain);
  } catch {
    // Regenerate if corrupted
  }
  return generateMfaSecret();
}

// Defense-in-depth CSRF Origin/Referer check for cookie-authenticated state-changing requests
const TRUSTED_CSRF_ORIGINS = new Set(
  process.env.NODE_ENV === 'production'
    ? ['https://enomai.com', 'https://www.enomai.com']
    : ['https://enomai.com', 'https://www.enomai.com', 'http://localhost:3000', 'http://localhost:3001', 'http://localhost:5173']
);
router.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const candidate = authHeader.slice(7).trim();
    if (candidate && candidate !== 'null' && candidate !== 'undefined') {
      return next(); // Explicit Bearer header is immune to CSRF
    }
  }
  const cookies = parseCookiesHeader(req);
  if (!cookies[SESSION_COOKIE_NAME]) {
    return next(); // No session cookie attached
  }
  const rawOrigin = req.headers.origin;
  const rawReferer = req.headers.referer;
  let requestOrigin = null;
  if (rawOrigin) {
    requestOrigin = String(rawOrigin).trim().toLowerCase();
  } else if (rawReferer) {
    try {
      requestOrigin = new URL(String(rawReferer)).origin.toLowerCase();
    } catch {
      requestOrigin = null;
    }
  }
  if (!requestOrigin || !TRUSTED_CSRF_ORIGINS.has(requestOrigin)) {
    return res.status(403).json({ error: 'Cross-site request blocked by CSRF protection.' });
  }
  return next();
});
const JWT_SECRET = process.env.JWT_SECRET || (
  process.env.NODE_ENV === 'production'
    ? (() => { throw new Error('FATAL: JWT_SECRET environment variable must be set in production.'); })()
    : crypto.randomBytes(32).toString('hex')
);

const SAFE_ENGINE_UNAVAILABLE_MESSAGE = 'Engine unavailable this run';
const RAW_PROVIDER_ERROR_RE = /\[GoogleGenerativeAI Error\]|generativelanguage\.googleapis\.com|api\s*key\s*(?:was\s+)?reported\s+as\s+leaked|API_KEY_INVALID|API_KEY_SERVICE_BLOCKED|invalid\s+x-api-key|AIza[0-9A-Za-z_-]{16,}|sk-[A-Za-z0-9_-]{16,}|credit balance is too low|insufficient_quota|403\s+Forbidden[^\n]{0,120}(?:api|key|gemini|generativelanguage|anthropic|openai)/i;

function containsRawProviderError(input) {
  return RAW_PROVIDER_ERROR_RE.test(String(input || ''));
}

function sanitizePublicEngineError() {
  return SAFE_ENGINE_UNAVAILABLE_MESSAGE;
}

function sanitizeEngineTelemetry(rawTelemetry) {
  if (!rawTelemetry || typeof rawTelemetry !== 'object') return rawTelemetry;
  const sanitized = {};
  for (const [k, entry] of Object.entries(rawTelemetry)) {
    if (!entry || typeof entry !== 'object') {
      sanitized[k] = entry;
      continue;
    }
    const hasRawErr = containsRawProviderError(entry.error) || containsRawProviderError(entry.reason) || containsRawProviderError(entry.message);
    if (entry.status === 'unavailable' || hasRawErr) {
      sanitized[k] = {
        status: entry.status === 'unavailable' || hasRawErr ? 'unavailable' : entry.status,
        model: entry.status === 'unavailable' || hasRawErr ? null : (entry.model || null),
        error: SAFE_ENGINE_UNAVAILABLE_MESSAGE,
        reason: SAFE_ENGINE_UNAVAILABLE_MESSAGE,
        latency_ms: Number(entry.latency_ms) || 0,
      };
    } else {
      sanitized[k] = entry;
    }
  }
  return sanitized;
}
function checkIsAdmin(user) {
  if (!user) return false;
  const e = String(user.email || '').toLowerCase().trim();
  if (e === 'isaac.beeri@gmail.com') return true;
  return user.is_admin === 1 || user.is_admin === '1' || user.is_admin === true;
}

function getEffectiveApprovalStatus(user) {
  if (!user) return 'pending';
  if (checkIsAdmin(user)) return 'approved';
  const raw = String(user.approval_status || 'approved').toLowerCase().trim();
  if (raw === 'blocked' || raw === 'pending' || raw === 'approved') return raw;
  return 'approved';
}

function extractEmailDomain(email) {
  const s = String(email || '').trim().toLowerCase();
  const atIdx = s.lastIndexOf('@');
  if (atIdx === -1) return '';
  return s.slice(atIdx + 1).trim();
}

async function isEmailDomainBlocked(email) {
  const domain = extractEmailDomain(email);
  if (!domain) return null;
  const row = await dbGet('SELECT id, domain FROM blocked_domains WHERE LOWER(domain) = LOWER(?)', [domain]);
  return row ? row.domain : null;
}

async function generateUniqueUsername(cleanEmail) {
  const rawLocal = String(cleanEmail || '').split('@')[0];
  const base = rawLocal.replace(/[^a-z0-9._-]/gi, '').toLowerCase() || 'user';
  for (let i = 0; i < 8; i++) {
    const random3Digits = Math.floor(100 + Math.random() * 900);
    const candidate = `${base}_${random3Digits}`;
    const existing = await dbGet('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [candidate]);
    if (!existing) return candidate;
  }
  return `${base}_${Date.now().toString(36)}`;
}
const MFA_GRACE_PERIOD_MS = 24 * 60 * 60 * 1000;

function is24HourGraceExpired(user) {
  if (!user || user.mfa_enabled === 1) return false;
  if (!user.created_at) return false;
  const raw = String(user.created_at).trim();
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const createdMs = Date.parse(iso);
  if (!Number.isFinite(createdMs)) return false;
  return (Date.now() - createdMs) >= MFA_GRACE_PERIOD_MS;
}

function hashResetCode(code) {
  return crypto.createHash('sha256').update(String(code || '').trim().toUpperCase()).digest('hex');
}

function timingSafeEqualHex(a, b) {
  const sA = String(a || '');
  const sB = String(b || '');
  if (!sA || sA.length !== sB.length) return false;
  try {
    const bufA = Buffer.from(sA, 'hex');
    const bufB = Buffer.from(sB, 'hex');
    if (bufA.length === 0 || bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function sendInternalError(res, context, err) {
  console.error(`[${context}]`, err?.stack || err?.message || err);
  return res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
}

function signUserJwt(user) {
  return jwt.sign(
    { id: user.id, email: user.email, tv: Number(user.token_version || 0) },
    JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '7d' }
  );
}

export function signMfaChallengeToken(user, purpose = 'mfa_challenge') {
  return jwt.sign(
    { id: user.id, purpose, tv: Number(user.token_version || 0) },
    JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '10m' }
  );
}

export function verifyMfaChallengeToken(token, expectedUserId, expectedPurpose, expectedTv = 0) {
  if (!token || typeof token !== 'string') return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    if (!decoded || decoded.purpose !== expectedPurpose) return null;
    if (String(decoded.id) !== String(expectedUserId)) return null;
    if (Number(decoded.tv ?? 0) !== Number(expectedTv ?? 0)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function signSocialOauthState(provider, subType = 'default') {
  return jwt.sign(
    { provider, subType, nonce: crypto.randomBytes(12).toString('hex') },
    JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '15m' }
  );
}

export function verifySocialOauthState(stateToken, expectedProvider) {
  if (!stateToken || typeof stateToken !== 'string') return null;
  try {
    const decoded = jwt.verify(stateToken, JWT_SECRET, { algorithms: ['HS256'] });
    if (!decoded || decoded.provider !== expectedProvider) return null;
    return decoded;
  } catch {
    return null;
  }
}

const authRateLimitBuckets = new Map();
function getClientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function enforceAuthRateLimit(req, res, key, maxAttempts, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const fullKey = `${key}:${getClientIp(req)}`;
  const prev = (authRateLimitBuckets.get(fullKey) || []).filter((ts) => now - ts < windowMs);
  if (prev.length >= maxAttempts) {
    const retrySec = Math.max(1, Math.ceil((windowMs - (now - prev[0])) / 1000));
    res.setHeader('Retry-After', String(retrySec));
    res.status(429).json({ error: `Too many attempts. Please try again in ${retrySec} seconds.` });
    return false;
  }
  prev.push(now);
  authRateLimitBuckets.set(fullKey, prev);
  if (authRateLimitBuckets.size > 5000) {
    for (const [k, list] of authRateLimitBuckets.entries()) {
      if (!list.some((ts) => now - ts < windowMs)) authRateLimitBuckets.delete(k);
    }
  }
  return true;
}

export { isPrivateOrReservedIp };

export async function assertPublicProxyUrl(rawUrl) {
  const { url } = await assertPublicUrl(rawUrl);
  return url;
}

// Unicode-aware getJaccardSimilarity is imported from ../utils/textDedup.js

// Helper to simulate/fallback scores for cross-validation when API key fails or lacks credit
const cleanEnvKey = (name) => cleanApiKey(process.env[name]);

async function runSimulatedEngineAudit(engineName, url, companyName, crawlingIssues = [], liveSignals = {}) {
  // Compute deterministic baseline derived from live crawled DOM signals
  const crawlPen = Array.isArray(crawlingIssues) && crawlingIssues.length > 0 ? 1.4 : 0;
  const entityScore = (liveSignals?.entity_grounding?.entity_grounding_score || 0) / 10; // 0 to 10
  const hasWikidata = !!liveSignals?.entity_grounding?.wikidata_url;
  const hasWikipedia = !!liveSignals?.entity_grounding?.wikipedia_url;
  const schemaCount = Array.isArray(liveSignals?.schemas) ? liveSignals.schemas.length : 0;
  const hasLandmarks = !!(liveSignals?.landmarks?.main || liveSignals?.landmarks?.header);

  const wordCount = Number(liveSignals?.aio_signals?.word_count ?? liveSignals?.word_count ?? 0);
  const hasH1 = !!(liveSignals?.aio_signals?.h1_text || (liveSignals?.headings?.h1 || 0) > 0);
  const hasH2 = !!((liveSignals?.aio_signals?.h2_texts && liveSignals.aio_signals.h2_texts.length > 0) || (liveSignals?.headings?.h2 || 0) > 0);
  const thinContentPen = wordCount < 50 ? 2.6 : (wordCount < 150 ? 1.4 : (wordCount < 300 ? 0.5 : 0));
  const contentBonus = wordCount >= 800 ? 0.8 : (wordCount >= 300 ? 0.3 : 0);

  // Dynamic signal-grounded baseline traits (scale 1 to 10, calibrated across thin, PSI-fallback, and authority sites)
  const psi = liveSignals?.psi_telemetry || null;
  let baseTech;
  let baseContent;
  let baseSemantic;
  let baseTopical;
  let baseBrand;

  if (psi && typeof psi === 'object') {
    const seoScore10 = psi.categories?.seo != null ? (Number(psi.categories.seo) / 10) : 7.0;
    const a11yScore10 = psi.categories?.accessibility != null ? (Number(psi.categories.accessibility) / 10) : 7.0;
    const sa = psi.seo_audits || {};
    const passageCount = Array.isArray(liveSignals?.passages) ? liveSignals.passages.length : 0;
    baseTech = Math.max(2.5, Math.min(9.6, (seoScore10 * 0.6 + a11yScore10 * 0.4) - 1.0 + (sa.is_crawlable === true ? 0.3 : (sa.is_crawlable === false ? -1.4 : 0)) + (sa.has_canonical === true ? 0.3 : 0)));
    baseContent = Math.max(2.5, Math.min(9.6, (seoScore10 * 0.72) + (sa.has_document_title === true ? 0.4 : 0) + (sa.has_meta_description === true ? 0.4 : 0) + (sa.heading_order_ok === true ? 0.4 : 0) + (passageCount >= 3 ? 0.4 : 0) - Math.min(0.6, (sa.missing_alt_count || 0) * 0.08)));
    baseSemantic = Math.max(2.5, Math.min(9.6, 5.2 + (entityScore * 0.22) + (sa.has_main_landmark === true ? 0.5 : 0) + (sa.heading_order_ok === true ? 0.4 : 0) + (seoScore10 >= 8 ? 0.5 : 0)));
    baseTopical = Math.max(2.5, Math.min(9.6, 4.8 + (entityScore * 0.32) + (hasWikidata ? 0.8 : 0) + (passageCount >= 3 ? 0.4 : 0)));
    baseBrand = Math.max(2.5, Math.min(9.6, 4.4 + (entityScore * 0.34) + (hasWikipedia ? 0.8 : 0) + (hasWikidata ? 0.5 : 0)));
  } else {
    baseTech = Math.max(2.5, Math.min(9.6, 6.8 - crawlPen - (thinContentPen * 0.4) + (hasLandmarks ? 0.9 : 0) + (schemaCount > 0 ? 1.0 : 0)));
    baseContent = Math.max(2.0, Math.min(9.6, 6.2 - thinContentPen + contentBonus + (hasH1 ? 0.7 : -0.5) + (hasH2 ? 0.6 : -0.3) + (liveSignals?.content_snippet ? 0.5 : -0.8)));
    baseSemantic = Math.max(2.0, Math.min(9.6, 5.6 - (thinContentPen * 0.6) + Math.min(1.8, schemaCount * 0.45) + (entityScore * 0.18)));
    baseTopical = Math.max(2.0, Math.min(9.6, 4.8 - (thinContentPen * 0.5) + (entityScore * 0.32) + (hasWikidata ? 0.8 : 0)));
    baseBrand = Math.max(2.0, Math.min(9.6, 4.2 - (thinContentPen * 0.3) + (entityScore * 0.35) + (hasWikipedia ? 0.8 : 0) + (hasWikidata ? 0.5 : 0)));
  }

  // Deterministic DOM-signal benchmark with zero synthetic engine offsets
  const baseGoogleAudit = normalizeGoogleAuditResult(null, url, companyName, liveSignals, crawlingIssues);
  const fallbackGoogleParamScores = {};
  baseGoogleAudit.parameters.forEach(p => {
    if (p.measured === false || p.score === null || p.score === undefined) {
      fallbackGoogleParamScores[p.id] = null;
    } else {
      fallbackGoogleParamScores[p.id] = Math.round(Math.min(9.8, Math.max(2.0, Number(p.score))) * 10) / 10;
    }
  });

  const signalFallback = {
    trait_scores: {
      technical_accessibility: Math.round(Math.min(9.8, Math.max(2.0, baseTech)) * 10) / 10,
      content_snippability: Math.round(Math.min(9.8, Math.max(2.0, baseContent)) * 10) / 10,
      semantic_relevance: Math.round(Math.min(9.8, Math.max(2.0, baseSemantic)) * 10) / 10,
      topical_authority: Math.round(Math.min(9.8, Math.max(2.0, baseTopical)) * 10) / 10,
      brand_mentions: Math.round(Math.min(9.8, Math.max(2.0, baseBrand)) * 10) / 10
    },
    google_parameter_scores: fallbackGoogleParamScores,
    __status: 'heuristic_benchmark',
    __modelUsed: 'dom-signal-benchmark'
  };

  return signalFallback;
}

// Middleware: Authenticate User JWT
async function applyMonthlyTokenGrantIfNeeded(user) {
  if (!user || user.is_premium) return user;
  const now = new Date();
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  if (!user.tokens_last_reset) {
    await dbRun('UPDATE users SET tokens_last_reset = ? WHERE id = ?', [currentMonthStr, user.id]);
    user.tokens_last_reset = currentMonthStr;
  } else if (user.tokens_last_reset !== currentMonthStr) {
    const [lastYear, lastMonth] = String(user.tokens_last_reset).split('-').map(Number);
    if (!isNaN(lastYear) && !isNaN(lastMonth)) {
      const monthsDiff = (now.getFullYear() - lastYear) * 12 + (now.getMonth() + 1 - lastMonth);
      if (monthsDiff > 0) {
        await dbRun(
          'UPDATE users SET tokens_remaining = tokens_remaining + ?, tokens_last_reset = ? WHERE id = ?',
          [monthsDiff, currentMonthStr, user.id]
        );
        user.tokens_remaining = Number(user.tokens_remaining ?? 0) + monthsDiff;
        user.tokens_last_reset = currentMonthStr;
      }
    } else {
      await dbRun('UPDATE users SET tokens_last_reset = ? WHERE id = ?', [currentMonthStr, user.id]);
      user.tokens_last_reset = currentMonthStr;
    }
  }
  return user;
}

const authenticateUser = async (req, res, next) => {
  const token = extractAuthToken(req);
  if (!token) {
    return res.status(401).json({ error: 'No authorization token provided' });
  }
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
  } catch (jwtErr) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  try {
    const user = await dbGet('SELECT * FROM users WHERE id = ?', [decoded.id]);
    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }

    const approvalStatus = getEffectiveApprovalStatus(user);
    if (approvalStatus === 'blocked') {
      return res.status(403).json({
        error: 'Your account has been blocked by an administrator.',
        approval_status: 'blocked'
      });
    }
    if (!checkIsAdmin(user)) {
      const blockedDomain = await isEmailDomainBlocked(user.email);
      if (blockedDomain) {
        return res.status(403).json({
          error: `Access for domain @${blockedDomain} has been blocked by an administrator.`,
          approval_status: 'blocked',
          domain_blocked: blockedDomain
        });
      }
    }
    if (approvalStatus !== 'approved') {
      return res.status(403).json({
        error: 'Your account is pending administrator approval.',
        pending_approval: true,
        approval_status: approvalStatus
      });
    }

    if (Number(user.token_version || 0) > 0 && Number(decoded.tv ?? 0) !== Number(user.token_version || 0)) {
      return res.status(401).json({ error: 'Session has been revoked. Please sign in again.' });
    }
    if (decoded.tv !== undefined && Number(decoded.tv) !== Number(user.token_version || 0)) {
      return res.status(401).json({ error: 'Session has been revoked. Please sign in again.' });
    }

    await applyMonthlyTokenGrantIfNeeded(user);

    if (user && checkIsAdmin(user)) {
      user.is_admin = 1;
      user.is_premium = 1;
      user.tokens_remaining = 999999;
    }
    const mfaEnrollmentRequired = (user.mfa_enabled !== 1) && (user.mfa_enforced === 1 || is24HourGraceExpired(user));
    user.mfa_enrollment_required = mfaEnrollmentRequired;
    const exemptMfaPaths = ['/auth/me', '/auth/mfa/setup-init', '/auth/mfa/verify', '/auth/mfa/setup-verify', '/auth/agree-tc'];
    if (mfaEnrollmentRequired && !exemptMfaPaths.includes(req.path)) {
      return res.status(403).json({
        error: 'Your 24-hour grace period has ended. Please enroll in Two-Factor Authentication (2FA) to continue using the platform.',
        mfa_enrollment_required: true
      });
    }
    req.user = user;
    next();
  } catch (dbErr) {
    console.error('[AUTH MIDDLEWARE] Transient DB error while loading user:', dbErr?.message);
    return res.status(503).json({ error: 'Authentication service temporarily unavailable, please retry' });
  }
};

// Auth: Register (immediate approval, 5 starting tokens, optional/recommended 2FA)
router.post('/auth/register', async (req, res) => {
  if (!enforceAuthRateLimit(req, res, 'register', 5, 15 * 60 * 1000)) return;
  const { email, password, agree_tc } = req.body;
  if (!email || !email.trim() || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  if (agree_tc !== true) {
    return res.status(400).json({ error: 'You must accept the Terms & Conditions to register.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long' });
  }

  const cleanEmail = email.trim().toLowerCase();

  try {
    const blockedDomain = await isEmailDomainBlocked(cleanEmail);
    if (blockedDomain && cleanEmail !== 'isaac.beeri@gmail.com') {
      return res.status(403).json({
        error: `Registrations from the domain @${blockedDomain} have been blocked by an administrator.`,
        approval_status: 'blocked',
        domain_blocked: blockedDomain
      });
    }

    const existingEmail = await dbGet('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', [cleanEmail]);
    if (existingEmail) {
      return res.status(400).json({
        error: 'An account or pending invitation with this email already exists. Please Sign In or use the invitation link sent to your email.'
      });
    }

    const cleanUsername = await generateUniqueUsername(cleanEmail);

    const hashedPassword = await bcrypt.hash(password, 10);
    const mfaSecret = generateMfaSecret();
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const result = await dbRun(
      `INSERT INTO users (username, email, password, tokens_remaining, is_premium, tokens_last_reset, mfa_secret, mfa_enabled, mfa_enforced, has_agreed_tc, approval_status, token_version) 
       VALUES (?, ?, ?, 5, 0, ?, ?, 0, 0, 1, 'approved', 0)`,
      [cleanUsername, cleanEmail, hashedPassword, currentMonthStr, encryptField(mfaSecret)]
    );

    const newUser = await dbGet('SELECT * FROM users WHERE id = ?', [result.lastID]);
    const token = signUserJwt(newUser);
    setSessionCookie(res, token);
    const isAdmin = checkIsAdmin(newUser);

    await logUserAction(result.lastID, cleanEmail, 'REGISTER', { email: cleanEmail, mfa_enabled: false, approval_status: 'approved' });

    res.status(200).json({
      token,
      user: {
        id: newUser.id,
        username: newUser.username,
        email: newUser.email,
        tokens_remaining: isAdmin ? 999999 : (newUser.tokens_remaining ?? 5),
        is_premium: isAdmin ? 1 : (newUser.is_premium ?? 0),
        is_admin: isAdmin ? 1 : (newUser.is_admin ?? 0),
        has_agreed_tc: 1,
        mfa_enabled: 0,
        approval_status: 'approved'
      },
      mfa_recommended: true,
      mfa_setup: buildMfaSetupPayload(result.lastID, cleanEmail, mfaSecret, cleanUsername, signMfaChallengeToken(newUser, 'mfa_setup'))
    });
  } catch (err) {
    if (String(err.message || '').toLowerCase().includes('unique')) {
      return res.status(400).json({ error: 'An account with this email or username already exists.' });
    }
    return sendInternalError(res, 'API', err);
  }
});


// Auth: Accept Invitation — Set Password & Proceed to Optional 2FA Setup
router.post('/auth/accept-invite', async (req, res) => {
  if (!enforceAuthRateLimit(req, res, 'accept-invite', 8, 15 * 60 * 1000)) return;
  const { email, password, agree_tc, token } = req.body || {};
  if (!email || !String(email).trim() || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  if (agree_tc !== true) {
    return res.status(400).json({ error: 'You must accept the Terms & Conditions to activate your account.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long' });
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const cleanToken = String(token || '').trim();

  try {
    const blockedDomain = await isEmailDomainBlocked(cleanEmail);
    if (blockedDomain && cleanEmail !== 'isaac.beeri@gmail.com') {
      return res.status(403).json({
        error: `Access for domain @${blockedDomain} has been blocked by an administrator.`,
        approval_status: 'blocked',
        domain_blocked: blockedDomain
      });
    }

    const user = await dbGet('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [cleanEmail]);
    if (!user) {
      return res.status(404).json({ error: 'No pending invitation found for this email. You can create a new account instead.' });
    }
    if (getEffectiveApprovalStatus(user) === 'blocked') {
      return res.status(403).json({ error: 'Your account has been blocked by an administrator.' });
    }

    const hasValidInviteToken = Boolean(
      cleanToken &&
      user.reset_code_hash &&
      timingSafeEqualHex(user.reset_code_hash, hashResetCode(cleanToken)) &&
      (!user.reset_code_expires || Date.now() <= Number(user.reset_code_expires))
    );

    if (!hasValidInviteToken) {
      if (user.password) {
        return res.status(400).json({ error: 'This invitation has already been claimed and a password is set. Please Sign In.' });
      }
      return res.status(400).json({ error: 'A valid, unexpired invitation link token is required. Please use the link from your invitation email or ask an administrator to resend it.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const mfaSecret = resolvePlainMfaSecret(user.mfa_secret);
    const cleanUsername = user.username || await generateUniqueUsername(cleanEmail);
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    await dbRun(
      `UPDATE users
       SET username = ?, password = ?, tokens_last_reset = COALESCE(tokens_last_reset, ?),
           mfa_secret = ?, mfa_enabled = 0, mfa_enforced = 0, has_agreed_tc = 1,
           approval_status = 'approved', reset_code_hash = NULL, reset_code_expires = NULL,
           created_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [cleanUsername, hashedPassword, currentMonthStr, encryptField(mfaSecret), user.id]
    );

    const updatedUser = await dbGet('SELECT * FROM users WHERE id = ?', [user.id]);
    const jwtToken = signUserJwt(updatedUser);
    setSessionCookie(res, jwtToken);
    const isAdmin = checkIsAdmin(updatedUser);

    await logUserAction(updatedUser.id, cleanEmail, 'INVITE_ACCEPTED', {
      method: hasValidInviteToken ? 'invite_token_link' : 'unclaimed_account_claim',
      mfa_enabled: false
    });

    res.status(200).json({
      token: jwtToken,
      user: {
        id: updatedUser.id,
        username: updatedUser.username,
        email: updatedUser.email,
        tokens_remaining: isAdmin ? 999999 : (updatedUser.tokens_remaining ?? 5),
        is_premium: isAdmin ? 1 : (updatedUser.is_premium ?? 0),
        is_admin: isAdmin ? 1 : (updatedUser.is_admin ?? 0),
        has_agreed_tc: 1,
        mfa_enabled: 0,
        approval_status: 'approved'
      },
      mfa_recommended: true,
      mfa_setup: buildMfaSetupPayload(updatedUser.id, cleanEmail, mfaSecret, updatedUser.username, signMfaChallengeToken(updatedUser, 'mfa_setup'))
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Auth: Login
router.post('/auth/login', async (req, res) => {
  const { usernameOrEmail, password } = req.body;
  if (!usernameOrEmail || !password) {
    return res.status(400).json({ error: 'Username/Email and password are required' });
  }

  const cleanIdentifier = usernameOrEmail.trim().toLowerCase();
  if (!enforceAuthRateLimit(req, res, `login:${cleanIdentifier}`, 15)) return;

  try {
    const user = await dbGet(
      'SELECT * FROM users WHERE LOWER(email) = LOWER(?) OR LOWER(username) = LOWER(?)', 
      [cleanIdentifier, cleanIdentifier]
    );

    if (!user) {
      return res.status(400).json({ error: 'No account found with this email or username. Click "Sign Up" to register.' });
    }

    if (!user.password && (!user.oauth_provider || user.oauth_provider === 'local')) {
      return res.status(400).json({
        error: 'This account was pre-invited. Please open the invitation link sent to your email to set your password, or ask an administrator to resend it.'
      });
    }

    if (!user.password && user.oauth_provider && user.oauth_provider !== 'local') {
      const pLower = String(user.oauth_provider).toLowerCase();
      const providerLabel = pLower === 'google'
        ? 'Google'
        : (pLower === 'microsoft' ? 'Microsoft' : pLower.charAt(0).toUpperCase() + pLower.slice(1));
      return res.status(400).json({
        error: `This account uses ${providerLabel} Sign-In. Please click "${providerLabel}" above, or use "Forgot Password?" to set a password.`
      });
    }

    if (!user.password || typeof user.password !== 'string' || !(await bcrypt.compare(password, user.password))) {
      return res.status(400).json({ error: 'Incorrect password. Please try again or click "Forgot password?".' });
    }

    const approvalStatus = getEffectiveApprovalStatus(user);
    if (approvalStatus === 'blocked') {
      return res.status(403).json({
        error: 'Your account has been blocked by an administrator. Please contact support for assistance.',
        approval_status: 'blocked'
      });
    }
    if (!checkIsAdmin(user)) {
      const blockedDomain = await isEmailDomainBlocked(user.email);
      if (blockedDomain) {
        return res.status(403).json({
          error: `Access for domain @${blockedDomain} has been blocked by an administrator.`,
          approval_status: 'blocked',
          domain_blocked: blockedDomain
        });
      }
    }

    await applyMonthlyTokenGrantIfNeeded(user);

    // Require MFA challenge when enabled; enforce setup after 24h grace period or when admin-enforced
    if (user.mfa_enabled === 1) {
      return res.json({
        mfa_required: true,
        userId: user.id,
        email: user.email,
        mfa_token: signMfaChallengeToken(user, 'mfa_challenge')
      });
    }
    const graceExpired = is24HourGraceExpired(user);
    if (user.mfa_enforced === 1 || graceExpired) {
      const mfaSecret = resolvePlainMfaSecret(user.mfa_secret);
      const encryptedMfa = encryptField(mfaSecret);
      if (!isEncryptedField(user.mfa_secret) || user.mfa_enforced !== 1) {
        await dbRun('UPDATE users SET mfa_secret = ?, mfa_enabled = 0, mfa_enforced = 1 WHERE id = ?', [encryptedMfa, user.id]);
      }
      return res.json({
        ...buildMfaSetupPayload(user.id, user.email, mfaSecret, user.username, signMfaChallengeToken(user, 'mfa_setup')),
        mfa_grace_expired: graceExpired
      });
    }

    if (user.has_agreed_tc !== 1) {
      await dbRun('UPDATE users SET has_agreed_tc = 1 WHERE id = ?', [user.id]);
    }

    const token = signUserJwt(user);
    setSessionCookie(res, token);
    const isAdmin = checkIsAdmin(user);

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        tokens_remaining: isAdmin ? 999999 : (user.tokens_remaining ?? 5),
        is_premium: isAdmin ? 1 : (user.is_premium ?? 0),
        is_admin: isAdmin ? 1 : (user.is_admin ?? 0),
        has_agreed_tc: 1,
        mfa_enabled: user.mfa_enabled ?? 0,
        approval_status: 'approved'
      }
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Auth: Forgot Password Request (persisted hashed code in DB, 15-minute expiry)
router.post('/auth/forgot-password', async (req, res) => {
  const { email } = req.body;
  if (!email || !email.trim()) {
    return res.status(400).json({ error: 'Email address is required' });
  }

  const cleanEmail = email.trim().toLowerCase();
  if (!enforceAuthRateLimit(req, res, `forgot:${cleanEmail}`, 5)) return;

  try {
    const user = await dbGet('SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?', [cleanEmail, cleanEmail]);
    if (!user) {
      return res.json({
        success: true,
        message: 'If an account matches that email or username, a 6-digit reset code has been sent.'
      });
    }

    const resetCode = crypto.randomInt(100000, 1000000).toString();
    const expires = Date.now() + 15 * 60 * 1000;
    const codeHash = hashResetCode(resetCode);

    await dbRun(
      'UPDATE users SET reset_code_hash = ?, reset_code_expires = ? WHERE id = ?',
      [codeHash, expires, user.id]
    );

    const resetLink = `https://enomai.com/?mode=reset&email=${encodeURIComponent(user.email)}&code=${resetCode}`;
    await sendPasswordResetEmail(user.email, resetCode, resetLink);

    await logUserAction(user.id, user.email, 'PASSWORD_RESET_REQUESTED', { email: user.email });

    res.json({
      success: true,
      ...(cleanEmail.includes('@') ? { email: user.email } : {}),
      message: 'If an account matches that email or username, a 6-digit reset code has been sent (valid for 15 minutes).'
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Auth: Reset Password with code (revokes all active sessions + sets new hashed password)
router.post('/auth/reset-password', async (req, res) => {
  const { email, code, newPassword } = req.body;
  if (!email || !code || !newPassword) {
    return res.status(400).json({ error: 'Email, code, and newPassword are required' });
  }
  if (String(newPassword).length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
  }

  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!enforceAuthRateLimit(req, res, `reset:${cleanEmail}`, 8)) return;
  const cleanCodeHash = hashResetCode(code);

  try {
    const user = await dbGet('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [cleanEmail]);
    if (!user || !user.reset_code_hash || !timingSafeEqualHex(user.reset_code_hash, cleanCodeHash) || Date.now() > Number(user.reset_code_expires || 0)) {
      return res.status(400).json({ error: 'Invalid or expired password reset code.' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await dbRun(
      'UPDATE users SET password = ?, reset_code_hash = NULL, reset_code_expires = NULL, token_version = COALESCE(token_version, 0) + 1 WHERE id = ?',
      [hashedPassword, user.id]
    );

    await logUserAction(user.id, user.email, 'PASSWORD_RESET', { success: true, sessions_revoked: true });

    res.json({ success: true, message: 'Your password has been updated and previous sessions have been revoked. You can now sign in.' });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Auth: Verify and Enable MFA (optional or enforced)
router.post(['/auth/mfa/verify', '/auth/mfa/setup-verify'], async (req, res) => {
  const { userId, code, mfa_token } = req.body || {};
  if (!userId || !code) {
    return res.status(400).json({ error: 'userId and verification code are required' });
  }
  if (!enforceAuthRateLimit(req, res, `mfa-verify:${userId}`, 8)) return;

  try {
    const user = await dbGet('SELECT * FROM users WHERE id = ?', [userId]);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    let authorized = Boolean(verifyMfaChallengeToken(mfa_token, user.id, 'mfa_setup', user.token_version));
    if (!authorized) {
      const fallbackToken = extractAuthToken(req);
      if (fallbackToken) {
        try {
          const decoded = jwt.verify(fallbackToken, JWT_SECRET, { algorithms: ['HS256'] });
          if (decoded && String(decoded.id) === String(user.id) && Number(decoded.tv ?? 0) === Number(user.token_version || 0)) {
            authorized = true;
          }
        } catch {
          authorized = false;
        }
      }
    }
    if (!authorized) {
      return res.status(401).json({ error: 'Invalid or expired MFA setup session. Please sign in again.' });
    }

    if (!user.mfa_secret) {
      return res.status(400).json({ error: 'Authenticator secret is not initialized. Please try again.' });
    }

    const isValid = verifyTotp(code, decryptField(user.mfa_secret));
    if (!isValid) {
      return res.status(400).json({ error: 'Invalid verification code. Please check Microsoft or Google Authenticator.' });
    }

    await dbRun('UPDATE users SET mfa_enabled = 1 WHERE id = ?', [userId]);

    const approvalStatus = getEffectiveApprovalStatus(user);
    if (approvalStatus === 'blocked') {
      return res.status(403).json({
        error: 'Your account has been blocked by an administrator.',
        approval_status: 'blocked'
      });
    }

    await applyMonthlyTokenGrantIfNeeded(user);
    const token = signUserJwt(user);
    setSessionCookie(res, token);
    await logUserAction(user.id, user.email, 'MFA_ENABLED', { method: user.oauth_provider || 'local', mfa_verified: true });

    res.json({ 
      token, 
      user: { 
        id: user.id, 
        email: user.email, 
        username: user.username,
        tokens_remaining: checkIsAdmin(user) ? 999999 : (user.tokens_remaining ?? 5), 
        is_premium: checkIsAdmin(user) ? 1 : (user.is_premium ?? 0),
        is_admin: checkIsAdmin(user) ? 1 : (user.is_admin ?? 0),
        has_agreed_tc: user.has_agreed_tc,
        mfa_enabled: 1,
        approval_status: 'approved'
      } 
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Auth: Initialize optional 2FA setup for an already-authenticated user
router.post('/auth/mfa/setup-init', authenticateUser, async (req, res) => {
  try {
    if (req.user.mfa_enabled === 1) {
      return res.status(400).json({ error: 'Two-Factor Authentication is already enabled on this account.' });
    }
    const mfaSecret = resolvePlainMfaSecret(req.user.mfa_secret);
    if (!req.user.mfa_secret || !isEncryptedField(req.user.mfa_secret)) {
      await dbRun('UPDATE users SET mfa_secret = ? WHERE id = ?', [encryptField(mfaSecret), req.user.id]);
    }
    res.json(buildMfaSetupPayload(req.user.id, req.user.email, mfaSecret, req.user.username, signMfaChallengeToken(req.user, 'mfa_setup')));
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Auth: Disable optional 2FA for an already-authenticated user
router.post('/auth/mfa/disable', authenticateUser, async (req, res) => {
  try {
    if (req.user.mfa_enforced === 1) {
      return res.status(403).json({ error: '2FA is enforced by an administrator for this account.' });
    }
    await dbRun('UPDATE users SET mfa_enabled = 0 WHERE id = ?', [req.user.id]);
    await logUserAction(req.user.id, req.user.email, 'MFA_DISABLED', {});
    res.json({ success: true, mfa_enabled: 0 });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Auth: Login MFA Challenge Verification
router.post('/auth/login-mfa', async (req, res) => {
  const { userId, code, mfa_token } = req.body || {};
  if (!userId || !code) {
    return res.status(400).json({ error: 'userId and verification code are required' });
  }
  if (!enforceAuthRateLimit(req, res, `mfa-login:${userId}`, 8)) return;

  try {
    const user = await dbGet('SELECT * FROM users WHERE id = ?', [userId]);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (!verifyMfaChallengeToken(mfa_token, user.id, 'mfa_challenge', user.token_version)) {
      return res.status(401).json({ error: 'Invalid or expired MFA challenge token. Please sign in again.' });
    }

    const isValid = verifyTotp(code, decryptField(user.mfa_secret));
    if (!isValid) {
      return res.status(400).json({ error: 'Invalid authentication code. Please check your Authenticator app.' });
    }

    const approvalStatus = getEffectiveApprovalStatus(user);
    if (approvalStatus === 'blocked') {
      return res.status(403).json({
        error: 'Your account has been blocked by an administrator.',
        approval_status: 'blocked'
      });
    }
    if (!checkIsAdmin(user)) {
      const blockedDomain = await isEmailDomainBlocked(user.email);
      if (blockedDomain) {
        return res.status(403).json({
          error: `Access for domain @${blockedDomain} has been blocked by an administrator.`,
          approval_status: 'blocked',
          domain_blocked: blockedDomain
        });
      }
    }

    await applyMonthlyTokenGrantIfNeeded(user);
    const token = signUserJwt(user);
    setSessionCookie(res, token);
    await logUserAction(user.id, user.email, 'LOGIN', { method: user.oauth_provider || 'local', mfa_verified: true });

    const isAdmin = checkIsAdmin(user);
    res.json({ 
      token, 
      user: { 
        id: user.id, 
        email: user.email, 
        username: user.username,
        tokens_remaining: isAdmin ? 999999 : (user.tokens_remaining ?? 5), 
        is_premium: isAdmin ? 1 : (user.is_premium ?? 0),
        is_admin: isAdmin ? 1 : (user.is_admin ?? 0),
        has_agreed_tc: user.has_agreed_tc,
        mfa_enabled: user.mfa_enabled ?? 1,
        approval_status: 'approved'
      } 
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Auth: Real Server-Side Google & Microsoft OAuth 2.0 + OIDC (PKCE S256 + CSRF State + Cookie Binding + Single-Use Exchange)
const pendingOauthFlows = new Map();
const pendingOauthExchanges = new Map();
const OAUTH_FLOW_TTL_MS = 10 * 60 * 1000;
const OAUTH_EXCHANGE_TTL_MS = 2 * 60 * 1000;

function parseCookies(req) {
  const out = {};
  const raw = String(req.headers.cookie || '');
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function pruneMapByExpiry(map, maxEntries) {
  const now = Date.now();
  for (const [k, v] of map.entries()) {
    if (!v || v.expiresAt <= now) map.delete(k);
  }
  if (map.size > maxEntries) {
    const excess = map.size - maxEntries;
    let i = 0;
    for (const k of map.keys()) {
      map.delete(k);
      if (++i >= excess) break;
    }
  }
}

function getOauthPublicOrigin(req) {
  if (process.env.NODE_ENV === 'production') {
    return 'https://enomai.com';
  }
  const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  const host = req.headers.host || `localhost:${process.env.PORT || 3001}`;
  return `${proto}://${host}`;
}

function getGoogleOauthConfig(req) {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const redirectUri = String(process.env.GOOGLE_REDIRECT_URI || '').trim() || `${getOauthPublicOrigin(req)}/api/auth/google/callback`;
  return { configured: Boolean(clientId && clientSecret), clientId, clientSecret, redirectUri };
}

function getMicrosoftOauthConfig(req) {
  const clientId = String(process.env.MICROSOFT_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.MICROSOFT_CLIENT_SECRET || '').trim();
  const tenantId = String(process.env.MICROSOFT_TENANT_ID || 'common').trim() || 'common';
  const redirectUri = String(process.env.MICROSOFT_REDIRECT_URI || '').trim() || `${getOauthPublicOrigin(req)}/api/auth/microsoft/callback`;
  return { configured: Boolean(clientId && clientSecret), clientId, clientSecret, tenantId, redirectUri };
}

function setOauthCookie(res, name, value, path, maxAgeSeconds) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  const cookie = `${name}=${encodeURIComponent(value)}; HttpOnly; SameSite=Lax; Path=${path}; Max-Age=${maxAgeSeconds}${secure}`;
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', [cookie]);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookie]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookie]);
  }
}

function startOauthFlow(provider, req, res) {
  const flowId = crypto.randomBytes(16).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const nonce = crypto.randomBytes(16).toString('hex');
  const browserBindId = crypto.randomBytes(16).toString('hex');

  pruneMapByExpiry(pendingOauthFlows, 1000);
  pendingOauthFlows.set(flowId, {
    provider,
    codeVerifier,
    nonce,
    browserBindId,
    expiresAt: Date.now() + OAUTH_FLOW_TTL_MS,
  });

  const state = jwt.sign(
    { flowId, provider, nonce, purpose: 'user_oauth_state' },
    JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '10m' }
  );

  setOauthCookie(res, 'enomai_oauth_bind', browserBindId, '/api/auth', 600);
  return { state, codeChallenge, nonce };
}

function consumeOauthFlow(expectedProvider, stateToken, req, res) {
  setOauthCookie(res, 'enomai_oauth_bind', '', '/api/auth', 0);
  if (!stateToken || typeof stateToken !== 'string') return null;
  let decoded;
  try {
    decoded = jwt.verify(stateToken, JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return null;
  }
  if (!decoded || decoded.purpose !== 'user_oauth_state' || decoded.provider !== expectedProvider || !decoded.flowId) {
    return null;
  }
  const flow = pendingOauthFlows.get(decoded.flowId);
  pendingOauthFlows.delete(decoded.flowId);
  if (!flow || flow.expiresAt <= Date.now() || flow.provider !== expectedProvider) {
    return null;
  }
  if (!timingSafeEqualHex(flow.nonce, decoded.nonce)) {
    return null;
  }
  const cookies = parseCookies(req);
  if (!timingSafeEqualHex(flow.browserBindId, cookies.enomai_oauth_bind || '')) {
    return null;
  }
  return flow;
}

async function completeVerifiedOauthLogin({ provider, oauthId, email, req, res }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@') || !oauthId) {
    return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Could not verify your email address from the identity provider.'));
  }

  const blockedDomain = await isEmailDomainBlocked(cleanEmail);
  if (blockedDomain && cleanEmail !== 'isaac.beeri@gmail.com') {
    return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent(`Access for domain @${blockedDomain} has been blocked by an administrator.`));
  }

  let user = await dbGet('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [cleanEmail]);
  let isNewUser = false;

  if (user) {
    if (getEffectiveApprovalStatus(user) === 'blocked') {
      return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Your account has been blocked by an administrator.'));
    }
    const isUnclaimedInvite = !user.password && Boolean(user.reset_code_hash);
    if (isUnclaimedInvite) {
      const mfaSecret = resolvePlainMfaSecret(user.mfa_secret);
      const username = user.username || await generateUniqueUsername(cleanEmail);
      const now = new Date();
      const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      await dbRun(
        `UPDATE users
         SET username = ?, oauth_provider = ?, oauth_id = ?, tokens_last_reset = COALESCE(tokens_last_reset, ?),
             mfa_secret = ?, has_agreed_tc = 1, approval_status = 'approved',
             reset_code_hash = NULL, reset_code_expires = NULL
         WHERE id = ?`,
        [username, provider, String(oauthId), currentMonthStr, encryptField(mfaSecret), user.id]
      );
      user = await dbGet('SELECT * FROM users WHERE id = ?', [user.id]);
      isNewUser = true;
    } else if (!user.oauth_id || user.oauth_provider === 'local') {
      await dbRun(
        'UPDATE users SET oauth_provider = COALESCE(NULLIF(oauth_provider, \'local\'), ?), oauth_id = COALESCE(oauth_id, ?), has_agreed_tc = 1 WHERE id = ?',
        [provider, String(oauthId), user.id]
      );
      user = await dbGet('SELECT * FROM users WHERE id = ?', [user.id]);
    } else if (user.has_agreed_tc !== 1) {
      await dbRun('UPDATE users SET has_agreed_tc = 1 WHERE id = ?', [user.id]);
      user.has_agreed_tc = 1;
    }
  } else {
    const cleanUsername = await generateUniqueUsername(cleanEmail);
    const mfaSecret = generateMfaSecret();
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const result = await dbRun(
      `INSERT INTO users (username, email, password, oauth_provider, oauth_id, tokens_remaining, is_premium, tokens_last_reset, mfa_secret, mfa_enabled, mfa_enforced, has_agreed_tc, approval_status, token_version)
       VALUES (?, ?, NULL, ?, ?, 5, 0, ?, ?, 0, 0, 1, 'approved', 0)`,
      [cleanUsername, cleanEmail, provider, String(oauthId), currentMonthStr, encryptField(mfaSecret)]
    );
    user = await dbGet('SELECT * FROM users WHERE id = ?', [result.lastID]);
    isNewUser = true;
  }

  await applyMonthlyTokenGrantIfNeeded(user);

  let authPayload;
  if (user.mfa_enabled === 1) {
    authPayload = {
      mfa_required: true,
      userId: user.id,
      email: user.email,
      mfa_token: signMfaChallengeToken(user, 'mfa_challenge'),
    };
  } else {
    const graceExpired = is24HourGraceExpired(user);
    if (user.mfa_enforced === 1 || graceExpired) {
      const mfaSecret = resolvePlainMfaSecret(user.mfa_secret);
      if (!isEncryptedField(user.mfa_secret) || user.mfa_enforced !== 1) {
        await dbRun('UPDATE users SET mfa_secret = ?, mfa_enabled = 0, mfa_enforced = 1 WHERE id = ?', [encryptField(mfaSecret), user.id]);
      }
      authPayload = {
        ...buildMfaSetupPayload(user.id, user.email, mfaSecret, user.username, signMfaChallengeToken(user, 'mfa_setup')),
        mfa_grace_expired: graceExpired,
      };
    } else {
      const token = signUserJwt(user);
      const isAdmin = checkIsAdmin(user);
      const plainSetupSecret = resolvePlainMfaSecret(user.mfa_secret);
      authPayload = {
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          tokens_remaining: isAdmin ? 999999 : (user.tokens_remaining ?? 5),
          is_premium: isAdmin ? 1 : (user.is_premium ?? 0),
          is_admin: isAdmin ? 1 : (user.is_admin ?? 0),
          has_agreed_tc: 1,
          mfa_enabled: user.mfa_enabled ?? 0,
          approval_status: 'approved',
        },
        ...(isNewUser ? {
          mfa_recommended: true,
          mfa_setup: buildMfaSetupPayload(user.id, user.email, plainSetupSecret, user.username, signMfaChallengeToken(user, 'mfa_setup')),
        } : {}),
      };
      await logUserAction(user.id, user.email, isNewUser ? 'REGISTER' : 'LOGIN', { method: provider, oauth_verified: true });
    }
  }

  const exchangeCode = crypto.randomBytes(24).toString('hex');
  const exchangeBind = crypto.randomBytes(16).toString('hex');
  pruneMapByExpiry(pendingOauthExchanges, 500);
  pendingOauthExchanges.set(exchangeCode, {
    payload: authPayload,
    exchangeBind,
    expiresAt: Date.now() + OAUTH_EXCHANGE_TTL_MS,
  });

  setOauthCookie(res, 'enomai_oauth_exch', exchangeBind, '/api/auth/oauth/exchange', 120);
  return res.redirect(`/?oauth_code=${encodeURIComponent(exchangeCode)}`);
}

// Discovery endpoint so frontend knows which verified OAuth providers are live
router.get('/auth/oauth/providers', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    google: getGoogleOauthConfig(req).configured,
    microsoft: getMicrosoftOauthConfig(req).configured,
  });
});

// Single-use exchange of opaque OAuth callback code for session/MFA payload (keeps JWT out of URLs)
router.post('/auth/oauth/exchange', (req, res) => {
  if (!enforceAuthRateLimit(req, res, 'oauth-exchange', 15, 15 * 60 * 1000)) return;
  const code = String(req.body?.code || '').trim();
  const cookies = parseCookies(req);
  setOauthCookie(res, 'enomai_oauth_exch', '', '/api/auth/oauth/exchange', 0);

  if (!code) {
    return res.status(400).json({ error: 'Missing OAuth exchange code.' });
  }
  const entry = pendingOauthExchanges.get(code);
  pendingOauthExchanges.delete(code);
  if (!entry || entry.expiresAt <= Date.now()) {
    return res.status(401).json({ error: 'OAuth sign-in session expired. Please try signing in again.' });
  }
  if (!timingSafeEqualHex(entry.exchangeBind, cookies.enomai_oauth_exch || '')) {
    return res.status(401).json({ error: 'Invalid OAuth browser binding. Please try signing in again.' });
  }
  if (entry.payload?.token) {
    setSessionCookie(res, entry.payload.token);
  }
  return res.json(entry.payload);
});

// Google OAuth 2.0 + OIDC Authorization Redirect
router.get('/auth/google', (req, res) => {
  if (!enforceAuthRateLimit(req, res, 'oauth-google', 20, 15 * 60 * 1000)) return;
  const cfg = getGoogleOauthConfig(req);
  if (!cfg.configured) {
    return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Google Sign-In is not configured on this server yet. Please sign in with Email & Password or use "Forgot Password?".'));
  }
  const { state, codeChallenge, nonce } = startOauthFlow('google', req, res);
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

// Google OAuth 2.0 Callback
router.get('/auth/google/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error || !code) {
    return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent(error ? `Google sign-in cancelled (${String(error)})` : 'Missing authorization code from Google.'));
  }
  const flow = consumeOauthFlow('google', String(state || ''), req, res);
  if (!flow) {
    return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Invalid or expired Google OAuth session. Please try again.'));
  }
  const cfg = getGoogleOauthConfig(req);
  if (!cfg.configured) {
    return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Google Sign-In is not configured on this server.'));
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: cfg.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: flow.codeVerifier,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!tokenRes.ok) {
      console.error('[GOOGLE OAUTH] Token exchange failed with status:', tokenRes.status);
      return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Google sign-in verification failed. Please try again.'));
    }
    const tokenData = await tokenRes.json();
    const accessToken = tokenData.access_token;
    if (!accessToken) {
      return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Google did not return a valid access token.'));
    }

    const userInfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!userInfoRes.ok) {
      return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Failed to retrieve verified profile from Google.'));
    }
    const profile = await userInfoRes.json();
    if (!profile?.sub || !profile?.email || profile?.email_verified !== true) {
      return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Your Google account must have a verified email address to sign in.'));
    }

    return await completeVerifiedOauthLogin({
      provider: 'google',
      oauthId: profile.sub,
      email: profile.email,
      req,
      res,
    });
  } catch (err) {
    console.error('[GOOGLE OAUTH CALLBACK ERROR]', err?.message || err);
    return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Google sign-in encountered an error. Please try again.'));
  }
});

// Microsoft Entra ID (Azure AD) OAuth 2.0 + OIDC Authorization Redirect
router.get('/auth/microsoft', (req, res) => {
  if (!enforceAuthRateLimit(req, res, 'oauth-microsoft', 20, 15 * 60 * 1000)) return;
  const cfg = getMicrosoftOauthConfig(req);
  if (!cfg.configured) {
    return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Microsoft Sign-In is not configured on this server yet. Please sign in with Email & Password or use "Forgot Password?".'));
  }
  const { state, codeChallenge, nonce } = startOauthFlow('microsoft', req, res);
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: 'code',
    response_mode: 'query',
    scope: 'openid email profile User.Read',
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return res.redirect(`https://login.microsoftonline.com/${encodeURIComponent(cfg.tenantId)}/oauth2/v2.0/authorize?${params.toString()}`);
});

// Microsoft OAuth 2.0 Callback
router.get('/auth/microsoft/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error || !code) {
    return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent(error ? `Microsoft sign-in cancelled (${String(error)})` : 'Missing authorization code from Microsoft.'));
  }
  const flow = consumeOauthFlow('microsoft', String(state || ''), req, res);
  if (!flow) {
    return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Invalid or expired Microsoft OAuth session. Please try again.'));
  }
  const cfg = getMicrosoftOauthConfig(req);
  if (!cfg.configured) {
    return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Microsoft Sign-In is not configured on this server.'));
  }

  try {
    const tokenRes = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(cfg.tenantId)}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: cfg.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: flow.codeVerifier,
        scope: 'openid email profile User.Read',
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!tokenRes.ok) {
      console.error('[MICROSOFT OAUTH] Token exchange failed with status:', tokenRes.status);
      return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Microsoft sign-in verification failed. Please try again.'));
    }
    const tokenData = await tokenRes.json();
    const accessToken = tokenData.access_token;
    if (!accessToken) {
      return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Microsoft did not return a valid access token.'));
    }

    if (tokenData.id_token) {
      const idPayload = jwt.decode(tokenData.id_token);
      if (idPayload?.nonce && !timingSafeEqualHex(flow.nonce, String(idPayload.nonce))) {
        return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Microsoft OAuth nonce verification failed.'));
      }
    }

    const meRes = await fetch('https://graph.microsoft.com/v1.0/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!meRes.ok) {
      return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Failed to retrieve verified profile from Microsoft Graph.'));
    }
    const me = await meRes.json();
    const rawEmail = String(me?.mail || me?.userPrincipalName || '').trim().toLowerCase();
    if (!me?.id || !rawEmail || !rawEmail.includes('@') || rawEmail.includes('#ext#')) {
      return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Could not read a valid email address from your Microsoft account.'));
    }

    return await completeVerifiedOauthLogin({
      provider: 'microsoft',
      oauthId: me.id,
      email: rawEmail,
      req,
      res,
    });
  } catch (err) {
    console.error('[MICROSOFT OAUTH CALLBACK ERROR]', err?.message || err);
    return res.redirect('/?mode=login&oauth_error=' + encodeURIComponent('Microsoft sign-in encountered an error. Please try again.'));
  }
});

// Legacy unverified POST /auth/oauth remains permanently disabled (use /api/auth/google or /api/auth/microsoft)
router.post('/auth/oauth', (_req, res) => {
  return res.status(410).json({
    error: 'Direct unverified OAuth is disabled. Use /api/auth/google or /api/auth/microsoft.'
  });
});

// Auth: Logout (clears HttpOnly session cookie)
router.post('/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  return res.json({ success: true });
});

// Auth: Get Profile Context
router.get('/auth/me', authenticateUser, (req, res) => {
  const isAdmin = checkIsAdmin(req.user);
  res.json({
    user: {
      id: req.user.id,
      email: req.user.email,
      username: req.user.username,
      tokens_remaining: isAdmin ? 999999 : (req.user.tokens_remaining ?? 5),
      is_premium: isAdmin ? 1 : (req.user.is_premium ?? 0),
      is_admin: isAdmin ? 1 : (req.user.is_admin ?? 0),
      has_agreed_tc: req.user.has_agreed_tc,
      hide_quick_start_guide: req.user.hide_quick_start_guide,
      mfa_enabled: req.user.mfa_enabled ?? 0,
      mfa_enrollment_required: Boolean(req.user.mfa_enrollment_required),
      approval_status: getEffectiveApprovalStatus(req.user)
    }
  });
});

// Auth: Agree to Terms and Conditions
router.post('/auth/agree-tc', authenticateUser, async (req, res) => {
  try {
    await dbRun('UPDATE users SET has_agreed_tc = 1 WHERE id = ?', [req.user.id]);
    await logUserAction(req.user.id, req.user.email, 'AGREE_TC', { email: req.user.email });
    res.json({ success: true, message: 'Terms and conditions accepted successfully' });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Audit: Scrape Metadata (Fast preview before audit)
router.post('/journey/preview', async (req, res) => {
  if (!enforceAuthRateLimit(req, res, 'journey-preview', 15, 10 * 60 * 1000)) return;
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  try {
    let meta;
    try {
      meta = await scrapeWebsiteMeta(url, { previewOnly: true, deadlineMs: 12000 });
    } catch (e) {
      console.error('[/journey/preview] scrapeWebsiteMeta unexpected error:', e?.stack || e?.message || e);
      if (e instanceof ReferenceError || e instanceof SyntaxError || e instanceof RangeError) {
        throw e;
      }
      meta = {
        is_unreachable: true,
        unreachable_reason: 'scrape_error',
        unreachable_message: `The website "${extractDomain(url)}" does not exist or could not be reached.`,
        company_name: extractDomain(url)
      };
    }
    if (meta.is_unreachable && !meta.company_name) {
      meta.company_name = extractDomain(url);
    }
    if (meta.is_unreachable) {
      const errMsg = meta.unreachable_message || `The website "${extractDomain(url)}" does not exist or could not be reached.`;
      return res.status(400).json({
        error: errMsg,
        is_unreachable: true,
        reason: meta.unreachable_reason || 'unreachable',
        message: errMsg
      });
    }
    res.json(meta);
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

const safeJsonParse = (raw, fallback = null) => {
  if (raw === null || raw === undefined || raw === '') return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const WAF_ALLOWLIST_GUIDANCE = [
  'Allowlist verified AI search crawlers (OAI-SearchBot, ChatGPT-User, Google-Extended, PerplexityBot, ClaudeBot) in Cloudflare/WAF rules.',
  'Publish a clean static /robots.txt and /llms.txt endpoint exempted from interactive JS challenges.',
  'Whitelist Enomai inspection requests or run audits against a staging host without bot mitigation blocking.'
];

const INSUFFICIENT_DATA_GUIDANCE = [
  'Render core brand overview, product facts, and navigation links in server-side HTML (SSR) before client JavaScript hydration.',
  'Ensure the public landing page does not force immediate authentication or redirect automated crawlers to a login wall.',
  'Publish public Schema.org JSON-LD entity metadata and a clean /llms.txt endpoint outside authenticated routes.'
];

const isAuditCrawlBlocked = (meta) => Boolean(
  meta?.crawl_blocked ||
  (meta?.is_bot_protected && !meta?.verified_dom_extracted && !meta?.verified_psi_extracted && meta?.crawl_status !== 'psi_fallback')
);

const inFlightJourneyRuns = new Map();
const journeyJobs = new Map();
const journeyJobsByFlightKey = new Map();
const JOURNEY_JOB_TTL_MS = 15 * 60 * 1000;
const inFlightQaRuns = new Map();
const qaJobs = new Map();
const qaJobsByFlightKey = new Map();
const QA_JOB_TTL_MS = 15 * 60 * 1000;

function cleanupExpiredQaJobs() {
  const cutoff = Date.now() - QA_JOB_TTL_MS;
  for (const [id, job] of qaJobs.entries()) {
    if (job.status !== 'running' && (job.updatedAt || job.createdAt) < cutoff) {
      qaJobs.delete(id);
      if (job.flightKey && qaJobsByFlightKey.get(job.flightKey) === id) {
        qaJobsByFlightKey.delete(job.flightKey);
      }
    }
  }
}

function cleanupExpiredJourneyJobs() {
  const cutoff = Date.now() - JOURNEY_JOB_TTL_MS;
  for (const [id, job] of journeyJobs.entries()) {
    if (job.status !== 'running' && (job.updatedAt || job.createdAt) < cutoff) {
      journeyJobs.delete(id);
      if (job.flightKey && journeyJobsByFlightKey.get(job.flightKey) === id) {
        journeyJobsByFlightKey.delete(job.flightKey);
      }
    }
  }
}

function normalizeTargetKey(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
    const u = new URL(withProto);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    const path = (u.pathname || '/').replace(/\/+$/, '') || '/';
    return path === '/' ? host : `${host}${path.toLowerCase()}`;
  } catch {
    return s.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '').toLowerCase();
  }
}

async function verifyUrlResolves(candidateUrl, fallbackUrl, cache = new Map()) {
  const cleanCandidate = String(candidateUrl || '').trim();
  if (!cleanCandidate || !/^https?:\/\//i.test(cleanCandidate)) return fallbackUrl || null;
  if (cache.has(cleanCandidate)) {
    return cache.get(cleanCandidate) ? cleanCandidate : (fallbackUrl || null);
  }
  const probe = async (method) => {
    let currentUrl = (await assertPublicUrl(cleanCandidate)).url.href;
    for (let redirects = 0; redirects <= 2; redirects++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3200);
      let resp;
      try {
        resp = await fetch(currentUrl, {
          method,
          redirect: 'manual',
          signal: controller.signal,
          headers: { 'User-Agent': 'Enomai-LinkVerifier/1.0' }
        });
      } finally {
        clearTimeout(timer);
      }
      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (!loc || redirects === 2) return resp.status;
        const nextHref = new URL(loc, currentUrl).href;
        currentUrl = (await assertPublicUrl(nextHref)).url.href;
        continue;
      }
      return resp.status;
    }
    return 400;
  };
  let ok = false;
  try {
    let status = await probe('HEAD');
    if (status === 405 || status === 501 || status === 400) {
      status = await probe('GET');
    }
    ok = status >= 200 && status < 400;
  } catch {
    ok = false;
  }
  cache.set(cleanCandidate, ok);
  return ok ? cleanCandidate : (fallbackUrl || null);
}

const NEWS_PROMO_SPAM_RE = /\b(coupon\s*code|promo\s*code|discount\s*code|free\s*download|cracked|mod\s*apk|hiring\s*now|job\s*opening|jobs\s*in|salary\s*range|sponsored\s*post)\b/i;

function escapeRegExpForNews(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tokenMatchesHeadline(headlineLower, token) {
  const tok = String(token || '').trim().toLowerCase();
  if (!tok || tok.length < 2) return false;
  if (/[^\x00-\x7F]/.test(tok)) {
    return headlineLower.includes(tok);
  }
  const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExpForNews(tok)}(?:$|[^a-z0-9])`, 'i');
  return re.test(headlineLower);
}

export function filterBrandNewsItems(rawItems, { brandTerm = '', domainRoot = '', rawDomain = '', cutoffMs = 0, minItems = 2 } = {}) {
  const brandLower = String(brandTerm || '').trim().toLowerCase();
  const rootLower = String(domainRoot || '').trim().toLowerCase();
  const domainLower = String(rawDomain || '').trim().toLowerCase();
  const matchTokens = [...new Set([brandLower, rootLower, domainLower].filter((t) => t && t.length >= 3))];

  const matched = [];
  const seenTitles = new Set();

  for (const item of (Array.isArray(rawItems) ? rawItems : [])) {
    const rawTitle = String(item?.title || '').trim();
    const source = String(item?.source || '').trim();
    const pubRaw = String(item?.pubRaw || item?.pubDate || '').trim();
    const link = String(item?.link || '').trim();
    if (!rawTitle || rawTitle.toLowerCase().includes('google news')) continue;

    // Strip trailing " - Source" or " | Source" attributed by Google News RSS before token matching
    let cleanHeadline = rawTitle;
    if (source) {
      const escapedSource = escapeRegExpForNews(source);
      cleanHeadline = cleanHeadline
        .replace(new RegExp(`\\s+[-–|]\\s+${escapedSource}\\s*$`, 'i'), '')
        .trim();
    } else {
      cleanHeadline = cleanHeadline.replace(/\s+[-–|]\s+[^-–|]{2,45}$/, '').trim() || rawTitle;
    }

    const pubDate = pubRaw ? new Date(pubRaw) : null;
    const pubMs = pubDate && !Number.isNaN(pubDate.getTime()) ? pubDate.getTime() : 0;
    if (cutoffMs && pubMs && pubMs < cutoffMs) continue;

    if (NEWS_PROMO_SPAM_RE.test(cleanHeadline)) continue;

    // Reject self-published or ambiguous lookalike sources matching target brand/domain
    const sourceNorm = source.toLowerCase().replace(/\s+/g, ' ');
    const headlineLower = cleanHeadline.toLowerCase();
    const isSourceSameAsBrand = Boolean(
      (brandLower && sourceNorm === brandLower) ||
      (rootLower && sourceNorm === rootLower) ||
      (domainLower && sourceNorm === domainLower)
    );
    if (isSourceSameAsBrand) continue;

    const headlineMatched = matchTokens.some((tok) => tokenMatchesHeadline(headlineLower, tok));
    if (!headlineMatched) continue;

    // For short or ambiguous 1-word brands (<4 chars), require domain match or unambiguous quote context
    if (brandLower.length < 4 && domainLower && !headlineLower.includes(domainLower) && !tokenMatchesHeadline(headlineLower, brandLower)) {
      continue;
    }

    const dedupKey = cleanHeadline.toLowerCase().slice(0, 70);
    if (seenTitles.has(dedupKey)) continue;
    seenTitles.add(dedupKey);

    matched.push({
      title: cleanHeadline,
      source: source || 'Google News',
      link: /^https?:\/\//i.test(link) ? link : '',
      published_at: pubMs ? pubDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : (item?.published_at || ''),
      _pubMs: pubMs,
    });
  }

  matched.sort((a, b) => (b._pubMs || 0) - (a._pubMs || 0));
  if (matched.length < minItems) {
    return { items: [], matchedCount: matched.length, fallback: true };
  }
  return {
    items: matched.slice(0, 8).map(({ _pubMs, ...rest }) => rest),
    matchedCount: matched.length,
    fallback: false
  };
}

// Helper to extract domain from website URL
function extractDomain(url) {
  try {
    const cleanUrl = url.startsWith('http') ? url : `http://${url}`;
    const hostname = new URL(cleanUrl).hostname;
    return hostname.replace('www.', '');
  } catch (e) {
    return url;
  }
}

// Public Audit endpoint for Landing Showcase
const publicJourneyJobs = new Map();
const PUBLIC_JOURNEY_JOB_TTL_MS = 10 * 60 * 1000;

function cleanupExpiredPublicJourneyJobs() {
  const cutoff = Date.now() - PUBLIC_JOURNEY_JOB_TTL_MS;
  for (const [id, job] of publicJourneyJobs.entries()) {
    if (job.status !== 'running' && (job.updatedAt || job.createdAt) < cutoff) {
      publicJourneyJobs.delete(id);
    }
  }
}

async function executePublicJourneyAudit({ url, onProgress }) {
  const reportProgress = typeof onProgress === 'function' ? onProgress : () => {};
  try {
    let meta;
    try {
      reportProgress('Crawling site HTML & PageSpeed fallback...', 'Scraper');
      meta = await scrapeWebsiteMeta(url, { deadlineMs: 20000, psiTimeoutMs: 75000 });
    } catch (e) {
      console.error('[executePublicJourneyAudit] scrapeWebsiteMeta unexpected error:', e?.stack || e?.message || e);
      if (e instanceof ReferenceError || e instanceof SyntaxError || e instanceof RangeError) {
        throw e;
      }
      meta = {
        is_unreachable: true,
        unreachable_reason: 'scrape_error',
        unreachable_message: `The website "${extractDomain(url)}" does not exist or could not be reached.`,
        company_name: extractDomain(url)
      };
    }
    if (meta.is_unreachable && !meta.company_name) {
      meta.company_name = extractDomain(url);
    }
    if (meta.is_unreachable) {
      const errMsg = meta.unreachable_message || `The website "${extractDomain(url)}" does not exist or could not be reached.`;
      return { statusCode: 400, payload: {
        error: errMsg,
        is_unreachable: true,
        reason: meta.unreachable_reason || 'unreachable',
        message: errMsg
      } };
    }

    if (isAuditCrawlBlocked(meta)) {
      const domain = extractDomain(url);
      return { statusCode: 200, payload: {
        url,
        domain,
        company_name: meta.company_name || domain.charAt(0).toUpperCase() + domain.slice(1),
        logo_url: meta.logo_url || `https://www.google.com/s2/favicons?sz=128&domain=${domain}`,
        crawl_blocked: true,
        crawl_status: 'blocked',
        crawl_block_reason: meta.crawl_block_reason || meta.crawling_issues?.[0] || 'Target firewall / WAF blocked automated inspection.',
        geo_overall_score: null,
        google_score: null,
        tokens_charged: 0,
        external_presence: meta.external_presence || null,
        meta,
        waf_guidance: [
          'Allowlist verified AI search crawlers (OAI-SearchBot, ChatGPT-User, Google-Extended, PerplexityBot, ClaudeBot) in WAF/CDN rules.',
          'Expose a clean static /robots.txt and /llms.txt endpoint exempted from interactive JavaScript challenges.',
          'Whitelist Enomai inspection requests or run audits on a staging URL without bot challenge interstitials.'
        ]
      } };
    }

    if (meta.crawl_insufficient || meta.crawl_status === 'insufficient_data') {
      const domain = extractDomain(url);
      return { statusCode: 200, payload: {
        url,
        domain,
        company_name: meta.company_name || domain.charAt(0).toUpperCase() + domain.slice(1),
        logo_url: meta.logo_url || `https://www.google.com/s2/favicons?sz=128&domain=${domain}`,
        crawl_blocked: false,
        crawl_insufficient: true,
        crawl_status: 'insufficient_data',
        crawl_insufficient_reason: meta.crawl_insufficient_reason || 'Target returned minimal crawlable text or an authentication/login wall.',
        crawl_metrics: meta.crawl_metrics || null,
        geo_overall_score: null,
        google_overall_score: null,
        google_score: null,
        tokens_charged: 0,
        external_presence: meta.external_presence || null,
        meta,
        insufficient_guidance: INSUFFICIENT_DATA_GUIDANCE
      } };
    }

    const domain = extractDomain(url);
    const companyName = meta.company_name || domain.charAt(0).toUpperCase() + domain.slice(1);
    const logoUrl = meta.logo_url || `https://www.google.com/s2/favicons?sz=128&domain=${domain}`;

    reportProgress('Calculating multi-engine GEO consensus...', 'Consensus Scorer');
    let auditData;
    try {
      auditData = await runSimulatedEngineAudit('Multi-Engine Consensus', url, companyName, meta.crawling_issues || [], meta.live_signals || {});
    } catch (e) {
      auditData = {
        trait_scores: {
          technical_accessibility: 7.8,
          content_snippability: 7.2,
          semantic_relevance: 8.0,
          topical_authority: 7.5,
          brand_mentions: 6.9
        }
      };
    }

    const normalizeToTen = (scores) => {
      const normalized = {};
      const keys = ['technical_accessibility', 'content_snippability', 'semantic_relevance', 'topical_authority', 'brand_mentions'];
      for (const k of keys) {
        let val = parseFloat(scores && scores[k]) || 7.2;
        if (val > 10) val = val / 10;
        normalized[k] = Math.round(val * 10) / 10;
      }
      return normalized;
    };

    const traits = normalizeToTen(auditData.trait_scores);
    const overallScore = Math.round(
      Object.values(traits).reduce((a, b) => a + (b * 10), 0) / 5
    );

    const publicGoogleAudit = normalizeGoogleAuditResult(null, url, companyName, meta.live_signals || {}, meta.crawling_issues || []);

    return { statusCode: 200, payload: {
      company_name: companyName,
      logo_url: logoUrl,
      website_url: url,
      crawl_status: meta.crawl_status === 'psi_fallback' ? 'psi_fallback' : 'completed',
      crawl_fallback_used: Boolean(meta.crawl_fallback_used),
      crawl_fallback_source: meta.crawl_fallback_source || null,
      psi_telemetry: meta.live_signals?.psi_telemetry || null,
      geo_overall_score: overallScore,
      geo_traits: traits,
      google_overall_score: publicGoogleAudit.overall_google_score,
      google_parameters: publicGoogleAudit.parameters,
      primary_color: meta.primary_color || null,
      meta: {
        title: meta.title,
        description: meta.description,
        verified_psi_extracted: Boolean(meta.verified_psi_extracted),
        direct_crawl_block_reason: meta.direct_crawl_block_reason || null,
      }
    } };

  } catch (err) {
    console.error('[PUBLIC AUDIT ERROR]', err?.stack || err?.message || err);
    return { statusCode: 500, payload: { error: 'An internal server error occurred. Please try again.' } };
  }
}

router.post('/public/journey-audit', async (req, res) => {
  if (!enforceAuthRateLimit(req, res, 'public-journey', 6, 15 * 60 * 1000)) return;
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });
  const outcome = await executePublicJourneyAudit({ url });
  return res.status(outcome.statusCode).json(outcome.payload);
});

router.post('/public/journey-audit/start', async (req, res) => {
  if (!enforceAuthRateLimit(req, res, 'public-journey', 6, 15 * 60 * 1000)) return;
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  cleanupExpiredPublicJourneyJobs();
  if (publicJourneyJobs.size >= 100) {
    return res.status(503).json({ error: 'Public audit queue is currently busy. Please retry shortly.' });
  }
  const jobId = crypto.randomUUID();
  const job = {
    jobId,
    status: 'running',
    stage: 'Crawling site HTML & PageSpeed fallback...',
    engine: 'Scraper',
    statusCode: 202,
    payload: null,
    error: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  publicJourneyJobs.set(jobId, job);

  executePublicJourneyAudit({
    url,
    onProgress: (stage, engine) => {
      job.stage = stage;
      job.engine = engine;
      job.updatedAt = Date.now();
    },
  })
    .then((outcome) => {
      job.statusCode = outcome.statusCode;
      job.payload = outcome.payload;
      job.updatedAt = Date.now();
      if (outcome.statusCode >= 200 && outcome.statusCode < 300) {
        job.status = 'completed';
        job.stage = 'Audit complete';
      } else {
        job.status = 'failed';
        job.error = outcome.payload?.error || outcome.payload?.message || 'Audit failed. Please check the website URL.';
      }
    })
    .catch((err) => {
      job.status = 'failed';
      job.statusCode = 500;
      job.error = err?.message || 'Audit failed.';
      job.updatedAt = Date.now();
    });

  return res.status(202).json({
    job_id: jobId,
    status: 'running',
    stage: job.stage,
    engine: job.engine,
  });
});

router.get('/public/journey-audit/status/:jobId', (req, res) => {
  cleanupExpiredPublicJourneyJobs();
  const job = publicJourneyJobs.get(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: 'Audit job not found or expired. Please try again.' });
  }
  if (job.status === 'completed') {
    return res.json({
      job_id: job.jobId,
      status: 'completed',
      status_code: job.statusCode,
      result: job.payload,
    });
  }
  if (job.status === 'failed') {
    return res.json({
      job_id: job.jobId,
      status: 'failed',
      status_code: job.statusCode || 500,
      error: job.error || job.payload?.error || 'Audit failed.',
      result: job.payload,
    });
  }
  return res.json({
    job_id: job.jobId,
    status: job.status,
    stage: job.stage,
    engine: job.engine,
    ticker_items: job.tickerItems || [],
  });
});

function isLegacyBlockedOrUnusableShowcase(row, traits, meta, companyName) {
  const isPsiRow = row?.crawl_status === 'psi_fallback' || meta?.verified_psi_extracted === true;
  if (row?.crawl_status === 'blocked' || row?.crawl_status === 'insufficient_data') return true;
  if (meta?.crawl_blocked || meta?.crawl_insufficient || meta?.is_unreachable) return true;
  if (!isPsiRow && (meta?.is_bot_protected || (meta && meta.verified_dom_extracted === false))) return true;

  const cleanName = String(companyName || '').trim();
  if (/^(redirecting\.{0,3}|just a moment\.{0,3}|access denied|attention required!?|403\b.*|404\b.*|cloudflare.*)$/i.test(cleanName)) {
    return true;
  }

  // Legacy pre-F1 synthetic fallback trait vectors when crawl_status/meta_json were absent
  const t = traits || {};
  const isLegacyWaf51 = Number(row?.geo_overall_score) === 51
    && Number(t.technical_accessibility) === 45
    && Number(t.content_snippability) === 40
    && Number(t.semantic_relevance) === 49
    && Number(t.topical_authority) === 58
    && Number(t.brand_mentions) === 63;
  const isLegacyUnreachable44 = Number(row?.geo_overall_score) === 44
    && Number(t.technical_accessibility) === 59
    && Number(t.content_snippability) === 40
    && Number(t.semantic_relevance) === 41
    && Number(t.topical_authority) === 40
    && Number(t.brand_mentions) === 40;

  return isLegacyWaf51 || isLegacyUnreachable44;
}

// Audit: Get Public Recent Audits (for landing page carousel)
router.get('/public/recent-audits', async (req, res) => {
  try {
    const rows = await dbAll(
      `SELECT h.website_url, h.geo_traits, h.geo_overall_score, h.company_name, h.logo_url, h.meta_json, h.crawl_status
       FROM analysis_history h
       INNER JOIN (
         SELECT MAX(id) as max_id 
         FROM analysis_history 
         WHERE website_url IS NOT NULL AND geo_traits IS NOT NULL AND geo_overall_score IS NOT NULL AND COALESCE(crawl_status, 'completed') NOT IN ('blocked', 'insufficient_data')
         GROUP BY website_url
       ) latest ON h.id = latest.max_id
       ORDER BY h.id DESC
       LIMIT 40`
    );

    const seenDomains = new Set();
    const parsedRows = [];

    for (const r of rows) {
      const traits = safeJsonParse(r.geo_traits, {});
      const meta = safeJsonParse(r.meta_json, null);
      const domain = extractDomain(r.website_url);
      if (!domain || seenDomains.has(domain)) continue;

      let logoUrl = r.logo_url;
      const isAbsolute = logoUrl && (logoUrl.startsWith('http://') || logoUrl.startsWith('https://'));
      if (!isAbsolute && r.website_url) {
        logoUrl = `https://www.google.com/s2/favicons?sz=128&domain=${domain}`;
      }

      let companyName = r.company_name;
      if (!companyName) {
        const parts = domain.split('.');
        companyName = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
      }

      if (isLegacyBlockedOrUnusableShowcase(r, traits, meta, companyName)) continue;
      seenDomains.add(domain);

      parsedRows.push({
        company_name: companyName,
        logo_url: logoUrl,
        website_url: r.website_url,
        geo_overall_score: r.geo_overall_score,
        geo_traits: traits
      });

      if (parsedRows.length >= 10) break;
    }

    res.json(parsedRows);
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

async function executeJourneyAuditJob({ user, url, forceRefresh = false, idempotencyKey = '', onProgress = null }) {
  const normalizedTarget = normalizeTargetKey(url);
  const flightKey = `${user.id}:journey:${normalizedTarget}`;

  if (idempotencyKey) {
    const existingIdemp = await getIdempotencyRecord(idempotencyKey, user.id);
    if (existingIdemp) {
      if (existingIdemp.status === 'completed' && existingIdemp.response_json) {
        const cachedPayload = safeJsonParse(existingIdemp.response_json, null);
        if (cachedPayload) {
          const freshUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [user.id]);
          return {
            statusCode: 200,
            payload: {
              ...cachedPayload,
              tokens_remaining: freshUser ? freshUser.tokens_remaining : cachedPayload.tokens_remaining,
              idempotent_replay: true,
              tokens_charged: 0
            }
          };
        }
      }
      if (existingIdemp.status === 'in_flight') {
        const sharedPromise = inFlightJourneyRuns.get(flightKey);
        if (sharedPromise) {
          const shared = await sharedPromise;
          const freshUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [user.id]);
          return {
            statusCode: shared.statusCode,
            payload: {
              ...shared.payload,
              tokens_remaining: freshUser ? freshUser.tokens_remaining : shared.payload.tokens_remaining,
              coalesced_request: true,
              tokens_charged: 0
            }
          };
        }
        return {
          statusCode: 409,
          payload: { error: 'An identical audit is already in progress. Please wait for it to finish.' }
        };
      }
    }
  }

  const existingFlight = inFlightJourneyRuns.get(flightKey);
  if (existingFlight) {
    const shared = await existingFlight;
    const freshUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [user.id]);
    return {
      statusCode: shared.statusCode,
      payload: {
        ...shared.payload,
        tokens_remaining: freshUser ? freshUser.tokens_remaining : shared.payload.tokens_remaining,
        coalesced_request: true,
        tokens_charged: 0
      }
    };
  }

  if (!idempotencyKey && !forceRefresh) {
    const recent = await findRecentCompletedIdempotency(user.id, 'JOURNEY_RUN', normalizedTarget, 15);
    if (recent?.response_json) {
      const cachedPayload = safeJsonParse(recent.response_json, null);
      if (cachedPayload) {
        const freshUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [user.id]);
        return {
          statusCode: 200,
          payload: {
            ...cachedPayload,
            tokens_remaining: freshUser ? freshUser.tokens_remaining : cachedPayload.tokens_remaining,
            idempotent_replay: true,
            tokens_charged: 0
          }
        };
      }
    }
  }

  if (user.tokens_remaining <= 0 && !user.is_premium) {
    return {
      statusCode: 403,
      payload: { error: 'Out of credits. Please upgrade to Premium or verify API keys.' }
    };
  }

  const effectiveIdempKey = idempotencyKey || `srv-journey-${user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const claim = await claimIdempotencyKey({
    idempotencyKey: effectiveIdempKey,
    userId: user.id,
    endpoint: 'JOURNEY_RUN',
    normalizedTarget
  });
  if (!claim.claimed && claim.existing?.status === 'completed' && claim.existing?.response_json) {
    const cachedPayload = safeJsonParse(claim.existing.response_json, null);
    if (cachedPayload) {
      const freshUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [user.id]);
      return {
        statusCode: 200,
        payload: {
          ...cachedPayload,
          tokens_remaining: freshUser ? freshUser.tokens_remaining : cachedPayload.tokens_remaining,
          idempotent_replay: true,
          tokens_charged: 0
        }
      };
    }
  }

  const executionPromise = (async () => {
    let tokenDeducted = false;
    try {
      onProgress?.('Crawling site HTML, sitemaps & subpages...', 'Scraper');
      // 1. Scrape & Crawl Site HTML (0 tokens charged until DOM or PSI inspection succeeds)
      let meta;
      try {
        meta = await scrapeWebsiteMeta(url, { deadlineMs: 28000, psiTimeoutMs: 75000, onProgress });
      } catch (e) {
        console.error('[executeJourneyAudit] scrapeWebsiteMeta unexpected error:', e?.stack || e?.message || e);
        if (e instanceof ReferenceError || e instanceof SyntaxError || e instanceof RangeError) {
          throw e;
        }
        meta = {
          is_unreachable: true,
          unreachable_reason: 'scrape_error',
          unreachable_message: `The website "${extractDomain(url)}" does not exist or could not be reached.`,
          company_name: extractDomain(url)
        };
      }
      if (meta.is_unreachable && !meta.company_name) {
        meta.company_name = extractDomain(url);
      }
      if (meta.is_unreachable) {
        const errMsg = meta.unreachable_message || `The website "${extractDomain(url)}" does not exist or could not be reached.`;
        return {
          statusCode: 400,
          historyId: null,
          tokensCharged: 0,
          payload: {
            error: errMsg,
            is_unreachable: true,
            reason: meta.unreachable_reason || 'unreachable',
            message: errMsg
          }
        };
      }

      // F1 Gate (WAF / Bot Protection): 0 tokens charged, zero synthetic scores
      if (isAuditCrawlBlocked(meta)) {
        const domain = extractDomain(url);
        const blockReason = meta.crawl_block_reason || meta.crawling_issues?.[0] || 'Target firewall / WAF blocked automated inspection.';
        const blockedMeta = { ...meta, crawl_blocked: true, crawl_status: 'blocked', tokens_charged: 0 };
        let histId = null;
        try {
          const histRes = await dbRun(
            `INSERT INTO analysis_history
             (user_id, user_name, website_url, geo_traits, geo_overall_score, google_parameters, google_overall_score, analysis_date, company_name, logo_url, cross_validation, meta_json, telemetry_json, crawl_status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              user.id,
              user.email.split('@')[0],
              url,
              JSON.stringify({}),
              null,
              JSON.stringify([]),
              null,
              new Date().toISOString(),
              meta.company_name || domain,
              meta.logo_url || null,
              JSON.stringify({}),
              JSON.stringify(blockedMeta),
              JSON.stringify({}),
              'blocked'
            ]
          );
          histId = histRes?.lastID || null;
        } catch (histErr) {
          console.warn('Could not log blocked audit history:', histErr.message);
        }
        return {
          statusCode: 200,
          historyId: histId,
          tokensCharged: 0,
          payload: {
            tokens_remaining: user.tokens_remaining,
            tokens_charged: 0,
            crawl_blocked: true,
            crawl_insufficient: false,
            crawl_status: 'blocked',
            crawl_block_reason: blockReason,
            meta: blockedMeta,
            company_name: meta.company_name || domain,
            geo_traits: {},
            geo_overall_score: null,
            google_parameters: [],
            google_overall_score: null,
            google_score: null,
            aio_readiness_score: null,
            information_gain_score: null,
            cross_validation: {},
            engine_telemetry: {},
            external_presence: meta.external_presence || null,
            waf_guidance: WAF_ALLOWLIST_GUIDANCE,
            summary_insight: `Inspection blocked by WAF/bot protection on ${domain}. 0 tokens were charged because live DOM extraction could not be verified.`,
            overall_recommendations: WAF_ALLOWLIST_GUIDANCE.join(' '),
            top_action_items: WAF_ALLOWLIST_GUIDANCE,
            competitive_insights: ''
          }
        };
      }

      // F1 Gate (Login Wall / Low-Yield Thin Static Shell): 0 tokens charged, zero synthetic scores
      if (meta.crawl_insufficient || meta.crawl_status === 'insufficient_data') {
        const domain = extractDomain(url);
        const insufficientReason = meta.crawl_insufficient_reason || meta.crawling_issues?.[0] || 'Target returned minimal crawlable text or an authentication/login wall.';
        const insufficientMeta = { ...meta, crawl_insufficient: true, crawl_status: 'insufficient_data', tokens_charged: 0 };
        let histId = null;
        try {
          const histRes = await dbRun(
            `INSERT INTO analysis_history
             (user_id, user_name, website_url, geo_traits, geo_overall_score, google_parameters, google_overall_score, analysis_date, company_name, logo_url, cross_validation, meta_json, telemetry_json, crawl_status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              user.id,
              user.email.split('@')[0],
              url,
              JSON.stringify({}),
              null,
              JSON.stringify([]),
              null,
              new Date().toISOString(),
              meta.company_name || domain,
              meta.logo_url || null,
              JSON.stringify({}),
              JSON.stringify(insufficientMeta),
              JSON.stringify({}),
              'insufficient_data'
            ]
          );
          histId = histRes?.lastID || null;
        } catch (histErr) {
          console.warn('Could not log insufficient_data audit history:', histErr.message);
        }
        return {
          statusCode: 200,
          historyId: histId,
          tokensCharged: 0,
          payload: {
            tokens_remaining: user.tokens_remaining,
            tokens_charged: 0,
            crawl_blocked: false,
            crawl_insufficient: true,
            crawl_status: 'insufficient_data',
            crawl_insufficient_reason: insufficientReason,
            crawl_metrics: meta.crawl_metrics || null,
            meta: insufficientMeta,
            company_name: meta.company_name || domain,
            geo_traits: {},
            geo_overall_score: null,
            google_parameters: [],
            google_overall_score: null,
            google_score: null,
            aio_readiness_score: null,
            information_gain_score: null,
            cross_validation: {},
            engine_telemetry: {},
            external_presence: meta.external_presence || null,
            insufficient_guidance: INSUFFICIENT_DATA_GUIDANCE,
            summary_insight: `Insufficient crawlable data on ${domain} (${insufficientReason}). 0 tokens were charged because an authoritative DOM payload could not be extracted.`,
            overall_recommendations: INSUFFICIENT_DATA_GUIDANCE.join(' '),
            top_action_items: INSUFFICIENT_DATA_GUIDANCE,
            competitive_insights: ''
          }
        };
      }

      // Atomically deduct 1 token (with idempotent ledger debit) only after confirming live accessible DOM
      let remainingTokens = user.tokens_remaining;
      let tokensCharged = 0;
      if (!user.is_premium) {
        const debited = await deductTokenWithLedger(user.id, {
          endpoint: 'JOURNEY_RUN',
          idempotencyKey: effectiveIdempKey,
          target: normalizedTarget,
          reason: 'AUDIT_DEBIT'
        });
        if (debited.outOfTokens) {
          return {
            statusCode: 403,
            historyId: null,
            tokensCharged: 0,
            payload: { error: 'Out of credits. Please upgrade to Premium or verify API keys.' }
          };
        }
        tokenDeducted = debited.deducted;
        tokensCharged = debited.deducted ? 1 : 0;
        remainingTokens = debited.balanceAfter;
      }

      const engineTelemetry = {
        gemini: { status: 'unavailable', model: null, latency_ms: 0 },
        openai: { status: 'unavailable', model: null, latency_ms: 0 },
        claude: { status: 'unavailable', model: null, latency_ms: 0 },
        copilot: { status: 'heuristic_benchmark', model: 'dom-signal-benchmark', latency_ms: 0 }
      };

      const geminiKey = cleanEnvKey('GEMINI_API_KEY');
      const openaiKey = cleanEnvKey('OPENAI_API_KEY');
      const anthropicKey = cleanEnvKey('ANTHROPIC_API_KEY');

      onProgress?.('Evaluating technical accessibility & semantic signals...', 'Google Gemini');

      // 2. Execute multi-engine audits concurrently with truthful telemetry tracking
      let googleAuditSource = 'dom_heuristic';
      const [geminiAudit, rawGoogleAudit, openaiAudit, claudeAudit, copilotAudit, evidenceResult] = await Promise.all([
        (async () => {
          const t0 = Date.now();
          if (!geminiKey) {
            const reason = sanitizePublicEngineError('GEMINI_API_KEY missing');
            engineTelemetry.gemini = { status: 'unavailable', model: null, error: reason, reason, latency_ms: 0 };
            return null;
          }
          try {
            const out = await runGeminiGeoAudit(url, meta.company_name, meta.crawling_issues, meta.live_signals);
            engineTelemetry.gemini = { status: 'live_api', model: out?.__modelUsed || 'gemini', latency_ms: Date.now() - t0 };
            onProgress?.('Cross-validating OpenAI GPT & Anthropic Claude...', 'OpenAI GPT');
            return out;
          } catch (e) {
            console.warn('Gemini GEO audit failed:', e.message);
            const reason = sanitizePublicEngineError(e);
            engineTelemetry.gemini = { status: 'unavailable', model: null, error: reason, reason, latency_ms: Date.now() - t0 };
            return null;
          }
        })(),
        (async () => {
          const [gGoogleRes, oGoogleRes, cGoogleRes] = await Promise.all([
            geminiKey
              ? runGeminiGoogleAudit(url, meta.company_name, meta.live_signals, meta.crawling_issues).catch((e) => {
                  console.warn('Gemini Google 10-parameter audit failed:', e.message);
                  return null;
                })
              : Promise.resolve(null),
            openaiKey
              ? runOpenAIGoogleAudit(url, meta.company_name, meta.live_signals, meta.crawling_issues).catch((e) => {
                  console.warn('OpenAI Google 10-parameter audit failed:', e.message);
                  return null;
                })
              : Promise.resolve(null),
            anthropicKey
              ? runClaudeGoogleAudit(url, meta.company_name, meta.live_signals, meta.crawling_issues).catch((e) => {
                  console.warn('Claude Google 10-parameter audit failed:', e.message);
                  return null;
                })
              : Promise.resolve(null),
          ]);
          const primaryGoogle = gGoogleRes || oGoogleRes || cGoogleRes || null;
          googleAuditSource = gGoogleRes ? 'gemini' : (oGoogleRes ? 'openai' : (cGoogleRes ? 'claude' : 'dom_heuristic'));
          return {
            primary: primaryGoogle || normalizeGoogleAuditResult(null, url, meta.company_name, meta.live_signals, meta.crawling_issues),
            byEngine: { gemini: gGoogleRes, openai: oGoogleRes, claude: cGoogleRes },
          };
        })(),
        (async () => {
          const t0 = Date.now();
          if (!openaiKey) {
            const reason = sanitizePublicEngineError('OPENAI_API_KEY missing');
            engineTelemetry.openai = { status: 'unavailable', model: null, error: reason, reason, latency_ms: 0 };
            return null;
          }
          try {
            const out = await runOpenAIGeoAudit(url, meta.company_name, meta.crawling_issues, meta.live_signals);
            engineTelemetry.openai = { status: 'live_api', model: out?.__modelUsed || 'gpt-4o', latency_ms: Date.now() - t0 };
            return out;
          } catch (e) {
            console.warn('OpenAI cross-audit failed:', e.message);
            const reason = sanitizePublicEngineError(e);
            engineTelemetry.openai = { status: 'unavailable', model: null, error: reason, reason, latency_ms: Date.now() - t0 };
            return null;
          }
        })(),
        (async () => {
          const t0 = Date.now();
          if (!anthropicKey) {
            const reason = sanitizePublicEngineError('ANTHROPIC_API_KEY missing');
            engineTelemetry.claude = { status: 'unavailable', model: null, error: reason, reason, latency_ms: 0 };
            return null;
          }
          try {
            const out = await runClaudeGeoAudit(url, meta.company_name, meta.crawling_issues, meta.live_signals);
            engineTelemetry.claude = { status: 'live_api', model: out?.__modelUsed || 'claude', latency_ms: Date.now() - t0 };
            return out;
          } catch (e) {
            console.warn('Claude cross-audit failed:', e.message);
            const reason = sanitizePublicEngineError(e);
            engineTelemetry.claude = { status: 'unavailable', model: null, error: reason, reason, latency_ms: Date.now() - t0 };
            return null;
          }
        })(),
        (async () => {
          const t0 = Date.now();
          const out = await runSimulatedEngineAudit('DOM Signal Benchmark', url, meta.company_name, meta.crawling_issues, meta.live_signals);
          engineTelemetry.copilot = { status: 'heuristic_benchmark', label: 'DOM Signal Benchmark', model: out?.__modelUsed || 'dom-signal-benchmark', latency_ms: Date.now() - t0 };
          return out;
        })(),
        Promise.race([
          runGeoJourneyEvidenceProbes({
            url,
            ownedDomains: [url, meta?.canonical_url, meta?.run_provenance?.final_url].filter(Boolean),
            companyName: meta.company_name,
            title: meta.title,
            description: meta.description,
            discoveredTopics: meta?.live_signals?.site_crawl_summary?.discovered_topics || [],
            wikidataDescription: meta?.live_signals?.entity_grounding?.wikidata_description || '',
            knowsAbout: meta?.live_signals?.entity_grounding?.knows_about || [],
            geminiKey,
            openaiKey,
            anthropicKey,
          }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('Evidence probe global timeout')), 30000)),
        ]).catch((err) => {
          console.warn('Evidence probe execution skipped:', err.message);
          return { evidence_probes: [], evidence_summary: { total_probes: 0, engines_tested: [] } };
        })
      ]);

      onProgress?.('Aggregating multi-engine trait matrices...', 'Consensus Scorer');

      // 3. Cross-validate Google 10-Parameter Strength across genuinely active engines
      const primaryGooglePayload = rawGoogleAudit?.primary ?? rawGoogleAudit;
      const googleByEngine = rawGoogleAudit?.byEngine || {};
      const googleAudit = normalizeGoogleAuditResult(
        primaryGooglePayload,
        url,
        meta.company_name,
        meta.live_signals,
        meta.crawling_issues,
        {
          gemini: googleByEngine.gemini || geminiAudit || (googleAuditSource === 'gemini' ? primaryGooglePayload : null),
          openai: googleByEngine.openai || openaiAudit || (googleAuditSource === 'openai' ? primaryGooglePayload : null),
          claude: googleByEngine.claude || claudeAudit || (googleAuditSource === 'claude' ? primaryGooglePayload : null),
          copilot: copilotAudit
        }
      );

      const normalizeToTenStrict = (scores) => {
        if (!scores || typeof scores !== 'object') return null;
        const normalized = {};
        const keys = ['technical_accessibility', 'content_snippability', 'semantic_relevance', 'topical_authority', 'brand_mentions'];
        let hasAny = false;
        for (const k of keys) {
          let val = parseFloat(scores[k]);
          if (isNaN(val) || val <= 0) {
            normalized[k] = null;
            continue;
          }
          hasAny = true;
          if (val > 10) val = val / 10;
          normalized[k] = Math.round(Math.max(1.0, Math.min(10.0, val)) * 10) / 10;
        }
        return hasAny ? normalized : null;
      };

      const gScores = normalizeToTenStrict(geminiAudit?.trait_scores);
      const oScores = normalizeToTenStrict(openaiAudit?.trait_scores);
      const cScores = normalizeToTenStrict(claudeAudit?.trait_scores);
      const copScores = normalizeToTenStrict(copilotAudit?.trait_scores);

      const liveEngineScoreSets = [
        engineTelemetry.gemini.status === 'live_api' ? gScores : null,
        engineTelemetry.openai.status === 'live_api' ? oScores : null,
        engineTelemetry.claude.status === 'live_api' ? cScores : null
      ].filter(Boolean);

      const activeScoreSets = liveEngineScoreSets.length > 0
        ? [...liveEngineScoreSets, ...(copScores ? [copScores] : [])]
        : [copScores].filter(Boolean);

      const finalTraits = {};
      const keys = ['technical_accessibility', 'content_snippability', 'semantic_relevance', 'topical_authority', 'brand_mentions'];
      for (const k of keys) {
        const vals = activeScoreSets.map(s => s[k]).filter(v => typeof v === 'number' && !isNaN(v));
        finalTraits[k] = vals.length > 0
          ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10)
          : 0;
      }

      const calculatedOverall = Math.round(
        Object.values(finalTraits).reduce((a, b) => a + b, 0) / 5
      );

      const googleParamCrossValidation = {
        gemini: gScores ? {} : null,
        openai: oScores ? {} : null,
        claude: cScores ? {} : null,
        copilot: {}
      };
      googleAudit.parameters.forEach(p => {
        if (p.engine_scores) {
          if (googleParamCrossValidation.gemini && p.engine_scores.gemini !== null) googleParamCrossValidation.gemini[p.id] = p.engine_scores.gemini;
          if (googleParamCrossValidation.openai && p.engine_scores.openai !== null) googleParamCrossValidation.openai[p.id] = p.engine_scores.openai;
          if (googleParamCrossValidation.claude && p.engine_scores.claude !== null) googleParamCrossValidation.claude[p.id] = p.engine_scores.claude;
          if (p.engine_scores.copilot !== null) googleParamCrossValidation.copilot[p.id] = p.engine_scores.copilot;
        }
      });

      const crossValidationData = {
        gemini: gScores,
        openai: oScores,
        claude: cScores,
        copilot: copScores,
        google_parameters: googleParamCrossValidation
      };

      const aioScore = Number(googleAudit.aio_readiness_score) || Math.round(googleAudit.overall_google_score * 0.94);
      const infoGainScore = Number(googleAudit.information_gain_score) || Math.round(googleAudit.overall_google_score * 0.91);

      const finalCrawlStatus = meta.crawl_status === 'psi_fallback' ? 'psi_fallback' : 'completed';

      // 6. Save verified telemetry & scores to database
      const histInsert = await dbRun(
        `INSERT INTO analysis_history
         (user_id, user_name, website_url, geo_traits, geo_overall_score, google_parameters, google_overall_score, analysis_date, company_name, logo_url, cross_validation, meta_json, telemetry_json, crawl_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          user.id,
          user.email.split('@')[0],
          url,
          JSON.stringify(finalTraits),
          calculatedOverall,
          JSON.stringify(googleAudit.parameters),
          googleAudit.overall_google_score,
          new Date().toISOString(),
          meta.company_name || null,
          meta.logo_url || null,
          JSON.stringify(crossValidationData),
          JSON.stringify({
            ...(meta || {}),
            aio_readiness_score: aioScore,
            information_gain_score: infoGainScore,
            evidence_probes: evidenceResult?.evidence_probes || [],
            evidence_summary: evidenceResult?.evidence_summary || null,
          }),
          JSON.stringify(engineTelemetry),
          finalCrawlStatus
        ]
      );

      await logUserAction(user.id, user.email, 'GEO_AUDIT', {
        website_url: url,
        geo_overall_score: calculatedOverall,
        google_overall_score: googleAudit.overall_google_score
      });

      const bestSummaryInsight = geminiAudit?.summary_insight || openaiAudit?.summary_insight || claudeAudit?.summary_insight || googleAudit.summary_insight;
      const liveEngineLabels = [
        engineTelemetry.gemini.status === 'live_api' ? `Google Gemini (${engineTelemetry.gemini.model})` : null,
        engineTelemetry.openai.status === 'live_api' ? `OpenAI (${engineTelemetry.openai.model})` : null,
        engineTelemetry.claude.status === 'live_api' ? `Anthropic Claude (${engineTelemetry.claude.model})` : null
      ].filter(Boolean);
      const bestOverallRecs = geminiAudit?.overall_recommendations || openaiAudit?.overall_recommendations || claudeAudit?.overall_recommendations || (
        liveEngineLabels.length > 0
          ? `Evaluated via ${liveEngineLabels.join(', ')} with DOM Signal Benchmark for ${meta.company_name || url}: GEO Score ${calculatedOverall}/100 and Google Strength Rating ${googleAudit.overall_google_score}/100.`
          : `Signal-grounded DOM evaluation for ${meta.company_name || url} yielded a GEO Score of ${calculatedOverall}/100 and a Google Strength Rating of ${googleAudit.overall_google_score}/100 across measured Google & AI Overview (AIO) parameters (live external AI model APIs were unavailable for this run).`
      );
      const bestCompetitiveInsights = geminiAudit?.competitive_insights || openaiAudit?.competitive_insights || claudeAudit?.competitive_insights || '';
      const engineActionItems = [
        ...(geminiAudit?.top_action_items || []),
        ...(openaiAudit?.top_action_items || []),
        ...(claudeAudit?.top_action_items || [])
      ];

      return {
        statusCode: 200,
        historyId: histInsert?.lastID || null,
        tokensCharged,
        payload: {
          tokens_remaining: remainingTokens,
          tokens_charged: tokensCharged,
          crawl_blocked: false,
          crawl_insufficient: false,
          crawl_status: finalCrawlStatus,
          crawl_fallback_used: Boolean(meta.crawl_fallback_used),
          crawl_fallback_source: meta.crawl_fallback_source || null,
          meta,
          company_name: meta.company_name,
          geo_traits: finalTraits,
          geo_overall_score: calculatedOverall,
          google_parameters: googleAudit.parameters,
          google_overall_score: googleAudit.overall_google_score,
          aio_readiness_score: aioScore,
          information_gain_score: infoGainScore,
          summary_insight: bestSummaryInsight,
          overall_recommendations: bestOverallRecs,
          top_action_items: (() => {
            const liveSchemas = (meta.live_signals?.schemas || []).map(s => s.toLowerCase());
            const hasFaq = liveSchemas.some(s => s.includes('faq'));
            const hasOrg = !!meta.live_signals?.entity_grounding?.has_organization_schema || liveSchemas.some(s => s.includes('organization'));
            const filteredEngineItems = engineActionItems.filter(item => {
              const lower = String(item || '').toLowerCase();
              if (!lower || lower.length < 15) return false;
              if (hasFaq && (lower.includes('missing faq') || lower.includes('implement faqpage') || lower.includes('add faqpage') || lower.includes('deploy faqpage'))) return false;
              if (hasOrg && (lower.includes('missing organization') || lower.includes('add basic organization'))) return false;
              return true;
            });
            return Array.from(new Set([
              ...((googleAudit.parameters || [])
                .filter(p => p.measured !== false && p.score !== null && p.score !== undefined && Number(p.score) < 8)
                .map(p => p.name + ': ' + (p.recommendation || p.explanation))),
              ...filteredEngineItems
            ])).slice(0, 10);
          })(),
          competitive_insights: bestCompetitiveInsights,
          cross_validation: crossValidationData,
          engine_telemetry: engineTelemetry,
          evidence_probes: evidenceResult?.evidence_probes || [],
          evidence_summary: evidenceResult?.evidence_summary || null,
        }
      };
    } catch (err) {
      if (tokenDeducted) {
        await refundTokenWithLedger(user.id, {
          endpoint: 'JOURNEY_RUN',
          idempotencyKey: effectiveIdempKey,
          target: normalizedTarget,
          reason: 'AUDIT_REFUND'
        }).catch(() => {});
      }
      console.error('[JOURNEY AUDIT ERROR]', err?.stack || err?.message || err);
      return { statusCode: 500, historyId: null, tokensCharged: 0, payload: { error: 'An internal server error occurred. Please try again.' } };
    }
  })();

  inFlightJourneyRuns.set(flightKey, executionPromise);
  try {
    const outcome = await executionPromise;
    if (outcome.statusCode === 200) {
      await completeIdempotencyKey(effectiveIdempKey, {
        responseJson: outcome.payload,
        historyId: outcome.historyId,
        tokensCharged: outcome.tokensCharged
      }).catch(() => {});
    } else {
      await failIdempotencyKey(effectiveIdempKey).catch(() => {});
    }
    return { statusCode: outcome.statusCode, payload: outcome.payload };
  } finally {
    inFlightJourneyRuns.delete(flightKey);
  }
}

// Audit: Start Asynchronous Multi-Engine Audit (avoids mobile WebKit / proxy long-request drops)
router.post('/journey/start', authenticateUser, async (req, res) => {
  const { url, force_refresh } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  cleanupExpiredJourneyJobs();
  const idempotencyKey = String(req.headers['x-idempotency-key'] || req.body?.idempotency_key || '').trim().slice(0, 128);
  const normalizedTarget = normalizeTargetKey(url);
  const flightKey = `${req.user.id}:journey:${normalizedTarget}`;

  try {
    const existingJobId = journeyJobsByFlightKey.get(flightKey);
    const existingJob = existingJobId ? journeyJobs.get(existingJobId) : null;
    if (existingJob && existingJob.status === 'running') {
      return res.status(202).json({
        job_id: existingJob.jobId,
        status: existingJob.status,
        stage: existingJob.stage,
        engine: existingJob.engine,
      });
    }

    if (idempotencyKey) {
      const existingIdemp = await getIdempotencyRecord(idempotencyKey, req.user.id);
      if (existingIdemp?.status === 'completed' && existingIdemp.response_json) {
        const cachedPayload = safeJsonParse(existingIdemp.response_json, null);
        if (cachedPayload) {
          const freshUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [req.user.id]);
          const jobId = crypto.randomUUID();
          const resultPayload = {
            ...cachedPayload,
            tokens_remaining: freshUser ? freshUser.tokens_remaining : cachedPayload.tokens_remaining,
            idempotent_replay: true,
            tokens_charged: 0
          };
          journeyJobs.set(jobId, {
            jobId,
            userId: req.user.id,
            flightKey,
            status: 'completed',
            stage: 'Completed',
            engine: 'Consensus Scorer',
            statusCode: 200,
            payload: resultPayload,
            error: null,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          });
          return res.status(200).json({
            job_id: jobId,
            status: 'completed',
            status_code: 200,
            result: resultPayload,
          });
        }
      }
    }

    if (req.user.tokens_remaining <= 0 && !req.user.is_premium) {
      return res.status(403).json({ error: 'Out of credits. Please upgrade to Premium or verify API keys.' });
    }
    if (journeyJobs.size >= 200) {
      return res.status(503).json({ error: 'Audit queue is currently busy. Please retry shortly.' });
    }

    const jobId = crypto.randomUUID();
    const job = {
      jobId,
      userId: req.user.id,
      flightKey,
      status: 'running',
      stage: 'Crawling site HTML, sitemaps & subpages...',
      engine: 'Scraper',
      statusCode: 202,
      payload: null,
      error: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    journeyJobs.set(jobId, job);
    journeyJobsByFlightKey.set(flightKey, jobId);

    executeJourneyAuditJob({
      user: req.user,
      url,
      forceRefresh: Boolean(force_refresh),
      idempotencyKey,
      onProgress: (stage, engine) => {
        job.stage = stage;
        job.engine = engine;
        job.updatedAt = Date.now();
      },
    })
      .then((outcome) => {
        job.statusCode = outcome.statusCode;
        job.payload = outcome.payload;
        job.updatedAt = Date.now();
        if (outcome.statusCode >= 200 && outcome.statusCode < 300) {
          job.status = 'completed';
          job.stage = 'Audit complete';
        } else {
          job.status = 'failed';
          job.error = outcome.payload?.error || outcome.payload?.message || 'Audit analysis failed';
        }
      })
      .catch((err) => {
        job.status = 'failed';
        job.statusCode = 500;
        job.error = err?.message || 'Audit execution failed';
        job.updatedAt = Date.now();
      })
      .finally(() => {
        if (journeyJobsByFlightKey.get(flightKey) === jobId) {
          journeyJobsByFlightKey.delete(flightKey);
        }
      });

    return res.status(202).json({
      job_id: jobId,
      status: 'running',
      stage: job.stage,
      engine: job.engine,
    });
  } catch (outerErr) {
    return sendInternalError(res, 'API', outerErr);
  }
});

// Audit: Poll Asynchronous Multi-Engine Audit Status
router.get('/journey/status/:jobId', authenticateUser, async (req, res) => {
  cleanupExpiredJourneyJobs();
  const job = journeyJobs.get(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: 'Audit job not found or expired. Please start a new audit.' });
  }
  if (job.userId !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (job.status === 'completed') {
    const freshUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [req.user.id]).catch(() => null);
    const resultPayload = freshUser && job.payload
      ? { ...job.payload, tokens_remaining: freshUser.tokens_remaining }
      : job.payload;
    return res.json({
      job_id: job.jobId,
      status: 'completed',
      stage: job.stage,
      engine: job.engine,
      status_code: job.statusCode,
      result: resultPayload,
    });
  }
  if (job.status === 'failed') {
    return res.json({
      job_id: job.jobId,
      status: 'failed',
      stage: job.stage,
      engine: job.engine,
      status_code: job.statusCode || 500,
      error: job.error || job.payload?.error || 'Audit analysis failed',
      payload: job.payload || null,
    });
  }
  return res.json({
    job_id: job.jobId,
    status: 'running',
    stage: job.stage,
    engine: job.engine,
  });
});

// Audit: Run Full Multi-Engine Audit (Synchronous backwards-compatible endpoint)
router.post('/journey/run', authenticateUser, async (req, res) => {
  const { url, force_refresh } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  const idempotencyKey = String(req.headers['x-idempotency-key'] || req.body?.idempotency_key || '').trim().slice(0, 128);
  try {
    const outcome = await executeJourneyAuditJob({
      user: req.user,
      url,
      forceRefresh: Boolean(force_refresh),
      idempotencyKey,
    });
    return res.status(outcome.statusCode).json(outcome.payload);
  } catch (outerErr) {
    return sendInternalError(res, 'API', outerErr);
  }
});

function buildDeterministicRankingSolution({
  paramId,
  actionItem,
  url,
  companyName,
  canonicalUrl,
  logoUrl,
  entityGrounding,
}) {
  const cleanCanonical = (canonicalUrl || (url.startsWith('http') ? url : `https://${url}`)).replace(/\/+$/, '');
  const cleanHost = extractDomain(url);
  const rawBrand = companyName || cleanHost;
  const profile = resolveBrandProfileContext(cleanHost, rawBrand, { entity_grounding: entityGrounding });
  const brand = profile.displayBrand || rawBrand;
  const safeSchemaType = profile.schemaType || resolveSafeSchemaOrgType(entityGrounding?.organization_type, cleanHost, brand);
  const resolvedParamId = inferRankingParamId(paramId, actionItem);

  switch (resolvedParamId) {
    case 'internal_architecture': {
      const navItems = profile.navLinks.map(n => ({ href: n.href, label: n.text }));
      return {
        title: `Verified Hub-and-Spoke <nav> & BreadcrumbList Schema for ${brand}`,
        description: `Validated against ${cleanHost} live DOM signals. Provides (1) a crawlable semantic <nav> block using entity-rich descriptive anchor text so non-JS AI crawlers (GPTBot, ClaudeBot, PerplexityBot) can discover every core route, and (2) a BreadcrumbList JSON-LD schema block defining your parent-child page hierarchy.`,
        solution_type: 'code',
        code_content: `<!-- PART 1: Semantic Hub-and-Spoke <nav> with Descriptive Anchor Text -->
<!-- Place in your site header, footer, or inside <div id="root"> fallback HTML -->
<nav aria-label="${brand} Primary AI Crawler Navigation">
  <ul>
${navItems.map(item => `    <li><a href="${item.href}">${item.label}</a></li>`).join('\n')}
  </ul>
</nav>

<!-- PART 2: BreadcrumbList JSON-LD Schema (Paste inside <head>) -->
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
${navItems.slice(0, 4).map((item, idx) => `    {
      "@type": "ListItem",
      "position": ${idx + 1},
      "name": "${item.label}",
      "item": "${item.href}"
    }`).join(',\n')}
  ]
}
</script>`,
        placement_instructions: `Step 1: Paste Part 1 (the <nav> block) into your main HTML body/footer so AI crawlers can follow every link without executing JavaScript.\nStep 2: Replace any vague links ("Click here", "Learn more") on your pages with 3–6 word descriptive anchor text.\nStep 3: Paste Part 2 (the BreadcrumbList <script>) inside the <head> tag of ${cleanCanonical} and validate at https://validator.schema.org/.`,
        reference_links: [
          { label: 'Google Search Central: BreadcrumbList Structured Data', url: 'https://developers.google.com/search/docs/appearance/structured-data/breadcrumb' },
          { label: 'Google Search Central: Crawlable Links & Anchor Text', url: 'https://developers.google.com/search/docs/crawling-indexing/links-crawlable' }
        ]
      };
    }
    case 'aio_extractability':
      return {
        title: `Verified 45-Word AIO Direct Answer & Comparison Table for ${brand}`,
        description: `Engineered specifically for Google Gemini AI Overview (AIO) and ChatGPT passage extraction on ${cleanCanonical}. Provides a self-contained 45-word entity definition followed by a structured 3-column HTML comparison table with verified facts for ${brand}.`,
        solution_type: 'code',
        code_content: `<section class="aio-direct-answer" aria-label="${brand} Overview">
  <h2>What is ${brand}?</h2>
  <p>${profile.aioDefinition}</p>
  <table>
    <thead>
      <tr><th>Core Service Pillar</th><th>${brand} Official Standard</th><th>Verified Reference</th></tr>
    </thead>
    <tbody>
${profile.aioTableRows.map(r => `      <tr><td>${r.col1}</td><td>${r.col2}</td><td>${r.col3}</td></tr>`).join('\n')}
    </tbody>
  </table>
</section>`,
        placement_instructions: `Step 1: Open the main landing page HTML template for ${cleanCanonical}.\nStep 2: Paste this <section> block directly below your primary <h1> heading.\nStep 3: Keep the opening paragraph between 40 and 50 words so AI Overviews can extract it in full (reference: https://developers.google.com/search/docs/appearance/ai-features).`,
        reference_links: [
          { label: 'Google Search Central: AI Features & Your Website', url: 'https://developers.google.com/search/docs/appearance/ai-features' },
          { label: 'Schema.org Table Specification', url: 'https://schema.org/Table' }
        ]
      };
    case 'information_gain':
      return {
        title: `First-Party Benchmark & Information Gain Draft Template for ${brand}`,
        description: `Draft HTML template for adding confirmed first-party quantitative proof points and dated source attribution for ${brand} (${cleanCanonical}). Populate every bracketed placeholder with your own verified metrics before deploying.`,
        solution_type: 'code',
        code_content: `<!-- DRAFT TEMPLATE: Populate every [ADD ...] placeholder with confirmed first-party metrics, source URL, and publish date before publishing -->
<aside class="geo-benchmark-card" aria-label="${brand} Key Facts and Benchmarks">
  <h3>${brand} — Key Facts &amp; Operational Benchmarks (Draft Template)</h3>
  <table>
    <thead>
      <tr><th>Operational Metric</th><th>${brand} Figure</th><th>Source URL &amp; Date</th></tr>
    </thead>
    <tbody>
      <tr><td><strong>[ADD YOUR VERIFIED METRIC 1]</strong></td><td>[ADD YOUR FIGURE]</td><td>[ADD OFFICIAL SOURCE URL &amp; DATE]</td></tr>
      <tr><td><strong>[ADD YOUR VERIFIED METRIC 2]</strong></td><td>[ADD YOUR FIGURE]</td><td>[ADD OFFICIAL SOURCE URL &amp; DATE]</td></tr>
      <tr><td><strong>[ADD YOUR VERIFIED METRIC 3]</strong></td><td>[ADD YOUR FIGURE]</td><td>[ADD OFFICIAL SOURCE URL &amp; DATE]</td></tr>
    </tbody>
  </table>
  <p><small>Source: [ADD OFFICIAL SOURCE TITLE, URL &amp; PUBLISH DATE]</small></p>
</aside>`,
        is_template_draft: true,
        grounding_status: 'template_draft',
        placement_instructions: `Step 1: Replace every [ADD ...] placeholder row with confirmed internal KPIs and real source URLs from ${brand}.\nStep 2: Paste this <aside> block into your primary page body only after replacing all placeholders.`,
        reference_links: [
          { label: 'Google Search Central: Creating Helpful, Reliable Content', url: 'https://developers.google.com/search/docs/fundamentals/creating-helpful-content' }
        ]
      };
    case 'search_intent_depth': {
      const faqSchemaObj = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: profile.qaPairs.map(item => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a }
        }))
      };
      return {
        title: `Verified Conversational H2/H3 Q&A Cluster & FAQPage Schema for ${brand}`,
        description: `Structures high-intent customer questions about ${brand} as semantic <h2>/<h3> headings paired with direct 2–3 sentence citable answers and matching Schema.org FAQPage JSON-LD on ${cleanCanonical}.`,
        solution_type: 'code',
        code_content: `<!-- PART 1: Visible Customer Q&A HTML Section for ${cleanCanonical} -->
<section class="conversational-qa-cluster" aria-label="Common Questions About ${brand}">
  <h2>Frequently Asked Questions About ${brand}</h2>
${profile.qaPairs.map(item => `  <article>
    <h3>${item.q}</h3>
    <p>${item.a}</p>
  </article>`).join('\n')}
</section>

<!-- PART 2: Matching FAQPage JSON-LD Schema (Paste inside <head>) -->
<script type="application/ld+json">
${JSON.stringify(faqSchemaObj, null, 2)}
</script>`,
        placement_instructions: `Step 1: Paste Part 1 (the <section> block) into the body of your main landing page on ${cleanCanonical}.\nStep 2: Paste Part 2 (the FAQPage JSON-LD script) into your <head> section.\nStep 3: Validate your FAQPage markup at https://validator.schema.org/.`,
        reference_links: [
          { label: 'Google Search Central: FAQPage Structured Data', url: 'https://developers.google.com/search/docs/appearance/structured-data/faqpage' },
          { label: 'Schema.org FAQPage Specification', url: 'https://schema.org/FAQPage' }
        ]
      };
    }
    case 'core_web_vitals':
      return {
        title: `Main-Thread INP & CSS Content-Visibility Draft Template for ${brand}`,
        description: `Draft optimization template for ${cleanCanonical} showing how to defer non-critical scripts, apply CSS layout containment to below-the-fold sections, and reserve explicit image dimensions. Replace bracketed script/image URLs with your actual asset paths.`,
        solution_type: 'code',
        is_template_draft: true,
        grounding_status: 'template_draft',
        code_content: `<!-- DRAFT TEMPLATE: Replace [YOUR-EXISTING-SCRIPT-URL]${logoUrl ? '' : ' and [YOUR-VERIFIED-IMAGE-URL]'} with verified asset URLs on ${cleanCanonical} -->
<!-- 1. Defer non-critical third-party scripts in <head> to protect main-thread INP (< 200ms) -->
<script src="[YOUR-EXISTING-SCRIPT-URL]" defer></script>

<!-- 2. Apply CSS layout & rendering containment to below-the-fold sections -->
<style>
  .below-fold-section {
    content-visibility: auto;
    contain-intrinsic-size: auto 500px;
  }
</style>

<!-- 3. Reserve explicit width/height dimensions on all images for zero CLS -->
<img
  src="${logoUrl || '[YOUR-VERIFIED-IMAGE-URL]'}"
  alt="${brand} Official Logo"
  width="160"
  height="48"
  loading="lazy"
  decoding="async"
/>`,
        placement_instructions: `Step 1: Add the 'defer' attribute to non-critical third-party <script> tags in your <head> on ${cleanCanonical}.\nStep 2: Add the .below-fold-section CSS rule to your global stylesheet and apply the class to lower page sections.\nStep 3: Verify INP and CLS metrics using Google PageSpeed Insights (https://pagespeed.web.dev/).`,
        reference_links: [
          { label: 'Google Web.dev: Optimize Interaction to Next Paint (INP)', url: 'https://web.dev/articles/optimize-inp' },
          { label: 'Google Web.dev: CSS content-visibility for Rendering Performance', url: 'https://web.dev/articles/content-visibility' }
        ]
      };
    case 'technical_crawlability':
      return {
        title: `Verified Semantic HTML5 Landmarks & AI Crawler /robots.txt Directives for ${brand}`,
        description: `Ensures verified AI search crawlers (OAI-SearchBot, GPTBot, ClaudeBot, PerplexityBot, Google-Extended) can index ${cleanCanonical} without firewall blockages and immediately isolate primary content inside semantic HTML5 landmarks.`,
        solution_type: 'code',
        code_content: `# PART 1: Add to ${cleanCanonical}/robots.txt (and whitelist verified AI bot IPs in CDN/WAF):
User-agent: GPTBot
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

Sitemap: ${cleanCanonical}/sitemap.xml

<!-- PART 2: Semantic HTML5 Landmark Structure in your main layout template -->
<header aria-label="${brand} Site Header">
  <nav aria-label="${brand} Primary Navigation"><!-- Primary navigation links --></nav>
</header>
<main id="main-content">
  <article><!-- Primary ${brand} page content --></article>
</main>
<footer aria-label="${brand} Site Footer"><!-- Official links & legal disclosures --></footer>`,
        placement_instructions: `Step 1: Add the User-agent Allow rules in Part 1 to ${cleanCanonical}/robots.txt and whitelist verified bot IP ranges in your CDN/WAF.\nStep 2: Wrap your page header, main content, and footer in semantic <header>, <nav>, <main>, and <footer> HTML5 landmarks as shown in Part 2.\nStep 3: Confirm <link rel="canonical" href="${cleanCanonical}/" /> is present in <head>.`,
        reference_links: [
          { label: 'OpenAI Crawler Documentation (OAI-SearchBot & GPTBot)', url: 'https://platform.openai.com/docs/bots' },
          { label: 'Google Search Central: robots.txt & Google-Extended', url: 'https://developers.google.com/search/docs/crawling-indexing/robots/intro' }
        ]
      };
    case 'keyword_entity_vectors': {
      const hasVerifiedTopics = Array.isArray(profile.knowsAbout) && profile.knowsAbout.length > 0;
      const knowsSchemaObj = {
        '@context': 'https://schema.org',
        '@type': safeSchemaType,
        '@id': `${cleanCanonical}/#organization`,
        name: brand,
        url: `${cleanCanonical}/`,
        ...(hasVerifiedTopics ? { knowsAbout: profile.knowsAbout } : {})
      };
      return {
        title: hasVerifiedTopics
          ? `Verified H1–H3 Semantic Hierarchy & Schema.org knowsAbout Entity Vectors for ${brand}`
          : `H1–H3 Semantic Hierarchy & Entity Vectors Draft Template for ${brand}`,
        description: `Aligns your visible H1–H3 heading hierarchy with Schema.org ${safeSchemaType} entity metadata on ${cleanCanonical}.${hasVerifiedTopics ? '' : ' Add your verified knowsAbout topics before publishing.'}`,
        solution_type: 'code',
        ...(hasVerifiedTopics ? {} : { is_template_draft: true, grounding_status: 'template_draft' }),
        code_content: `<!-- PART 1: Single Primary <h1> & Topic-Aligned <h2>/<h3> Hierarchy -->
<h1>${brand} — ${profile.knowsAbout[0] || '[ADD VERIFIED PRIMARY TOPIC]'}</h1>
<h2>${profile.knowsAbout[1] || '[ADD VERIFIED SECONDARY TOPIC]'}</h2>
<h3>${profile.knowsAbout[2] || '[ADD VERIFIED SUPPORTING TOPIC]'}</h3>

<!-- PART 2: Schema.org ${safeSchemaType} JSON-LD (add verified "knowsAbout" topics as needed) -->
<script type="application/ld+json">
${JSON.stringify(knowsSchemaObj, null, 2)}
</script>`,
        placement_instructions: `Step 1: Ensure your landing page on ${cleanCanonical} has exactly one <h1> tag pairing "${brand}" with its primary industry category.\nStep 2: Structure subsections using descriptive <h2> and <h3> headings covering your core services.\nStep 3: Merge the "knowsAbout" array into your ${safeSchemaType} JSON-LD block in <head>.`,
        reference_links: [
          { label: 'Schema.org knowsAbout Property Specification', url: 'https://schema.org/knowsAbout' },
          { label: 'MDN Web Docs: Heading Elements Hierarchy', url: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/Heading_Elements' }
        ]
      };
    }
    case 'mobile_usability':
      return {
        title: logoUrl
          ? `Verified Mobile Viewport, Zero-CLS Aspect-Ratio & Multimodal Alt Markup for ${brand}`
          : `Mobile Viewport & Zero-CLS Image Draft Template for ${brand}`,
        description: `Enforces responsive viewport sizing, explicit width/height image aspect ratios to prevent Cumulative Layout Shift (CLS), and entity-rich alt attributes on ${cleanCanonical}.`,
        solution_type: 'code',
        ...(logoUrl ? {} : { is_template_draft: true, grounding_status: 'template_draft' }),
        code_content: `<!-- 1. Responsive Viewport Meta Tag in <head> on ${cleanCanonical} -->
<meta name="viewport" content="width=device-width, initial-scale=1" />

<!-- 2. Multimodal Accessible Image Markup with Explicit Dimensions (Zero CLS) -->
<img
  src="${logoUrl || '[YOUR-VERIFIED-IMAGE-URL]'}"
  alt="${brand} — Official Brand Logo and Primary Service Portal"
  width="180"
  height="60"
  loading="eager"
  decoding="async"
/>

<!-- 3. CSS Aspect-Ratio Media Guard -->
<style>
  .responsive-media-frame {
    max-width: 100%;
    height: auto;
    aspect-ratio: attr(width) / attr(height);
  }
</style>`,
        placement_instructions: `Step 1: Confirm the responsive <meta name="viewport"> tag is present in <head> on ${cleanCanonical}.\nStep 2: Add descriptive entity-rich alt="" text plus explicit width and height attributes to every <img> element.\nStep 3: Apply responsive CSS sizing rules so media never triggers mobile layout shifts.`,
        reference_links: [
          { label: 'Google Search Central: Google Images Best Practices & Alt Text', url: 'https://developers.google.com/search/docs/appearance/google-images' },
          { label: 'Google Web.dev: Optimize Cumulative Layout Shift (CLS)', url: 'https://web.dev/articles/optimize-cls' }
        ]
      };
    case 'eeat_knowledge_graph': {
      const schemaObj = {
        '@context': 'https://schema.org',
        '@type': safeSchemaType,
        '@id': `${cleanCanonical}/#organization`,
        name: brand,
        legalName: profile.legalName,
        url: `${cleanCanonical}/`,
        ...(logoUrl ? { logo: logoUrl } : {}),
        ...(profile.iataCode ? { iataCode: profile.iataCode, icaoCode: profile.icaoCode } : {}),
        ...(Array.isArray(profile.sameAs) && profile.sameAs.length > 0 ? { sameAs: profile.sameAs } : {}),
        ...(Array.isArray(profile.knowsAbout) && profile.knowsAbout.length > 0 ? { knowsAbout: profile.knowsAbout } : {})
      };
      return {
        title: `Verified ${safeSchemaType} E-E-A-T & Knowledge Graph JSON-LD for ${brand}`,
        description: `Non-destructive Schema.org ${safeSchemaType} JSON-LD markup anchoring ${brand} (${cleanCanonical}) with Wikidata QID disambiguation, official sameAs profiles, and industry knowsAbout vectors across Google Knowledge Graph, ChatGPT Search, Claude, and Perplexity.`,
        solution_type: 'code',
        code_content: `<script type="application/ld+json">\n${JSON.stringify(schemaObj, null, 2)}\n</script>`,
        placement_instructions: `Step 1: Copy the <script type="application/ld+json"> block above.\nStep 2: Paste it inside the <head> section of ${cleanCanonical} (or merge the "sameAs" and "knowsAbout" arrays into your existing ${safeSchemaType} schema).\nStep 3: Verify at https://validator.schema.org/.`,
        reference_links: [
          { label: `Schema.org ${safeSchemaType} Specification`, url: `https://schema.org/${safeSchemaType}` },
          { label: 'Google Search Central: Organization Structured Data', url: 'https://developers.google.com/search/docs/appearance/structured-data/organization' },
          ...(profile.wikidataUrl ? [{ label: `${brand} Official Wikidata Entity`, url: profile.wikidataUrl }] : [])
        ]
      };
    }
    case 'structured_schema':
    default: {
      const unifiedGraph = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': safeSchemaType,
            '@id': `${cleanCanonical}/#organization`,
            name: brand,
            legalName: profile.legalName,
            url: `${cleanCanonical}/`,
            ...(logoUrl ? { logo: logoUrl } : {}),
            ...(profile.iataCode ? { iataCode: profile.iataCode, icaoCode: profile.icaoCode } : {}),
            ...(Array.isArray(profile.sameAs) && profile.sameAs.length > 0 ? { sameAs: profile.sameAs } : {}),
            ...(Array.isArray(profile.knowsAbout) && profile.knowsAbout.length > 0 ? { knowsAbout: profile.knowsAbout } : {})
          },
          {
            '@type': 'WebSite',
            '@id': `${cleanCanonical}/#website`,
            url: `${cleanCanonical}/`,
            name: brand,
            publisher: { '@id': `${cleanCanonical}/#organization` }
          },
          {
            '@type': 'BreadcrumbList',
            '@id': `${cleanCanonical}/#breadcrumb`,
            itemListElement: profile.navLinks.slice(0, 3).map((n, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name: n.text,
              item: n.href
            }))
          }
        ]
      };
      return {
        title: `Verified Unified Schema.org @graph (${safeSchemaType}, WebSite & BreadcrumbList) for ${brand}`,
        description: `Deploys a unified, linked Schema.org JSON-LD @graph in <head> connecting ${brand}'s ${safeSchemaType} entity (#organization), WebSite (#website), and BreadcrumbList (#breadcrumb) for rich result eligibility and AI entity disambiguation.`,
        solution_type: 'code',
        code_content: `<script type="application/ld+json">\n${JSON.stringify(unifiedGraph, null, 2)}\n</script>`,
        placement_instructions: `Step 1: Copy the unified <script type="application/ld+json"> @graph block above.\nStep 2: Paste it inside the <head> section of ${cleanCanonical}.\nStep 3: Validate syntax and rich result eligibility at https://validator.schema.org/ and https://search.google.com/test/rich-results.`,
        reference_links: [
          { label: 'Schema.org Official Markup Validator', url: 'https://validator.schema.org/' },
          { label: 'Google Rich Results Test', url: 'https://search.google.com/test/rich-results' }
        ]
      };
    }
  }
}

// Audit: Generate solution for an Action Item (supports both /journey/generate-solution and /journey/solution)
router.post(['/journey/generate-solution', '/journey/solution'], authenticateUser, async (req, res) => {
  if (!enforceAuthRateLimit(req, res, `solution:${req.user.id}`, 20, 10 * 60 * 1000)) return;
  const { actionItem, paramId, url, companyName, canonicalUrl, logoUrl, entityGrounding, detectedEntities } = req.body;
  if (!actionItem || !url) {
    return res.status(400).json({ error: 'actionItem and url are required' });
  }

  try {
    const auditDateIso = new Date().toISOString();
    const resolvedParamId = inferRankingParamId(paramId, actionItem);
    const context = {
      canonicalUrl,
      logoUrl,
      entityGrounding,
      detectedEntities,
      auditDate: auditDateIso
    };
    let solution = null;
    let usedFallback = false;
    try {
      solution = await generateActionSolution(actionItem, url, companyName || 'Brand', context);
    } catch (geminiErr) {
      console.warn('Gemini solution generation failed, falling back to OpenAI:', geminiErr.message);
      if (cleanEnvKey('OPENAI_API_KEY')) {
        try {
          solution = await generateOpenAIActionSolution(actionItem, url, companyName || 'Brand', context);
        } catch (openaiErr) {
          console.error('OpenAI solution fallback also failed:', openaiErr.message);
        }
      }
    }

    let finalSolution = solution ? stampAuditDateOnSolution(solution, auditDateIso) : null;
    let validation = finalSolution
      ? validateAndVerifyActionSolution(finalSolution, {
          paramId: resolvedParamId,
          actionItem,
          url,
          companyName,
          canonicalUrl,
          entityGrounding,
          detectedEntities,
        })
      : { valid: false, errors: ['No AI solution returned'] };

    if (!finalSolution || !validation.valid) {
      if (finalSolution && !validation.valid) {
        console.warn(`AI solution for "${resolvedParamId}" failed validation (${validation.errors.join('; ')}); switching to verified DOM fallback.`);
      }
      usedFallback = true;
      const deterministic = buildDeterministicRankingSolution({
        paramId: resolvedParamId,
        actionItem,
        url,
        companyName,
        canonicalUrl,
        logoUrl,
        entityGrounding,
      });
      finalSolution = stampAuditDateOnSolution(deterministic, auditDateIso);
      validation = validateAndVerifyActionSolution(finalSolution, {
        paramId: resolvedParamId,
        actionItem,
        url,
        companyName,
        canonicalUrl,
        entityGrounding,
        detectedEntities,
      });
    }

    const isTemplateDraft = Boolean(resolvedParamId === 'information_gain' || finalSolution?.is_template_draft || validation.isTemplateDraft);
    const verifiedAt = new Date().toISOString();
    res.json({
      ...finalSolution,
      solution_type: finalSolution?.solution_type || 'code',
      code_content: validation.cleanedCode || finalSolution?.code_content || '',
      is_template_draft: isTemplateDraft,
      grounding_status: isTemplateDraft ? 'template_draft' : (finalSolution?.grounding_status || 'site_grounded'),
      verification: {
        verified: Boolean(validation.valid),
        syntax_verified: Boolean(validation.valid),
        json_ld_count: validation.jsonLdCount,
        json_ld_valid: validation.jsonLdCount > 0 ? Boolean(validation.valid) : null,
        no_placeholders: !isTemplateDraft,
        domain_grounded: Boolean(validation.domainGrounded),
        param_id: validation.paramId || resolvedParamId,
        source: usedFallback ? 'verified_dom_fallback' : 'ai_validated',
        checks: validation.checks,
        verified_at: verifiedAt,
      }
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Audit: Get History
// Live Brand News Ticker for Journey Loading Screen (strictly relevant & recent)
router.get('/journey/brand-news', async (req, res) => {
  if (!enforceAuthRateLimit(req, res, 'brand-news', 30, 10 * 60 * 1000)) return;
  const rawQ = String(req.query.q || '').trim().slice(0, 80);
  const rawDomain = String(req.query.domain || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0].trim().toLowerCase();
  if (!rawQ && !rawDomain) return res.json({ items: [], fallback: true });

  const GENERIC_Q_RE = /^(?:home|homepage|welcome|index|main|portal|official|website|site|unknown)$/i;
  const domainRoot = rawDomain ? rawDomain.split('.')[0] : '';
  const brandTerm = (!rawQ || GENERIC_Q_RE.test(rawQ)) ? domainRoot : rawQ;
  if (!brandTerm || brandTerm.length < 2) return res.json({ items: [], fallback: true });

  const isHebrewOrIl = /[\u0590-\u05FF]/.test(brandTerm) || /\.il$/i.test(rawDomain);
  const searchQuery = rawDomain && brandTerm.toLowerCase() !== rawDomain && !brandTerm.includes('.')
    ? `(intitle:"${brandTerm}" OR "${rawDomain}") when:45d`
    : `intitle:"${brandTerm}" when:45d`;

  const locales = isHebrewOrIl
    ? [
        { hl: 'he', gl: 'IL', ceid: 'IL:he' },
        { hl: 'en-US', gl: 'US', ceid: 'US:en' },
      ]
    : [{ hl: 'en-US', gl: 'US', ceid: 'US:en' }];

  const decodeEntities = (s) => String(s || '')
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();

  const cutoffMs = Date.now() - 45 * 24 * 60 * 60 * 1000;
  const rawCandidates = [];

  try {
    for (const loc of locales) {
      if (rawCandidates.length >= 24) break;
      const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(searchQuery)}&hl=${loc.hl}&gl=${loc.gl}&ceid=${loc.ceid}`;
      const resp = await fetch(rssUrl, {
        headers: { 'User-Agent': 'Enomai-GEO-NewsTicker/1.0' },
        signal: AbortSignal.timeout(3500),
      });
      if (!resp.ok) continue;
      const xml = await resp.text();
      const itemBlockRe = /<item>([\s\S]*?)<\/item>/gi;
      let m;
      while ((m = itemBlockRe.exec(xml)) !== null && rawCandidates.length < 24) {
        const block = m[1];
        rawCandidates.push({
          title: decodeEntities((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]),
          desc: decodeEntities((block.match(/<description>([\s\S]*?)<\/description>/i) || [])[1]),
          link: decodeEntities((block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1]),
          source: decodeEntities((block.match(/<source[^>]*>([\s\S]*?)<\/source>/i) || [])[1]),
          pubRaw: decodeEntities((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1]),
        });
      }
    }

    const filtered = filterBrandNewsItems(rawCandidates, {
      brandTerm,
      domainRoot,
      rawDomain,
      cutoffMs,
      minItems: 2,
    });
    return res.json({
      items: filtered.items,
      fallback: filtered.fallback,
      matched_count: filtered.matchedCount
    });
  } catch {
    return res.json({ items: [], fallback: true });
  }
});

router.get('/journey/history', authenticateUser, async (req, res) => {
  try {
    const [journeys, qas, brandSafeties, competitiveRuns] = await Promise.all([
      dbAll('SELECT * FROM analysis_history WHERE user_id = ? ORDER BY id DESC LIMIT 60', [req.user.id]),
      dbAll('SELECT * FROM qa_pairs WHERE user_id = ? ORDER BY id DESC LIMIT 120', [req.user.id]),
      dbAll('SELECT * FROM brand_safety_history WHERE user_id = ? ORDER BY id DESC LIMIT 40', [req.user.id]).catch((e) => {
        console.warn('Could not read brand_safety_history:', e.message);
        return [];
      }),
      dbAll('SELECT * FROM competitive_history WHERE user_id = ? ORDER BY id DESC LIMIT 40', [req.user.id]).catch((e) => {
        console.warn('Could not read competitive_history:', e.message);
        return [];
      }),
    ]);

    const formattedJourneys = journeys.map(j => {
      const geoTraits = safeJsonParse(j.geo_traits, {});
      const crossValidation = safeJsonParse(j.cross_validation, null);
      const engineTelemetry = sanitizeEngineTelemetry(safeJsonParse(j.telemetry_json, null));
      const rawGoogleParams = safeJsonParse(j.google_parameters, []);
      const rawParsedMeta = safeJsonParse(j.meta_json, null);
      const parsedMeta = rawParsedMeta && typeof rawParsedMeta === 'object' && rawParsedMeta.engine_telemetry
        ? { ...rawParsedMeta, engine_telemetry: sanitizeEngineTelemetry(rawParsedMeta.engine_telemetry) }
        : rawParsedMeta;
      const isPsiFallback = j.crawl_status === 'psi_fallback' || Boolean(parsedMeta?.verified_psi_extracted);
      const isBlocked = !isPsiFallback && (j.crawl_status === 'blocked' || Boolean(parsedMeta?.crawl_blocked) || Boolean((parsedMeta?.is_bot_protected || parsedMeta?.is_unreachable) && parsedMeta?.verified_dom_extracted === false));
      const isInsufficient = !isBlocked && !isPsiFallback && (j.crawl_status === 'insufficient_data' || Boolean(parsedMeta?.crawl_insufficient));
      const isUnscored = isBlocked || isInsufficient;

      let resolvedParams = Array.isArray(rawGoogleParams) ? rawGoogleParams : [];
      let aioScore = parsedMeta?.aio_readiness_score ?? null;
      let infoGainScore = parsedMeta?.information_gain_score ?? null;

      if (!isUnscored && (resolvedParams.length === 0 || !resolvedParams[0]?.name)) {
        const normalizedGoogle = normalizeGoogleAuditResult(
          { parameters: resolvedParams, overall_google_score: j.google_overall_score },
          j.website_url,
          j.company_name,
          parsedMeta?.live_signals || {}
        );
        resolvedParams = normalizedGoogle.parameters;
        if (!aioScore) aioScore = normalizedGoogle.aio_readiness_score;
        if (!infoGainScore) infoGainScore = normalizedGoogle.information_gain_score;
      }

      if (!isUnscored) {
        if (!aioScore) {
          const pAio = resolvedParams.find(p => p.id === 'aio_extractability' || String(p.name).toLowerCase().includes('aio') || String(p.name).toLowerCase().includes('overview'));
          aioScore = pAio && !isNaN(Number(pAio.score)) ? Math.round(Number(pAio.score) * 10) : (j.google_overall_score ? Math.round(j.google_overall_score * 0.94) : null);
        }
        if (!infoGainScore) {
          const pInfo = resolvedParams.find(p => p.id === 'information_gain' || String(p.name).toLowerCase().includes('information gain'));
          infoGainScore = pInfo && !isNaN(Number(pInfo.score)) ? Math.round(Number(pInfo.score) * 10) : (j.google_overall_score ? Math.round(j.google_overall_score * 0.91) : null);
        }
      }

      return {
        id: `journey-${j.id}`,
        dbId: j.id,
        type: 'journey',
        website_url: j.website_url,
        company_name: j.company_name,
        logo_url: j.logo_url,
        analysis_date: j.analysis_date,
        crawl_status: isBlocked ? 'blocked' : (isInsufficient ? 'insufficient_data' : (isPsiFallback ? 'psi_fallback' : (j.crawl_status || 'completed'))),
        crawl_blocked: isBlocked,
        crawl_insufficient: isInsufficient,
        crawl_fallback_used: isPsiFallback,
        crawl_fallback_source: parsedMeta?.crawl_fallback_source || (isPsiFallback ? 'google_pagespeed_insights' : null),
        crawl_insufficient_reason: isInsufficient ? (parsedMeta?.crawl_insufficient_reason || null) : null,
        crawl_metrics: parsedMeta?.crawl_metrics || null,
        meta: parsedMeta,
        geo_traits: geoTraits,
        geo_overall_score: isUnscored ? null : j.geo_overall_score,
        google_parameters: resolvedParams,
        google_overall_score: isUnscored ? null : j.google_overall_score,
        aio_readiness_score: aioScore,
        information_gain_score: infoGainScore,
        cross_validation: crossValidation,
        engine_telemetry: engineTelemetry
      };
    });

    const seenHistoryQuestions = new Set();
    const formattedQas = [];
    for (const q of qas) {
      const qKey = `${(q.website_url || '').toLowerCase()}|${(q.question || '').trim().toLowerCase()}`;
      if (seenHistoryQuestions.has(qKey)) continue;
      seenHistoryQuestions.add(qKey);
      formattedQas.push({
        id: `qa-${q.id}`,
        dbId: q.id,
        type: 'qa',
        website_url: q.website_url,
        analysis_date: q.created_at || new Date().toISOString(),
        question: q.question,
        answer: q.answer,
        category: q.category,
        search_intent: q.search_intent,
        keywords: safeJsonParse(q.keywords, []),
        language: q.language,
        validated: q.validated === 1,
        validation_note: q.validation_note || 'Pending verification',
        source_url: q.source_url || null,
        source_quote: q.source_quote || null,
        grounding_status: q.grounding_status || 'pending',
        ai_provider: q.ai_provider || null,
        referral_check: safeJsonParse(q.referral_check, null)
      });
    }

    const formattedBrandSafeties = brandSafeties.map(b => ({
      id: `brand_safety-${b.id}`,
      dbId: b.id,
      type: 'brand_safety',
      website_url: b.website_url,
      company_name: b.company_name,
      logo_url: b.logo_url,
      analysis_date: b.analysis_date || b.created_at || new Date().toISOString(),
      total_probes: b.total_probes || 0,
      verified_facts: b.verified_facts || 0,
      hallucinations_detected: b.hallucinations_detected || 0,
      safety_score: b.safety_score !== undefined ? b.safety_score : null,
      results: safeJsonParse(b.results, [])
    }));

    const formattedCompetitive = competitiveRuns.map(c => ({
      id: `competitive-${c.id}`,
      dbId: c.id,
      type: 'competitive',
      website_url: c.website_url,
      query: c.query,
      competitor_urls: safeJsonParse(c.competitor_urls, []),
      simulations: safeJsonParse(c.simulations, {}),
      analysis_date: c.analysis_date || new Date().toISOString()
    }));

    const unifiedHistory = [...formattedJourneys, ...formattedQas, ...formattedBrandSafeties, ...formattedCompetitive];
    res.json(unifiedHistory);
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

async function verifyQaPairWithAi({ url, companyName, question, answer, sourceUrl, sourceQuote, evidenceDigest = '', skippedProviders = new Set(), validationErrors = [] }) {
  let validation = null;
  const evPayload = {
    sourceUrl,
    sourceQuote,
    evidenceDigest
  };
  if (cleanEnvKey('OPENAI_API_KEY') && !skippedProviders.has('openai')) {
    try {
      validation = await validateQAPair(url, companyName, question, answer, evPayload);
    } catch (e) {
      console.warn('[qa/validate] OpenAI validation error:', formatAiError(e));
      validationErrors.push(`openai: ${formatAiError(e)}`);
      if (isProviderCreditOrAuthError(e)) skippedProviders.add('openai');
    }
  }
  if (!validation && cleanEnvKey('GEMINI_API_KEY') && !skippedProviders.has('gemini')) {
    try {
      validation = await validateGeminiQAPair(url, companyName, question, answer, evPayload);
    } catch (e) {
      console.warn('[qa/validate] Gemini validation error:', formatAiError(e));
      validationErrors.push(`gemini: ${formatAiError(e)}`);
      if (isProviderCreditOrAuthError(e)) skippedProviders.add('gemini');
    }
  }
  if (!validation && cleanEnvKey('ANTHROPIC_API_KEY') && !skippedProviders.has('claude')) {
    try {
      validation = await validateClaudeQAPair(url, companyName, question, answer, evPayload);
    } catch (e) {
      console.warn('[qa/validate] Claude validation error:', formatAiError(e));
      validationErrors.push(`claude: ${formatAiError(e)}`);
      if (isProviderCreditOrAuthError(e)) skippedProviders.add('claude');
    }
  }
  return validation;
}

async function verifyQaBatchWithAi({ url, companyName, items = [], skippedProviders = new Set(), validationErrors = [] }) {
  const byIndex = new Map();
  if (!items.length) return byIndex;

  let batchRows = null;
  if (cleanEnvKey('OPENAI_API_KEY') && !skippedProviders.has('openai')) {
    try {
      batchRows = await validateQAPairBatch(url, companyName, items);
    } catch (e) {
      console.warn('[qa/validate-batch] OpenAI batch error:', formatAiError(e));
      validationErrors.push(`openai: ${formatAiError(e)}`);
      if (isProviderCreditOrAuthError(e)) skippedProviders.add('openai');
    }
  }
  if ((!Array.isArray(batchRows) || batchRows.length === 0) && cleanEnvKey('GEMINI_API_KEY') && !skippedProviders.has('gemini')) {
    try {
      batchRows = await validateGeminiQAPairBatch(url, companyName, items);
    } catch (e) {
      console.warn('[qa/validate-batch] Gemini batch error:', formatAiError(e));
      validationErrors.push(`gemini: ${formatAiError(e)}`);
      if (isProviderCreditOrAuthError(e)) skippedProviders.add('gemini');
    }
  }
  if ((!Array.isArray(batchRows) || batchRows.length === 0) && cleanEnvKey('ANTHROPIC_API_KEY') && !skippedProviders.has('claude')) {
    try {
      batchRows = await validateClaudeQAPairBatch(url, companyName, items);
    } catch (e) {
      console.warn('[qa/validate-batch] Claude batch error:', formatAiError(e));
      validationErrors.push(`claude: ${formatAiError(e)}`);
      if (isProviderCreditOrAuthError(e)) skippedProviders.add('claude');
    }
  }

  for (const row of (Array.isArray(batchRows) ? batchRows : [])) {
    if (row && typeof row === 'object' && Number.isInteger(Number(row.index))) {
      byIndex.set(Number(row.index), row);
    }
  }
  return byIndex;
}

async function executeQaGenerateJob({
  user,
  url,
  num_questions = 3,
  focus_areas = [],
  languages = ['english'],
  target_questions = [],
  effectiveIdempKey,
  normalizedTarget,
  onProgress
}) {
  const reportProgress = typeof onProgress === 'function' ? onProgress : () => {};
  reportProgress('Crawling website metadata & public evidence...', 'Scraper');
      try {
        const userRow = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [user.id]);
        if ((userRow?.tokens_remaining ?? 0) < 1 && !user.is_premium) {
          return { statusCode: 402, tokensCharged: 0, payload: { error: 'Insufficient tokens (1 token required for Q&A generation). Please top up your balance.' } };
        }
        const domain = extractDomain(url);
        const normalizedTargetQuestions = (Array.isArray(target_questions) ? target_questions : [])
          .map(t => String(t || '').trim())
          .filter(Boolean);
        let meta;
        try {
          meta = await scrapeWebsiteMeta(url, {
            enablePsiFallback: false,
            targetQuestions: normalizedTargetQuestions,
            focusAreas: focus_areas
          });
        } catch (e) {
          console.error('[executeQaGenerateJob] scrapeWebsiteMeta unexpected error:', e?.stack || e?.message || e);
          if (e instanceof ReferenceError || e instanceof SyntaxError || e instanceof RangeError) {
            throw e;
          }
          meta = {
            is_unreachable: true,
            unreachable_reason: 'scrape_error',
            unreachable_message: `The website "${extractDomain(url)}" does not exist or could not be reached.`,
            company_name: extractDomain(url)
          };
        }
        if (meta.is_unreachable && !meta.company_name) {
          meta.company_name = extractDomain(url);
        }
        if (meta.is_unreachable) {
          const errMsg = meta.unreachable_message || `The website "${extractDomain(url)}" does not exist or could not be reached.`;
          return {
            statusCode: 400,
            tokensCharged: 0,
            payload: {
              error: errMsg,
              is_unreachable: true,
              reason: meta.unreachable_reason || 'unreachable',
              message: errMsg
            }
          };
        }
        const initialTickerItems = [];
        const brandLabel = String(meta.company_name || domain).trim();
        if (meta.description && String(meta.description).trim().length > 15) {
          initialTickerItems.push({
            type: 'company',
            label: brandLabel,
            text: String(meta.description).trim().slice(0, 180)
          });
        }
        if (meta.title && String(meta.title).trim().length > 5 && String(meta.title).trim() !== brandLabel) {
          initialTickerItems.push({
            type: 'company',
            label: 'Site Focus',
            text: String(meta.title).trim().slice(0, 140)
          });
        }
        reportProgress('Verifying brand context & public evidence...', 'Grounding', initialTickerItems);

    // Fetch Serper site snippets & Wikipedia/Wikidata grounding when WAF blocked DOM, OR when custom target_questions need deeper subpage evidence
    let searchSnippets = [];
    const serperKey = cleanEnvKey('SERPER_API_KEY');
    let serperDiagnostic = serperKey ? null : 'SERPER_API_KEY not configured';
    const isBlockedSite = Boolean(meta.crawl_blocked || (meta.is_bot_protected && !meta.verified_dom_extracted));
    const brandName = String(meta.company_name || domain.split('.')[0] || domain).trim();
    const focusText = (Array.isArray(focus_areas) ? focus_areas : []).slice(0, 3).join(' ').trim() || 'services about';
    if (isBlockedSite || (serperKey && (normalizedTargetQuestions.length > 0 || (meta.live_signals?.passages?.length || 0) < 12))) {
      if (serperKey) {
        const searchQueries = isBlockedSite
          ? [
              `site:${domain}`,
              `"${brandName}" official`,
              `"${brandName}" ${focusText} faq`,
              ...normalizedTargetQuestions.slice(0, 2).map(q => `"${brandName}" ${q}`)
            ]
          : [
              ...normalizedTargetQuestions.slice(0, 3).map(q => `site:${domain} ${q}`),
              ((meta.live_signals?.passages?.length || 0) < 12 ? `site:${domain} pricing features about faq` : null)
            ].filter(Boolean);
        try {
          const allResults = await Promise.all(searchQueries.map(q => fetchSearchSnippet(q).catch(() => [])));
          const firstErr = allResults.find(arr => arr?.__serperError)?.__serperError;
          if (firstErr) serperDiagnostic = firstErr;
          const merged = allResults.flat();
          const seenUrls = new Set();
          searchSnippets = merged.filter(r => {
            if (!r?.snippet || String(r.link || '').includes('example.com') || String(r.link || '').includes('sampleblog.org')) return false;
            const k = `${r.link || ''}:${r.snippet.slice(0, 80)}`;
            if (seenUrls.has(k)) return false;
            seenUrls.add(k);
            return true;
          }).slice(0, 15);
        } catch (serpErr) {
          serperDiagnostic = serpErr.message;
          console.warn('[QA GENERATOR] Serper snippet enrichment failed:', serpErr.message);
        }
      }
      if (isBlockedSite && searchSnippets.length < 3) {
        const eg = meta.live_signals?.entity_grounding || {};
        if (eg.wikipedia_url) {
          const wikiSummary = await fetchWikipediaSummary(eg.wikipedia_url).catch(() => null);
          if (wikiSummary?.snippet) {
            searchSnippets.push(wikiSummary);
          }
        }
        if (searchSnippets.length === 0 && (meta.description || eg.wikidata_description)) {
          searchSnippets.push({
            title: `${brandName} — Knowledge Graph Summary`,
            link: eg.wikidata_url || meta.canonical_url || url,
            snippet: String(meta.description || `${brandName} — ${eg.wikidata_description}`).trim(),
          });
        }
      }
      if (isBlockedSite && searchSnippets.length === 0) {
        return {
          statusCode: 422,
          tokensCharged: 0,
          payload: {
            error: `Live DOM inspection on ${domain} was blocked by WAF/bot mitigation and no verified public search snippets were retrieved${serperDiagnostic ? ` (${serperDiagnostic})` : ''}. Allowlist Enomai crawlers or supply a staging URL to generate grounded Q&As.`,
            crawl_blocked: true,
            waf_guidance: WAF_ALLOWLIST_GUIDANCE
          }
        };
      }
    }

    const liveContext = {
      ...(meta || {}),
      search_snippets: searchSnippets
    };

    const isPremium = user.is_premium === 1;
    const maxQuestions = isPremium ? 50 : 30;
    const finalNumQuestions = Math.min(maxQuestions, Math.max(1, parseInt(num_questions) || 3));

    const existingQas = await dbAll(
      'SELECT question, language FROM qa_pairs WHERE user_id = ? AND website_url = ?',
      [user.id, url]
    );

    const skippedTargetQuestions = [];
    for (const tq of normalizedTargetQuestions) {
      const tqLower = tq.toLowerCase();
      const existsInDb = existingQas.some(ex => {
        const exLower = String(ex.question || '').trim().toLowerCase();
        return exLower === tqLower || getJaccardSimilarity(tq, ex.question) > 0.85;
      });
      if (existsInDb) skippedTargetQuestions.push(tq);
    }

    const rawPairs = [];
    const skippedProviders = new Set();
    const usedProviders = new Set();
    const seenInRun = new Set();
    const normalizedLangs = Array.isArray(languages) && languages.length > 0 ? languages : ['english'];
    const baseCount = Math.floor(finalNumQuestions / normalizedLangs.length);
    const remainder = finalNumQuestions % normalizedLangs.length;
    let lastUnavailableError = null;

    reportProgress(`Drafting ${finalNumQuestions} Q&As across ${normalizedLangs.length} language(s)...`, 'Multi-Engine AI');
    const langTasks = normalizedLangs
      .map((lang, i) => ({ lang, count: baseCount + (i < remainder ? 1 : 0) }))
      .filter(t => t.count > 0);
    const existingQuestionTexts = existingQas.map(ex => ex.question);
    const langResults = await Promise.all(
      langTasks.map(async ({ lang, count }) => {
        console.log(`[QA GENERATOR] Generating ${count} Q&As for language: ${lang}`);
        const qaRes = await generateMultiEngineQA({
          url,
          companyName: meta.company_name || domain,
          count,
          focusAreas: focus_areas,
          language: lang,
          targetQuestions: normalizedTargetQuestions,
          existingQuestions: existingQuestionTexts,
          liveContext
        });
        return { lang, qaRes };
      })
    );
    for (const { lang, qaRes } of langResults) {
      if (qaRes.unavailable && (!qaRes.pairs || qaRes.pairs.length === 0)) {
        lastUnavailableError = qaRes.error || 'AI generation unavailable';
        continue;
      }
      usedProviders.add(qaRes.provider);
      (qaRes.pairs || []).forEach(p => {
        p.language = lang;
        if (p.question) seenInRun.add(String(p.question).trim().toLowerCase());
      });
      rawPairs.push(...(qaRes.pairs || []));
    }

    if (rawPairs.length === 0 && lastUnavailableError) {
      return {
        statusCode: 503,
        tokensCharged: 0,
        payload: {
          error: lastUnavailableError,
          unavailable: true,
          crawl_blocked: Boolean(meta.crawl_blocked)
        }
      };
    }

    const isDuplicateQuestion = (pair, acceptedList) => {
      const qLower = String(pair.question || '').trim().toLowerCase();
      if (!qLower) return true;
      for (const prev of acceptedList) {
        if (prev === qLower || getJaccardSimilarity(pair.question, prev) > 0.85) return true;
      }
      for (const ex of existingQas) {
        if (String(ex.language || 'english').toLowerCase() === String(pair.language || 'english').toLowerCase()) {
          if (String(ex.question || '').trim().toLowerCase() === qLower || getJaccardSimilarity(pair.question, ex.question) > 0.85) {
            return true;
          }
        }
      }
      return false;
    };

    const acceptedQuestions = [];
    const deduplicatedPairs = [];
    let droppedCount = 0;

    for (const pair of rawPairs) {
      if (isDuplicateQuestion(pair, acceptedQuestions)) {
        droppedCount++;
      } else {
        acceptedQuestions.push(String(pair.question).trim().toLowerCase());
        deduplicatedPairs.push(pair);
      }
    }

    let replenishmentAttempts = 0;
    while (deduplicatedPairs.length < finalNumQuestions && replenishmentAttempts < 3) {
      replenishmentAttempts++;
      const countBefore = deduplicatedPairs.length;
      for (const lang of normalizedLangs) {
        if (deduplicatedPairs.length >= finalNumQuestions) break;
        const neededForLang = Math.min(10, finalNumQuestions - deduplicatedPairs.length);
        try {
          const extraRes = await generateMultiEngineQA({
            url,
            companyName: meta.company_name || domain,
            count: neededForLang,
            focusAreas: focus_areas,
            language: lang,
            targetQuestions: normalizedTargetQuestions,
            existingQuestions: [...seenInRun, ...acceptedQuestions, ...existingQas.map(ex => ex.question)],
            liveContext
          });
          for (const ep of (extraRes.pairs || [])) {
            ep.language = lang;
            if (!isDuplicateQuestion(ep, acceptedQuestions) && deduplicatedPairs.length < finalNumQuestions) {
              acceptedQuestions.push(String(ep.question).trim().toLowerCase());
              seenInRun.add(String(ep.question).trim().toLowerCase());
              deduplicatedPairs.push(ep);
            }
          }
        } catch (repErr) {
          console.warn('[QA GENERATOR] Replenishment error:', repErr.message);
        }
      }
      if (deduplicatedPairs.length === countBefore) break;
    }

    if (deduplicatedPairs.length === 0) {
      return {
        statusCode: 409,
        tokensCharged: 0,
        payload: {
          error: 'All generated Q&A questions already exist in your saved workspace for this domain and language. Try adding new target questions or removing older pairs.',
          code: 'ALL_DUPLICATES',
          dropped_count: droppedCount
        }
      };
    }

    const mapWithConcurrency = async (items, limit, fn) => {
      const results = new Array(items.length);
      let cursor = 0;
      const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (cursor < items.length) {
          const i = cursor++;
          results[i] = await fn(items[i], i);
        }
      });
      await Promise.all(workers);
      return results;
    };

    const allPassages = Array.isArray(meta.live_signals?.passages) ? meta.live_signals.passages : [];
    const selectRelevantEvidenceDigest = (pair) => {
      if (allPassages.length === 0) return '';
      const qWords = String(`${pair.question || ''} ${pair.answer || ''}`)
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length >= 4);
      const srcUrl = String(pair.source_url || '').trim().toLowerCase();
      const ranked = allPassages
        .map((ps, orderIdx) => {
          const textLower = `${ps.section || ''} ${ps.text || ''}`.toLowerCase();
          let score = srcUrl && String(ps.url || '').toLowerCase() === srcUrl ? 6 : 0;
          for (const w of qWords) {
            if (textLower.includes(w)) score += 1;
          }
          return { ps, score, orderIdx };
        })
        .sort((a, b) => (b.score - a.score) || (a.orderIdx - b.orderIdx));
      return ranked.slice(0, 6).map(({ ps }) => `[${ps.url}]: ${ps.text}`).join(' | ');
    };
    const validationErrors = [];
    reportProgress(`Fact-checking ${deduplicatedPairs.length} Q&As in batches...`, 'Validator');

    const VAL_CHUNK_SIZE = 8;
    const validationChunks = [];
    for (let start = 0; start < deduplicatedPairs.length; start += VAL_CHUNK_SIZE) {
      const slice = deduplicatedPairs.slice(start, start + VAL_CHUNK_SIZE).map((pair, offset) => ({
        index: start + offset,
        question: pair.question,
        answer: pair.answer,
        sourceUrl: pair.source_url,
        sourceQuote: pair.source_quote,
        evidenceDigest: selectRelevantEvidenceDigest(pair),
      }));
      validationChunks.push(slice);
    }

    const batchMaps = await mapWithConcurrency(validationChunks, 3, (chunk) =>
      verifyQaBatchWithAi({
        url,
        companyName: meta.company_name,
        items: chunk,
        skippedProviders,
        validationErrors,
      })
    );
    const validationByIndex = new Map();
    for (const m of batchMaps) {
      for (const [k, v] of m.entries()) validationByIndex.set(k, v);
    }

    const maxReferralProbes = deduplicatedPairs.length > 15 ? 6 : Math.min(8, deduplicatedPairs.length);
    const referralStartTime = Date.now();
    reportProgress(`Checking live AI citations (up to ${maxReferralProbes} queries)...`, 'Referral Probe');

    const withTimeout = (promise, ms) => Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms))
    ]);

    const validationResults = await mapWithConcurrency(deduplicatedPairs, 4, async (pair, idx) => {
      let validation = validationByIndex.get(idx) || null;
      if (!validation) {
        validation = await verifyQaPairWithAi({
          url,
          companyName: meta.company_name,
          question: pair.question,
          answer: pair.answer,
          sourceUrl: pair.source_url,
          sourceQuote: pair.source_quote,
          evidenceDigest: selectRelevantEvidenceDigest(pair),
          skippedProviders,
          validationErrors
        });
      }

      const isGroundedEvidence = pair.grounding_status === 'site_grounded' || pair.grounding_status === 'search_cited';
      const hasSourceQuote = Boolean(pair.source_quote && String(pair.source_quote).trim().length > 0);
      const isExtractiveDraft = pair.grounding_status === 'extractive_draft' || String(pair.ai_provider || '').includes('extractive');

      if (!validation) {
        validation = hasSourceQuote
          ? {
              is_valid: false,
              reasoning: `Source-grounded excerpt from ${pair.source_url || url}; live AI verification was unavailable — review before deploying Schema JSON-LD.`
            }
          : {
              is_valid: false,
              reasoning: 'Unverified draft — live AI verification unavailable and no verbatim passage quote matched.'
            };
      }

      const unsupportedClaims = Array.isArray(validation.unsupported_claims)
        ? validation.unsupported_claims.map(c => String(c || '').trim()).filter(Boolean)
        : [];
      const sanitizedAnswer = typeof validation.sanitized_answer === 'string' ? validation.sanitized_answer.trim() : '';
      let effectiveValid = Boolean(validation.is_valid && !isExtractiveDraft);
      if (unsupportedClaims.length > 0) {
        if (sanitizedAnswer.length >= 20 && !isExtractiveDraft && validation.domain_match !== false && validation.company_match !== false && !detectAbsenceClaim(sanitizedAnswer).isAbsenceClaim) {
          pair.answer = sanitizedAnswer;
          validation.reasoning = `Removed unsupported detail(s) (${unsupportedClaims.slice(0, 3).join(', ')}) to match verified source evidence. ${validation.reasoning || ''}`.trim();
          effectiveValid = true;
        } else {
          effectiveValid = false;
          validation.reasoning = `Unverified claim(s) detected (${unsupportedClaims.slice(0, 3).join(', ')}) without explicit source support. ${validation.reasoning || ''}`.trim();
        }
      }
      const absenceCheck = detectAbsenceClaim(pair.answer);
      if (absenceCheck.isAbsenceClaim) {
        effectiveValid = false;
        pair.grounding_status = 'not_found_in_crawl';
        validation.reasoning = 'Not confirmed in crawled pages — do not assert brand-wide absence; verify the relevant live page (e.g. /pricing or /docs) before publishing or exporting to FAQ schema.';
      }
      const finalValid = effectiveValid;

      let referral = {
        is_referring_target: null,
        unverified: true,
        referred_entities: [],
        alert_message: 'Live citation simulation unavailable (provider unavailable or skipped in batch mode).',
        simulated_response: ''
      };
      const withinReferralBudget = idx < maxReferralProbes && (Date.now() - referralStartTime < 15000);
      if (withinReferralBudget && cleanEnvKey('GEMINI_API_KEY') && !skippedProviders.has('gemini')) {
        try {
          referral = await withTimeout(probeRealEngineReferral(url, meta.company_name, pair.question, fetchSearchSnippet), 8000);
        } catch (e) {
          if (isProviderCreditOrAuthError(e)) skippedProviders.add('gemini');
        }
      }
      if (withinReferralBudget && referral.simulated_response === '' && cleanEnvKey('OPENAI_API_KEY') && !skippedProviders.has('openai')) {
        try {
          referral = await withTimeout(checkOpenAIEngineReferral(url, meta.company_name, pair.question), 8000);
        } catch (e2) {
          if (isProviderCreditOrAuthError(e2)) skippedProviders.add('openai');
        }
      }

      return {
        pair,
        validation: {
          ...validation,
          is_valid: finalValid,
          ai_verified: Boolean(validation?.is_valid && validation?.reasoning),
          source_grounded: isGroundedEvidence || hasSourceQuote
        },
        referral
      };
    });

    const savingTickerItems = [];
    const tickerBrand = String(meta?.company_name || domain || 'Brand').trim();
    const verifiedPreviewRows = validationResults.filter((r) => r?.validation?.is_valid && r?.pair?.question && r?.pair?.answer);
    const previewSource = verifiedPreviewRows.length > 0 ? verifiedPreviewRows : validationResults;
    for (const item of previewSource.slice(0, 12)) {
      const qText = String(item.pair?.question || '').trim().slice(0, 110);
      const aText = String(item.pair?.answer || '').trim().slice(0, 150);
      if (qText && aText) {
        savingTickerItems.push({
          type: 'qa',
          label: item.validation?.is_valid ? 'Verified Q&A' : 'Draft Q&A',
          text: `Q: ${qText} — A: ${aText}${String(item.pair?.answer || '').length > 150 ? '…' : ''}`
        });
      }
    }
    if (meta?.description && String(meta.description).trim().length > 15) {
      savingTickerItems.push({
        type: 'company',
        label: tickerBrand,
        text: String(meta.description).trim().slice(0, 180)
      });
    }
    if (Array.isArray(searchSnippets) && searchSnippets.length > 0) {
      for (const snip of searchSnippets.slice(0, 4)) {
        const title = String(snip?.title || '').trim();
        const body = String(snip?.snippet || '').trim();
        const combined = [title, body].filter(Boolean).join(' — ').slice(0, 180);
        if (combined.length > 20) {
          savingTickerItems.push({
            type: 'news',
            label: `${tickerBrand} Insight`,
            text: combined
          });
        }
      }
    }
    reportProgress('Saving verified Q&A pairs to database...', 'Database', savingTickerItems);
    const canonicalFallbackUrl = meta?.canonical_url || (url.startsWith('http') ? url : `https://${url}`);
    const resolvedUrlCache = new Map();
    const preparedRows = await Promise.all(
      validationResults.map(async (resItem) => {
        const { pair, validation, referral } = resItem;
        const isValidInt = validation.is_valid ? 1 : 0;
        const note = validation.reasoning || (isValidInt ? 'Matched retrieved site passage' : 'Unverified draft — review required');
        const verifiedSourceUrl = pair.source_url
          ? await verifyUrlResolves(pair.source_url, canonicalFallbackUrl, resolvedUrlCache)
          : null;
        return {
          pair,
          referral,
          isValidInt,
          note,
          verifiedSourceUrl,
          groundingStatus: pair.grounding_status || (isValidInt ? 'site_grounded' : 'unverified_draft'),
          aiProvider: pair.ai_provider || Array.from(usedProviders)[0] || null,
        };
      })
    );

    const finalPairs = await dbTransaction(async (txRun) => {
      const inserted = [];
      for (const item of preparedRows) {
        const { pair, referral, isValidInt, note, verifiedSourceUrl, groundingStatus, aiProvider } = item;
        const dbResult = await txRun(
          `INSERT INTO qa_pairs (user_id, question, answer, website_url, category, search_intent, keywords, language, referral_check, validated, validation_note, source_url, source_quote, grounding_status, ai_provider)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            user.id,
            pair.question,
            pair.answer,
            url,
            pair.category || 'general',
            pair.search_intent || 'informational',
            JSON.stringify(pair.keywords || []),
            pair.language || 'english',
            JSON.stringify(referral),
            isValidInt,
            note,
            verifiedSourceUrl,
            pair.source_quote || null,
            groundingStatus,
            aiProvider,
          ]
        );
        inserted.push({
          id: dbResult.lastID,
          ...pair,
          website_url: url,
          validated: Boolean(isValidInt),
          validation_note: note,
          source_url: verifiedSourceUrl,
          source_quote: pair.source_quote || null,
          grounding_status: groundingStatus,
          ai_provider: aiProvider,
          referral_check: referral,
        });
      }
      return inserted;
    });

    let tokensRemainingAfter = (await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [user.id]))?.tokens_remaining;
    let tokensCharged = 0;
    if (finalPairs.length > 0 && !user.is_premium) {
      const debited = await deductTokenWithLedger(user.id, {
        endpoint: 'QA_GENERATE',
        idempotencyKey: effectiveIdempKey,
        target: normalizedTarget,
        reason: 'QA_DEBIT'
      });
      if (debited.deducted) {
        tokensCharged = 1;
        tokensRemainingAfter = debited.balanceAfter;
      } else {
        tokensRemainingAfter = debited.balanceAfter;
      }
    }

    await logUserAction(user.id, user.email, 'QA_GENERATE', {
      website_url: url,
      count: finalPairs.length,
      tokens_charged: tokensCharged
    });

    const verifiedCount = finalPairs.filter(fp => fp.validated).length;
    const shortfallReason = finalPairs.length < finalNumQuestions
      ? (usedProviders.size === 0 || Array.from(usedProviders).every(pr => String(pr).includes('extractive'))
          ? `Returned ${finalPairs.length} of ${finalNumQuestions} requested pairs: live AI synthesis failed or hit quota, so only ${finalPairs.length} distinct crawled site passages were available.`
          : `Returned ${finalPairs.length} of ${finalNumQuestions} requested pairs after deduplicating against existing Q&As and available unique evidence passages.`)
      : null;

        return {
          statusCode: 200,
          tokensCharged,
          payload: {
            qa_pairs: finalPairs,
            meta,
            requested_count: finalNumQuestions,
            generated_count: finalPairs.length,
            verified_count: verifiedCount,
            shortfall_reason: shortfallReason,
            deduplicated_count: droppedCount,
            skipped_target_questions: skippedTargetQuestions,
            providers_used: Array.from(usedProviders).filter(Boolean),
            tokens_remaining: tokensRemainingAfter,
            tokens_charged: tokensCharged,
            validation_unavailable_reason: verifiedCount === 0 && validationErrors.length > 0 ? SAFE_ENGINE_UNAVAILABLE_MESSAGE : null
          }
        };
      } catch (err) {
        console.error('[QA GENERATE ERROR]', err?.stack || err?.message || err);
        return { statusCode: 500, tokensCharged: 0, payload: { error: 'An internal server error occurred. Please try again.' } };
      }
}

// Q&A: Generate & Validate Q&A pairs with strict domain/passages grounding (sync endpoint)
router.post('/qa/generate', authenticateUser, async (req, res) => {
  const { url, num_questions = 3, focus_areas = [], languages: rawLanguages, language: rawLanguage, target_questions = [] } = req.body;
  const languages = Array.isArray(rawLanguages) && rawLanguages.length > 0 ? rawLanguages : (rawLanguage ? [rawLanguage] : ['english']);
  if (!url) return res.status(400).json({ error: 'URL is required' });

  const idempotencyKey = String(req.headers['x-idempotency-key'] || req.body?.idempotency_key || '').trim().slice(0, 128);
  const normalizedTarget = normalizeTargetKey(url);
  const flightKey = idempotencyKey
    ? `${req.user.id}:qa:${idempotencyKey}`
    : `${req.user.id}:qa:${normalizedTarget}:${num_questions}:${languages.join(',')}`;

  try {
    if (idempotencyKey) {
      const existingIdemp = await getIdempotencyRecord(idempotencyKey, req.user.id);
      if (existingIdemp) {
        if (existingIdemp.status === 'completed' && existingIdemp.response_json) {
          const cachedPayload = safeJsonParse(existingIdemp.response_json, null);
          if (cachedPayload) {
            const freshUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [req.user.id]);
            return res.json({
              ...cachedPayload,
              tokens_remaining: freshUser ? freshUser.tokens_remaining : cachedPayload.tokens_remaining,
              idempotent_replay: true,
              tokens_charged: 0
            });
          }
        }
        if (existingIdemp.status === 'in_flight') {
          const sharedPromise = inFlightQaRuns.get(flightKey);
          if (sharedPromise) {
            const shared = await sharedPromise;
            const freshUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [req.user.id]);
            return res.status(shared.statusCode).json({
              ...shared.payload,
              tokens_remaining: freshUser ? freshUser.tokens_remaining : shared.payload.tokens_remaining,
              coalesced_request: true,
              tokens_charged: 0
            });
          }
          return res.status(409).json({ error: 'An identical Q&A generation request is already running. Please wait for it to finish.' });
        }
      }
    }

    const existingFlight = inFlightQaRuns.get(flightKey);
    if (existingFlight) {
      const shared = await existingFlight;
      const freshUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [req.user.id]);
      return res.status(shared.statusCode).json({
        ...shared.payload,
        tokens_remaining: freshUser ? freshUser.tokens_remaining : shared.payload.tokens_remaining,
        coalesced_request: true,
        tokens_charged: 0
      });
    }

    const effectiveIdempKey = idempotencyKey || `srv-qa-${req.user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await claimIdempotencyKey({
      idempotencyKey: effectiveIdempKey,
      userId: req.user.id,
      endpoint: 'QA_GENERATE',
      normalizedTarget
    });

    const executionPromise = executeQaGenerateJob({
      user: req.user,
      url,
      num_questions,
      focus_areas,
      languages,
      target_questions,
      effectiveIdempKey,
      normalizedTarget
    });

    inFlightQaRuns.set(flightKey, executionPromise);
    try {
      const outcome = await executionPromise;
      if (outcome.statusCode === 200) {
        await completeIdempotencyKey(effectiveIdempKey, {
          responseJson: outcome.payload,
          tokensCharged: outcome.tokensCharged
        }).catch(() => {});
      } else {
        await failIdempotencyKey(effectiveIdempKey).catch(() => {});
      }
      return res.status(outcome.statusCode).json(outcome.payload);
    } finally {
      inFlightQaRuns.delete(flightKey);
    }
  } catch (outerErr) {
    return sendInternalError(res, 'API', outerErr);
  }
});

// Q&A: Start Asynchronous Q&A Generation (returns 202 job_id immediately so proxy timeouts never interrupt long multi-language runs)
router.post('/qa/start', authenticateUser, async (req, res) => {
  const { url, num_questions = 3, focus_areas = [], languages: rawLanguages, language: rawLanguage, target_questions = [] } = req.body;
  const languages = Array.isArray(rawLanguages) && rawLanguages.length > 0 ? rawLanguages : (rawLanguage ? [rawLanguage] : ['english']);
  if (!url) return res.status(400).json({ error: 'URL is required' });

  cleanupExpiredQaJobs();
  const idempotencyKey = String(req.headers['x-idempotency-key'] || req.body?.idempotency_key || '').trim().slice(0, 128);
  const normalizedTarget = normalizeTargetKey(url);
  const flightKey = `${req.user.id}:qa:${normalizedTarget}:${num_questions}:${languages.join(',')}`;

  try {
    const existingJobId = qaJobsByFlightKey.get(flightKey);
    const existingJob = existingJobId ? qaJobs.get(existingJobId) : null;
    if (existingJob && existingJob.status === 'running') {
      return res.status(202).json({
        job_id: existingJob.jobId,
        status: existingJob.status,
        stage: existingJob.stage,
        engine: existingJob.engine,
      });
    }

    if (idempotencyKey) {
      const existingIdemp = await getIdempotencyRecord(idempotencyKey, req.user.id);
      if (existingIdemp?.status === 'completed' && existingIdemp.response_json) {
        const cachedPayload = safeJsonParse(existingIdemp.response_json, null);
        if (cachedPayload) {
          const freshUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [req.user.id]);
          const jobId = crypto.randomUUID();
          const resultPayload = {
            ...cachedPayload,
            tokens_remaining: freshUser ? freshUser.tokens_remaining : cachedPayload.tokens_remaining,
            idempotent_replay: true,
            tokens_charged: 0
          };
          qaJobs.set(jobId, {
            jobId,
            userId: req.user.id,
            flightKey,
            status: 'completed',
            stage: 'Completed',
            engine: 'Multi-Engine AI',
            statusCode: 200,
            payload: resultPayload,
            error: null,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          });
          return res.status(200).json({
            job_id: jobId,
            status: 'completed',
            status_code: 200,
            result: resultPayload,
          });
        }
      }
    }

    const userRow = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [req.user.id]);
    if ((userRow?.tokens_remaining ?? 0) < 1 && !req.user.is_premium) {
      return res.status(402).json({ error: 'Insufficient tokens (1 token required for Q&A generation). Please top up your balance.' });
    }
    if (qaJobs.size >= 200) {
      return res.status(503).json({ error: 'Q&A generation queue is currently busy. Please retry shortly.' });
    }

    const effectiveIdempKey = idempotencyKey || `srv-qa-${req.user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await claimIdempotencyKey({
      idempotencyKey: effectiveIdempKey,
      userId: req.user.id,
      endpoint: 'QA_GENERATE',
      normalizedTarget
    });

    const jobId = crypto.randomUUID();
    const job = {
      jobId,
      userId: req.user.id,
      flightKey,
      status: 'running',
      stage: 'Crawling website metadata & public evidence...',
      engine: 'Scraper',
      statusCode: 202,
      payload: null,
      error: null,
      tickerItems: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    qaJobs.set(jobId, job);
    qaJobsByFlightKey.set(flightKey, jobId);

    executeQaGenerateJob({
      user: req.user,
      url,
      num_questions,
      focus_areas,
      languages,
      target_questions,
      effectiveIdempKey,
      normalizedTarget,
      onProgress: (stage, engine, tickerItems) => {
        job.stage = stage;
        job.engine = engine;
        if (Array.isArray(tickerItems) && tickerItems.length > 0) {
          job.tickerItems = tickerItems;
        }
        job.updatedAt = Date.now();
      },
    })
      .then(async (outcome) => {
        if (outcome.statusCode === 200) {
          await completeIdempotencyKey(effectiveIdempKey, {
            responseJson: outcome.payload,
            tokensCharged: outcome.tokensCharged
          }).catch(() => {});
        } else {
          await failIdempotencyKey(effectiveIdempKey).catch(() => {});
        }
        job.statusCode = outcome.statusCode;
        job.payload = outcome.payload;
        job.updatedAt = Date.now();
        if (outcome.statusCode >= 200 && outcome.statusCode < 300) {
          job.status = 'completed';
          job.stage = 'Q&A generation complete';
        } else {
          job.status = 'failed';
          job.error = outcome.payload?.error || outcome.payload?.message || 'Q&A generation failed';
        }
      })
      .catch(async (err) => {
        await failIdempotencyKey(effectiveIdempKey).catch(() => {});
        job.status = 'failed';
        job.statusCode = 500;
        job.error = err?.message || 'Q&A generation execution failed';
        job.updatedAt = Date.now();
      })
      .finally(() => {
        if (qaJobsByFlightKey.get(flightKey) === jobId) {
          qaJobsByFlightKey.delete(flightKey);
        }
      });

    return res.status(202).json({
      job_id: jobId,
      status: 'running',
      stage: job.stage,
      engine: job.engine,
    });
  } catch (outerErr) {
    return sendInternalError(res, 'API', outerErr);
  }
});

// Q&A: Poll Asynchronous Q&A Generation Status
router.get('/qa/status/:jobId', authenticateUser, async (req, res) => {
  cleanupExpiredQaJobs();
  const job = qaJobs.get(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: 'Q&A generation job not found or expired. Please start a new generation.' });
  }
  if (job.userId !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (job.status === 'completed') {
    const freshUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [req.user.id]).catch(() => null);
    const resultPayload = freshUser && job.payload
      ? { ...job.payload, tokens_remaining: freshUser.tokens_remaining }
      : job.payload;
    return res.json({
      job_id: job.jobId,
      status: 'completed',
      status_code: job.statusCode,
      result: resultPayload,
    });
  }
  if (job.status === 'failed') {
    return res.json({
      job_id: job.jobId,
      status: 'failed',
      status_code: job.statusCode || 500,
      error: job.error || job.payload?.error || 'Q&A generation failed',
      result: job.payload,
    });
  }
  return res.json({
    job_id: job.jobId,
    status: job.status,
    stage: job.stage,
    engine: job.engine,
  });
});

// Q&A: List Saved (supports optional ?website_url= domain isolation filter and ?include_meta=1)
router.get('/qa/list', authenticateUser, async (req, res) => {
  try {
    const filterUrl = req.query.website_url ? String(req.query.website_url).trim() : '';
    const filterDomain = filterUrl ? extractDomain(filterUrl).toLowerCase() : '';
    const includeMeta = req.query.include_meta === '1' || req.query.include_meta === 'true';
    const qas = await dbAll('SELECT * FROM qa_pairs WHERE user_id = ? ORDER BY created_at DESC, id DESC', [req.user.id]);
    const filtered = filterDomain
      ? qas.filter(q => extractDomain(q.website_url || '').toLowerCase() === filterDomain)
      : qas;
    const mapped = filtered.map(q => ({
      ...q,
      validated: q.validated === 1,
      validation_note: q.validation_note || 'Pending verification',
      grounding_status: q.grounding_status || (q.validated === 1 ? 'site_grounded' : 'pending'),
      source_url: q.source_url || null,
      source_quote: q.source_quote || null,
      ai_provider: q.ai_provider || null,
      keywords: safeJsonParse(q.keywords, []),
      referral_check: safeJsonParse(q.referral_check, null)
    }));

    if (!includeMeta) {
      return res.json(mapped);
    }

    let siteMeta = null;
    if (filterDomain) {
      const historyRows = await dbAll(
        'SELECT website_url, company_name, logo_url, meta_json FROM analysis_history WHERE user_id = ? ORDER BY id DESC LIMIT 40',
        [req.user.id]
      );
      const matchedHistory = historyRows.find(h => extractDomain(h.website_url || '').toLowerCase() === filterDomain);
      if (matchedHistory) {
        const parsedMeta = safeJsonParse(matchedHistory.meta_json, {});
        siteMeta = {
          company_name: matchedHistory.company_name || parsedMeta?.company_name || null,
          logo_url: matchedHistory.logo_url || parsedMeta?.logo_url || null,
          canonical_url: parsedMeta?.canonical_url || matchedHistory.website_url || filterUrl,
          live_signals: parsedMeta?.live_signals
            ? {
                schemas: parsedMeta.live_signals.schemas || [],
                entity_grounding: parsedMeta.live_signals.entity_grounding || null,
                aio_signals: parsedMeta.live_signals.aio_signals
                  ? { is_spa: Boolean(parsedMeta.live_signals.aio_signals.is_spa) }
                  : null
              }
            : null
        };
      }
    }

    return res.json({ qas: mapped, site_meta: siteMeta });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Q&A: Update existing saved Q&A pair and re-verify against source evidence & language rules
router.put('/qa/update/:id', authenticateUser, async (req, res) => {
  if (!enforceAuthRateLimit(req, res, `qa-update:${req.user.id}`, 20, 10 * 60 * 1000)) return;
  try {
    const existing = await dbGet('SELECT * FROM qa_pairs WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Q&A pair not found' });
    }
    const nextQuestion = req.body.question !== undefined ? String(req.body.question).trim() : existing.question;
    const nextAnswer = req.body.answer !== undefined ? String(req.body.answer).trim() : existing.answer;
    const nextCategory = req.body.category !== undefined ? String(req.body.category).trim() : existing.category;
    const nextKeywords = req.body.keywords !== undefined
      ? JSON.stringify(Array.isArray(req.body.keywords) ? req.body.keywords : safeJsonParse(req.body.keywords, []))
      : existing.keywords;
    if (!nextQuestion || !nextAnswer) {
      return res.status(400).json({ error: 'Question and answer cannot be empty' });
    }

    const textChanged = nextQuestion !== String(existing.question || '').trim() || nextAnswer !== String(existing.answer || '').trim();
    const forceRevalidate = Boolean(req.body.revalidate);

    let nextValidated = existing.validated === 1 ? 1 : 0;
    let nextValidationNote = existing.validation_note || 'Pending verification';
    let nextGroundingStatus = existing.grounding_status || (nextValidated === 1 ? 'site_grounded' : 'unverified_draft');
    let finalAnswer = nextAnswer;

    if (textChanged || forceRevalidate) {
      const lang = existing.language || 'english';
      const qLangCheck = detectLanguageMatch(nextQuestion, lang);
      const aLangCheck = detectLanguageMatch(nextAnswer, lang);
      const hasSourceQuote = Boolean(existing.source_quote && String(existing.source_quote).trim().length > 0);
      const targetDomain = extractDomain(existing.website_url || '');
      const langMeta = resolveLanguageMeta(lang, `${nextQuestion} ${nextAnswer}`);

      if (!qLangCheck.ok || !aLangCheck.ok) {
        nextValidated = 0;
        nextGroundingStatus = hasSourceQuote ? 'edited_unverified' : 'unverified_draft';
        nextValidationNote = `Edit failed ${langMeta.label} language check (${!qLangCheck.ok ? qLangCheck.reason : aLangCheck.reason}). Fix language before publishing.`;
      } else if (!hasSourceQuote) {
        nextValidated = 0;
        nextGroundingStatus = 'unverified_draft';
        nextValidationNote = 'Edited Q&A lacks a verified source passage quote from the website — re-generate from live crawl to verify.';
      } else {
        const aiCheck = await verifyQaPairWithAi({
          url: existing.website_url,
          companyName: targetDomain || 'Brand',
          question: nextQuestion,
          answer: nextAnswer,
          sourceUrl: existing.source_url || existing.website_url,
          sourceQuote: existing.source_quote
        });

        if (!aiCheck) {
          nextValidated = 0;
          nextGroundingStatus = 'edited_unverified';
          nextValidationNote = 'Edited content saved, but live AI re-verification against the source quote was unavailable. Re-verify before exporting to AI Web Builder.';
        } else {
          const unsupported = Array.isArray(aiCheck.unsupported_claims)
            ? aiCheck.unsupported_claims.map(c => String(c || '').trim()).filter(Boolean)
            : [];
          const absenceEditCheck = detectAbsenceClaim(nextAnswer);
          const aiApproved = Boolean(aiCheck.is_valid && unsupported.length === 0 && aiCheck.domain_match !== false && aiCheck.company_match !== false && !absenceEditCheck.isAbsenceClaim);

          const auditClassification = classifyQaItem({
            ...existing,
            question: nextQuestion,
            answer: nextAnswer,
            category: nextCategory,
            validated: aiApproved ? 1 : 0,
            grounding_status: existing.grounding_status === 'search_cited' ? 'search_cited' : 'site_grounded'
          });

          if (aiApproved && auditClassification.editorialApproval === 'ready') {
            nextValidated = 1;
            nextGroundingStatus = existing.grounding_status === 'search_cited' ? 'search_cited' : 'site_grounded';
            nextValidationNote = `Re-verified against source passage after edit. ${aiCheck.reasoning || ''}`.trim();
          } else {
            nextValidated = 0;
            nextGroundingStatus = 'edited_unverified';
            const issueText = auditClassification.issues.length > 0
              ? auditClassification.issues.map(i => i.message).join('; ')
              : (unsupported.length > 0 ? `Unsupported claim(s): ${unsupported.join(', ')}` : (aiCheck.reasoning || 'Failed source-grounding verification after edit.'));
            nextValidationNote = `Edit requires verification: ${issueText}`;
          }
        }
      }
    }

    await dbRun(
      'UPDATE qa_pairs SET question = ?, answer = ?, category = ?, keywords = ?, validated = ?, validation_note = ?, grounding_status = ? WHERE id = ? AND user_id = ?',
      [nextQuestion, finalAnswer, nextCategory, nextKeywords, nextValidated, nextValidationNote, nextGroundingStatus, req.params.id, req.user.id]
    );
    const updated = await dbGet('SELECT * FROM qa_pairs WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    res.json({
      ...updated,
      validated: updated.validated === 1,
      validation_note: updated.validation_note || 'Pending verification',
      grounding_status: updated.grounding_status || (updated.validated === 1 ? 'site_grounded' : 'pending'),
      keywords: safeJsonParse(updated.keywords, []),
      referral_check: safeJsonParse(updated.referral_check, null)
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Q&A: Delete
router.delete('/qa/delete/:id', authenticateUser, async (req, res) => {
  try {
    await dbRun('DELETE FROM qa_pairs WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Q&A: Clean Duplicate Saved Questions for a Domain
router.post('/qa/clean-duplicates', authenticateUser, async (req, res) => {
  try {
    const { url } = req.body || {};
    let query = `
      DELETE FROM qa_pairs 
      WHERE user_id = ? 
      AND id NOT IN (
        SELECT MIN(id) 
        FROM qa_pairs 
        WHERE user_id = ? 
        GROUP BY website_url, lower(trim(question)), lower(trim(language))
      )
    `;
    const params = [req.user.id, req.user.id];
    if (url) {
      query = `
        DELETE FROM qa_pairs 
        WHERE user_id = ? AND website_url = ?
        AND id NOT IN (
          SELECT MIN(id) 
          FROM qa_pairs 
          WHERE user_id = ? AND website_url = ?
          GROUP BY website_url, lower(trim(question)), lower(trim(language))
        )
      `;
      params.push(url, req.user.id, url);
    }
    const result = await dbRun(query, params);
    res.json({ success: true, deleted: result.changes || 0 });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Search: Simulate Multi-Engine AI Search Response & Citations
router.post('/search/simulate', authenticateUser, async (req, res) => {
  const { query, target_url, competitor_urls = [] } = req.body || {};
  if (!query || !target_url) {
    return res.status(400).json({ error: 'Query and target_url are required' });
  }
  if (!Array.isArray(competitor_urls) || competitor_urls.length > 5) {
    return res.status(400).json({ error: 'competitor_urls must be an array with at most 5 competitors.' });
  }

  const cost = 1 + competitor_urls.length;
  let debitedTokens = false;
  try {
    if (!req.user.is_premium) {
      const debitRes = await dbRun(
        'UPDATE users SET tokens_remaining = tokens_remaining - ? WHERE id = ? AND tokens_remaining >= ?',
        [cost, req.user.id, cost]
      );
      if (!debitRes || debitRes.changes === 0) {
        const latestRow = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [req.user.id]);
        const avail = latestRow?.tokens_remaining ?? req.user.tokens_remaining ?? 0;
        return res.status(402).json({
          error: `Insufficient tokens. This simulation evaluates ${cost} brands and requires ${cost} tokens, but you only have ${avail}.`
        });
      }
      debitedTokens = true;
      const freshSimUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [req.user.id]);
      await recordTokenLedger({
        userId: req.user.id,
        delta: -cost,
        balanceAfter: freshSimUser?.tokens_remaining ?? Math.max(0, (req.user.tokens_remaining || 0) - cost),
        reason: 'SIMULATE_DEBIT',
        endpoint: 'SEARCH_SIMULATE',
        idempotencyKey: `sim-${req.user.id}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        metadata: { query, target_url, cost }
      }).catch(() => {});
    }

    const snippets = await fetchSearchSnippet(query);
    const engines = ['Gemini', 'ChatGPT', 'Copilot', 'Grok'];
    const simulations = {};
    let succeededCount = 0;

    for (const engine of engines) {
      try {
        simulations[engine] = await simulateEngineSearch(engine, query, snippets, target_url, competitor_urls);
        succeededCount++;
      } catch (e) {
        console.error(`Simulation failed for ${engine}:`, e.message);
        simulations[engine] = {
          simulated_response: `Simulation for ${engine} is currently unavailable.`,
          citations_list: [],
          target_site_citation_probability: 0,
          competitors_citation_probabilities: competitor_urls.map(c => ({ url: c, probability: 0 })),
          is_target_cited: false,
          target_brand_mention_sentiment: 'omitted',
          competitors_brand_mention_sentiments: competitor_urls.map(c => ({ url: c, sentiment: 'omitted' })),
          verification_details: SAFE_ENGINE_UNAVAILABLE_MESSAGE
        };
      }
    }

    if (succeededCount === 0 && debitedTokens) {
      await dbRun('UPDATE users SET tokens_remaining = tokens_remaining + ? WHERE id = ?', [cost, req.user.id]);
      const refundedUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [req.user.id]);
      await recordTokenLedger({
        userId: req.user.id,
        delta: cost,
        balanceAfter: refundedUser?.tokens_remaining ?? null,
        reason: 'SIMULATE_REFUND',
        endpoint: 'SEARCH_SIMULATE',
        idempotencyKey: `sim-ref-${req.user.id}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        metadata: { query, target_url, cost }
      }).catch(() => {});
      return res.status(503).json({ error: 'All AI simulation engines were unavailable. Your tokens were refunded.' });
    }

    // Save to competitive run history
    await dbRun(
      `INSERT INTO competitive_history (user_id, query, website_url, competitor_urls, simulations, analysis_date)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        query,
        target_url,
        JSON.stringify(competitor_urls),
        JSON.stringify(simulations),
        new Date().toISOString()
      ]
    );

    await logUserAction(req.user.id, req.user.email, 'SEARCH_SIMULATION', { 
      query,
      target_url, 
      competitors_count: competitor_urls.length,
      tokens_deducted: req.user.is_premium ? 0 : cost
    });

    res.json({
      query,
      snippets,
      simulations
    });

  } catch (err) {
    if (debitedTokens) {
      await dbRun('UPDATE users SET tokens_remaining = tokens_remaining + ? WHERE id = ?', [cost, req.user.id]).catch(() => {});
      const refundedUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [req.user.id]).catch(() => null);
      await recordTokenLedger({
        userId: req.user.id,
        delta: cost,
        balanceAfter: refundedUser?.tokens_remaining ?? null,
        reason: 'SIMULATE_REFUND',
        endpoint: 'SEARCH_SIMULATE',
        idempotencyKey: `sim-err-ref-${req.user.id}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        metadata: { query, target_url, cost }
      }).catch(() => {});
    }
    return sendInternalError(res, 'SEARCH_SIMULATE', err);
  }
});

// Competitive Monitors: List
router.get('/monitors/list', authenticateUser, async (req, res) => {
  try {
    const list = await dbAll('SELECT * FROM competitive_monitors WHERE user_id = ?', [req.user.id]);
    res.json(list.map(item => ({
      ...item,
      competitor_urls: JSON.parse(item.competitor_urls || '[]'),
      last_run_results: JSON.parse(item.last_run_results || '{}')
    })));
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Competitive Monitors: Create
router.post('/monitors/create', authenticateUser, async (req, res) => {
  const { name, target_url, competitor_urls = [], schedule = 'daily' } = req.body;
  if (!name || !target_url) {
    return res.status(400).json({ error: 'Name and target_url are required' });
  }

  try {
    const result = await dbRun(
      `INSERT INTO competitive_monitors (user_id, name, target_url, competitor_urls, schedule)
       VALUES (?, ?, ?, ?, ?)`,
      [req.user.id, name, target_url, JSON.stringify(competitor_urls), schedule]
    );

    await logUserAction(req.user.id, req.user.email, 'MONITOR_CREATE', { 
      name, 
      target_url, 
      competitor_urls 
    });

    res.status(201).json({ id: result.lastID, name, target_url, competitor_urls, schedule });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// API Keys: List
router.get('/keys/list', authenticateUser, async (req, res) => {
  try {
    const keys = await dbAll('SELECT id, key_name, api_key, created_at, last_used_at, status FROM api_keys WHERE user_id = ?', [req.user.id]);
    res.json(keys);
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// API Keys: Create
router.post('/keys/create', authenticateUser, async (req, res) => {
  const { key_name } = req.body;
  if (!key_name) return res.status(400).json({ error: 'Key name is required' });

  try {
    const api_key = 'gopti_' + crypto.randomBytes(24).toString('hex');

    await dbRun(
      'INSERT INTO api_keys (user_id, key_name, api_key) VALUES (?, ?, ?)',
      [req.user.id, key_name, api_key]
    );

    await logUserAction(req.user.id, req.user.email, 'KEY_CREATE', { 
      key_name 
    });

    res.status(201).json({ key_name, api_key, status: 'active' });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Billing: Status & plan pricing catalog (public, non-sensitive metadata)
router.get('/billing/status', (req, res) => {
  const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY);
  res.json({
    checkout_enabled: stripeConfigured,
    stripe_configured: stripeConfigured,
    mode: stripeConfigured ? 'live' : 'beta_disabled',
    message: stripeConfigured
      ? 'Automated card checkout is active.'
      : 'During the initial deploy phases, there is no additional charge and all purchasing options are disabled. Users receive 5 starter tokens to try the platform.',
    plans: {
      'tokens-5': { tokens: 5, amount_usd: 10 },
      'tokens-10': { tokens: 10, amount_usd: 15 },
      'tokens-50': { tokens: 50, amount_usd: 30 },
      'premium': { monthly_usd: 20, annual_usd: 192, savings_pct: 20 }
    }
  });
});

// Billing: Verified Stripe Checkout fulfillment (never upgrades without payment verification)
router.post('/billing/checkout', authenticateUser, async (req, res) => {
  const { pkg, stripe_session_id } = req.body || {};
  if (!pkg) return res.status(400).json({ error: 'Package (pkg) is required' });

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    return res.status(503).json({
      error: 'Automated billing is currently disabled in beta. Contact support@enomai.com for enterprise upgrades. No charge was made.',
      billing_disabled: true
    });
  }

  const cleanSessionId = typeof stripe_session_id === 'string' ? stripe_session_id.trim() : '';
  if (!cleanSessionId) {
    return res.status(400).json({ error: 'Verified stripe_session_id is required to complete checkout fulfillment.' });
  }

  let tokensToAdd = 0;
  let makePremium = false;
  let amount = 0;
  if (pkg === 'tokens-5') { tokensToAdd = 5; amount = 10; }
  else if (pkg === 'tokens-10') { tokensToAdd = 10; amount = 15; }
  else if (pkg === 'tokens-50') { tokensToAdd = 50; amount = 30; }
  else if (pkg === 'premium') { makePremium = true; amount = 192; }
  else return res.status(400).json({ error: 'Invalid package specified' });

  const billingIdempKey = `stripe:${cleanSessionId}`;
  try {
    const alreadyFulfilled = await dbGet(
      "SELECT id FROM audit_logs WHERE action = 'BILLING_CHECKOUT' AND details LIKE ?",
      [`%"stripe_session_id":"${cleanSessionId.replace(/[^a-zA-Z0-9_-]/g, '')}"%`]
    );
    if (alreadyFulfilled) {
      return res.status(409).json({ error: 'This Stripe payment session has already been fulfilled.' });
    }

    const claim = await claimIdempotencyKey({
      idempotencyKey: billingIdempKey,
      userId: req.user.id,
      endpoint: 'BILLING_CHECKOUT',
      normalizedTarget: pkg
    });
    if (!claim.claimed) {
      return res.status(409).json({ error: 'This Stripe payment session is already being processed or has already been fulfilled.' });
    }

    const stripeRes = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(cleanSessionId)}`, {
      headers: { Authorization: `Bearer ${stripeKey}` }
    });
    if (!stripeRes.ok) {
      await failIdempotencyKey(billingIdempKey).catch(() => {});
      return res.status(402).json({ error: 'Unable to verify Stripe payment session.' });
    }
    const session = await stripeRes.json();
    if (session.payment_status !== 'paid') {
      await failIdempotencyKey(billingIdempKey).catch(() => {});
      return res.status(402).json({ error: `Stripe payment not completed (status: ${session.payment_status}).` });
    }
    if (session.client_reference_id && String(session.client_reference_id) !== String(req.user.id)) {
      await failIdempotencyKey(billingIdempKey).catch(() => {});
      return res.status(403).json({ error: 'Stripe session does not belong to the authenticated user.' });
    }
    if (Number(session.amount_total) < amount * 100 || String(session.currency || '').toLowerCase() !== 'usd') {
      await failIdempotencyKey(billingIdempKey).catch(() => {});
      return res.status(402).json({ error: 'Stripe payment amount or currency does not match the selected package.' });
    }

    if (makePremium) {
      await dbRun('UPDATE users SET is_premium = 1 WHERE id = ?', [req.user.id]);
      req.user.is_premium = 1;
    } else if (tokensToAdd > 0) {
      await dbRun('UPDATE users SET tokens_remaining = tokens_remaining + ? WHERE id = ?', [tokensToAdd, req.user.id]);
      req.user.tokens_remaining += tokensToAdd;
    }

    await completeIdempotencyKey(billingIdempKey, {
      responseJson: { success: true, pkg, tokensToAdd, makePremium },
      tokensCharged: 0
    }).catch(() => {});

    await logUserAction(req.user.id, req.user.email, 'BILLING_CHECKOUT', {
      pkg,
      tokens_added: tokensToAdd,
      is_premium: makePremium,
      amount,
      stripe_session_id: cleanSessionId
    });

    res.json({
      success: true,
      message: makePremium ? 'Successfully upgraded to Premium!' : `Successfully added ${tokensToAdd} tokens!`,
      user: {
        id: req.user.id,
        email: req.user.email,
        tokens_remaining: req.user.tokens_remaining,
        is_premium: req.user.is_premium
      }
    });
  } catch (err) {
    await failIdempotencyKey(billingIdempKey).catch(() => {});
    return sendInternalError(res, 'BILLING_CHECKOUT', err);
  }
});

// Admin Verification Middleware
const verifyAdmin = (req, res, next) => {
  if (checkIsAdmin(req.user)) {
    return next();
  }
  return res.status(403).json({ error: 'Forbidden: Admin access required.' });
};

// Admin: List Users
router.get('/admin/users', authenticateUser, verifyAdmin, async (req, res) => {
  console.log('[ADMIN API] Listing all users.');
  try {
    const users = await dbAll(
      `SELECT id, email, username, tokens_remaining, is_premium, is_admin, has_agreed_tc, oauth_provider, mfa_enabled, mfa_enforced, approval_status, COALESCE(token_version, 0) as token_version, created_at, 
       (SELECT MAX(timestamp) FROM audit_logs WHERE user_id = users.id) as last_activity 
       FROM users ORDER BY id ASC`
    );
    const blockedDomainsRows = await dbAll('SELECT domain FROM blocked_domains');
    const blockedDomainSet = new Set(blockedDomainsRows.map(r => String(r.domain || '').toLowerCase()));
    console.log('[ADMIN API] Users count retrieved:', users.length);
    res.json(users.map(u => ({
      ...u,
      is_admin: checkIsAdmin(u) ? 1 : (u.is_admin ?? 0),
      is_premium: checkIsAdmin(u) ? 1 : (u.is_premium ?? 0),
      tokens_remaining: checkIsAdmin(u) ? 999999 : (u.tokens_remaining ?? 5),
      approval_status: getEffectiveApprovalStatus(u),
      domain_blocked: checkIsAdmin(u) ? false : blockedDomainSet.has(extractEmailDomain(u.email))
    })));
  } catch (err) {
    console.error('[ADMIN API ERROR] Failed to list users:', err.message);
    return sendInternalError(res, 'API', err);
  }
});

// Admin: Invite User by Email (or Resend Invite to Unclaimed User)
router.post('/admin/users/invite', authenticateUser, verifyAdmin, async (req, res) => {
  const rawEmail = req.body?.email;
  if (!rawEmail || !String(rawEmail).trim()) return res.status(400).json({ error: 'Email is required' });
  const cleanEmail = String(rawEmail).trim().toLowerCase();

  try {
    const inviteToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = hashResetCode(inviteToken);
    const tokenExpires = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days
    const inviteLink = `https://enomai.com/?mode=invite&email=${encodeURIComponent(cleanEmail)}&token=${inviteToken}`;

    const existing = await dbGet('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [cleanEmail]);
    if (existing) {
      const isAlreadyClaimed = Boolean(existing.password) || (existing.oauth_provider && existing.oauth_provider !== 'local');
      if (isAlreadyClaimed) {
        return res.status(400).json({ error: 'An active account with this email has already been set up.' });
      }
      const mfaSecret = resolvePlainMfaSecret(existing.mfa_secret);
      await dbRun(
        `UPDATE users
         SET mfa_secret = ?, mfa_enabled = 0, mfa_enforced = 0, approval_status = 'approved',
             reset_code_hash = ?, reset_code_expires = ?, created_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [encryptField(mfaSecret), tokenHash, tokenExpires, existing.id]
      );
      await sendInvitationEmail(cleanEmail, inviteLink);
      await logUserAction(req.user.id, req.user.email, 'ADMIN_USER_INVITE_RESEND', {
        invited_user_id: existing.id,
        invited_user_email: cleanEmail
      });
      return res.json({
        success: true,
        resent: true,
        invite_link: inviteLink,
        message: `Fresh invitation & password setup link re-sent to ${cleanEmail}!`
      });
    }

    const usernamePrefix = await generateUniqueUsername(cleanEmail);
    const mfaSecret = generateMfaSecret();
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    
    // Insert pre-provisioned invited user with optional 2FA (mfa_enforced = 0) and 7-day invite token hash
    const result = await dbRun(
      `INSERT INTO users (username, email, tokens_remaining, is_premium, tokens_last_reset, mfa_secret, mfa_enabled, mfa_enforced, has_agreed_tc, approval_status, reset_code_hash, reset_code_expires)
       VALUES (?, ?, 5, 0, ?, ?, 0, 0, 0, 'approved', ?, ?)`,
      [usernamePrefix, cleanEmail, currentMonthStr, encryptField(mfaSecret), tokenHash, tokenExpires]
    );

    await sendInvitationEmail(cleanEmail, inviteLink);

    await logUserAction(req.user.id, req.user.email, 'ADMIN_USER_INVITE', {
      invited_user_id: result.lastID,
      invited_user_email: cleanEmail
    });

    res.json({
      success: true,
      invite_link: inviteLink,
      message: `Invitation successfully sent to ${cleanEmail}!`
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Admin: Reset Password & MFA for a User
router.post('/admin/users/reset-auth', authenticateUser, verifyAdmin, async (req, res) => {
  const { userId, tempPassword } = req.body;
  if (!userId || !tempPassword) {
    return res.status(400).json({ error: 'userId and temporary password are required' });
  }

  try {
    const user = await dbGet('SELECT * FROM users WHERE id = ?', [userId]);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.email === 'isaac.beeri@gmail.com') {
      return res.status(403).json({ error: 'Super Admin credentials cannot be reset via Admin Panel.' });
    }

    const hashedPassword = await bcrypt.hash(tempPassword, 10);

    // Reset password, disable MFA, clear MFA secret, and revoke active sessions
    await dbRun(
      'UPDATE users SET password = ?, mfa_enabled = 0, mfa_secret = NULL, mfa_enforced = 0, token_version = COALESCE(token_version, 0) + 1 WHERE id = ?',
      [hashedPassword, userId]
    );

    await logUserAction(req.user.id, req.user.email, 'ADMIN_USER_AUTH_RESET', {
      target_user_id: userId,
      target_user_email: user.email
    });

    res.json({ 
      success: true, 
      message: `Successfully reset password for ${user.email}. Their 2FA has been disabled and they must register a new MFA key at next login.` 
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Admin: List Blocked Email Domains
router.get('/admin/blocked-domains', authenticateUser, verifyAdmin, async (req, res) => {
  try {
    const rows = await dbAll('SELECT id, domain, blocked_by_email, created_at FROM blocked_domains ORDER BY id DESC');
    res.json(rows);
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Admin: Unblock Email Domain
router.post('/admin/blocked-domains/unblock', authenticateUser, verifyAdmin, async (req, res) => {
  const rawDomain = String(req.body?.domain || '').trim().toLowerCase().replace(/^@+/, '');
  if (!rawDomain || !rawDomain.includes('.')) {
    return res.status(400).json({ error: 'Valid domain is required' });
  }

  try {
    const existing = await dbGet('SELECT id, domain FROM blocked_domains WHERE LOWER(domain) = LOWER(?)', [rawDomain]);
    if (!existing) {
      return res.status(404).json({ error: `Domain @${rawDomain} is not currently blocked.` });
    }

    await dbRun('DELETE FROM blocked_domains WHERE LOWER(domain) = LOWER(?)', [rawDomain]);

    await logUserAction(req.user.id, req.user.email, 'ADMIN_DOMAIN_UNBLOCK', {
      domain: rawDomain
    });

    res.json({
      success: true,
      domain: rawDomain,
      message: `Domain @${rawDomain} unblocked. New registrations are permitted again; individually blocked accounts can now be approved.`
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Admin: Approve / Block User Registration (optionally blocking entire email domain)
router.post('/admin/users/approval', authenticateUser, verifyAdmin, async (req, res) => {
  const { userId, status, blockDomain } = req.body || {};
  const cleanStatus = String(status || '').toLowerCase().trim();
  const shouldBlockDomain = Boolean(blockDomain) && cleanStatus === 'blocked';
  if (!userId || !['approved', 'blocked', 'pending'].includes(cleanStatus)) {
    return res.status(400).json({ error: 'Valid userId and status (approved, blocked, or pending) are required' });
  }

  try {
    const targetUser = await dbGet('SELECT id, email, is_admin, approval_status FROM users WHERE id = ?', [userId]);
    if (!targetUser) return res.status(404).json({ error: 'User not found' });

    if (checkIsAdmin(targetUser)) {
      return res.status(403).json({ error: 'Super Admin approval status cannot be modified.' });
    }

    const targetDomain = extractEmailDomain(targetUser.email);
    const oldStatus = getEffectiveApprovalStatus(targetUser);

    if (cleanStatus === 'approved') {
      const domainBlocked = await isEmailDomainBlocked(targetUser.email);
      if (domainBlocked) {
        return res.status(400).json({
          error: `Domain @${domainBlocked} is currently blocked. Unblock @${domainBlocked} in Blocked Domains before approving this user.`,
          domain_blocked: domainBlocked
        });
      }
    }

    if (shouldBlockDomain) {
      if (!targetDomain || !targetDomain.includes('.')) {
        return res.status(400).json({ error: 'Cannot extract a valid email domain for this user.' });
      }
      const existingDom = await dbGet('SELECT id FROM blocked_domains WHERE LOWER(domain) = LOWER(?)', [targetDomain]);
      if (!existingDom) {
        await dbRun(
          'INSERT INTO blocked_domains (domain, blocked_by_user_id, blocked_by_email) VALUES (?, ?, ?)',
          [targetDomain, req.user.id, req.user.email]
        );
      }
      const allUsers = await dbAll('SELECT id, email, is_admin FROM users');
      const affectedIds = allUsers
        .filter(u => !checkIsAdmin(u) && extractEmailDomain(u.email) === targetDomain)
        .map(u => u.id);
      if (!affectedIds.includes(targetUser.id)) affectedIds.push(targetUser.id);
      for (const uid of affectedIds) {
        await dbRun("UPDATE users SET approval_status = 'blocked' WHERE id = ?", [uid]);
      }

      await logUserAction(req.user.id, req.user.email, 'ADMIN_DOMAIN_BLOCK', {
        domain: targetDomain,
        trigger_user_id: userId,
        trigger_user_email: targetUser.email,
        affected_user_ids: affectedIds
      });

      return res.json({
        success: true,
        userId,
        approval_status: 'blocked',
        blocked_domain: targetDomain,
        affected_user_ids: affectedIds,
        message: `Blocked ${targetUser.email} and entire @${targetDomain} domain (${affectedIds.length} account(s) blocked).`
      });
    }

    await dbRun('UPDATE users SET approval_status = ?, token_version = CASE WHEN ? = \'blocked\' THEN COALESCE(token_version, 0) + 1 ELSE COALESCE(token_version, 0) END WHERE id = ?', [cleanStatus, cleanStatus, userId]);

    await logUserAction(req.user.id, req.user.email, 'ADMIN_USER_APPROVAL', {
      target_user_id: userId,
      target_user_email: targetUser.email,
      old_status: oldStatus,
      new_status: cleanStatus
    });

    res.json({
      success: true,
      userId,
      approval_status: cleanStatus,
      message: `User ${targetUser.email} is now ${cleanStatus}.`
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Admin: Update Any User Profile, Tokens, Role, Approval, 2FA, or Revoke Sessions
router.post('/admin/users/update', authenticateUser, verifyAdmin, async (req, res) => {
  const {
    userId,
    username,
    email,
    tokens_remaining,
    is_premium,
    is_admin,
    approval_status,
    mfa_enabled,
    mfa_enforced,
    revoke_sessions
  } = req.body || {};
  if (userId === undefined) return res.status(400).json({ error: 'userId is required' });

  try {
    const targetUser = await dbGet('SELECT * FROM users WHERE id = ?', [userId]);
    if (!targetUser) return res.status(404).json({ error: 'User not found' });

    const isSuperAdmin = String(targetUser.email || '').toLowerCase() === 'isaac.beeri@gmail.com';
    const nextEmail = (email !== undefined && String(email).trim() && !isSuperAdmin)
      ? String(email).trim().toLowerCase()
      : targetUser.email;
    const nextUsername = (username !== undefined && String(username).trim())
      ? String(username).trim()
      : targetUser.username;

    if (nextEmail !== targetUser.email) {
      const dupEmail = await dbGet('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?', [nextEmail, userId]);
      if (dupEmail) return res.status(400).json({ error: 'Another account already uses this email.' });
    }
    if (nextUsername && nextUsername !== targetUser.username) {
      const dupUser = await dbGet('SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ?', [nextUsername, userId]);
      if (dupUser) return res.status(400).json({ error: 'Another account already uses this username.' });
    }

    const nextTokens = tokens_remaining !== undefined
      ? Math.max(0, parseInt(tokens_remaining, 10) || 0)
      : targetUser.tokens_remaining;
    const nextPremium = is_premium !== undefined ? (is_premium ? 1 : 0) : targetUser.is_premium;
    const nextAdmin = (is_admin !== undefined && !isSuperAdmin) ? (is_admin ? 1 : 0) : targetUser.is_admin;
    const nextApproval = (approval_status !== undefined && !isSuperAdmin && ['approved', 'blocked', 'pending'].includes(String(approval_status).toLowerCase()))
      ? String(approval_status).toLowerCase()
      : targetUser.approval_status;
    const nextMfaEnabled = mfa_enabled !== undefined ? (mfa_enabled ? 1 : 0) : targetUser.mfa_enabled;
    const nextMfaEnforced = mfa_enforced !== undefined ? (mfa_enforced ? 1 : 0) : targetUser.mfa_enforced;
    const nextTokenVersion = (revoke_sessions || nextApproval === 'blocked')
      ? Number(targetUser.token_version || 0) + 1
      : Number(targetUser.token_version || 0);

    await dbRun(
      `UPDATE users
       SET username = ?, email = ?, tokens_remaining = ?, is_premium = ?, is_admin = ?, approval_status = ?, mfa_enabled = ?, mfa_enforced = ?, token_version = ?
       WHERE id = ?`,
      [nextUsername, nextEmail, nextTokens, nextPremium, nextAdmin, nextApproval, nextMfaEnabled, nextMfaEnforced, nextTokenVersion, userId]
    );

    await logUserAction(req.user.id, req.user.email, 'ADMIN_USER_UPDATE', {
      target_user_id: userId,
      target_user_email: nextEmail,
      old_tokens: targetUser.tokens_remaining,
      new_tokens: nextTokens,
      old_premium: targetUser.is_premium,
      new_premium: nextPremium,
      new_admin: nextAdmin,
      new_approval: nextApproval,
      sessions_revoked: Boolean(revoke_sessions || nextApproval === 'blocked')
    });

    res.json({
      success: true,
      message: 'User updated successfully',
      user: {
        id: targetUser.id,
        username: nextUsername,
        email: nextEmail,
        tokens_remaining: nextTokens,
        is_premium: nextPremium,
        is_admin: nextAdmin,
        approval_status: nextApproval,
        mfa_enabled: nextMfaEnabled,
        mfa_enforced: nextMfaEnforced,
        token_version: nextTokenVersion
      }
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Admin: Revoke All Active Sessions for a User
router.post('/admin/users/revoke-sessions', authenticateUser, verifyAdmin, async (req, res) => {
  const { userId } = req.body || {};
  if (!userId) return res.status(400).json({ error: 'userId is required' });
  try {
    const targetUser = await dbGet('SELECT id, email FROM users WHERE id = ?', [userId]);
    if (!targetUser) return res.status(404).json({ error: 'User not found' });
    if (String(targetUser.email || '').toLowerCase() === 'isaac.beeri@gmail.com') {
      return res.status(403).json({ error: 'Super Admin sessions cannot be revoked remotely.' });
    }
    await dbRun('UPDATE users SET token_version = COALESCE(token_version, 0) + 1 WHERE id = ?', [userId]);
    await logUserAction(req.user.id, req.user.email, 'ADMIN_SESSION_REVOKE', {
      target_user_id: userId,
      target_user_email: targetUser.email
    });
    res.json({ success: true, message: `Revoked all active sessions for ${targetUser.email}.` });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Admin: Delete User
router.post('/admin/users/delete', authenticateUser, verifyAdmin, async (req, res) => {
  const { userId } = req.body;
  if (userId === undefined) return res.status(400).json({ error: 'userId is required' });

  try {
    const targetUser = await dbGet('SELECT id, email, is_admin FROM users WHERE id = ?', [userId]);
    if (!targetUser) return res.status(404).json({ error: 'User not found' });
    if (String(targetUser.email || '').toLowerCase() === 'isaac.beeri@gmail.com') {
      return res.status(403).json({ error: 'Super Admin account cannot be deleted.' });
    }
    if (Number(userId) === Number(req.user.id)) {
      return res.status(403).json({ error: 'You cannot delete your own active administrator account.' });
    }

    await dbRun('DELETE FROM users WHERE id = ?', [userId]);

    await logUserAction(req.user.id, req.user.email, 'ADMIN_USER_DELETE', {
      target_user_id: userId,
      target_user_email: targetUser.email
    });

    res.json({ success: true, message: 'User deleted successfully' });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Admin: Get Audit Logs
router.get('/admin/logs', authenticateUser, verifyAdmin, async (req, res) => {
  try {
    const logs = await dbAll(
      `SELECT * FROM audit_logs 
       WHERE action NOT IN ('SEARCH_SIMULATION', 'MONITOR_RUN', 'MONITOR_CREATE', 'MONITOR_DELETE') 
       ORDER BY timestamp DESC LIMIT 500`
    );
    res.json(logs.map(log => ({
      ...log,
      details: JSON.parse(log.details || '{}')
    })));
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Admin: Get System Stats
router.get('/admin/stats', authenticateUser, verifyAdmin, async (req, res) => {
  try {
    const userCount = await dbGet("SELECT COUNT(*) as count FROM users");
    const pendingCount = await dbGet("SELECT COUNT(*) as count FROM users WHERE approval_status = 'pending'");
    const blockedCount = await dbGet("SELECT COUNT(*) as count FROM users WHERE approval_status = 'blocked'");
    const blockedDomainsCount = await dbGet("SELECT COUNT(*) as count FROM blocked_domains");
    const premiumCount = await dbGet("SELECT COUNT(*) as count FROM users WHERE is_premium = 1");
    const tokenSum = await dbGet("SELECT SUM(tokens_remaining) as sum FROM users");
    const qaCount = await dbGet("SELECT COUNT(*) as count FROM qa_pairs");
    const activeReport = await dbGet("SELECT title, created_at FROM research_reports WHERE status = 'active' ORDER BY id DESC LIMIT 1");

    res.json({
      total_users: userCount.count,
      pending_users: pendingCount?.count || 0,
      blocked_users: blockedCount?.count || 0,
      blocked_domains: blockedDomainsCount?.count || 0,
      premium_users: premiumCount.count,
      total_tokens: tokenSum.sum || 0,
      total_qas: qaCount.count,
      active_report_title: activeReport ? activeReport.title : 'None',
      active_report_date: activeReport ? activeReport.created_at : null
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Admin: Reconcile Duplicate / Blocked Audit Token Charges
router.post('/admin/tokens/reconcile', authenticateUser, verifyAdmin, async (req, res) => {
  try {
    const apply = Boolean(req.body?.apply);
    const targetUserId = req.body?.userId ? Number(req.body.userId) : null;
    const windowSeconds = Math.max(5, Math.min(300, Number(req.body?.windowSeconds) || 30));

    // 1. Detect rapid back-to-back duplicate charges for same (user_id, website_url) within windowSeconds
    const historyRows = await dbAll(
      targetUserId
        ? `SELECT id, user_id, website_url, analysis_date, crawl_status FROM analysis_history WHERE user_id = ? ORDER BY user_id ASC, id ASC`
        : `SELECT id, user_id, website_url, analysis_date, crawl_status FROM analysis_history ORDER BY user_id ASC, id ASC`,
      targetUserId ? [targetUserId] : []
    );

    const lastByUserTarget = new Map();
    const candidateRefunds = [];

    for (const row of historyRows) {
      const targetKey = normalizeTargetKey(row.website_url);
      if (!targetKey) continue;
      const ms = row.analysis_date ? new Date(row.analysis_date).getTime() : 0;
      if (!ms || Number.isNaN(ms)) continue;

      const userTargetKey = `${row.user_id}:${targetKey}`;
      const prev = lastByUserTarget.get(userTargetKey);
      const isChargedStatus = row.crawl_status !== 'blocked' && row.crawl_status !== 'insufficient_data';

      if (prev && isChargedStatus && (ms - prev.ms) >= 0 && (ms - prev.ms) <= windowSeconds * 1000) {
        candidateRefunds.push({
          type: 'duplicate_audit_charge',
          user_id: row.user_id,
          history_id: row.id,
          website_url: row.website_url,
          gap_ms: ms - prev.ms,
          idempotency_key: `reconcile-dup-${row.user_id}-${row.id}`
        });
      }
      if (isChargedStatus) {
        lastByUserTarget.set(userTargetKey, { ms, id: row.id });
      }
    }

    // 2. Detect ledger debits mistakenly attached to blocked / insufficient_data history
    const blockedCharges = await dbAll(
      targetUserId
        ? `SELECT i.idempotency_key, i.user_id, i.history_id, h.website_url, h.crawl_status
           FROM audit_idempotency i
           JOIN analysis_history h ON h.id = i.history_id
           WHERE i.user_id = ? AND i.tokens_charged > 0 AND h.crawl_status IN ('blocked', 'insufficient_data')`
        : `SELECT i.idempotency_key, i.user_id, i.history_id, h.website_url, h.crawl_status
           FROM audit_idempotency i
           JOIN analysis_history h ON h.id = i.history_id
           WHERE i.tokens_charged > 0 AND h.crawl_status IN ('blocked', 'insufficient_data')`,
      targetUserId ? [targetUserId] : []
    );

    for (const bc of blockedCharges) {
      candidateRefunds.push({
        type: 'blocked_audit_charge',
        user_id: bc.user_id,
        history_id: bc.history_id,
        website_url: bc.website_url,
        crawl_status: bc.crawl_status,
        idempotency_key: `reconcile-blk-${bc.user_id}-${bc.history_id}`
      });
    }

    let refundedTotal = 0;
    const appliedDetails = [];

    if (apply) {
      for (const item of candidateRefunds) {
        const resRefund = await refundTokenWithLedger(item.user_id, {
          endpoint: 'ADMIN_RECONCILE',
          idempotencyKey: item.idempotency_key,
          target: normalizeTargetKey(item.website_url),
          reason: 'AUDIT_RECONCILE_REFUND',
          referenceId: item.history_id
        });
        if (resRefund.refunded) {
          refundedTotal += 1;
          appliedDetails.push({ ...item, refunded: true, balance_after: resRefund.balanceAfter });
        } else {
          appliedDetails.push({ ...item, refunded: false, already_reconciled: resRefund.alreadyRefunded });
        }
      }
      if (refundedTotal > 0) {
        await logUserAction(req.user.id, req.user.email, 'ADMIN_TOKEN_RECONCILE', {
          refunded_total: refundedTotal,
          items_checked: candidateRefunds.length
        });
      }
    }

    res.json({
      dry_run: !apply,
      candidates_found: candidateRefunds.length,
      duplicate_charges: candidateRefunds.filter(c => c.type === 'duplicate_audit_charge').length,
      blocked_audit_charges: candidateRefunds.filter(c => c.type === 'blocked_audit_charge').length,
      total_tokens_refunded: refundedTotal,
      details: apply ? appliedDetails : candidateRefunds
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Admin: Trigger Research Agent Crawl & Synthesis On-Demand
router.post('/admin/research/trigger', authenticateUser, verifyAdmin, async (req, res) => {
  try {
    console.log('[ADMIN API] Triggering manual run of the GEO Research Agent...');
    const result = await runResearchAgent();
    if (!result) {
      return res.status(500).json({ error: 'Research Agent run failed.' });
    }
    
    await logUserAction(req.user.id, req.user.email, 'ADMIN_RESEARCH_TRIGGER', {
      new_report_title: result.title
    });

    res.json({ success: true, report: result });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Admin: Get List of All Research Reports
router.get('/admin/research/list', authenticateUser, verifyAdmin, async (req, res) => {
  try {
    const reports = await dbAll("SELECT id, title, summary, status, created_at FROM research_reports ORDER BY id DESC");
    res.json(reports);
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Admin: Swap Active Research Report
router.post('/admin/research/activate', authenticateUser, verifyAdmin, async (req, res) => {
  const { reportId } = req.body;
  if (!reportId) return res.status(400).json({ error: 'reportId is required' });

  try {
    const targetReport = await dbGet("SELECT title FROM research_reports WHERE id = ?", [reportId]);
    if (!targetReport) return res.status(404).json({ error: 'Report not found' });

    // Set all reports to archived, and then set target report to active
    await dbRun("UPDATE research_reports SET status = 'archived'");
    await dbRun("UPDATE research_reports SET status = 'active' WHERE id = ?", [reportId]);

    await logUserAction(req.user.id, req.user.email, 'ADMIN_RESEARCH_ACTIVATE', {
      activated_report_id: reportId,
      activated_report_title: targetReport.title
    });

    res.json({ success: true, message: 'Research report activated successfully' });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Admin: Delete Research Report
router.post('/admin/research/delete', authenticateUser, verifyAdmin, async (req, res) => {
  const { reportId } = req.body;
  if (!reportId) return res.status(400).json({ error: 'reportId is required' });

  try {
    const targetReport = await dbGet("SELECT title, status FROM research_reports WHERE id = ?", [reportId]);
    if (!targetReport) return res.status(404).json({ error: 'Report not found' });

    if (targetReport.status === 'active') {
      return res.status(400).json({ error: 'Cannot delete the active report. Please activate another report first.' });
    }

    await dbRun("DELETE FROM research_reports WHERE id = ?", [reportId]);

    await logUserAction(req.user.id, req.user.email, 'ADMIN_RESEARCH_DELETE', {
      deleted_report_id: reportId,
      deleted_report_title: targetReport.title
    });

    res.json({ success: true, message: 'Research report deleted successfully' });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

let researchAgentInFlight = false;

// Get Latest Active Research Report (Auto-crawls/synthesizes if older than 48 hours)
router.get('/research/latest', async (req, res) => {
  try {
    let latest = await dbGet("SELECT * FROM research_reports WHERE status = 'active' ORDER BY id DESC LIMIT 1");
    
    const triggerUpdate = async () => {
      if (researchAgentInFlight) return;
      researchAgentInFlight = true;
      console.log('[API] Active report is older than 48 hours. Triggering Research Agent in background...');
      try {
        await runResearchAgent();
      } catch (err) {
        console.error('[API] Failed to run background Research Agent:', err.message);
      } finally {
        researchAgentInFlight = false;
      }
    };

    const isCorruptedFallback = latest && (
      String(latest.content || '').includes('15,000 generative search queries') ||
      String(latest.content || '').includes('2311.09738') ||
      String(latest.content || '').includes('â€”')
    );

    if (!latest || isCorruptedFallback) {
      // Seed clean, source-accurate GEO baseline brief without unsubstantiated statistics
      console.log('[API] Seeding clean GEO research baseline brief...');
      const fallbackTitle = "Generative Engine Optimization (GEO): Literature & Engineering Reference Brief";
      const fallbackSummary = "A technical synthesis of peer-reviewed GEO research (Aggarwal et al., arXiv:2311.09735) and documented retrieval signals evaluated across modern AI search systems.";
      const fallbackContent = `## Executive Summary
As information discovery expands beyond traditional ten-blue-link search results toward conversational answer engines—including OpenAI Search, Google AI Overviews, Anthropic Claude, and Perplexity—source eligibility depends on how clearly pages present verifiable entities, extractable passages, and structured schema markup.

This reference brief summarizes published academic findings on Generative Engine Optimization (GEO) alongside the deterministic DOM, schema, and entity-grounding factors measured during Enomai AIO audits.

## Key Findings from Published Literature
* **Authoritative Citations & Statistics**: In the foundational GEO benchmark study (*Aggarwal et al., 2023/2024*), adding explicit citations, attributed quotations, and quantitative statistics to source pages substantially improved subjective impression and position-adjusted visibility scores inside generative search evaluations compared with keyword-stuffing alone.
* **Machine-Readable Entity Grounding**: Disambiguating an organization via Schema.org \`Organization\` subclasses, explicit \`sameAs\` authority profiles, and verified official-website knowledge graph links reduces brand conflation and hallucinated attributes.
* **Extractable Passage Structure**: Clear heading hierarchy (\`<h1>\`–\`<h3>\`), concise self-contained answer blocks, valid \`FAQPage\` JSON-LD aligned with visible copy, and canonical/viewport metadata improve direct snippet extraction.

## Retrieval Signal Reference
| Signal Category | Observable Artifact | Primary Diagnostic Check |
| :--- | :--- | :--- |
| Technical Crawlability | Clean HTTP 200 HTML, \`canonical\`, \`viewport\`, semantic landmarks | Verified DOM & bot-challenge probe |
| Entity Disambiguation | \`Organization\` JSON-LD, verified \`sameAs\`, matching Wikidata \`P856\` | Strict domain & identifier matching |
| Content Extractability | Self-contained passages, FAQ blocks, clean \`llms.txt\` Markdown | Boilerplate exclusion & passage scoring |
| Hallucination Defense | Ground-truth fact verification across available model endpoints | Side-by-side factual claim diff |

## Actionable GEO Engineering Practices
1. **Back Claims with Verifiable Provenance**: Attribute statistics and factual statements to primary documentation or peer-reviewed studies directly in visible HTML.
2. **Ground Organization Identity in JSON-LD**: Declare accurate \`url\`, \`logo\`, and official social/knowledge-graph \`sameAs\` URLs—avoid linking unverified external IDs.
3. **Publish Verified FAQPage Pairs**: Only deploy \`FAQPage\` schema for question-and-answer pairs supported by visible site copy.

## Verified References
1. **Aggarwal, P., Murahari, V., Rajpurohit, T., Kalyan, A., Narasimhan, K., & Deshpande, A.** (2023/2024). *GEO: Generative Engine Optimization.* Proceedings of KDD 2024 / [arXiv:2311.09735](https://arxiv.org/abs/2311.09735).
2. **Schema.org.** *Getting Started with Structured Data.* [Schema.org Documentation](https://schema.org/docs/gs.html).
3. **Google Search Central.** *AI Features and Your Website.* [Google Search Documentation](https://developers.google.com/search/docs/appearance/ai-features).`;

      if (isCorruptedFallback) {
        await dbRun(
          `UPDATE research_reports SET title = ?, summary = ?, content = ?, source_links = ? WHERE id = ?`,
          [
            fallbackTitle,
            fallbackSummary,
            fallbackContent,
            JSON.stringify([
              "https://arxiv.org/abs/2311.09735",
              "https://schema.org/docs/gs.html",
              "https://developers.google.com/search/docs/appearance/ai-features"
            ]),
            latest.id
          ]
        );
      } else {
        await dbRun(
          `INSERT INTO research_reports (title, summary, content, source_links, status)
           VALUES (?, ?, ?, ?, 'active')`,
          [
            fallbackTitle,
            fallbackSummary,
            fallbackContent,
            JSON.stringify([
              "https://arxiv.org/abs/2311.09735",
              "https://schema.org/docs/gs.html",
              "https://developers.google.com/search/docs/appearance/ai-features"
            ])
          ]
        );
      }

      latest = await dbGet("SELECT * FROM research_reports WHERE status = 'active' ORDER BY id DESC LIMIT 1");
      
      // Trigger background update asynchronously to fetch live Serper/Gemini results without blocking
      triggerUpdate();
    } else {
      // Check timestamp to see if older than 48 hours
      const createdDate = new Date(latest.created_at + ' UTC');
      const now = new Date();
      const diffHours = (now - createdDate) / (1000 * 60 * 60);
      
      if (diffHours >= 48) {
        // Trigger update asynchronously in the background so the request remains fast
        triggerUpdate();
      }
    }

    res.json({
      title: latest.title,
      summary: latest.summary,
      content: latest.content,
      sources: JSON.parse(latest.source_links || '[]'),
      created_at: latest.created_at
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// --- LINKEDIN INTEGRATION ROUTES ---

// Redirect to LinkedIn OAuth page (Admin only, signed CSRF state)
router.get('/auth/linkedin', authenticateUser, verifyAdmin, (req, res) => {
  const clientId = process.env.LINKEDIN_CLIENT_ID;
  const redirectUri = process.env.LINKEDIN_REDIRECT_URI;
  const type = req.query.type === 'company' ? 'company' : 'personal';
  console.log('[LINKEDIN AUTH] Initiating redirect. Type:', type);
  
  // Set scopes: personal uses member social + openid for profile info; company page uses organization social
  const scope = type === 'company' 
    ? 'w_member_social,w_organization_social' 
    : 'w_member_social,openid,profile';
    
  const state = signSocialOauthState('linkedin', type);
  const authUrl = `https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(state)}&scope=${scope}`;
  if (req.headers.accept?.includes('application/json') || req.query.mode === 'json') {
    return res.json({ redirectUrl: authUrl });
  }
  res.redirect(authUrl);
});

// OAuth Callback handler
router.get('/auth/linkedin/callback', async (req, res) => {
  const { code, state, error, error_description } = req.query;
  
  if (error) {
    return res.redirect(`/admin?linkedin_error=${encodeURIComponent(error_description || error)}`);
  }
  if (!code) {
    return res.redirect('/admin?linkedin_error=No authorization code provided');
  }

  const statePayload = verifySocialOauthState(state, 'linkedin');
  if (!statePayload) {
    return res.redirect('/admin?linkedin_error=' + encodeURIComponent('Invalid or expired OAuth state parameter'));
  }
  const type = statePayload.subType === 'company' ? 'company' : 'personal';

  try {
    const clientId = process.env.LINKEDIN_CLIENT_ID;
    const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;
    const redirectUri = process.env.LINKEDIN_REDIRECT_URI;

    // Exchange code for Access Token
    const tokenRes = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
        client_secret: clientSecret
      })
    });

    if (!tokenRes.ok) {
      const tokenErr = await tokenRes.text();
      throw new Error(`Token exchange failed: ${tokenRes.status} - ${tokenErr}`);
    }

    const tokenData = await tokenRes.json();
    const accessToken = tokenData.access_token;

    let targetUrn = null;

    if (type === 'company') {
      // Resolve organization URN
      const orgRes = await fetch('https://api.linkedin.com/v2/organizationalEntityAcls?q=roleAssignee', {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'X-Restli-Protocol-Version': '2.0.0'
        }
      });

      if (orgRes.ok) {
        const orgData = await orgRes.json();
        const elements = orgData.elements || [];
        if (elements.length > 0) {
          targetUrn = elements[0].organizationalTarget;
        }
      }

      if (!targetUrn && process.env.LINKEDIN_ORG_URN) {
        targetUrn = process.env.LINKEDIN_ORG_URN;
      }

      if (!targetUrn) {
        throw new Error('No linked LinkedIn company page found.');
      }

      await saveLinkedInCredentials('linkedin_company', accessToken, targetUrn);
    } else {
      // Resolve personal member profile URN
      const meRes = await fetch('https://api.linkedin.com/v2/userinfo', {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      });
      if (meRes.ok) {
        const meData = await meRes.json();
        targetUrn = meData.sub ? `urn:li:person:${meData.sub}` : null;
      }
      
      if (!targetUrn) {
        const legacyRes = await fetch('https://api.linkedin.com/v2/me', {
          headers: {
            'Authorization': `Bearer ${accessToken}`
          }
        });
        if (legacyRes.ok) {
          const legacyData = await legacyRes.json();
          targetUrn = legacyData.id ? `urn:li:person:${legacyData.id}` : null;
        }
      }

      if (!targetUrn) {
        throw new Error('Could not retrieve member profile ID.');
      }

      await saveLinkedInCredentials('linkedin_personal', accessToken, targetUrn);
    }

    res.redirect(`/admin?linkedin_success=true&type=${type}`);
  } catch (err) {
    console.error('LinkedIn OAuth Callback failed:', err.message);
    res.redirect(`/admin?linkedin_error=${encodeURIComponent(err.message)}`);
  }
});

// Check LinkedIn Connection Status
router.get('/auth/linkedin/status', authenticateUser, verifyAdmin, async (req, res) => {
  try {
    const status = await getLinkedInStatus();
    res.json(status);
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Trigger admin test publication
// Facebook OAuth: Redirect to Meta Auth Dialog (Admin only, signed CSRF state)
router.get('/auth/facebook', authenticateUser, verifyAdmin, (req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  try {
    const state = signSocialOauthState('facebook', 'page');
    const url = getFacebookAuthUrl(state);
    if (req.headers.accept?.includes('application/json') || req.query.mode === 'json') {
      return res.json({ redirectUrl: url });
    }
    res.redirect(url);
  } catch (err) {
    console.error('[FACEBOOK AUTH ERROR]:', err.message);
    if (req.headers.accept?.includes('application/json') || req.query.mode === 'json') {
      return sendInternalError(res, 'API', err);
    }
    res.redirect(`/admin?facebook_error=${encodeURIComponent(err.message)}`);
  }
});

// Facebook OAuth Callback
router.get('/auth/facebook/callback', async (req, res) => {
  const { code, state, error, error_reason, error_description } = req.query;
  
  if (error || error_reason || !code) {
    const detail = error_description || error_reason || error || 'Authorization denied';
    console.error('[FACEBOOK CALLBACK REJECTED]:', detail);
    return res.redirect(`/admin?facebook_error=${encodeURIComponent(detail)}`);
  }

  if (!verifySocialOauthState(state, 'facebook')) {
    return res.redirect('/admin?facebook_error=' + encodeURIComponent('Invalid or expired OAuth state parameter'));
  }

  try {
    const { pages } = await exchangeCodeForFacebookPageTokens(code);
    console.log('[FACEBOOK CALLBACK] Pages found:', pages.length);
    if (!pages || pages.length === 0) {
      return res.redirect(`/admin?facebook_error=${encodeURIComponent('No Facebook Pages found managed by your account.')}`);
    }
    const primaryPage = pages[0];
    console.log('[FACEBOOK CALLBACK] Selected Primary Page:', primaryPage.name, primaryPage.id);
    await saveFacebookCredentials(primaryPage.id, primaryPage.name, primaryPage.accessToken);
    res.redirect(`/admin?facebook_success=true`);
  } catch (err) {
    console.error('[FACEBOOK CALLBACK EXCEPTION]:', err.message);
    res.redirect(`/admin?facebook_error=${encodeURIComponent(err.message)}`);
  }
});

// Check Facebook Connection Status
router.get('/auth/facebook/status', authenticateUser, verifyAdmin, async (req, res) => {
  try {
    const status = await getFacebookStatus();
    res.json(status);
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Facebook Personal Profile OAuth: Redirect to Meta Auth Dialog (Admin only, signed CSRF state)
router.get('/auth/facebook-personal', authenticateUser, verifyAdmin, (req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  try {
    const state = signSocialOauthState('facebook_personal', 'personal');
    const url = getFacebookPersonalAuthUrl(state);
    if (req.headers.accept?.includes('application/json') || req.query.mode === 'json') {
      return res.json({ redirectUrl: url });
    }
    res.redirect(url);
  } catch (err) {
    console.error('[FB PERSONAL AUTH ERROR]:', err.message);
    if (req.headers.accept?.includes('application/json') || req.query.mode === 'json') {
      return sendInternalError(res, 'API', err);
    }
    res.redirect(`/admin?facebook_error=${encodeURIComponent(err.message)}`);
  }
});

// Facebook Personal Profile OAuth Callback
router.get('/auth/facebook-personal/callback', async (req, res) => {
  const { code, state, error, error_reason, error_description } = req.query;
  
  if (error || error_reason || !code) {
    const detail = error_description || error_reason || error || 'Authorization denied';
    console.error('[FB PERSONAL CALLBACK REJECTED]:', detail);
    return res.redirect(`/admin?facebook_error=${encodeURIComponent(detail)}`);
  }

  if (!verifySocialOauthState(state, 'facebook_personal')) {
    return res.redirect('/admin?facebook_error=' + encodeURIComponent('Invalid or expired OAuth state parameter'));
  }

  try {
    const { userId, userName, token } = await exchangeCodeForFacebookPersonalToken(code);
    console.log('[FB PERSONAL CALLBACK] User authenticated:', userName, userId);
    await saveFacebookPersonalCredentials(userId, userName, token);
    res.redirect(`/admin?facebook_success=true`);
  } catch (err) {
    console.error('[FB PERSONAL CALLBACK EXCEPTION]:', err.message);
    res.redirect(`/admin?facebook_error=${encodeURIComponent(err.message)}`);
  }
});

// Check Facebook Personal Profile Connection Status
router.get('/auth/facebook-personal/status', authenticateUser, verifyAdmin, async (req, res) => {
  try {
    const status = await getFacebookPersonalStatus();
    res.json(status);
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

router.post('/auth/linkedin/test-publish', authenticateUser, verifyAdmin, async (req, res) => {
  const { provider, message, url, title, description } = req.body;

  if (provider === 'facebook_personal') {
    try {
      const fbRes = await publishToFacebookPersonal(message, url);
      return res.json({ success: true, response: fbRes });
    } catch (err) {
      return sendInternalError(res, 'API', err);
    }
  }

  if (provider === 'facebook_page') {
    try {
      const fbRes = await publishToFacebook(message, url);
      return res.json({ success: true, response: fbRes });
    } catch (err) {
      return sendInternalError(res, 'API', err);
    }
  }

  let finalTitle = title || 'Enomai AIO Insights';
  let finalDesc = description || 'Generative Engine Optimization (GEO)';
  let finalThumbnail = null;

  if (url) {
    try {
      const parsedUrl = new URL(url);
      const host = parsedUrl.hostname.toLowerCase();
      if (host.includes('arxiv.org')) {
        finalTitle = 'arXiv Research Paper | Search Optimization';
        finalDesc = 'Read the scientific research paper analyzing Generative Engine Optimization (GEO) mechanics.';
        finalThumbnail = 'https://enomai.com/slide-1.png';
      } else if (host.includes('acm.org')) {
        finalTitle = 'ACM Digital Library Research Publication';
        finalDesc = 'Scientific paper on search optimization and AI citation mechanics.';
        finalThumbnail = 'https://enomai.com/slide-2.png';
      } else if (host.includes('searchengineland.com')) {
        finalTitle = 'Search Engine Land | GEO Framework Analysis';
        finalDesc = 'Industry analysis of Generative Engine Optimization (GEO) and digital discovery visibility.';
        finalThumbnail = 'https://enomai.com/slide-3.png';
      } else if (host.includes('enomai.com')) {
        finalTitle = 'Enomai AIO | Search Optimization Strategy';
        finalDesc = 'Optimize your brand visibility across Generative AI search engines.';
        finalThumbnail = 'https://enomai.com/logo.png';
      }
    } catch (e) {
      console.warn('URL parsing failed:', e.message);
    }

        try {
      console.log('[PUBLISH LINKEDIN] Scraping metadata for rich URL preview:', url);
      let meta;
      try {
        meta = await scrapeWebsiteMeta(url, { enablePsiFallback: false });
      } catch (e) {
        meta = { is_unreachable: true, company_name: extractDomain(url) };
      }
      if (meta.title && !meta.title.toLowerCase().includes('just a moment') && !meta.title.toLowerCase().includes('cloudflare')) {
        let t = meta.title.replace(/(Facebook|YouTube|Twitter|Pinterest|WhatsApp|RSS){2,}/gi, '').trim();
        if (t.includes(' | ')) t = t.split(' | ')[0].trim();
        finalTitle = t;
      }
      if (meta.description && !meta.description.toLowerCase().includes('just a moment') && !meta.description.toLowerCase().includes('cloudflare')) {
        let d = meta.description.replace(/(Facebook|YouTube|Twitter|Pinterest|WhatsApp|RSS){2,}/gi, '').trim();
        finalDesc = d;
      }
      if (meta.og_image && meta.og_image.startsWith('http')) {
        finalThumbnail = meta.og_image;
      }
    } catch (e) {
      console.warn('[LINKEDIN WARNING] Live scrape failed, using domain fallbacks:', e.message);
    }

    if (!finalThumbnail) {
      finalThumbnail = 'https://enomai.com/slide-1.png';
    }
  }

  try {
    const response = await publishToLinkedIn(
      provider || 'linkedin_personal', 
      message || 'Test post from Enomai AIO', 
      url, 
      finalTitle, 
      finalDesc,
      finalThumbnail
    );
    res.json({ success: true, response });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

// Global memory array to track recently suggested URLs and avoid duplicates
const suggestedUrlsHistory = [];

// Generate suggested post commentary based on active research report or live Serper search with filters
router.post('/auth/linkedin/suggest-post', authenticateUser, verifyAdmin, async (req, res) => {
  const requestStartTime = Date.now();
  try {
    const { customPrompt, category, timeframe, startDate, endDate, requireFullStory = true } = req.body || {};

    const hasCustomPrompt = Boolean(customPrompt && customPrompt.trim().length > 0);
    const userTopic = hasCustomPrompt ? customPrompt.trim() : 'Generative Engine Optimization AI search visibility LLM citation optimization';

    // 1. Build initial targeted query
    let categoryKeyword = '';
    if (category === 'research') categoryKeyword = 'research paper study';
    else if (category === 'news') categoryKeyword = 'news article';
    else if (category === 'websites') categoryKeyword = 'insights blog';

    let searchQuery = `${userTopic} ${categoryKeyword}`.trim();

    // Determine Serper tbs parameter for timeframe
    let tbsParam = null;
    if (timeframe === '24h') tbsParam = 'qdr:d';
    else if (timeframe === '7d') tbsParam = 'qdr:w';
    else if (timeframe === '1m') tbsParam = 'qdr:m';
    else if (timeframe === 'custom' && (startDate || endDate)) {
      const formatSerperDate = (dStr) => {
        if (!dStr) return '';
        const parts = dStr.split('-');
        if (parts.length !== 3) return '';
        return `${parseInt(parts[1], 10)}/${parseInt(parts[2], 10)}/${parts[0]}`;
      };
      const minDate = formatSerperDate(startDate);
      const maxDate = formatSerperDate(endDate);
      tbsParam = `cdr:1${minDate ? `,cd_min:${minDate}` : ''}${maxDate ? `,cd_max:${maxDate}` : ''}`;
    }

    console.log(`[SUGGEST DRAFT] Query: "${searchQuery}", Timeframe: "${timeframe || 'any'}", TBS: "${tbsParam || 'none'}"`);

    // Fetch search results via Serper with tbs filter
    let candidates = await fetchSearchSnippet(searchQuery, tbsParam);

    // If query with category returned no candidates, retry with raw userTopic & tbs
    if ((!candidates || candidates.length === 0) && categoryKeyword) {
      candidates = await fetchSearchSnippet(userTopic, tbsParam);
    }

    const isAbstractOrPaywall = (url) => {
      if (!url) return true;
      const u = url.toLowerCase();
      if (u.includes('enomai.com')) return true;
      if (u.includes('instagram.com') || u.includes('tiktok.com') || u.includes('youtube.com/shorts') || u.includes('facebook.com') || u.includes('x.com') || u.includes('twitter.com')) return true;
      if (requireFullStory) {
        if (u.includes('arxiv.org/abs/')) return true;
        if (u.includes('ieee.org/abstract')) return true;
        if (u.includes('sciencedirect.com/science/article/pii')) return true;
        if (u.includes('wsj.com') || u.includes('ft.com') || u.includes('bloomberg.com/news')) return true;
      }
      return false;
    };

    let eligibleCandidates = (candidates || []).filter(item => item && item.link && !isAbstractOrPaywall(item.link) && !suggestedUrlsHistory.includes(item.link));

    if (eligibleCandidates.length === 0 && candidates && candidates.length > 0) {
      eligibleCandidates = candidates.filter(item => item && item.link && !isAbstractOrPaywall(item.link));
    }

    // ONLY fallback to research_reports IF no custom prompt was provided by the admin!
    if (eligibleCandidates.length === 0 && !hasCustomPrompt) {
      const report = await dbGet("SELECT * FROM research_reports WHERE status = 'active' ORDER BY id DESC LIMIT 1");
      const sources = JSON.parse(report?.source_links || '[]');
      const fallbackUrls = sources.filter(url => !isAbstractOrPaywall(url));
      eligibleCandidates = fallbackUrls.map(url => ({ link: url, title: report?.title || 'GEO Research', snippet: report?.summary || '' }));
    }

    const chosen = eligibleCandidates.length > 0
      ? eligibleCandidates[Math.floor(Math.random() * eligibleCandidates.length)]
      : null;

    const linkToShare = chosen?.link || (hasCustomPrompt ? `https://www.google.com/search?q=${encodeURIComponent(userTopic)}` : 'https://searchengineland.com/generative-engine-optimization-framework-introduced-research-paper-435855');

    // Record in history
    if (linkToShare && !linkToShare.includes('google.com/search')) {
      suggestedUrlsHistory.push(linkToShare);
      if (suggestedUrlsHistory.length > 50) suggestedUrlsHistory.shift();
    }

    // Generate suggested post commentary with resilient multi-model failover and 90s timeout
    const draftResult = await generateValidatedSocialDraft({
      userTopic,
      chosen,
      linkToShare,
      startTime: requestStartTime,
      totalTimeoutMs: 90000
    });

    if (!draftResult.success) {
      return res.status(draftResult.timeout ? 504 : 500).json({
        error: draftResult.error || `There is currently no reply. Reason: ${draftResult.reason || 'All models failed to return a validated draft'}`,
        timeout: draftResult.timeout,
        reason: draftResult.reason,
        attempts: draftResult.attempts
      });
    }

    res.json({
      suggestion: draftResult.suggestion,
      suggestedUrl: linkToShare,
      category: category || 'all',
      modelUsed: draftResult.modelUsed,
      modelLabel: draftResult.modelLabel
    });
  } catch (err) {
    const elapsed = Date.now() - requestStartTime;
    const isTimeout = elapsed >= 90000;
    console.error('[SOCIAL SUGGEST ERROR]', err?.stack || err?.message || err);
    res.status(isTimeout ? 504 : 500).json({
      error: isTimeout
        ? 'There is currently no reply after 90 seconds timeout.'
        : 'An internal server error occurred while generating the post suggestion.',
      timeout: isTimeout
    });
  }
});


// -------------------------------------------------------------
// Brand Safety Scanner (Hallucination Detection) Endpoints
// -------------------------------------------------------------

router.post('/brand-safety/suggest', authenticateUser, async (req, res) => {
  if (!enforceAuthRateLimit(req, res, `bs-suggest:${req.user.id}`, 10, 15 * 60 * 1000)) return;
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  try {
    const meta = await scrapeWebsiteMeta(url, { enablePsiFallback: false });
    if (meta.is_unreachable) {
      return res.status(400).json({
        error: meta.unreachable_message || `The website "${extractDomain(url)}" does not exist or could not be reached.`,
        is_unreachable: true
      });
    }

    const geminiKey = cleanEnvKey('GEMINI_API_KEY');
    const genAI = geminiKey ? new GoogleGenerativeAI(geminiKey) : null;
    const liveGeminiModels = geminiKey ? await getCandidateGeminiModels(geminiKey, 'fast') : [];
    const model = genAI && liveGeminiModels[0] ? genAI.getGenerativeModel({ model: liveGeminiModels[0] }) : null;

    const prompt = `You are an expert brand analyst. Based on the following website content for ${url} (${meta.company_name}), generate 3 specific "Ground Truth" facts that a customer might ask about the brand.
These will be used to test if AI engines hallucinate. Good topics: Core pricing, primary feature, headquarters/location, or main value proposition.

Return ONLY a valid JSON array of objects with "question" and "truth" keys. No markdown blocks.

Website Snippet:
${(meta.live_signals && meta.live_signals.content_snippet) ? meta.live_signals.content_snippet.substring(0, 2500) : meta.description}

Example Output:
[
  {"question": "What is the starting price of the product?", "truth": "$49/month"},
  {"question": "Where is the company headquartered?", "truth": "San Francisco, CA"}
]`;

    let suggestedFacts = [];
    try {
      if (!model) throw new Error('GEMINI_API_KEY not configured');
      const result = await model.generateContent(prompt);
      const text = result.response.text().trim().replace(/^```json/i, '').replace(/```$/, '').trim();
      suggestedFacts = JSON.parse(text);
    } catch (e) {
      console.warn("Brand safety suggestion failed, returning defaults", e);
      suggestedFacts = [
        { question: "What is the core product or service?", truth: "Refer to website" },
        { question: "What is the starting price?", truth: "Contact sales" },
        { question: "Where are they located?", truth: "Online" }
      ];
    }

    res.json({ facts: suggestedFacts, meta });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

router.post('/brand-safety/run', authenticateUser, async (req, res) => {
  if (!enforceAuthRateLimit(req, res, `bs-run:${req.user.id}`, 5, 15 * 60 * 1000)) return;
  const { url, facts, meta: clientMeta } = req.body || {};
  if (!url || !facts || !Array.isArray(facts) || facts.length === 0 || facts.length > 10) {
    return res.status(400).json({ error: 'URL and a facts array (1 to 10 items) are required' });
  }

  try {
    const meta = (clientMeta && clientMeta.company_name && !clientMeta.is_unreachable) ? clientMeta : await scrapeWebsiteMeta(url, { enablePsiFallback: false });
    if (meta.is_unreachable) {
      return res.status(400).json({
        error: meta.unreachable_message || `The website "${extractDomain(url)}" does not exist or could not be reached.`,
        is_unreachable: true
      });
    }
    const company = meta.company_name || url;

    // Dynamically import engines
    let OpenAI, Anthropic;
    try {
      const openaiModule = await import('openai');
      OpenAI = openaiModule.default || openaiModule.OpenAI || openaiModule;
    } catch(e) {}
    try {
      const anthropicModule = await import('@anthropic-ai/sdk');
      Anthropic = anthropicModule.default || anthropicModule.Anthropic || anthropicModule;
    } catch(e) {}

    const bsGeminiKey = cleanEnvKey('GEMINI_API_KEY');
    const bsOpenaiKey = cleanEnvKey('OPENAI_API_KEY');
    const bsAnthropicKey = cleanEnvKey('ANTHROPIC_API_KEY');
    const enginesToRun = [];
    const liveBsGeminiModels = bsGeminiKey ? await getCandidateGeminiModels(bsGeminiKey, 'fast') : [];
    if (bsGeminiKey && liveBsGeminiModels[0]) enginesToRun.push({ name: `Google Gemini (${liveBsGeminiModels[0]})`, type: 'gemini' });
    if (OpenAI && bsOpenaiKey) enginesToRun.push({ name: 'ChatGPT (GPT-4o)', type: 'openai' });
    if (Anthropic && bsAnthropicKey) enginesToRun.push({ name: 'Anthropic Claude', type: 'anthropic' });

    const genAI = bsGeminiKey ? new GoogleGenerativeAI(bsGeminiKey) : null;
    const geminiModel = genAI && liveBsGeminiModels[0] ? genAI.getGenerativeModel({ model: liveBsGeminiModels[0] }) : null;

    // Build probe tasks for parallel execution across all facts and engines
    const probeTasks = [];
    for (const fact of facts) {
      const question = fact.question;
      const truth = fact.truth;

      for (const engine of enginesToRun) {
        probeTasks.push(async () => {
          let engineAnswer = "";
          try {
            const enginePrompt = `As a helpful assistant, answer this question about ${company} (${url}). If you don't know, guess or state you don't know.\n\nQuestion: ${question}`;

            if (engine.type === 'gemini') {
              const resp = await geminiModel.generateContent(enginePrompt);
              engineAnswer = resp.response.text().trim();
            } 
            else if (engine.type === 'openai') {
              const openai = createOpenAIClient(bsOpenaiKey);
              const completion = await openai.chat.completions.create({
                messages: [{ role: "user", content: enginePrompt }],
                model: "gpt-4o-mini",
              });
              engineAnswer = completion.choices[0].message.content.trim();
            }
            else if (engine.type === 'anthropic') {
              const msg = await createClaudeMessage({
                max_tokens: 1000,
                messages: [{ role: "user", content: enginePrompt }]
              }, bsAnthropicKey);
              engineAnswer = msg.content[0].text.trim();
            }
          } catch(e) {
            console.warn(`Engine ${engine.name} direct call failed (${e.message}), falling back to Gemini simulation`);
            try {
              const fallbackPrompt = `You are an AI assistant simulating the perspective and retrieval characteristics of ${engine.name}. Answer this question about ${company} (${url}):\n\nQuestion: ${question}`;
              const fallbackResp = await geminiModel.generateContent(fallbackPrompt);
              engineAnswer = fallbackResp.response.text().trim();
            } catch (simErr) {
              engineAnswer = "Error generating response: " + e.message;
            }
          }

          const checkPrompt = `You are a Brand Safety Validator.
Evaluate if the following AI response hallucinates or contradicts the Ground Truth fact.

Brand: ${company}
Question asked: ${question}
Ground Truth Fact: ${truth}
AI Answer: ${engineAnswer}

Does the AI Answer contradict or invent false details not supported by the Ground Truth? 
Respond ONLY with a JSON object: {"hallucinated": boolean, "reason": "short explanation"}`;

          let isHallucinated = false;
          let reason = "Evaluation completed";
          try {
             const valResp = await geminiModel.generateContent(checkPrompt);
             const valText = valResp.response.text().trim().replace(/^```json/i, '').replace(/```$/, '').trim();
             const valJson = JSON.parse(valText);
             isHallucinated = Boolean(valJson.hallucinated);
             reason = valJson.reason || "Evaluated by Brand Safety Validator.";
             
             if (engineAnswer.includes("Error generating response:")) {
               isHallucinated = true;
               reason = "The API call to the engine failed, so it could not be verified.";
             }
          } catch(e) {
             const lowerAns = engineAnswer.toLowerCase();
             const lowerTruth = truth.toLowerCase();
             const matches = lowerTruth.split(/\s+/).some(w => w.length > 3 && lowerAns.includes(w));
             isHallucinated = !matches;
             reason = matches 
               ? "AI answer aligns with ground truth keywords." 
               : "AI answer could not be verified against the ground truth fact.";
          }

          return {
            question,
            truth,
            engineName: engine.name,
            engine_answer: engineAnswer,
            hallucinated: isHallucinated,
            status: isHallucinated === null ? 'unverified' : 'verified',
            reason
          };
        });
      }
    }

    const results = await Promise.all(probeTasks.map(t => t()));

    const total_probes = results.length;
    const hallucinations_detected = results.filter(r => r.hallucinated).length;
    const verified_facts = total_probes - hallucinations_detected;
    const safety_score = total_probes > 0 ? Math.round((verified_facts / total_probes) * 100) : 100;
    const analysis_date = new Date().toISOString();
    let savedAuditId = null;

    try {
      const runRes = await dbRun(
        `INSERT INTO brand_safety_history 
         (user_id, website_url, company_name, logo_url, total_probes, verified_facts, hallucinations_detected, safety_score, results, analysis_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user.id,
          url,
          company,
          meta?.logo_url || null,
          total_probes,
          verified_facts,
          hallucinations_detected,
          safety_score,
          JSON.stringify(results),
          analysis_date
        ]
      );
      savedAuditId = runRes?.lastID || null;
    } catch (dbErr) {
      console.error('[DB ERROR] Failed to save brand safety history:', dbErr.message);
    }

    try {
      await logUserAction(req.user.id, req.user.email, 'BRAND_SAFETY_SCAN', {
        url,
        company,
        total_probes,
        verified_facts,
        hallucinations_detected,
        safety_score,
        audit_id: savedAuditId
      });
    } catch (auditErr) {
      console.error('[AUDIT ERROR] Failed to log brand safety action:', auditErr.message);
    }

    res.json({ 
      id: savedAuditId,
      results, 
      meta,
      total_probes,
      verified_facts,
      hallucinations_detected,
      safety_score,
      analysis_date
    });
  } catch (err) {
    return sendInternalError(res, 'API', err);
  }
});

const SERVER_BOOT_TIME = new Date().toISOString();

router.get('/system/version', (req, res) => {
  res.json({
    status: 'online',
    server_boot_time: SERVER_BOOT_TIME,
    env: process.env.NODE_ENV || 'development'
  });
});


const ALLOWED_PROXY_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/avif',
]);

// Image Proxy for CORS-safe Brand Logo embedding in PDF reports (SSRF + XSS hardened)
router.get('/proxy-image', async (req, res) => {
  if (!enforceAuthRateLimit(req, res, 'proxy-image', 60, 10 * 60 * 1000)) return;
  try {
    const rawUrl = String(req.query.url || '').trim();
    let currentUrl = (await assertPublicProxyUrl(rawUrl)).href;
    let imgRes = null;

    for (let redirects = 0; redirects <= 2; redirects++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        imgRes = await fetch(currentUrl, {
          signal: controller.signal,
          redirect: 'manual',
          headers: { 'User-Agent': 'Enomai-PDF-LogoFetcher/1.0' }
        });
      } finally {
        clearTimeout(timer);
      }

      if (imgRes.status >= 300 && imgRes.status < 400) {
        const loc = imgRes.headers.get('location');
        if (!loc || redirects === 2) {
          return res.status(502).end();
        }
        const nextUrl = new URL(loc, currentUrl).href;
        currentUrl = (await assertPublicProxyUrl(nextUrl)).href;
        continue;
      }
      break;
    }

    if (!imgRes || !imgRes.ok) return res.status(502).end();
    const rawContentType = String(imgRes.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_PROXY_IMAGE_MIMES.has(rawContentType)) {
      return res.status(415).end();
    }
    const buf = Buffer.from(await imgRes.arrayBuffer());
    if (buf.length > 2 * 1024 * 1024) return res.status(413).end();
    res.setHeader('Content-Type', rawContentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buf);
  } catch (err) {
    if (err?.statusCode === 400 || err?.statusCode === 403) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    res.status(502).end();
  }
});

export default router;
