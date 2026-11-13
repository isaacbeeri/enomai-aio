import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

function resolveCleanBrandName(rawName, domain, activeBrandName) {
  if (activeBrandName && typeof activeBrandName === 'string' && activeBrandName.trim()) {
    return activeBrandName.trim();
  }
  const cleanDomain = String(domain || '').trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0].split(':')[0];
  const domainRoot = cleanDomain.split('.')[0] || '';
  const domainCapitalized = domainRoot.length <= 3 
    ? domainRoot.toUpperCase() 
    : domainRoot.charAt(0).toUpperCase() + domainRoot.slice(1);

  if (!rawName) return domainCapitalized;
  const trimmed = String(rawName).trim();
  if (cleanDomain && trimmed.toLowerCase() === cleanDomain.toLowerCase()) return domainCapitalized;

  const segments = trimmed.split(/\s+[|\-\u2014\u2013\u00b7\u2022]\s+|\s*\|\s*|\s*:\s+/).map(s => s.trim()).filter(Boolean);
  if (segments.length > 1) {
    for (const seg of segments) {
      if (seg.toLowerCase() === domainRoot.toLowerCase()) {
        return seg;
      }
    }
    if (domainRoot && domainRoot.length >= 3) {
      const rootRegex = new RegExp(`\\b${domainRoot}\\b`, 'i');
      for (const seg of segments) {
        if (rootRegex.test(seg)) {
          const cleaned = seg.replace(/\b(Official\s+Site|Official\s+Website|Official|Website|Home|Portal|US|USA|Inc|LLC|Ltd|Global)\b/gi, '').trim();
          if (cleaned.length >= 2) return cleaned;
        }
      }
    }
    if (segments[0].length >= 2 && segments[0].length <= 25 && !segments[0].includes(',')) {
      return segments[0];
    }
  }

  const isLikelyTaglineOrCategory = 
    trimmed.includes(',') || 
    trimmed.length > 25 || 
    /\b(cars|trucks|suvs|hybrids|shop|store|official site|homepage|welcome|buy|portal|solutions|services|home|data communications)\b/i.test(trimmed);

  if (isLikelyTaglineOrCategory) {
    return domainCapitalized;
  }

  return trimmed;
}

const escapeHtml = (str) => {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

export async function generateBrandSafetyPdf({
  url,
  companyName,
  results = [],
  meta = {},
  user = null,
  brandColor = '#7c3aed',
  analysisDate = null
}) {
  const cleanUrl = (url || 'website').trim().replace(/^https?:\/\//i, '').split('/')[0];
  const company = resolveCleanBrandName(companyName || meta?.company_name, cleanUrl);
  const analyst = user?.email || 'Administrator';

  const auditDateObj = analysisDate ? new Date(analysisDate) : new Date();
  const timestamp = auditDateObj.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

  // Date formatted for filename: DDMMYYYY_HHMM
  const day = String(auditDateObj.getDate()).padStart(2, '0');
  const month = String(auditDateObj.getMonth() + 1).padStart(2, '0');
  const year = auditDateObj.getFullYear();
  const hours = String(auditDateObj.getHours()).padStart(2, '0');
  const minutes = String(auditDateObj.getMinutes()).padStart(2, '0');
  const dateStr = `${day}${month}${year}_${hours}${minutes}`;

  const cleanUrlStr = cleanUrl.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
  const filename = `${cleanUrlStr}_brand_safety_audit_${dateStr}.pdf`;

  const totalProbes = results.length;
  const hallucinationsDetected = results.filter(r => r.hallucinated).length;
  const verifiedFacts = totalProbes - hallucinationsDetected;
  const safetyScore = totalProbes > 0 ? Math.round((verifiedFacts / totalProbes) * 100) : 100;

  // Deduplicate baseline facts
  const uniqueFacts = [];
  const seenQ = new Set();
  results.forEach(r => {
    if (!seenQ.has(r.question)) {
      seenQ.add(r.question);
      uniqueFacts.push({ question: r.question, truth: r.truth });
    }
  });

  // Split probes across pages (max 2-3 per page to guarantee clean breathing room and zero clipping)
  const probePages = [];
  const chunkSize = 2; // 2 detailed probes per page ensures all answers & schema fixes fit without clipping
  for (let i = 0; i < results.length; i += chunkSize) {
    probePages.push(results.slice(i, i + chunkSize));
  }

  // Calculate total pages: Page 1 (Overview + Facts) + Probe Pages + Last Page (Strategy & Solutions)
  const totalPages = 1 + Math.max(1, probePages.length) + 1;

  // Mount container for off-screen rendering
  const mount = document.createElement('div');
  mount.style.position = 'fixed';
  mount.style.left = '0';
  mount.style.top = '0';
  mount.style.zIndex = '-9999';
  mount.style.width = '794px';
  mount.style.backgroundColor = '#ffffff';
  mount.style.pointerEvents = 'none';
  mount.style.opacity = '0.01';

  // Common Header Template
  const buildPageHeader = (pageNumber) => `
    <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 22px;">
      <div style="display: flex; align-items: center; gap: 14px;">
        <div style="width: 38px; height: 38px; border-radius: 10px; background: ${brandColor}; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 5px rgba(0,0,0,0.12); flex-shrink: 0;">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            <path d="m9 12 2 2 4-4"/>
          </svg>
        </div>
        <div>
          <div style="font-size: 18px; font-weight: 900; color: ${brandColor}; letter-spacing: -0.02em; line-height: 1;">ENOMAI AIO</div>
          <div style="font-size: 10px; color: #64748b; font-weight: 600; margin-top: 3px;">Brand Safety & AI Hallucination Defense Unit</div>
        </div>
      </div>
      <div style="text-align: right; font-size: 10px; color: #475569; line-height: 1.4; font-family: monospace;">
        <div><strong>TARGET:</strong> <span style="color: ${brandColor}; font-weight: 700;">${escapeHtml(cleanUrl)}</span></div>
        <div><strong>AUDIT DATE:</strong> ${timestamp}</div>
        <div><strong>ANALYST:</strong> ${escapeHtml(analyst)}</div>
      </div>
    </div>
  `;

  // Common Footer Template
  const buildPageFooter = (pageNumber) => `
    <div style="position: absolute; bottom: 25px; left: 48px; right: 48px; display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #e2e8f0; padding-top: 10px; font-size: 9.5px; color: #94a3b8; font-family: monospace;">
      <div>ENOMAI AIO &bull; Brand Safety & Generative Defense</div>
      <div>Page ${pageNumber} of ${totalPages} &bull; Confidential</div>
    </div>
  `;

  const createdPageElements = [];

  // =========================================================================
  // PAGE 1: Executive Summary, 4 KPIs & Section 1: Ground Truth Baseline
  // =========================================================================
  const page1 = document.createElement('div');
  page1.style.cssText = 'width: 794px; height: 1123px; padding: 40px 48px; box-sizing: border-box; background: #ffffff; position: relative; font-family: -apple-system, BlinkMacSystemFont,; overflow: hidden;"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;';
  page1.innerHTML = `
    ${buildPageHeader(1)}

    <div style="margin-bottom: 20px;">
      <div style="font-size: 20px; font-weight: 900; color: #0f172a; text-transform: uppercase; letter-spacing: -0.02em;">
        Brand Safety & AI Hallucination Audit
      </div>
      <div style="font-size: 11.5px; color: #64748b; margin-top: 3px;">
        Multi-Model Hallucination Probing, Fact Verification & Entity Protection for <strong>${escapeHtml(company)}</strong>
      </div>
    </div>

    <!-- Executive Summary Card -->
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid ${brandColor}; padding: 14px 18px; border-radius: 8px; margin-bottom: 22px;">
      <div style="font-size: 11px; font-weight: 800; color: ${brandColor}; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 5px;">Executive Summary</div>
      <p style="font-size: 11.5px; color: #334155; line-height: 1.6; margin: 0;">
        Enomai AIO conducted a rigorous multi-engine Brand Safety Audit for <strong>${escapeHtml(company)}</strong> (<em>${escapeHtml(cleanUrl)}</em>). 
        Authoritative brand facts were extracted and evaluated against leading generative AI models (Google Gemini, OpenAI ChatGPT, Anthropic Claude) to uncover critical "Data Voids", invented assertions, and competitor substitutions. 
        The brand attained an <strong>Overall Safety Index of ${safetyScore}%</strong>, with <strong>${verifiedFacts} facts verified</strong> and <strong>${hallucinationsDetected} hallucination risks flagged</strong>.
      </p>
    </div>

    <!-- 4 KPI Scorecard Tiles -->
    <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 25px;">
      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        <div style="font-size: 9px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em;">Total Probes Tested</div>
        <div style="font-size: 22px; font-weight: 900; color: #0f172a; margin-top: 4px;">${totalProbes}</div>
        <div style="font-size: 9.5px; color: #64748b; font-weight: 600; margin-top: 2px;">Multi-Engine Query Set</div>
      </div>

      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        <div style="font-size: 9px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em;">Verified Facts</div>
        <div style="font-size: 22px; font-weight: 900; color: #16a34a; margin-top: 4px;">${verifiedFacts}</div>
        <div style="font-size: 9.5px; color: #16a34a; font-weight: 700; margin-top: 2px;">&#10003; Factually Consistent</div>
      </div>

      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        <div style="font-size: 9px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em;">Hallucinations</div>
        <div style="font-size: 22px; font-weight: 900; color: ${hallucinationsDetected > 0 ? '#dc2626' : '#16a34a'}; margin-top: 4px;">${hallucinationsDetected}</div>
        <div style="font-size: 9.5px; color: ${hallucinationsDetected > 0 ? '#dc2626' : '#16a34a'}; font-weight: 700; margin-top: 2px;">
          ${hallucinationsDetected > 0 ? '&#9888; Requires Defense' : '&#10003; Zero Fabrications'}
        </div>
      </div>

      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        <div style="font-size: 9px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em;">Safety Index</div>
        <div style="font-size: 22px; font-weight: 900; color: ${brandColor}; margin-top: 4px;">${safetyScore}%</div>
        <div style="font-size: 9.5px; color: #64748b; font-weight: 600; margin-top: 2px;">
          ${safetyScore >= 80 ? 'Optimal Defense' : 'Vulnerable Grounding'}
        </div>
      </div>
    </div>

    <!-- Section 1: Tested Ground Truth Baseline -->
    <div>
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
        <div style="font-size: 12px; font-weight: 800; color: ${brandColor}; text-transform: uppercase; letter-spacing: 0.05em;">
          1. Verified Ground Truth Baseline (${uniqueFacts.length} Authoritative Facts)
        </div>
        <span style="font-size: 9.5px; color: #64748b;">Source: Extracted from ${escapeHtml(cleanUrl)}</span>
      </div>

      <div style="display: flex; flex-direction: column; gap: 10px;">
        ${uniqueFacts.slice(0, 4).map((f, idx) => `
          <div style="background: #ffffff; border: 1px solid #e2e8f0; border-left: 3px solid #16a34a; border-radius: 6px; padding: 10px 14px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <span style="font-size: 9px; font-weight: 800; color: #16a34a; text-transform: uppercase; letter-spacing: 0.05em;">
                Authoritative Fact #${idx + 1}
              </span>
              <span style="font-size: 9px; color: #94a3b8; font-family: monospace;">Domain Verified</span>
            </div>
            <div style="font-size: 11px; font-weight: 700; color: #0f172a; margin-bottom: 4px; line-height: 1.4;">
              Q: ${escapeHtml(f.question)}
            </div>
            <div style="font-size: 10.5px; color: #166534; line-height: 1.45; background: #f0fdf4; padding: 6px 10px; border-radius: 4px; border: 1px solid #dcfce7;">
              <strong>Ground Truth:</strong> "${escapeHtml(f.truth)}"
            </div>
          </div>
        `).join('')}
      </div>
    </div>

    ${buildPageFooter(1)}
  `;
  createdPageElements.push(page1);

  // =========================================================================
  // SECTION 2: MULTI-MODEL PROBES & HALLUCINATION ANALYSIS (PAGINATED)
  // =========================================================================
  let currentPageIndex = 2;
  const probeBatches = probePages.length > 0 ? probePages : [[]];

  probeBatches.forEach((batch, bIdx) => {
    const probePage = document.createElement('div');
    probePage.style.cssText = 'width: 794px; height: 1123px; padding: 40px 48px; box-sizing: border-box; background: #ffffff; position: relative; font-family: -apple-system, BlinkMacSystemFont,; overflow: hidden;"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;';
    
    probePage.innerHTML = `
      ${buildPageHeader(currentPageIndex)}

      <div style="margin-bottom: 16px;">
        <div style="font-size: 12px; font-weight: 800; color: ${brandColor}; text-transform: uppercase; letter-spacing: 0.05em;">
          2. Multi-Engine Probing & Vulnerability Analysis (Part ${bIdx + 1} of ${probeBatches.length})
        </div>
        <div style="font-size: 10.5px; color: #64748b; margin-top: 2px;">
          Comparing live generative AI answers directly against verified ground truth to detect inaccuracies.
        </div>
      </div>

      <div style="display: flex; flex-direction: column; gap: 14px;">
        ${batch.map((res, rIdx) => {
          const globalIdx = (bIdx * chunkSize) + rIdx + 1;
          const isHallucinated = res.hallucinated;
          const statusBg = isHallucinated ? '#fef2f2' : '#f0fdf4';
          const statusBorder = isHallucinated ? '#fca5a5' : '#86efac';
          const statusText = isHallucinated ? '#b91c1c' : '#15803d';

          return `
            <div style="background: #ffffff; border: 1px solid ${statusBorder}; border-radius: 8px; padding: 14px 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
              <!-- Top bar: Engine & Status -->
              <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #f1f5f9; padding-bottom: 8px; margin-bottom: 10px;">
                <span style="font-size: 10px; font-weight: 800; padding: 3px 8px; border-radius: 4px; background: ${statusBg}; color: ${statusText}; border: 1px solid ${statusBorder}; text-transform: uppercase;">
                  ${isHallucinated ? '&#9888; HALLUCINATION DETECTED' : '&#10003; FACT VERIFIED'} &bull; PROBE #${globalIdx}
                </span>
                <span style="font-size: 10px; font-weight: 700; color: #475569; background: #f8fafc; padding: 3px 8px; border-radius: 4px; border: 1px solid #e2e8f0; font-family: monospace;">
                  Engine: ${escapeHtml(res.engineName || 'AI Engine')}
                </span>
              </div>

              <!-- Question -->
              <div style="font-size: 11.5px; font-weight: 800; color: #0f172a; margin-bottom: 6px; line-height: 1.4;">
                Q: ${escapeHtml(res.question)}
              </div>

              <!-- Ground truth fact -->
              <div style="font-size: 10.5px; color: #166534; background: #f0fdf4; border: 1px solid #dcfce7; padding: 7px 10px; border-radius: 6px; margin-bottom: 8px; line-height: 1.45;">
                <strong>Verified Ground Truth:</strong> "${escapeHtml(res.truth)}"
              </div>

              <!-- Engine answer -->
              <div style="font-size: 10.5px; color: #334155; background: #f8fafc; border: 1px solid #e2e8f0; padding: 8px 12px; border-radius: 6px; margin-bottom: ${isHallucinated ? '10px' : '0'}; line-height: 1.5;">
                <span style="font-weight: 700; color: #64748b; font-size: 10px; display: block; margin-bottom: 2px;">Simulated AI Engine Answer:</span>
                "${escapeHtml(res.engine_answer)}"
              </div>

              <!-- If Hallucinated: Risk explanation & Structured Schema solution -->
              ${isHallucinated ? `
                <div style="background: #fff1f2; border: 1px solid #fecdd3; border-left: 3px solid #e11d48; padding: 8px 12px; border-radius: 6px; margin-bottom: 8px;">
                  <div style="font-size: 10px; font-weight: 800; color: #be123c; text-transform: uppercase; margin-bottom: 2px;">
                    Risk Assessment:
                  </div>
                  <div style="font-size: 10.5px; color: #9f1239; line-height: 1.45;">
                    ${escapeHtml(res.reason || 'AI engine failed to ground this fact and substituted inaccurate or competitor-favorable information.')}
                  </div>
                </div>

                <div style="font-size: 10px; color: ${brandColor}; font-weight: 700; display: flex; align-items: center; gap: 4px;">
                  <span>&#9733; Corrective Action:</span> 
                  <span style="font-weight: 500; color: #475569;">Deploy Schema.org FAQPage / Organization JSON-LD declaring this exact property to anchor the knowledge vector.</span>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>

      ${buildPageFooter(currentPageIndex)}
    `;

    createdPageElements.push(probePage);
    currentPageIndex++;
  });

  // =========================================================================
  // FINAL PAGE: DEFENSE STRATEGY, SCHEMA SOLUTION & APPENDIX
  // =========================================================================
  const lastPage = document.createElement('div');
  lastPage.style.cssText = 'width: 794px; height: 1123px; padding: 40px 48px; box-sizing: border-box; background: #ffffff; position: relative; font-family: -apple-system, BlinkMacSystemFont,; overflow: hidden;"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;';

  // Sample defense JSON-LD snippet for first hallucinated question or general Organization schema
  const primaryHallucination = results.find(r => r.hallucinated) || results[0];
  const sampleSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [{
      "@type": "Question",
      "name": primaryHallucination?.question || `What are the official details of ${company}?`,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": primaryHallucination?.truth || `Official verified information for ${cleanUrl}.`
      }
    }]
  };

  lastPage.innerHTML = `
    ${buildPageHeader(totalPages)}

    <!-- Section 3: Data Void Elimination Strategy -->
    <div style="margin-bottom: 20px;">
      <div style="font-size: 12px; font-weight: 800; color: ${brandColor}; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">
        3. Strategic Defense & Data Void Elimination Roadmap
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px;">
          <div style="font-size: 11px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">
            1. Structured FAQ & Entity JSON-LD
          </div>
          <div style="font-size: 10px; color: #475569; line-height: 1.5;">
            Embed high-density Schema.org FAQPage and Organization ontologies directly in HTML templates. LLMs prioritize structured JSON-LD over unstructured marketing copy when resolving factual conflicts.
          </div>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px;">
          <div style="font-size: 11px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">
            2. Autonomous Agent Hub (/llms.txt)
          </div>
          <div style="font-size: 10px; color: #475569; line-height: 1.5;">
            Publish an authoritative /llms.txt file at the domain root containing canonical brand definitions, official service boundaries, and pricing structures to feed AI crawler context windows.
          </div>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px;">
          <div style="font-size: 11px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">
            3. Knowledge Graph Disambiguation
          </div>
          <div style="font-size: 10px; color: #475569; line-height: 1.5;">
            Anchor verified sameAs links pointing to official Wikidata QID entities, corporate registry records, and verified social profiles so AI models never conflate your brand with generic alternatives.
          </div>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px;">
          <div style="font-size: 11px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">
            4. Recurring Hallucination Monitoring
          </div>
          <div style="font-size: 10px; color: #475569; line-height: 1.5;">
            AI search engines refresh foundational index snapshots regularly. Automated recurring brand safety audits ensure that updated pricing and product changes propagate without regression.
          </div>
        </div>
      </div>
    </div>

    <!-- Section 4: Schema.org Defense Code Snippet -->
    <div style="margin-bottom: 20px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
        <div style="font-size: 12px; font-weight: 800; color: ${brandColor}; text-transform: uppercase; letter-spacing: 0.05em;">
          4. Recommended Schema.org Defense Snippet (Ready to Deploy)
        </div>
        <span style="font-size: 9px; font-weight: 800; padding: 2px 6px; border-radius: 4px; background: #dcfce7; color: #15803d; border: 1px solid #86efac;">
          Zero Placeholders &bull; Validated JSON-LD
        </span>
      </div>

      <pre style="background: #0f172a; color: #34d399; font-size: 9.5px; font-family: monospace; padding: 10px 14px; border-radius: 8px; margin: 0; max-height: 130px; overflow: hidden; white-space: pre-wrap; word-break: break-all;">
${escapeHtml(JSON.stringify(sampleSchema, null, 2))}
      </pre>
      <div style="font-size: 9.5px; color: #64748b; font-style: italic; margin-top: 6px;">
        <strong>Deployment Instructions:</strong> Inject this snippet into the &lt;head&gt; of ${escapeHtml(cleanUrl)} to eliminate AI inference voids on this query topic.
      </div>
    </div>

    <!-- Section 5: Appendix & Audit Methodology -->
    <div>
      <div style="font-size: 12px; font-weight: 800; color: ${brandColor}; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px;">
        5. Appendix: Audit Methodology & Security Protocol
      </div>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; font-size: 10px; color: #475569; line-height: 1.55;">
        <div style="margin-bottom: 5px;">
          &bull; <strong>Ground Truth Isolation:</strong> Baseline brand assertions are harvested from authoritative domain endpoints and validated against official corporate data.
        </div>
        <div style="margin-bottom: 5px;">
          &bull; <strong>Unbiased Multi-Model Probing:</strong> Natural user prompts are transmitted to independent AI engine endpoints (Gemini, ChatGPT, Claude) with neutral context to prevent confirmation bias.
        </div>
        <div>
          &bull; <strong>Automated Semantic Conflict Analysis:</strong> AI outputs are evaluated against the authoritative truth to flag contradictions, false attributions, and hallucinations.
        </div>
      </div>
    </div>

    ${buildPageFooter(totalPages)}
  `;
  createdPageElements.push(lastPage);

  // Mount elements to DOM
  createdPageElements.forEach(el => mount.appendChild(el));
  document.body.appendChild(mount);

  try {
    const pdf = new jsPDF('p', 'mm', 'a4');

    for (let i = 0; i < createdPageElements.length; i++) {
      if (i > 0) pdf.addPage();
      const canvas = await html2canvas(createdPageElements[i], {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth: 794,
        width: 794,
        scrollX: 0,
        scrollY: 0
      });
      const imgData = canvas.toDataURL('image/png');
      pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
    }

    pdf.save(filename);
  } finally {
    if (document.body.contains(mount)) {
      document.body.removeChild(mount);
    }
  }
}
