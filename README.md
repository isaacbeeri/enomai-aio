# Enomai AIO — Generative Engine Optimization (GEO) Platform

[![License: MIT](https://img.shields.io/badge/License-MIT-purple.svg)](LICENSE)
[![Build Status](https://img.shields.io/badge/Build-Passing-emerald.svg)](https://enomai.com)
[![Version](https://img.shields.io/badge/Version-1.0.0-blue.svg)](https://enomai.com)
[![Platform](https://img.shields.io/badge/Platform-Google%20Cloud%20Run-blueviolet.svg)](https://enomai.com)

**Enomai AIO** is an enterprise-grade **Generative Engine Optimization (GEO)** and **AI Search Visibility Platform**. As generative search engines like SearchGPT, Perplexity, Gemini, Copilot, and Claude rewrite the rules of digital discovery, Enomai AIO evaluates your brand’s presence across five core retrieval traits, simulates multi-engine visibility, generates fact-checked Q&As, and automates social distribution.

🌐 **Live Application**: [https://enomai.com](https://enomai.com)

---

## 🚀 Key Features & Core Capabilities

### 📊 1. 5-Trait GEO Evaluation Matrix
Evaluates websites across five fundamental traits required for AI citation and organic recommendation:
* **Technical Accessibility**: Validates schema markup, clean HTML5 semantic structure, and crawler accessibility.
* **Content Snippability**: Measures formatting density (lists, tables, concise definitions) for zero-click AI extraction.
* **Semantic Relevance**: Evaluates topical alignment against core search queries.
* **Topical Authority**: Assesses domain depth, factual grounding, and specialized expertise.
* **Brand Mentions**: Tracks off-page brand visibility and web consensus.

### 🤖 2. Multi-Engine Search Simulation & Consensus Scoring
Simulates how primary generative engines (ChatGPT, Gemini, Copilot, Grok, Claude) interpret search queries and cite source URLs, providing real-time citation probabilities and sentiment analysis.

### 💡 3. Fact-Checked Q&A Workspace & Solution Generator
Automates the creation of high-density Q&A pairs and technical solutions formatted specifically to earn AI citations and featured snippets.

### 📈 4. Competitive Brand Monitoring
Track your brand's Share of Voice (SOV) against key competitors in AI-generated search responses over time.

### 📢 5. Social Publishing & AI Draft Generator
Integrates directly with **LinkedIn Personal Profiles** and **Company Pages**:
* **Custom Topic Instructions**: Enter specific prompt angles or target industries.
* **Category Filters**: Filter source content across *Research*, *News*, and *Websites*.
* **Full Story Isolation**: Excludes paywalls and abstract-only pages (e.g. arXiv abstracts), selecting full-text articles.
* **Automated Post Drafting**: Uses `gemini-3.5-flash` to write high-converting, scroll-stopping LinkedIn posts with `#GEO #AImaster` hashtags.

### 🔐 6. Security, Admin Cockpit & Self-Healing Storage
* **Two-Factor Authentication (2FA/MFA)**: Built-in TOTP security for user accounts.
* **Admin Portal**: Audit trail logging (`ADMIN_USER_INVITE`, system actions) and token credit management.
* **Automated Email Onboarding**: Casual email invitations dispatched automatically via Gmail SMTP / Resend API.
* **Self-Healing SQLite Storage**: Auto-recovering SQLite connection layer over Google Cloud Storage (GCS Fuse) volume mounts to handle container rolling restarts seamlessly without data loss.

---

## 🛠️ Technology Stack

### **Frontend**
* **Framework**: React 18 + Vite
* **Styling**: Vanilla CSS + TailwindCSS + Custom Glassmorphism Theme
* **Components & UI**: Radix UI, Lucide Icons, Framer Motion
* **Visualizations**: Recharts, Canvas Confetti

### **Backend & AI Services**
* **Runtime**: Node.js 20 (ES Modules) + Express
* **Database**: SQLite3 (with GCS Fuse resilient auto-retry wrapper)
* **AI Orchestration**: 
  * Google Generative AI SDK (`gemini-3.5-flash`)
  * OpenAI API (`gpt-4o-mini`)
  * Anthropic Claude SDK
* **Search & Scraper**: Serper Google Search API, Cheerio HTML Metadata Scraper
* **Email & Auth**: Nodemailer (Gmail SMTP), JWT, bcryptjs

### **Cloud & Deployment**
* **Cloud Platform**: Google Cloud Platform (GCP)
* **Compute**: Google Cloud Run (Auto-scaling 0-20 instances)
* **CI/CD**: Google Cloud Build (`cloudbuild.yaml`)
* **Secrets**: GCP Secret Manager (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `JWT_SECRET`, `GMAIL_APP_PASSWORD`, etc.)
* **Storage**: Google Cloud Storage Bucket (`gcsfuse`)

---

## 📁 Repository Structure

```
enomai-aio/
├── server/                    # Node.js Express Backend
│   ├── routes/                # API Endpoints (Auth, Audit, Journey, Admin, LinkedIn)
│   ├── services/              # AI Services, Scraper, Email, Search, Audit Trail
│   ├── db.js                  # SQLite database wrapper with GCS Fuse self-healing retries
│   └── server.js              # Server entry point
├── src/                       # React Frontend Application
│   ├── components/            # Reusable UI Components & Modals
│   ├── pages/                 # Application Views (Home, Landing, GEOJourney, Admin, etc.)
│   ├── App.jsx                # Layout Shell with HTML5 Semantic Landmarks & ARIA Roles
│   └── main.jsx               # React DOM Entry
├── public/                    # Static Assets (Favicon, Logos, Banners)
├── Dockerfile                 # Multi-stage production container build
├── cloudbuild.yaml            # GCP Cloud Build CI/CD pipeline definition
├── push.ps1                   # Automated build & deployment script
└── package.json               # Package dependencies and scripts
```

---

## 💻 Local Development Setup

### Prerequisites
* **Node.js**: v20+ 
* **npm**: v10+
* **Git**

### Installation Steps

1. **Clone the Repository**:
   ```bash
   git clone https://github.com/isaacbeeri/enomai-aio.git
   cd enomai-aio
   ```

2. **Install Dependencies**:
   ```bash
   npm install
   ```

3. **Configure Environment Variables**:
   Create a `.env` file in the project root (never commit `.env` to version control):
   ```env
   PORT=8080
   NODE_ENV=development
   JWT_SECRET=your-local-jwt-secret
   GEMINI_API_KEY=your-gemini-api-key
   OPENAI_API_KEY=your-openai-api-key
   SERPER_API_KEY=your-serper-api-key
   SMTP_USER=your-email@gmail.com
   GMAIL_APP_PASSWORD=your-google-app-password
   ```

4. **Run the Development Application**:
   * **Frontend Dev Server**:
     ```bash
     npm run dev
     ```
   * **Backend API Server**:
     ```bash
     npm run server
     ```

5. Access the local app at `http://localhost:5173`.

---

## ☁️ Deployment Guide

The repository includes an automated PowerShell build script `push.ps1` that commits code changes and triggers Google Cloud Build:

```powershell
powershell -ExecutionPolicy Bypass -File .\push.ps1
```

### Manual GCP Cloud Build Deployment:
```bash
gcloud builds submit --config=cloudbuild.yaml
```

The Cloud Run service is automatically deployed to:
`https://enomai-aio-672519695651.us-central1.run.app` (routed to `https://enomai.com`).

---

## 🔒 Security & Privacy

* **Secrets Management**: Sensitive credentials (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `GMAIL_APP_PASSWORD`) are injected via GCP Secret Manager at runtime.
* **Environment Protection**: `.env` files are strictly ignored via `.gitignore` and `.dockerignore`.
* **Database Resilience**: `db.js` monitors SQLite file handle status and re-opens connections on disk I/O shifts.

---

## 📄 License & Contact

* **Author / Admin**: Isaac Beeri ([isaac.beeri@gmail.com](mailto:isaac.beeri@gmail.com))
* **Company**: Enomai AIO
* **Website**: [https://enomai.com](https://enomai.com)

*Copyright © 2026 Enomai AIO. All rights reserved.*
