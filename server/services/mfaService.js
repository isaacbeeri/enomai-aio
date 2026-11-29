import crypto from 'crypto';

// Bounded in-memory TOTP replay-prevention cache (key: sha256(secret):stepCounter -> expiresAtMs)
const usedTotpSteps = new Map();
const TOTP_REPLAY_TTL_MS = 120 * 1000;

function pruneUsedTotpSteps(now) {
  if (usedTotpSteps.size <= 5000) return;
  for (const [k, exp] of usedTotpSteps.entries()) {
    if (exp <= now) usedTotpSteps.delete(k);
  }
  if (usedTotpSteps.size > 5000) {
    const excess = usedTotpSteps.size - 5000;
    let i = 0;
    for (const k of usedTotpSteps.keys()) {
      usedTotpSteps.delete(k);
      if (++i >= excess) break;
    }
  }
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Base32 decoding helper (Google & Microsoft Authenticator secrets are base32 strings)
function base32Decode(base32) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let clean = String(base32 || '').replace(/\s+/g, '').replace(/=+$/, '').toUpperCase();
  let length = clean.length;
  let bits = 0;
  let value = 0;
  let index = 0;
  const output = new Uint8Array(((length * 5) / 8) | 0);

  for (let i = 0; i < length; i++) {
    const val = alphabet.indexOf(clean[i]);
    if (val === -1) throw new Error('Invalid base32 character');
    value = (value << 5) | val;
    bits += 5;
    if (bits >= 8) {
      output[index++] = (value >>> (bits - 8)) & 255;
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

// Generate base32 secret compatible with Microsoft & Google Authenticator
export function generateMfaSecret() {
  const buffer = crypto.randomBytes(16);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let secret = '';
  for (let i = 0; i < 16; i++) {
    secret += alphabet[buffer[i] % 32];
  }
  return secret;
}

export function buildOtpAuthUrl(email, secret, issuer = 'Enomai AIO') {
  const safeIssuer = encodeURIComponent(issuer);
  const safeLabel = encodeURIComponent(email || 'User');
  return `otpauth://totp/${safeIssuer}:${safeLabel}?secret=${secret}&issuer=${safeIssuer}&algorithm=SHA1&digits=6&period=30`;
}

// Verify TOTP token with constant-time comparison and single-use step replay protection
export function verifyTotp(token, secret, window = 1, { consume = true } = {}) {
  const cleanToken = String(token || '').replace(/\s+/g, '').trim();
  if (!/^\d{6}$/.test(cleanToken) || !secret) return false;
  const timeStep = 30; // 30 seconds
  const now = Date.now();
  const currentEpoch = Math.floor(now / 1000);
  const counter = Math.floor(currentEpoch / timeStep);

  try {
    const key = base32Decode(secret);
    const secretHash = crypto.createHash('sha256').update(String(secret)).digest('hex').slice(0, 24);

    // Check current time step and window steps before/after
    for (let i = -window; i <= window; i++) {
      const stepCounter = counter + i;
      const replayKey = `${secretHash}:${stepCounter}`;
      const existingExp = usedTotpSteps.get(replayKey);
      if (existingExp && existingExp > now) {
        continue;
      }

      // Convert counter to 8-byte big-endian buffer (64-bit safe)
      const buffer = Buffer.alloc(8);
      let tmp = stepCounter;
      for (let j = 7; j >= 0; j--) {
        buffer[j] = tmp & 0xff;
        tmp = Math.floor(tmp / 256);
      }

      // HMAC-SHA1
      const hmac = crypto.createHmac('sha1', key);
      hmac.update(buffer);
      const hash = hmac.digest();

      // Dynamic truncation (RFC 4226 Section 5.4)
      const offset = hash[hash.length - 1] & 0xf;
      const binary = ((hash[offset] & 0x7f) << 24) |
                     ((hash[offset + 1] & 0xff) << 16) |
                     ((hash[offset + 2] & 0xff) << 8) |
                     (hash[offset + 3] & 0xff);

      const otp = binary % 1000000;
      const code = String(otp).padStart(6, '0');

      if (timingSafeEqualStr(code, cleanToken)) {
        if (consume) {
          pruneUsedTotpSteps(now);
          usedTotpSteps.set(replayKey, now + TOTP_REPLAY_TTL_MS);
        }
        return true;
      }
    }
  } catch (err) {
    console.error('[TOTP VERIFICATION ERROR]:', err.message);
  }
  return false;
}
