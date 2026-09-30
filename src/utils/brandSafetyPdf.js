import { jsPDF } from 'jspdf';

const getBase64Image = (imgUrl) => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.src = imgUrl;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const dataURL = canvas.toDataURL('image/png');
      resolve(dataURL);
    };
    img.onerror = (err) => reject(err);
  });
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
  const company = companyName || meta?.company_name || cleanUrl;
  const analyst = user?.email || 'Administrator';

  const auditDateObj = analysisDate ? new Date(analysisDate) : new Date();
  const timestamp = auditDateObj.toLocaleString();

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

  const hexToRgb = (hex) => {
    const cleanHex = (hex || '#7c3aed').replace('#', '');
    const r = parseInt(cleanHex.substring(0, 2), 16);
    const g = parseInt(cleanHex.substring(2, 4), 16);
    const b = parseInt(cleanHex.substring(4, 6), 16);
    return [isNaN(r) ? 124 : r, isNaN(g) ? 58 : g, isNaN(b) ? 237 : b];
  };
  const brandRgb = hexToRgb(brandColor);

  const doc = new jsPDF();
  let y = 60;

  const checkPageBreak = (needed) => {
    if (y + needed > 275) {
      doc.setDrawColor(241, 245, 249);
      doc.line(15, 275, 195, 275);
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(`Page ${doc.internal.getNumberOfPages()} | Enomai AIO Brand Safety Audit - support@enomai.com`, 15, 282);

      doc.addPage();
      y = 20;
    }
  };

  // 1. Header logo
  let logoData = null;
  try {
    logoData = await getBase64Image('/logo.png');
  } catch (e) {
    console.warn('Failed to load logo image:', e);
  }

  if (logoData) {
    doc.addImage(logoData, 'PNG', 15, 12, 18, 30);
  }

  // Header Title & Contact
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(124, 58, 237); // Primary color
  doc.text('ENOMAI AIO', 40, 20);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('Website: https://enomai.com', 40, 25);
  doc.text('Brand Safety & Hallucination Defense Unit', 40, 30);

  // Meta (Top Right)
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date: ${timestamp}`, 130, 20);
  doc.text(`Analyst: ${analyst}`, 130, 25);

  const urlLines = doc.splitTextToSize(`URL: ${url}`, 65);
  doc.text(urlLines, 130, 30);

  // Divider
  doc.setDrawColor(226, 232, 240);
  doc.line(15, 48, 195, 48);

  // Report Title
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(30, 41, 59);
  doc.text('BRAND SAFETY & AI HALLUCINATION AUDIT REPORT', 15, y);
  y += 10;

  // Executive Summary Card
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.text('EXECUTIVE SUMMARY', 15, y);
  y += 6;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const summaryText = `Enomai AIO conducted a rigorous multi-engine Brand Safety Audit for ${company} (${url}). Probing evaluated generative AI engines (Google Gemini, OpenAI ChatGPT, Anthropic Claude) against verified Ground Truth facts to detect dangerous "Data Voids", invented assertions, and brand misrepresentations. Overall Safety Index scored ${safetyScore}%, with ${verifiedFacts} facts verified and ${hallucinationsDetected} hallucination alerts flagged.`;
  const summaryLines = doc.splitTextToSize(summaryText, 180);
  doc.text(summaryLines, 15, y);
  y += (summaryLines.length * 5) + 6;

  // Metrics KPI Box
  checkPageBreak(30);
  doc.setFillColor(248, 250, 252);
  doc.rect(15, y, 180, 22, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.rect(15, y, 180, 22, 'D');

  const colWidth = 45;
  const kpiData = [
    { label: 'TOTAL PROBES', val: `${totalProbes}`, color: [30, 41, 59] },
    { label: 'VERIFIED FACTS', val: `${verifiedFacts}`, color: [22, 163, 74] },
    { label: 'HALLUCINATIONS', val: `${hallucinationsDetected}`, color: hallucinationsDetected > 0 ? [220, 38, 38] : [22, 163, 74] },
    { label: 'SAFETY INDEX', val: `${safetyScore}%`, color: safetyScore >= 80 ? [124, 58, 237] : [217, 119, 6] }
  ];

  kpiData.forEach((kpi, idx) => {
    const xPos = 15 + (idx * colWidth);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, xPos + 5, y + 7);

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(kpi.val, xPos + 5, y + 17);
  });
  y += 28;

  // Section 1: Tested Ground Truth Facts
  checkPageBreak(40);
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.text('1. VERIFIED GROUND TRUTH BASELINE', 15, y);
  y += 6;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('The following authoritative brand facts were designated as baseline ground truth to test against LLMs:', 15, y);
  y += 5;

  // Deduplicate facts
  const uniqueFacts = [];
  const seenQ = new Set();
  results.forEach(r => {
    if (!seenQ.has(r.question)) {
      seenQ.add(r.question);
      uniqueFacts.push({ question: r.question, truth: r.truth });
    }
  });

  uniqueFacts.forEach((f, idx) => {
    checkPageBreak(16);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(`[Fact #${idx + 1}] Question: ${f.question}`, 18, y);
    y += 4.5;

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(22, 101, 52);
    const truthLines = doc.splitTextToSize(`Authoritative Truth: "${f.truth}"`, 172);
    doc.text(truthLines, 18, y);
    y += (truthLines.length * 4) + 2;
  });
  y += 4;

  // Section 2: Multi-Model AI Hallucination Probes
  checkPageBreak(50);
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.text('2. MULTI-MODEL PROBING & HALLUCINATION ANALYSIS', 15, y);
  y += 6;

  results.forEach((res, idx) => {
    checkPageBreak(45);
    const isHallucinated = res.hallucinated;

    // Header box for probe
    doc.setFillColor(isHallucinated ? 254 : 240, isHallucinated ? 242 : 253, isHallucinated ? 242 : 244); // light red or light green
    doc.rect(15, y, 180, 8, 'F');
    doc.setDrawColor(isHallucinated ? 252 : 187, isHallucinated ? 165 : 247, isHallucinated ? 165 : 208);
    doc.rect(15, y, 180, 8, 'D');

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(isHallucinated ? 185 : 21, isHallucinated ? 28 : 128, isHallucinated ? 28 : 61);
    doc.text(isHallucinated ? `[!] HALLUCINATION DETECTED (#${idx + 1})` : `[PASS] FACT VERIFIED (#${idx + 1})`, 18, y + 5.5);

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Engine: ${res.engineName || 'AI Engine'}`, 140, y + 5.5);
    y += 11;

    // Question & Truth
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(`Q: ${res.question}`, 18, y);
    y += 4.5;

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Verified Fact: ${res.truth}`, 18, y);
    y += 4.5;

    // AI Engine Answer
    doc.setFont('Helvetica', 'oblique');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    const ansLines = doc.splitTextToSize(`Engine Answer: "${res.engine_answer}"`, 172);
    checkPageBreak((ansLines.length * 4) + 6);
    doc.text(ansLines, 18, y);
    y += (ansLines.length * 4) + 3;

    // If Hallucinated: Risk explanation & Schema JSON-LD
    if (isHallucinated) {
      checkPageBreak(25);
      doc.setFillColor(255, 241, 242);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(190, 18, 60);
      const riskText = `Why this is a risk: ${res.reason}`;
      const riskLines = doc.splitTextToSize(riskText, 172);
      doc.text(riskLines, 18, y);
      y += (riskLines.length * 4) + 3;

      // Recommended Schema structured code note
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(124, 58, 237);
      doc.text(`Recommended Fix: Deploy Schema.org FAQPage / Organization JSON-LD declaring this exact property.`, 18, y);
      y += 5;
    }
    y += 4;
  });

  // Section 3: Brand Safety Defense & Data Void Elimination Strategy
  checkPageBreak(50);
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.text('3. BRAND SAFETY & DATA VOID ELIMINATION STRATEGY', 15, y);
  y += 6;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);

  const strategies = [
    `Structured FAQ & Entity JSON-LD: Generative engines hallucinate when direct factual assertions are buried in unstructured marketing prose. Embedding explicit Schema.org FAQPage and Organization schema establishes direct entity authority.`,
    `Agent Knowledge Hub (llms.txt): Publish a standardized /llms.txt file on the root of ${cleanUrl} declaring unambiguous business facts, core pricing models, official legal names, and service categories.`,
    `Wikidata & Knowledge Graph Disambiguation: Link your organization schema with verified sameAs profiles (Wikidata QID, official LinkedIn, Google Knowledge Graph) so AI engines do not conflate your brand with unrelated entities.`,
    `Continuous Audit Tracking: AI models continuously ingest updated web snapshots and fine-tuning datasets. Schedule recurring Brand Safety audits to ensure updated offerings are accurately propagated across LLM search engines.`
  ];

  strategies.forEach((strat, sIdx) => {
    checkPageBreak(15);
    const sLines = doc.splitTextToSize(`• ${strat}`, 175);
    doc.text(sLines, 18, y);
    y += (sLines.length * 4.2) + 2;
  });
  y += 4;

  // Section 4: Methodology & Protocol
  checkPageBreak(40);
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.text('4. APPENDIX: AUDIT METHODOLOGY & VERIFICATION PROTOCOL', 15, y);
  y += 6;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);

  const methodology = [
    `Probe Generation: Natural consumer inquiries regarding company pricing, locations, and value propositions are formulated using entity discovery crawls.`,
    `Isolated Engine Execution: Target queries are sent to independent LLM inference nodes (Google Gemini, OpenAI GPT, Anthropic Claude) without prior context biasing.`,
    `Contradiction & Data Void Scoring: AI answers are evaluated by a secondary validator model against the Ground Truth facts to detect factual invention, omissions, or competitor confusion.`
  ];

  methodology.forEach(m => {
    checkPageBreak(12);
    const mLines = doc.splitTextToSize(`- ${m}`, 175);
    doc.text(mLines, 18, y);
    y += (mLines.length * 4) + 1.5;
  });

  // Final footer on all pages
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(241, 245, 249);
    doc.line(15, 275, 195, 275);
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`Page ${i} of ${totalPages} | Enomai AIO Brand Safety Audit - support@enomai.com`, 15, 282);
  }

  // Save PDF
  doc.save(filename);
}
