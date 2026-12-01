import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const FIELD_PREFIX = 'enc:v1:';

let devEphemeralSecret = null;

function resolvePrimarySecret() {
  let secret = process.env.TOKEN_ENCRYPTION_KEY || process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('FATAL: TOKEN_ENCRYPTION_KEY or JWT_SECRET must be set in production.');
    }
    if (!devEphemeralSecret) {
      devEphemeralSecret = crypto.randomBytes(32).toString('hex');
    }
    secret = devEphemeralSecret;
  }
  return secret;
}

const keyCache = new Map();
function deriveKey(secret, salt) {
  const cacheKey = `${salt}:${crypto.createHash('sha256').update(secret).digest('hex').slice(0, 16)}`;
  let key = keyCache.get(cacheKey);
  if (!key) {
    key = crypto.scryptSync(secret, salt, 32);
    keyCache.set(cacheKey, key);
  }
  return key;
}

function getPrimaryKey() {
  return deriveKey(resolvePrimarySecret(), 'enomai-vault-v1');
}

function getLegacyKeys() {
  const keys = [];
  if (process.env.JWT_SECRET) {
    keys.push(deriveKey(process.env.JWT_SECRET, 'salt'));
    if (process.env.TOKEN_ENCRYPTION_KEY && process.env.TOKEN_ENCRYPTION_KEY !== process.env.JWT_SECRET) {
      keys.push(deriveKey(process.env.JWT_SECRET, 'enomai-vault-v1'));
    }
  }
  return keys;
}

export function encryptTokenParts(plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getPrimaryKey(), iv);
  let encrypted = cipher.update(String(plaintext), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return {
    encryptedData: encrypted,
    iv: iv.toString('hex'),
    authTag,
  };
}

export function decryptTokenParts(encryptedData, ivHex, authTagHex) {
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const tryDecrypt = (key) => {
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  };

  try {
    return tryDecrypt(getPrimaryKey());
  } catch (primaryErr) {
    for (const legacyKey of getLegacyKeys()) {
      try {
        return tryDecrypt(legacyKey);
      } catch {
        // Try next legacy key
      }
    }
    throw primaryErr;
  }
}

export function isEncryptedField(value) {
  return typeof value === 'string' && value.startsWith(FIELD_PREFIX);
}

export function encryptField(plaintext) {
  if (plaintext === null || plaintext === undefined || plaintext === '') return plaintext;
  const str = String(plaintext);
  if (isEncryptedField(str)) return str;
  const { encryptedData, iv, authTag } = encryptTokenParts(str);
  return `${FIELD_PREFIX}${iv}:${authTag}:${encryptedData}`;
}

export function decryptField(stored) {
  if (stored === null || stored === undefined || stored === '') return stored;
  const str = String(stored);
  if (!isEncryptedField(str)) {
    return str; // Transparent read for legacy plaintext rows prior to migration
  }
  const rest = str.slice(FIELD_PREFIX.length);
  const parts = rest.split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted field');
  }
  return decryptTokenParts(parts[2], parts[0], parts[1]);
}
