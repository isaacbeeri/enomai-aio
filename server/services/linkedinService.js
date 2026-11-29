import crypto from 'crypto';
import { dbGet, dbRun, dbAll } from '../db.js';

const ALGORITHM = 'aes-256-gcm';

// Retrieve encryption key derived from JWT_SECRET (never use a hardcoded secret in production)
let devEphemeralKeySecret = null;
const getEncryptionKey = () => {
  let secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('FATAL: JWT_SECRET environment variable must be set in production.');
    }
    if (!devEphemeralKeySecret) {
      devEphemeralKeySecret = crypto.randomBytes(32).toString('hex');
    }
    secret = devEphemeralKeySecret;
  }
  return crypto.scryptSync(secret, 'salt', 32);
};

// Encrypt Access Token
export function encryptToken(token) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getEncryptionKey(), iv);
  let encrypted = cipher.update(token, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  
  return {
    encryptedData: encrypted,
    iv: iv.toString('hex'),
    authTag: authTag
  };
}

// Decrypt Access Token
export function decryptToken(encryptedData, ivHex, authTagHex) {
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, getEncryptionKey(), iv);
  decipher.setAuthTag(authTag);
  
  let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

// Save or Update LinkedIn Credentials
export async function saveLinkedInCredentials(provider, accessToken, targetUrn) {
  const { encryptedData, iv, authTag } = encryptToken(accessToken);
  await dbRun(
    `INSERT INTO integration_credentials (provider, encrypted_token, iv, auth_tag, organization_urn, updated_at)
     VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(provider) DO UPDATE SET
       encrypted_token = excluded.encrypted_token,
       iv = excluded.iv,
       auth_tag = excluded.auth_tag,
       organization_urn = excluded.organization_urn,
       updated_at = CURRENT_TIMESTAMP`,
    [provider, encryptedData, iv, authTag, targetUrn]
  );
}

// Get LinkedIn Connection Status for both Personal and Company channels
export async function getLinkedInStatus() {
  const rows = await dbAll(`SELECT provider, organization_urn, updated_at FROM integration_credentials WHERE provider IN ('linkedin_personal', 'linkedin_company')`);
  
  const status = {
    personal: { linked: false },
    company: { linked: false }
  };
  
  rows.forEach(row => {
    if (row.provider === 'linkedin_personal') {
      status.personal = { linked: true, urn: row.organization_urn, updated_at: row.updated_at };
    } else if (row.provider === 'linkedin_company') {
      status.company = { linked: true, urn: row.organization_urn, updated_at: row.updated_at };
    }
  });
  
  return status;
}

// Publish to LinkedIn UGC Post API
// Publish to LinkedIn UGC Post API
// Publish to LinkedIn UGC Post API
export async function publishToLinkedIn(provider, commentary, articleUrl = null, articleTitle = null, articleDesc = null, thumbnailUrl = null) {
  if (provider !== 'linkedin_personal' && provider !== 'linkedin_company') {
    throw new Error('Invalid integration provider specified.');
  }

  const row = await dbGet('SELECT encrypted_token, iv, auth_tag, organization_urn FROM integration_credentials WHERE provider = ?', [provider]);
  if (!row) {
    throw new Error('LinkedIn is not authenticated or connected.');
  }

  const accessToken = decryptToken(row.encrypted_token, row.iv, row.auth_tag);
  const targetUrn = row.organization_urn;

  if (!targetUrn) {
    throw new Error('Missing LinkedIn target URN.');
  }

  const payload = {
    author: targetUrn,
    lifecycleState: 'PUBLISHED',
    specificContent: {
      'com.linkedin.ugc.ShareContent': {
        shareCommentary: {
          text: commentary || ''
        },
        shareMediaCategory: articleUrl ? 'ARTICLE' : 'NONE'
      }
    },
    visibility: {
      'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC'
    }
  };

  if (articleUrl && articleUrl.startsWith('http')) {
    const cleanTitle = (articleTitle || 'Enomai AIO Insights').replace(/[\r\n]+/g, ' ').trim().substring(0, 190);
    const cleanDesc = (articleDesc || 'Generative Engine Optimization (GEO) Strategy').replace(/[\r\n]+/g, ' ').trim().substring(0, 240);

    let imageToUse = thumbnailUrl;
    if (!imageToUse || !imageToUse.startsWith('http')) {
      imageToUse = 'https://enomai.com/slide-1.png';
    }

    const mediaObject = {
      status: 'READY',
      originalUrl: articleUrl.trim(),
      title: {
        text: cleanTitle
      },
      description: {
        text: cleanDesc
      },
      thumbnails: [
        {
          resolvedUrl: imageToUse.trim()
        }
      ]
    };

    payload.specificContent['com.linkedin.ugc.ShareContent'].media = [mediaObject];
  }

  console.log(`[LINKEDIN PUBLISH] Target: ${provider}, Author: ${targetUrn}, HasArticle: ${Boolean(articleUrl)}`);

  const res = await fetch('https://api.linkedin.com/v2/ugcPosts', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'X-Restli-Protocol-Version': '2.0.0',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errorText = await res.text();
    console.error(`[LINKEDIN PUBLISH ERROR]: ${res.status} - ${errorText}`);
    throw new Error(`LinkedIn publishing failed for ${provider === 'linkedin_personal' ? 'Personal' : 'Company'}: ${res.status} - ${errorText}`);
  }

  const data = await res.json();
  return data;
}
