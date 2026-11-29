# Enomai AIO — Generative Engine Optimization (GEO) Platform

[![License: MIT](https://img.shields.io/badge/License-MIT-purple.svg)](LICENSE)
[![Build Status](https://img.shields.io/badge/Build-Passing-emerald.svg)](https://enomai.com)
[![Version](https://img.shields.io/badge/Version-2.0.0-blue.svg)](https://enomai.com)
[![Platform](https://img.shields.io/badge/Platform-Google%20Cloud%20Run-blueviolet.svg)](https://enomai.com)

**Enomai AIO** is an enterprise-grade **Generative Engine Optimization (GEO)** and **AI Search Visibility Platform**. As generative engines like SearchGPT, Perplexity, Gemini, Copilot, and Claude reshape digital discovery, Enomai AIO runs hybrid live-site audits across five retrieval traits, executes search-grounded visibility probes, generates and fact-checks Q&As in any language, exports **No-Fault AI Web Builder** JSON implementation specs, scans for AI brand hallucinations, monitors competitive Share of Voice, generates CMO-ready vector/BiDi PDF reports, and automates LinkedIn & Facebook social publishing.

🌐 **Live Application**: [https://enomai.com](https://enomai.com)

---

## 🚀 Key Features & Core Capabilities

### 📊 1. 5-Trait GEO Evaluation Matrix & Hybrid Site Crawler
Evaluates websites across five core retrieval traits required for AI citation and organic recommendation:
* **Technical Accessibility**: Validates Schema.org JSON-LD ontology, HTML5 semantic landmarks, canonicals, `robots.txt` AI crawler permissions (`GPTBot`, `OAI-SearchBot`, `Google-Extended`, `ClaudeBot`, `PerplexityBot`), and sitemap discovery.
* **Content Snippability**: Measures structured passage density (lists, tables, headings, concise definitions) for zero-click AI extraction.
* **Semantic Relevance**: Evaluates topical alignment across homepage and discovered subpages against target queries.
* **Topical Authority**: Assesses domain depth, factual grounding, and Knowledge Graph entity linking (Wikidata QID & Wikipedia verification).
* **Brand Mentions**: Tracks off-page brand visibility and web consensus.
* **Hybrid Inspection Pipeline**: Combines Cheerio static HTML crawling with cookie-jar redirect handling, **Headless Chromium (`puppeteer-core`)** SPA rendering, and **Google PageSpeed Insights / Lighthouse (`psiService.js`)** fallback for WAF-protected or thin-DOM origins.

### 🤖 2. Multi-Engine AI Orchestration & Search-Grounded Probes
Evaluates how foundation AI engines interpret queries and cite source URLs, with strict separation between live search-grounded probes and simulated fallbacks:
* **Dynamic Multi-Engine Discovery (`modelRegistry.js`)**: Automatically discovers and ranks available models across **Google Gemini**, **OpenAI**, and **Anthropic Claude** with cross-provider fallback (no hardcoded legacy model versions).
* **Google Search (Serper) + Gemini Grounded Probes (`geoEvidenceProbeService.js`)**: Live search-grounded probes measuring four signals — **Correct Company**, **Useful Answer**, **Brand Named**, and **Domain Cited** — with query, UTC timestamp, cited URLs, and 3-way alert classification (**Competitor Alert**, **Wrong-Company Collision**, **Information Gap**). Fallbacks without live search are explicitly labeled `SIMULATED — INDICATIVE ONLY`.

### 💡 3. Fact-Checked Q&A Workspace, Universal Languages & Editorial Gates
Automates creation of grounded Q&A pairs and validated `Schema.org FAQPage` JSON-LD with **Universal Language Support** (9 quick-select languages — `English`, `French`, `German`, `Dutch`, `Japanese`, `Mandarin`, `Hebrew`, `Arabic`, `Spanish` — plus any custom language worldwide):
* **Asynchronous Job Pipeline**: Runs non-blocking Q&A generation (`/api/qa/start` + `/api/qa/status/:jobId`) with live stage progress and idempotent token accounting.
* **Inline Editing & Live Re-Verification**: Supports editing Q&A items in-place (`/api/qa/update/:id`) with automatic AI re-verification and audit classification.
* **Script-Level Language Gates**: Enforces strict script verification (e.g., requiring kana for Japanese and excluding kana for Mandarin) and reports **Requested vs. Delivered** language coverage truthfully.
* **Brand, Legal & Evidence Integrity Gates**:
  * **Cross-Lingual Condition Preservation**: Verifies offer/policy conditions survive translation.
  * **Promotional Claim Gate**: Flags promotional/cashback claims lacking eligibility terms (`PROMO_TERMS_UNVERIFIED`) before publication.
  * **Absence-Claim & Evidence Guardrails**: Prevents unsupported brand-wide absence claims (`not_found_in_crawl`), rejects `?`-ending heading quotes (`QUOTE_IS_QUESTION`), and flags same-language duplicate intents (`DUPLICATE_INTENT`).
* **Build-Time Validated JSON-LD Export**: Only `Ready to Publish` pairs are included in the generated `<script type="application/ld+json">` `FAQPage` snippet.

### 🛠️ 4. No-Fault AI Web Builder Implementation Exports
Generates deterministic, machine-readable JSON implementation specs directly from validated **GEO Journey** ranking fixes and **Ready-to-Publish Q&A** pairs for AI coding and web-builder agents (Cursor, Claude Code, Lovable, Bolt, v0, Replit, etc.):
* Includes readable verified & example code snippets, exact target placement instructions, full verification evidence, and **if-in-doubt user-confirmation guardrails** so autonomous builders apply only approved, site-grounded updates.

### 📄 5. Executive AI Answer Readiness & Audit PDF Reports
Exports multi-page vector PDF deliverables (`Enomai_AI_Answer_Readiness_[domain].pdf`, GEO Journey audit PDFs, and Brand Safety PDFs):
* **Dual Branded Header**: Enomai logo alongside the client brand logo (with `<canvas>` PNG rasterization for SVG/WebP/remote logos).
* **Full Hebrew & RTL BiDi Vector Typography**: Uses embedded `Arimo`, `Cousine`, and `Noto Sans Hebrew` fonts for crisp, selectable RTL/BiDi PDF text.
* **Honest KPI Scorecards & Provenance**: Ready-to-Publish counts, Brand/Legal edit queue, 4-metric grounded probe summaries, source URLs, verbatim quotes, and pre-publish sign-off checklists.

### 🛡️ 6. Brand Safety Scanner & Competitive Brand Monitoring
* **Brand Safety Scanner**: Extracts ground-truth brand facts from live site content and tests major AI models for brand hallucinations, pricing inaccuracies, or entity confusion.
* **Competitive Brand Monitoring**: Tracks brand Share of Voice (SOV) against competitors across AI-generated search responses over time.

### 📢 7. Multi-Channel Social Publishing (LinkedIn & Facebook)
Integrates with **LinkedIn** (Personal Profiles & Company Pages) and **Facebook** (Personal & Pages) using CSRF-protected OAuth state tokens:
* **Custom Topic Instructions & Category Filters**: Filter source material across *Research*, *News*, and *Websites* with full-story isolation (excluding paywalls and abstract-only links).
* **Multi-Model AI Post Drafting (`multiModelDraftService.js`)**: Drafts and validates posts with `#GEO #AImaster` hashtags across available AI providers.

### 🔐 8. Security, User Roles & Admin Portal
* **Role-Based Access & Token Ledger**: Supports Super Admin, Premium, and Standard accounts with monthly token allowances and an idempotent debit ledger.
* **Two-Factor Authentication (TOTP MFA)**: Built-in authenticator app MFA (`mfaService.js`) with signed MFA challenge tokens.
* **Production Hardening**: Fail-closed `JWT_SECRET` enforcement in production, authentication rate limiting, SSRF protection blocking private/reserved IP ranges, Helmet security headers, strict CORS allowlisting, OAuth CSRF state validation, and automated pre-commit secret scanning in `push.ps1`.
* **Admin Portal & Live System Debugger**: Audit trail logging, automated Gmail SMTP user onboarding, token management, and an on-screen `Live Debug Window` for real-time session and API diagnostics.
* **Self-Healing SQLite Storage**: Auto-recovering SQLite connection layer over Google Cloud Storage (`gcsfuse`) volume mounts.

---

## 🛠️ Technology Stack

### **Frontend**
* **Framework**: React 18 + Vite
* **Styling**: Vanilla CSS + TailwindCSS + Custom Glassmorphism Theme
* **Components & UI**: Radix UI, Lucide Icons, Framer Motion
* **PDF Engine**: jsPDF + Custom UTF-8/BiDi Font Loader (`Arimo`, `Cousine`, `Noto Sans Hebrew`) + `<canvas>` Logo Rasterizer
* **Visualizations**: Recharts, Canvas Confetti

### **Backend & AI Services**
* **Runtime**: Node.js 20 (ES Modules) + Express
* **Database**: SQLite3 (with GCS Fuse resilient auto-retry wrapper)
* **AI Orchestration**: Dynamic Model Registry (`modelRegistry.js`) across Google Generative AI SDK, OpenAI SDK, and Anthropic Claude SDK
* **Crawling & Search**: Cheerio HTML Metadata Scraper, Headless Chromium (`puppeteer-core`), Google PageSpeed Insights API, Serper Google Search API, Wikidata/Wikipedia Grounding
* **Email & Security**: Nodemailer (Gmail SMTP), JWT, bcryptjs, Helmet

### **Cloud & Deployment**
* **Cloud Platform**: Google Cloud Platform (GCP)
* **Compute**: Google Cloud Run (`enomai-aio` in `us-central1`, `--max-instances=1`, `--memory=1Gi`)
* **CI/CD**: Google Cloud Build (`cloudbuild.yaml`) + `Dockerfile` (multi-stage build with Alpine Chromium)
* **Secrets**: GCP Secret Manager (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `SERPER_API_KEY`, `PAGESPEED_API_KEY`, `JWT_SECRET`, `GMAIL_APP_PASSWORD`, LinkedIn & Facebook OAuth credentials)
* **Storage**: Google Cloud Storage Bucket (`gcsfuse` volume mount at `/app/db/enomai_aio.db`)

---

## 📁 Repository Structure

```text
enomai-aio/
├── server/                         # Node.js Express Backend
│   ├── routes/
│   │   └── api.js                  # REST API (Auth, MFA, Journey, Q&A, Brand Safety, Admin, Social OAuth)
│   ├── services/
│   │   ├── aiClients.js            # Shared AI client helpers & key sanitization
│   │   ├── auditService.js         # Admin & security audit trail logger
│   │   ├── claudeService.js        # Anthropic Claude integration
│   │   ├── emailService.js         # Gmail SMTP onboarding & alerts
│   │   ├── facebookService.js      # Facebook OAuth & publishing
│   │   ├── geminiService.js        # Google Gemini integration
│   │   ├── geoEvidenceProbeService.js # Serper + Gemini 4-signal evidence probes
│   │   ├── linkedinService.js      # LinkedIn OAuth & publishing
│   │   ├── mfaService.js           # TOTP MFA secret generation & verification
│   │   ├── modelRegistry.js        # Dynamic Gemini/OpenAI model discovery & fallback
│   │   ├── multiModelDraftService.js # Multi-engine social post drafting
│   │   ├── openaiService.js        # OpenAI integration
│   │   ├── psiService.js           # Google PageSpeed Insights / Lighthouse fallback
│   │   ├── qaService.js            # Grounded Q&A generation & extractive fallback
│   │   ├── researchAgent.js        # Research & news curation for social drafts
│   │   ├── searchService.js        # Serper search & Wikipedia summary retrieval
│   │   └── spaRenderer.js          # Headless Chromium SPA rendering
│   ├── utils/
│   │   ├── qaAuditAnalyzer.js      # Script gates, promo/entity/duplicate Q&A checks
│   │   └── solutionValidator.js    # Validates generated code/fix solutions
│   ├── db.js                       # SQLite wrapper with GCS Fuse self-healing retries
│   ├── scraper.js                  # Hybrid crawler, schema & entity extractor
│   └── server.js                   # Express app & static frontend server
├── src/                            # React Frontend Application
│   ├── components/                 # CompanyLogo, Footer, TermsAgreementModal, etc.
│   ├── pages/                      # Home, Landing, GEOJourney, GenerateQA, BrandSafetyScanner,
│   │                               # CompetitiveMonitoring, History, Admin, Help, Pricing, Blog, etc.
│   ├── utils/                      # pdfEngine.js, qaCompliancePdf.js, geoJourneyPdf.js,
│   │                               # brandSafetyPdf.js, qaAuditAnalyzer.js, diagnosticInsights.js
│   ├── App.jsx                     # Layout Shell with AuthContext, ErrorBoundary & DebugContext
│   └── main.jsx                    # React DOM Entry
├── public/                         # Static Assets (Favicon, Logos, Fonts, Banners)
├── Dockerfile                      # Multi-stage production container build (Node 20 + Chromium)
├── cloudbuild.yaml                 # GCP Cloud Build CI/CD pipeline definition
├── push.ps1                        # Sync, pre-commit secret scan, commit & push script
└── package.json                    # Package dependencies and scripts
```

---

## 💻 Local Development Setup

### Prerequisites
* Node.js 20+
* npm

### Installation & Run

1. **Clone Repository**:
   ```bash
   git clone https://github.com/isaacbeeri/enomai-aio.git
   cd enomai-aio
   ```

2. **Install Dependencies**:
   ```bash
   npm install
   ```

3. **Configure Environment Variables**:
   Create a `.env` file in the root directory (required in production; `JWT_SECRET` fails closed if missing in production):
   ```env
   PORT=3001
   NODE_ENV=development
   JWT_SECRET=your_jwt_secret_key
   GEMINI_API_KEY=your_google_gemini_api_key
   OPENAI_API_KEY=your_openai_api_key
   ANTHROPIC_API_KEY=your_anthropic_api_key
   SERPER_API_KEY=your_serper_api_key
   PAGESPEED_API_KEY=your_google_pagespeed_api_key
   GMAIL_APP_PASSWORD=your_gmail_app_password
   ```

4. **Start Backend & Frontend Development Servers**:
   Run the Express API server (default port `3001`) and Vite dev server (port `5173`, proxying `/api` to `http://127.0.0.1:3001`):
   ```bash
   npm run server
   npm run dev
   ```

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
