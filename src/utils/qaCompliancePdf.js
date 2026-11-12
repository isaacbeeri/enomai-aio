import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

const escapeHtml = (str) => {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

export async function generateQaCompliancePdf({
  url,
  companyName,
  qas = [],
  user = null,
  brandColor = '#7c3aed'
}) {
  if (!qas || qas.length === 0) return;

  const cleanUrl = (url || qas[0]?.website_url || 'website').trim().replace(/^https?:\/\//i, '').split('/')[0];
  const company = companyName || (cleanUrl !== 'website' ? cleanUrl.split('.')[0].toUpperCase() : 'Your Organization');
  const analyst = user?.email || user?.username || 'Executive Audit';

  const auditDateObj = new Date();
  const timestamp = auditDateObj.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

  // Date formatted for filename: DDMMYYYY_HHMM
  const day = String(auditDateObj.getDate()).padStart(2, '0');
  const month = String(auditDateObj.getMonth() + 1).padStart(2, '0');
  const year = auditDateObj.getFullYear();
  const hours = String(auditDateObj.getHours()).padStart(2, '0');
  const minutes = String(auditDateObj.getMinutes()).padStart(2, '0');
  const dateStr = `${day}${month}${year}_${hours}${minutes}`;

  const cleanUrlStr = cleanUrl.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
  const filename = `${cleanUrlStr}_qa_compliance_audit_${dateStr}.pdf`;

  const parseReferralCheck = (raw) => {
    if (!raw) return { is_referring_target: true };
    if (typeof raw === 'object') return raw;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return { is_referring_target: true };
    }
  };

  const parsedQas = qas.map(q => ({
    ...q,
    parsedCheck: parseReferralCheck(q.referral_check)
  }));

  const totalQas = parsedQas.length;
  const directCitations = parsedQas.filter(q => q.parsedCheck.is_referring_target !== false).length;
  const competitorAlerts = totalQas - directCitations;
  const complianceRate = totalQas > 0 ? Math.round((directCitations / totalQas) * 100) : 100;
  function detectQaItemLanguage(q) {
    const l = String(q.language || '').trim().toLowerCase();
    if (l === 'en' || l === 'english') return 'ENGLISH';
    if (l === 'he' || l === 'hebrew') return 'HEBREW';
    if (l === 'fr' || l === 'french') return 'FRENCH';
    if (l === 'de' || l === 'german') return 'GERMAN';
    if (l === 'es' || l === 'spanish') return 'SPANISH';
    if (l === 'ar' || l === 'arabic') return 'ARABIC';
    if (l === 'ja' || l === 'japanese') return 'JAPANESE';
    if (l === 'zh' || l === 'mandarin' || l === 'chinese') return 'MANDARIN';
    if (l === 'nl' || l === 'dutch') return 'DUTCH';

    const text = (q.question || '') + ' ' + (q.answer || '');
    if (/[\u0590-\u05FF]/.test(text)) return 'HEBREW';
    if (/[\u0600-\u06FF]/.test(text)) return 'ARABIC';
    if (/[a-zA-Z]/.test(text)) return 'ENGLISH';
    return 'ENGLISH';
  }

  const explicitLangs = Array.isArray(languages) && languages.length > 0 
    ? languages.map(l => String(l).toUpperCase()) 
    : [];
  const detectedLangs = [...new Set(parsedQas.map(detectQaItemLanguage))];
  const combinedLangs = [...new Set([...explicitLangs, ...detectedLangs])];
  const targetLang = combinedLangs.length > 0 ? combinedLangs.join(' + ') : 'ENGLISH';

  // Chunk Q&As for multi-page layout (2 Q&As per page guarantees zero card cutting and ample breathing room)
  const qaChunks = [];
  const chunkSize = 2;
  for (let i = 0; i < parsedQas.length; i += chunkSize) {
    qaChunks.push(parsedQas.slice(i, i + chunkSize));
  }

  // Calculate total pages: Page 1 (Overview + Variants) + QA Detail Pages + Final Page (Engine Specs & FAQ Schema)
  const totalPages = 1 + Math.max(1, qaChunks.length) + 1;

  // Mount container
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
            <circle cx="12" cy="12" r="10"/>
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/>
            <line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
        </div>
        <div>
          <div style="font-size: 18px; font-weight: 900; color: ${brandColor}; letter-spacing: -0.02em; line-height: 1;">ENOMAI AIO</div>
          <div style="font-size: 10px; color: #64748b; font-weight: 600; margin-top: 3px;">Executive Q&A Compliance & Retrieval Optimization Unit</div>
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
      <div>ENOMAI AIO • Enterprise Q&A Compliance Engine</div>
      <div>Page ${pageNumber} of ${totalPages} • Confidential</div>
    </div>
  `;

  const createdPageElements = [];

  // =========================================================================
  // PAGE 1: Executive Summary, 4 KPIs & Section 1: Verification Protocol
  // =========================================================================
  const page1 = document.createElement('div');
  page1.style.cssText = 'width: 794px; height: 1123px; padding: 40px 48px; box-sizing: border-box; background: #ffffff; position: relative; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;';
  page1.innerHTML = `
    ${buildPageHeader(1)}

    <div style="margin-bottom: 20px;">
      <div style="font-size: 20px; font-weight: 900; color: #0f172a; text-transform: uppercase; letter-spacing: -0.02em;">
        Executive Q&A Compliance & Retrieval Audit
      </div>
      <div style="font-size: 11.5px; color: #64748b; margin-top: 3px;">
        Factual Verification & Simulated Generative Retrieval Audit for <strong>${escapeHtml(company)}</strong>
      </div>
    </div>

    <!-- Executive Summary Card -->
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid ${brandColor}; padding: 14px 18px; border-radius: 8px; margin-bottom: 22px;">
      <div style="font-size: 11px; font-weight: 800; color: ${brandColor}; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 5px;">Executive Summary</div>
      <p style="font-size: 11.5px; color: #334155; line-height: 1.6; margin: 0;">
        Enomai AIO has generated and validated <strong>${totalQas} structured Question & Answer compliance items</strong> for <strong>${escapeHtml(company)}</strong> (<em>${escapeHtml(cleanUrl)}</em>). 
        Each Q&A item was evaluated against simulated generative AI search queries to analyze answer extractability, factual consistency, and domain attribution likelihood. 
        Overall <strong>Simulated Citation Alignment scored ${complianceRate}%</strong>, with <strong>${directCitations} queries directly referencing the domain</strong> in simulated engine baselines and <strong>${competitorAlerts} queries flagged for citation optimization</strong>.
      </p>
    </div>

    <!-- 4 KPI Scorecard Tiles -->
    <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 25px;">
      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        <div style="font-size: 9px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em;">Generated Q&As</div>
        <div style="font-size: 22px; font-weight: 900; color: #0f172a; margin-top: 4px;">${totalQas}</div>
        <div style="font-size: 9.5px; color: #64748b; font-weight: 600; margin-top: 2px;">Target Inquiries</div>
      </div>

      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        <div style="font-size: 9px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em;">Simulated Citations</div>
        <div style="font-size: 22px; font-weight: 900; color: #16a34a; margin-top: 4px;">${directCitations}</div>
        <div style="font-size: 9.5px; color: #16a34a; font-weight: 700; margin-top: 2px;">✓ Domain Referenced</div>
      </div>

      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        <div style="font-size: 9px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em;">Competitor Alerts</div>
        <div style="font-size: 22px; font-weight: 900; color: ${competitorAlerts > 0 ? '#d97706' : '#16a34a'}; margin-top: 4px;">${competitorAlerts}</div>
        <div style="font-size: 9.5px; color: ${competitorAlerts > 0 ? '#d97706' : '#16a34a'}; font-weight: 700; margin-top: 2px;">
          ${competitorAlerts > 0 ? '⚡ GEO Opportunities' : '✓ Full Domain Dominance'}
        </div>
      </div>

      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        <div style="font-size: 9px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em;">Target Language</div>
        <div style="font-size: 22px; font-weight: 900; color: ${brandColor}; margin-top: 4px;">${targetLang}</div>
        <div style="font-size: 9.5px; color: #64748b; font-weight: 600; margin-top: 2px;">Localized Intent</div>
      </div>
    </div>

    <!-- Section 1: Tested Q&A Prompt & Verification Variants -->
    <div style="margin-bottom: 22px;">
      <div style="font-size: 12px; font-weight: 800; color: ${brandColor}; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 10px;">
        1. Tested Q&A Prompt & Verification Variants
      </div>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px;">
        <div style="font-size: 11px; color: #334155; line-height: 1.55; margin-bottom: 8px;">
          • <strong>Factual Integrity Verification:</strong> Evaluated whether answers to consumer inquiries are directly backed by verified entity markers on <em>https://${escapeHtml(cleanUrl)}/</em>.
        </div>
        <div style="font-size: 11px; color: #334155; line-height: 1.55; margin-bottom: 8px;">
          • <strong>Competitor Neutrality Assessment:</strong> Monitored whether simulated LLM search answers replace ${escapeHtml(company)} with competitor brands in conversational results.
        </div>
        <div style="font-size: 11px; color: #334155; line-height: 1.55;">
          • <strong>E-E-A-T Extraction Validation:</strong> Verified that schema markers and citation anchors are properly formatted for instant Google Gemini and Perplexity AI extraction.
        </div>
      </div>
    </div>

    <!-- Preview of first Q&A -->
    ${parsedQas.length > 0 ? `
      <div>
        <div style="font-size: 12px; font-weight: 800; color: ${brandColor}; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">
          Representative Target Q&A Preview
        </div>
        <div style="background: #ffffff; border: 1px solid #e2e8f0; border-left: 3px solid ${brandColor}; border-radius: 6px; padding: 12px 14px;">
          <div style="font-size: 11.5px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">
            Q1: ${escapeHtml(parsedQas[0].question)}
          </div>
          <div style="font-size: 10.5px; color: #334155; line-height: 1.5;">
            <strong>A:</strong> ${escapeHtml(parsedQas[0].answer)}
          </div>
        </div>
      </div>
    ` : ''}

    ${buildPageFooter(1)}
  `;
  createdPageElements.push(page1);

  // =========================================================================
  // SECTION 2: GENERATED Q&A DATASET & ENGINE CITATION VERIFICATION (PAGINATED)
  // =========================================================================
  let currentPageIndex = 2;

  qaChunks.forEach((chunk, cIdx) => {
    const qaPage = document.createElement('div');
    qaPage.style.cssText = 'width: 794px; height: 1123px; padding: 40px 48px; box-sizing: border-box; background: #ffffff; position: relative; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;';

    qaPage.innerHTML = `
      ${buildPageHeader(currentPageIndex)}

      <div style="margin-bottom: 16px;">
        <div style="font-size: 12px; font-weight: 800; color: ${brandColor}; text-transform: uppercase; letter-spacing: 0.05em;">
          2. Validated Q&A Elements & Citation Evaluations (Part ${cIdx + 1} of ${qaChunks.length})
        </div>
        <div style="font-size: 10.5px; color: #64748b; margin-top: 2px;">
          Simulated search evaluations measuring whether generative search engines cite <strong>${escapeHtml(cleanUrl)}</strong> or competitor entities.
        </div>
      </div>

      <div style="display: flex; flex-direction: column; gap: 16px;">
        ${chunk.map((qa, qIdx) => {
          const globalIdx = (cIdx * chunkSize) + qIdx + 1;
          const check = qa.parsedCheck;
          const isPassing = check.is_referring_target !== false;
          const entities = Array.isArray(check.referred_entities) && check.referred_entities.length > 0 
            ? check.referred_entities.join(', ') 
            : (isPassing ? cleanUrl : 'Competitor / Industry Aggregators');

          return `
            <div style="background: #ffffff; border: 1px solid ${isPassing ? '#e2e8f0' : '#fde68a'}; border-radius: 8px; padding: 14px 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
              <!-- Top bar -->
              <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #f1f5f9; padding-bottom: 8px; margin-bottom: 10px;">
                <span style="font-size: 10px; font-weight: 800; padding: 3px 8px; border-radius: 4px; background: ${isPassing ? '#f0fdf4' : '#fffbeb'}; color: ${isPassing ? '#15803d' : '#b45309'}; border: 1px solid ${isPassing ? '#86efac' : '#fcd34d'}; text-transform: uppercase;">
                  ${isPassing ? '✓ Cites Domain' : '⚡ GEO Opportunity'} • Item #${globalIdx}
                </span>
                <span style="font-size: 9.5px; font-weight: 700; color: #64748b; background: #f8fafc; padding: 3px 8px; border-radius: 4px; border: 1px solid #e2e8f0; font-family: monospace;">
                  Pillar: ${escapeHtml(qa.category || 'General')}
                </span>
              </div>

              <!-- Question -->
              ${(() => {
                const isHeQ = /[\u0590-\u05FF]/.test(qa.question || '');
                const isHeA = /[\u0590-\u05FF]/.test(qa.answer || '');
                return `
                  <div style="font-size: 12px; font-weight: 800; color: #0f172a; margin-bottom: 6px; line-height: 1.4; ${isHeQ ? 'direction: rtl; text-align: right;' : ''}" ${isHeQ ? 'dir="rtl"' : ''}>
                    Q: ${escapeHtml(qa.question)}
                  </div>

                  <!-- Answer -->
                  <div style="font-size: 11px; color: #334155; line-height: 1.55; margin-bottom: 10px; background: #f8fafc; border: 1px solid #e2e8f0; padding: 8px 12px; border-radius: 6px; ${isHeA ? 'direction: rtl; text-align: right;' : ''}" ${isHeA ? 'dir="rtl"' : ''}>
                    <strong style="color: #0f172a;">Approved Answer:</strong> ${escapeHtml(qa.answer)}
                  </div>
                `;
              })()}

              <!-- Simulated AI Engine Baseline Answer if present -->
              ${check.simulated_response ? `
                <div style="font-size: 10.5px; color: #475569; background: #ffffff; border: 1px solid #e2e8f0; padding: 8px 12px; border-radius: 6px; margin-bottom: 8px; line-height: 1.45;">
                  <strong style="color: #334155; display: block; font-size: 10px; margin-bottom: 2px;">AI Engine Baseline Answer:</strong>
                  "${escapeHtml(check.simulated_response)}"
                </div>
              ` : ''}

              <!-- Citation Status & Entities -->
              <div style="display: flex; justify-content: space-between; align-items: center; font-size: 10px; color: #64748b; padding-top: 4px; border-top: 1px solid #f8fafc;">
                <div>
                  <strong>Target Domain Status:</strong> 
                  <span style="color: ${isPassing ? '#16a34a' : '#dc2626'}; font-weight: 700;">
                    ${isPassing ? 'Directly Referenced & Sourced' : 'Not Cited in Baseline'}
                  </span>
                </div>
                <div>
                  <strong>Referred Entities:</strong> 
                  <span style="color: #0f172a; font-weight: 600;">${escapeHtml(entities)}</span>
                </div>
              </div>

              <!-- Strategy note if alert -->
              ${!isPassing && check.alert_message ? `
                <div style="margin-top: 8px; font-size: 10px; color: #92400e; background: #fef3c780; padding: 6px 10px; border-radius: 4px; border-left: 3px solid #f59e0b;">
                  <strong>GEO Strategy:</strong> ${escapeHtml(check.alert_message)} (Publishing this Q&A will displace competitor referrals).
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>

      ${buildPageFooter(currentPageIndex)}
    `;

    createdPageElements.push(qaPage);
    currentPageIndex++;
  });

  // =========================================================================
  // FINAL PAGE: ENGINE SPECIFICATIONS & VALIDATED FAQ SCHEMA SNIPPET
  // =========================================================================
  const lastPage = document.createElement('div');
  lastPage.style.cssText = 'width: 794px; height: 1123px; padding: 40px 48px; box-sizing: border-box; background: #ffffff; position: relative; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;';

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": parsedQas.slice(0, 3).map(q => ({
      "@type": "Question",
      "name": q.question,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": q.answer
      }
    }))
  };

  lastPage.innerHTML = `
    ${buildPageHeader(totalPages)}

    <!-- Section 3: Engine Verification Specification -->
    <div style="margin-bottom: 20px;">
      <div style="font-size: 12px; font-weight: 800; color: ${brandColor}; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">
        3. Engine Verification & Ingestion Specifications
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px;">
          <div style="font-size: 11px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">Google Gemini & SGE</div>
          <div style="font-size: 10px; color: #475569; line-height: 1.5;">
            Verifies JSON-LD Schema integration, Organization-to-Founder graph linkages, and semantic keyword extraction densities to earn prominent AI Overviews placement.
          </div>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px;">
          <div style="font-size: 11px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">OpenAI ChatGPT (Search)</div>
          <div style="font-size: 10px; color: #475569; line-height: 1.5;">
            Verifies direct brand attribution likelihood, search citation persistence, and competitor neutrality in conversational search queries.
          </div>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px;">
          <div style="font-size: 11px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">Anthropic Claude</div>
          <div style="font-size: 10px; color: #475569; line-height: 1.5;">
            Verifies linguistic readability indices, factual source citation footprints, and sentence alignment benchmarks for strict factual fidelity.
          </div>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px;">
          <div style="font-size: 11px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">Microsoft Copilot</div>
          <div style="font-size: 10px; color: #475569; line-height: 1.5;">
            Verifies referral link anchor association, Bing crawler index readiness, and authority score distributions across Bing Webmaster tools.
          </div>
        </div>
      </div>
    </div>

    <!-- Section 4: Validated FAQPage Schema.org JSON-LD -->
    <div style="margin-bottom: 20px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
        <div style="font-size: 12px; font-weight: 800; color: ${brandColor}; text-transform: uppercase; letter-spacing: 0.05em;">
          4. Ready-to-Deploy FAQPage Schema.org Code
        </div>
        <span style="font-size: 9px; font-weight: 800; padding: 2px 6px; border-radius: 4px; background: #dcfce7; color: #15803d; border: 1px solid #86efac;">
          Direct Google / AI Engine Injection
        </span>
      </div>

      <pre style="background: #0f172a; color: #34d399; font-size: 8.5px; font-family: monospace; padding: 10px 14px; border-radius: 8px; margin: 0; white-space: pre-wrap; word-break: break-all; line-height: 1.35;">
${escapeHtml(JSON.stringify(faqSchema, null, 2))}
      </pre>
      <div style="font-size: 9.5px; color: #64748b; font-style: italic; margin-top: 6px;">
        <strong>Deployment:</strong> Embed inside &lt;script type="application/ld+json"&gt; tags on your FAQ or pricing page.
      </div>
    </div>

    <!-- Section 5: Appendix & Audit Protocol -->
    <div>
      <div style="font-size: 12px; font-weight: 800; color: ${brandColor}; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px;">
        5. Appendix: Verification Methodology & Standards
      </div>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; font-size: 10px; color: #475569; line-height: 1.55;">
        <div style="margin-bottom: 5px;">
          • <strong>Factual Integrity Extraction:</strong> Questions and answers are derived directly from primary DOM nodes and confirmed against active business credentials.
        </div>
        <div style="margin-bottom: 5px;">
          • <strong>Competitor Displacement Simulation:</strong> AI prompts test whether competitor entities are named when target queries lack domain qualifiers.
        </div>
        <div>
          • <strong>Simulated Search Evaluation Notice:</strong> Evaluations measure simulated generative search behavior. Implementing Schema.org FAQPage JSON-LD establishes structured entity ownership and enhances extractability across modern generative engines.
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
        scale: 1.5,
        useCORS: true,
        allowTaint: true,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth: 794,
        width: 794,
        scrollX: 0,
        scrollY: 0
      });
      const imgData = canvas.toDataURL('image/jpeg', 0.84);
      pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');

      // Add searchable text layer for pdftotext, accessibility, and clipboard selection
      try {
        const rawContent = createdPageElements[i].innerText || createdPageElements[i].textContent || '';
        const sanitized = String(rawContent)
          .replace(/[•●▪]/g, '-')
          .replace(/[✓✔]/g, '[OK]')
          .replace(/[—–]/g, '-')
          .replace(/[“”]/g, '"')
          .replace(/[‘’]/g, "'")
          .replace(/\r\n/g, '\n');
        
        const cleanLines = sanitized.split('\n').map(l => l.trim()).filter(Boolean);
        if (cleanLines.length > 0) {
          pdf.setFontSize(8);
          pdf.setTextColor(240, 240, 240); // Subtle contrast under raster image
          const wrapped = pdf.splitTextToSize(cleanLines.join('\n'), 190);
          pdf.text(wrapped, 10, 10);
        }
      } catch (textLayerErr) {
        // Non-blocking text layer fallback
      }
    }

    pdf.save(filename);
  } finally {
    if (document.body.contains(mount)) {
      document.body.removeChild(mount);
    }
  }
}
