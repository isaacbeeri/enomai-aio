import crypto from 'crypto';
import { dbGet, dbRun } from '../db.js';

const ALGORITHM = 'aes-256-gcm';

// Retrieve encryption key derived from JWT_SECRET or fallback
const getEncryptionKey = () => {
  const secret = process.env.JWT_SECRET || 'geo-optiqa-secret-key-1337';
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
export async function saveLinkedInCredentials(accessToken, organizationUrn) {
  const { encryptedData, iv, authTag } = encryptToken(accessToken);
  await dbRun(
    `INSERT INTO integration_credentials (provider, encrypted_token, iv, auth_tag, organization_urn, updated_at)
     VALUES ('linkedin', ?, ?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(provider) DO UPDATE SET
       encrypted_token = excluded.encrypted_token,
       iv = excluded.iv,
       auth_tag = excluded.auth_tag,
       organization_urn = excluded.organization_urn,
       updated_at = CURRENT_TIMESTAMP`,
    [encryptedData, iv, authTag, organizationUrn]
  );
}

// Get LinkedIn Connection Status
export async function getLinkedInStatus() {
  const row = await dbGet(`SELECT organization_urn, updated_at FROM integration_credentials WHERE provider = 'linkedin'`);
  if (!row) return { linked: false };
  return { 
    linked: true, 
    organization_urn: row.organization_urn,
    updated_at: row.updated_at
  };
}

// Publish to LinkedIn UGC Post API
export async function publishToLinkedIn(commentary, articleUrl = null, articleTitle = null, articleDesc = null) {
  const row = await dbGet(`SELECT encrypted_token, iv, auth_tag, organization_urn FROM integration_credentials WHERE provider = 'linkedin'`);
  if (!row) {
    throw new Error('LinkedIn is not authenticated or connected.');
  }

  const accessToken = decryptToken(row.encrypted_token, row.iv, row.auth_tag);
  const orgUrn = row.organization_urn;

  if (!orgUrn) {
    throw new Error('Missing LinkedIn Organization URN.');
  }

  const payload = {
    author: orgUrn,
    lifecycleState: 'PUBLISHED',
    specificContent: {
      'com.linkedin.ugc.ShareContent': {
        shareCommentary: {
          text: commentary
        },
        shareMediaCategory: articleUrl ? 'ARTICLE' : 'NONE'
      }
    },
    visibility: {
      'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC'
    }
  };

  if (articleUrl) {
    payload.specificContent['com.linkedin.ugc.ShareContent'].media = [
      {
        status: 'READY',
        originalUrl: articleUrl,
        title: {
          text: articleTitle || 'Enomai AIO Analysis'
        },
        description: {
          text: articleDesc || 'Generative Engine Optimization Insights'
        }
      }
    ];
  }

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
    throw new Error(`LinkedIn publishing failed: ${res.status} - ${errorText}`);
  }

  const data = await res.json();
  return data;
}
