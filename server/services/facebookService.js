import dotenv from 'dotenv';
dotenv.config();
import { dbGet, dbRun, dbAll } from '../db.js';
import { encryptToken, decryptToken } from './linkedinService.js';

// Meta Facebook Page Integration Service (Updated Secret Version 3)
const GRAPH_API_VERSION = 'v19.0';

export function getFacebookAuthUrl() {
  const appId = process.env.FACEBOOK_APP_ID;
  const redirectUri = process.env.FACEBOOK_REDIRECT_URI || 'https://enomai.com/api/auth/facebook/callback';
  
  if (!appId) {
    throw new Error('FACEBOOK_APP_ID is not configured in GCP Secret Manager.');
  }

  const scope = 'public_profile,pages_show_list,pages_manage_posts';
  const cleanRedirectUri = redirectUri.trim();
  const timestamp = Date.now();

  return `https://www.facebook.com/${GRAPH_API_VERSION}/dialog/oauth?client_id=${appId}&redirect_uri=${encodeURIComponent(cleanRedirectUri)}&scope=${encodeURIComponent(scope)}&response_type=code&state=fb_${timestamp}`;
}

export async function exchangeCodeForFacebookPageTokens(code) {
  const appId = (process.env.FACEBOOK_APP_ID || '').trim();
  const appSecret = (process.env.FACEBOOK_APP_SECRET || '').trim();
  const redirectUri = (process.env.FACEBOOK_REDIRECT_URI || 'https://enomai.com/api/auth/facebook/callback').trim();

  if (!appId || !appSecret) {
    throw new Error('FACEBOOK_APP_ID or FACEBOOK_APP_SECRET missing.');
  }

  console.log('[FB EXCHANGE] App ID:', appId, 'Secret Length:', appSecret.length, 'Redirect URI:', redirectUri);

  // 1. Exchange auth code for Short-Lived User Access Token
  const tokenUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/oauth/access_token?` + new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    redirect_uri: redirectUri,
    code: code
  }).toString();

  const tokenRes = await fetch(tokenUrl);
  const tokenData = await tokenRes.json();

  if (tokenData.error) {
    console.error('[FB TOKEN EXCHANGE ERROR RESPONSE]:', JSON.stringify(tokenData.error));
    throw new Error(tokenData.error.message || 'Failed to exchange Facebook OAuth code.');
  }

  const shortLivedToken = tokenData.access_token;

  // 2. Exchange Short-Lived Token for Long-Lived User Token (60 days)
  const longLivedUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/oauth/access_token?` + new URLSearchParams({
    grant_type: 'fb_exchange_token',
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: shortLivedToken
  }).toString();

  const longLivedRes = await fetch(longLivedUrl);
  const longLivedData = await longLivedRes.json();
  const longLivedToken = longLivedData.access_token || shortLivedToken;

  // 3. Fetch user's managed Facebook Pages and their Page Access Tokens
  const pagesUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/me/accounts?access_token=${longLivedToken}`;
  const pagesRes = await fetch(pagesUrl);
  const pagesData = await pagesRes.json();

  if (pagesData.error) {
    console.error('[FB PAGES FETCH ERROR RESPONSE]:', JSON.stringify(pagesData.error));
    throw new Error(pagesData.error.message || 'Failed to fetch user Facebook Pages.');
  }

  const pages = pagesData.data || [];
  return {
    longLivedUserToken: longLivedToken,
    pages: pages.map(p => ({
      id: p.id,
      name: p.name,
      accessToken: p.access_token,
      category: p.category
    }))
  };
}

export async function saveFacebookCredentials(pageId, pageName, pageAccessToken) {
  const { encryptedData, iv, authTag } = encryptToken(pageAccessToken);
  const targetUrn = `${pageId}|${pageName}`;
  await dbRun(
    `INSERT INTO integration_credentials (provider, encrypted_token, iv, auth_tag, organization_urn, updated_at)
     VALUES ('facebook_page', ?, ?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(provider) DO UPDATE SET
       encrypted_token = excluded.encrypted_token,
       iv = excluded.iv,
       auth_tag = excluded.auth_tag,
       organization_urn = excluded.organization_urn,
       updated_at = CURRENT_TIMESTAMP`,
    [encryptedData, iv, authTag, targetUrn]
  );
}

export async function getFacebookStatus() {
  const row = await dbGet(`SELECT organization_urn, updated_at FROM integration_credentials WHERE provider = 'facebook_page'`);
  if (!row) return { linked: false };
  const parts = (row.organization_urn || '').split('|');
  return {
    linked: true,
    pageId: parts[0] || '',
    pageName: parts[1] || 'Connected Facebook Page',
    updated_at: row.updated_at
  };
}

export async function publishToFacebook(message, link, pictureUrl = null) {
  const row = await dbGet(`SELECT encrypted_token, iv, auth_tag, organization_urn FROM integration_credentials WHERE provider = 'facebook_page'`);
  if (!row) {
    throw new Error('Facebook Page is not connected.');
  }

  const parts = (row.organization_urn || '').split('|');
  const pageId = parts[0];
  const pageAccessToken = decryptToken(row.encrypted_token, row.iv, row.auth_tag);

  if (!pageId || !pageAccessToken) {
    throw new Error('Invalid Facebook Page credentials.');
  }

  const publishUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/${pageId}/feed`;
  const bodyParams = {
    message: message || '',
    access_token: pageAccessToken
  };

  if (link && link.startsWith('http')) {
    bodyParams.link = link;
  }

  if (pictureUrl && pictureUrl.startsWith('http')) {
    bodyParams.picture = pictureUrl;
  }

  const res = await fetch(publishUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyParams)
  });

  const data = await res.json();
  if (data.error) {
    throw new Error(data.error.message || 'Failed to publish post to Facebook Page.');
  }

  return {
    success: true,
    postId: data.id,
    postUrl: `https://facebook.com/${data.id}`
  };
}

// --- FACEBOOK PERSONAL PROFILE INTEGRATION ---

export function getFacebookPersonalAuthUrl() {
  const appId = (process.env.FACEBOOK_PERSONAL_APP_ID || '').trim();
  const redirectUri = (process.env.FACEBOOK_PERSONAL_REDIRECT_URI || 'https://enomai.com/api/auth/facebook-personal/callback').trim();
  
  if (!appId) {
    throw new Error('FACEBOOK_PERSONAL_APP_ID is not configured in GCP Secret Manager.');
  }

  const scope = 'public_profile';
  const timestamp = Date.now();

  return `https://www.facebook.com/${GRAPH_API_VERSION}/dialog/oauth?client_id=${appId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scope)}&response_type=code&state=fb_p_${timestamp}`;
}

export async function exchangeCodeForFacebookPersonalToken(code) {
  const appId = (process.env.FACEBOOK_PERSONAL_APP_ID || '').trim();
  const appSecret = (process.env.FACEBOOK_PERSONAL_APP_SECRET || '').trim();
  const redirectUri = (process.env.FACEBOOK_PERSONAL_REDIRECT_URI || 'https://enomai.com/api/auth/facebook-personal/callback').trim();

  if (!appId || !appSecret) {
    throw new Error('FACEBOOK_PERSONAL_APP_ID or FACEBOOK_PERSONAL_APP_SECRET missing.');
  }

  // 1. Exchange auth code for Short-Lived User Access Token
  const tokenUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/oauth/access_token?` + new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    redirect_uri: redirectUri,
    code: code
  }).toString();

  const tokenRes = await fetch(tokenUrl);
  const tokenData = await tokenRes.json();

  if (tokenData.error) {
    console.error('[FB PERSONAL TOKEN EXCHANGE ERROR]:', JSON.stringify(tokenData.error));
    throw new Error(tokenData.error.message || 'Failed to exchange Facebook Personal OAuth code.');
  }

  const shortLivedToken = tokenData.access_token;

  // 2. Exchange Short-Lived Token for Long-Lived User Token (60 days)
  const longLivedUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/oauth/access_token?` + new URLSearchParams({
    grant_type: 'fb_exchange_token',
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: shortLivedToken
  }).toString();

  const longLivedRes = await fetch(longLivedUrl);
  const longLivedData = await longLivedRes.json();
  const longLivedToken = longLivedData.access_token || shortLivedToken;

  // 3. Fetch user profile details
  const userUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/me?fields=id,name&access_token=${longLivedToken}`;
  const userRes = await fetch(userUrl);
  const userData = await userRes.json();

  if (userData.error) {
    throw new Error(userData.error.message || 'Failed to fetch Facebook user profile.');
  }

  return {
    userId: userData.id,
    userName: userData.name,
    token: longLivedToken
  };
}

export async function saveFacebookPersonalCredentials(userId, userName, token) {
  const { encryptedData, iv, authTag } = encryptToken(token);
  const targetUrn = `${userId}|${userName}`;
  await dbRun(
    `INSERT INTO integration_credentials (provider, organization_urn, encrypted_token, iv, auth_tag, updated_at)
     VALUES ('facebook_personal', ?, ?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(provider) DO UPDATE SET
       organization_urn = excluded.organization_urn,
       encrypted_token = excluded.encrypted_token,
       iv = excluded.iv,
       auth_tag = excluded.auth_tag,
       updated_at = CURRENT_TIMESTAMP`,
    [targetUrn, encryptedData, iv, authTag]
  );
}

export async function getFacebookPersonalStatus() {
  const row = await dbGet(`SELECT organization_urn, updated_at FROM integration_credentials WHERE provider = 'facebook_personal'`);
  if (!row) return { linked: false };
  const parts = (row.organization_urn || '').split('|');
  return {
    linked: true,
    userId: parts[0] || '',
    userName: parts[1] || 'Connected Facebook Profile',
    updated_at: row.updated_at
  };
}

export async function publishToFacebookPersonal(message, link, pictureUrl = null) {
  const row = await dbGet(`SELECT encrypted_token, iv, auth_tag, organization_urn FROM integration_credentials WHERE provider = 'facebook_personal'`);
  if (!row) {
    throw new Error('Facebook Personal Profile is not connected.');
  }

  const userAccessToken = decryptToken(row.encrypted_token, row.iv, row.auth_tag);
  if (!userAccessToken) {
    throw new Error('Invalid Facebook Personal Profile credentials.');
  }

  const publishUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/me/feed`;
  const bodyParams = {
    message: message || '',
    access_token: userAccessToken
  };

  if (link && link.startsWith('http')) {
    bodyParams.link = link;
  }

  if (pictureUrl && pictureUrl.startsWith('http')) {
    bodyParams.picture = pictureUrl;
  }

  const res = await fetch(publishUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyParams)
  });

  const data = await res.json();
  if (data.error) {
    throw new Error(data.error.message || 'Failed to publish post to Facebook Personal Profile.');
  }

  return {
    success: true,
    postId: data.id,
    postUrl: `https://facebook.com/${data.id}`
  };
}