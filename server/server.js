import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dns from 'node:dns';
dns.setDefaultResultOrder?.('ipv4first');
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { initDb } from './db.js';
import apiRouter from './routes/api.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3001;

// Force HTTPS redirect in production (Cloud Run environment) with canonical host allowlist
const CANONICAL_HOSTS = new Set(['enomai.com', 'www.enomai.com']);
app.use((req, res, next) => {
  if (req.headers['x-forwarded-proto'] && req.headers['x-forwarded-proto'] !== 'https') {
    const reqHost = String(req.hostname || '').toLowerCase();
    const safeHost = CANONICAL_HOSTS.has(reqHost) ? reqHost : 'enomai.com';
    const safePath = '/' + String(req.originalUrl || '/').replace(/^\/+/, '');
    return res.redirect(301, `https://${safeHost}${safePath}`);
  }
  next();
});

// Helmet security headers with hardened Content Security Policy, HSTS, and Referrer-Policy
const cspDirectives = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'", "'unsafe-inline'", "https://www.googletagmanager.com", "https://analytics.ahrefs.com"],
  styleSrc: ["'self'", "'unsafe-inline'"],
  imgSrc: ["'self'", "data:", "blob:", "https:"],
  fontSrc: ["'self'", "data:"],
  connectSrc: [
    "'self'",
    "https://www.google-analytics.com",
    "https://region1.google-analytics.com",
    "https://*.google-analytics.com",
    "https://www.googletagmanager.com",
    "https://analytics.ahrefs.com",
    "https://stats.g.doubleclick.net"
  ],
  mediaSrc: ["'self'", "blob:", "data:"],
  objectSrc: ["'none'"],
  baseUri: ["'self'"],
  formAction: ["'self'"],
  frameAncestors: ["'none'"],
  upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
};

app.use(helmet({
  contentSecurityPolicy: { directives: cspDirectives },
  hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  crossOriginEmbedderPolicy: false
}));

app.use((_req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  next();
});

// Disable powered-by advertisement
app.disable('x-powered-by');

// Strict CORS domain policy
const isProd = process.env.NODE_ENV === 'production';
const allowedOrigins = isProd
  ? ['https://enomai.com', 'https://www.enomai.com']
  : [
      'https://enomai.com',
      'https://www.enomai.com',
      'http://localhost:3000',
      'http://localhost:3001',
      'http://localhost:5173'
    ];
app.use(cors({
  credentials: true,
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(Object.assign(new Error('Not allowed by CORS security policy'), { statusCode: 403 }));
    }
  }
}));

app.use(express.json({ limit: '1mb' }));

// Main REST API routing
app.use('/api', apiRouter);

// Serve static assets in production
const distPath = path.resolve(__dirname, '../dist');
app.use(express.static(distPath, {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('index.html')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
  }
}));

// Robots.txt for Search Engines, AI Crawlers & Mediapartners-Google
app.get('/robots.txt', (req, res) => {
  res.type('text/plain');
  res.send(`# Enomai AIO robots.txt
User-agent: *
Allow: /
Allow: /journey
Allow: /qa
Allow: /competitive
Allow: /brand-safety
Allow: /help
Allow: /research/state-of-geo-2024
Allow: /blog
Allow: /about
Allow: /contact
Allow: /privacy
Allow: /terms
Disallow: /admin
Disallow: /history

# OpenAI Search & ChatGPT Retrieval Agents
User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: GPTBot
Allow: /

# Perplexity AI Real-Time Citation & Indexing Agents
User-agent: PerplexityBot
Allow: /

User-agent: Perplexity-User
Allow: /

# Anthropic Claude Retrieval & Model Agents
User-agent: ClaudeBot
Allow: /

User-agent: Claude-Web
Allow: /

User-agent: anthropic-ai
Allow: /

# Google Search, Gemini Grounding & AdSense Agents
User-agent: Googlebot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Mediapartners-Google
Allow: /

# Microsoft Copilot / Bing Indexing
User-agent: bingbot
Allow: /

# Apple Intelligence & Siri Grounding
User-agent: Applebot
Allow: /

User-agent: Applebot-Extended
Allow: /

Sitemap: https://enomai.com/sitemap.xml
`);
});

// Dynamic XML Sitemap for Search Engine Crawlers
app.get('/sitemap.xml', (req, res) => {
  res.type('application/xml');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://enomai.com/</loc><priority>1.0</priority></url>
  <url><loc>https://enomai.com/blog</loc><priority>0.9</priority></url>
  <url><loc>https://enomai.com/blog/what-is-generative-engine-optimization-geo</loc><priority>0.8</priority></url>
  <url><loc>https://enomai.com/blog/how-chatgpt-gemini-claude-cite-web-sources</loc><priority>0.8</priority></url>
  <url><loc>https://enomai.com/blog/mastering-json-ld-faq-schemas-for-ai-featured-snippets</loc><priority>0.8</priority></url>
  <url><loc>https://enomai.com/blog/eeat-strategies-for-generative-ai-visibility</loc><priority>0.8</priority></url>
  <url><loc>https://enomai.com/research/state-of-geo-2024</loc><priority>0.8</priority></url>
  <url><loc>https://enomai.com/about</loc><priority>0.7</priority></url>
  <url><loc>https://enomai.com/contact</loc><priority>0.7</priority></url>
  <url><loc>https://enomai.com/privacy</loc><priority>0.7</priority></url>
  <url><loc>https://enomai.com/terms</loc><priority>0.7</priority></url>
  <url><loc>https://enomai.com/help</loc><priority>0.7</priority></url>
</urlset>`);
});

// Fallback routing for SPA history mode in production
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(path.join(distPath, 'index.html'));
  } else {
    res.status(404).json({ error: 'API Endpoint Not Found' });
  }
});

// Global error handler (sanitizes unexpected errors; never leaks stack traces)
app.use((err, _req, res, _next) => {
  if (err?.statusCode === 403) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request payload too large' });
  }
  console.error('[SERVER ERROR]', err?.stack || err?.message || err);
  return res.status(500).json({ error: 'Internal server error' });
});

// Seed & Start Express server
const startServer = async () => {
  try {
    await initDb();
    app.listen(PORT, () => {
      console.log(`===============================================`);
      console.log(` Enomai AIO Backend Running on http://localhost:${PORT}`);
      console.log(`===============================================`);
    });
  } catch (err) {
    console.error('Failed to initialize database and start server:', err.message);
    process.exit(1);
  }
};

startServer();
