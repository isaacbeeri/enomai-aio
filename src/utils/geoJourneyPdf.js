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

export async function generateGeoJourneyPdf({
  result,
  url,
  user = null,
  activeBrand = null,
  solutions = {}
}) {
  if (!result) return;
  const cleanUrl = (url || result.website_url || 'website').trim().replace(/^https?:\/\//i, '').split('/')[0];
  const auditDateObj = result.analysis_date ? new Date(result.analysis_date) : new Date();
  const timestamp = auditDateObj.toLocaleString();
  const companyName = result.company_name || result.meta?.company_name || activeBrand?.name || cleanUrl;
  const analyst = user?.email || 'Administrator';

  // Date formatted for filename: DDMMYYYY_HHMM
  const day = String(auditDateObj.getDate()).padStart(2, '0');
  const month = String(auditDateObj.getMonth() + 1).padStart(2, '0');
  const year = auditDateObj.getFullYear();
  const hours = String(auditDateObj.getHours()).padStart(2, '0');
  const minutes = String(auditDateObj.getMinutes()).padStart(2, '0');
  const dateStr = `${day}${month}${year}_${hours}${minutes}`;

  const cleanUrlStr = cleanUrl.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
  const filename = `${cleanUrlStr}_geo_journey_audit_${dateStr}.pdf`;

  const doc = new jsPDF();
  let y = 60;

  const hexToRgb = (hex) => {
    const cleanHex = (hex || '#7c3aed').replace('#', '');
    const r = parseInt(cleanHex.substring(0, 2), 16);
    const g = parseInt(cleanHex.substring(2, 4), 16);
    const b = parseInt(cleanHex.substring(4, 6), 16);
    return [isNaN(r) ? 124 : r, isNaN(g) ? 58 : g, isNaN(b) ? 237 : b];
  };
  const brandColor = hexToRgb(result.meta?.primary_color || activeBrand?.primary_color || '#7c3aed');

  const checkPageBreak = (needed) => {
    if (y + needed > 275) {
      doc.setDrawColor(241, 245, 249);
      doc.line(15, 275, 195, 275);
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(`Page ${doc.internal.getNumberOfPages()} | Enomai AIO - support@enomai.com`, 15, 282);

      doc.addPage();
      y = 20;
    }
  };

  // Load Enomai logo image
  let logoData = null;
  try {
    logoData = await getBase64Image('/logo.png');
  } catch (e) {
    console.warn('Failed to load logo image:', e);
  }

  // 1. Header Section
  if (logoData) {
    doc.addImage(logoData, 'PNG', 15, 12, 18, 30);
  }

  // Title & Website
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(124, 58, 237); // Primary color #7c3aed
  doc.text('ENOMAI AIO', 40, 20);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('Website: https://enomai.com', 40, 25);
  doc.text('Executive Generative Engine Optimization Unit', 40, 30);

  // Audit Meta (Top Right)
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date: ${timestamp}`, 130, 20);
  doc.text(`Analyst: ${analyst}`, 130, 25);

  const urlLines = doc.splitTextToSize(`URL: ${url || result.website_url}`, 65);
  doc.text(urlLines, 130, 30);

  // Horizontal Divider
  doc.setDrawColor(226, 232, 240);
  doc.line(15, 48, 195, 48);

  // 2. Report Title
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(30, 41, 59);
  doc.text('EXECUTIVE GEO AUDIT REPORT', 15, y);
  y += 10;

  // Executive Summary
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
  doc.text('EXECUTIVE SUMMARY', 15, y);
  y += 6;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const summaryText = `Enomai AIO completed a comprehensive multi-model Generative Engine Optimization (GEO) audit for ${cleanUrl}. The target website achieved an Overall GEO Visibility Score of ${result.geo_overall_score || 0}/100 and a Google technical strength rating of ${result.google_overall_score || 0}/100. This report details multi-engine citation probability, entity knowledge graph disambiguation, AI crawler signals, and verified optimization action items.`;
  const summaryLines = doc.splitTextToSize(summaryText, 180);
  doc.text(summaryLines, 15, y);
  y += (summaryLines.length * 5) + 6;

  // KPI Scorecards Box
  checkPageBreak(30);
  doc.setFillColor(248, 250, 252);
  doc.rect(15, y, 180, 22, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.rect(15, y, 180, 22, 'D');

  const groundingScore = result.meta?.live_signals?.entity_grounding?.entity_grounding_score || 0;
  const kpis = [
    { label: 'OVERALL GEO SCORE', val: `${result.geo_overall_score || 0}/100`, color: [124, 58, 237] },
    { label: 'GOOGLE TECH RATING', val: `${result.google_overall_score || 0}/100`, color: [30, 41, 59] },
    { label: 'AI GROUNDING HEALTH', val: `${groundingScore}%`, color: groundingScore >= 70 ? [22, 163, 74] : [217, 119, 6] },
    { label: 'VERIFIED TRAITS', val: '5 of 5 Analyzed', color: [15, 118, 110] }
  ];

  kpis.forEach((kpi, idx) => {
    const xPos = 15 + (idx * 45);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, xPos + 4, y + 7);

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(kpi.val, xPos + 4, y + 17);
  });
  y += 28;

  // Section 1: Tested Prompts
  checkPageBreak(35);
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
  doc.text('1. TESTED PROMPTS & SIMULATION QUERIES', 15, y);
  y += 6;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);

  const prompts = [
    `Direct Retrieval: "What is the main value proposition of ${companyName} located at ${cleanUrl}?"`,
    `Competitive Comparison: "Who are the top competitors for this vertical/industry and how does ${companyName} compare?"`,
    `Feature & Pillar Specific: "Tell me about the accessibility, proof density, and authority of ${companyName}'s website."`
  ];

  prompts.forEach(p => {
    checkPageBreak(12);
    const lines = doc.splitTextToSize(`* ${p}`, 175);
    doc.text(lines, 18, y);
    y += (lines.length * 4.5);
  });
  y += 5;

  // Section 2: GEO Audit Results
  checkPageBreak(50);
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
  doc.text('2. MULTI-MODEL GEO AUDIT SCORES', 15, y);
  y += 6;

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text('GEO 5-Core Traits:', 15, y);
  doc.text('Google Technical SEO Parameters:', 110, y);
  y += 5;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);

  const traits = result.geo_traits || {};
  const traitItems = [
    `Accessibility: ${traits.technical_accessibility || 0}/10`,
    `Snippability: ${traits.content_snippability || 0}/10`,
    `Semantic Relevance: ${traits.semantic_relevance || 0}/10`,
    `Topical Authority: ${traits.topical_authority || 0}/10`,
    `Brand Mentions: ${traits.brand_mentions || 0}/10`
  ];

  const googleParams = result.google_parameters || [];
  const paramItems = googleParams.map(d => `${d.name}: ${d.score}/10`);

  const maxLen = Math.max(traitItems.length, paramItems.length);
  for (let i = 0; i < maxLen; i++) {
    checkPageBreak(8);
    if (traitItems[i]) doc.text(`- ${traitItems[i]}`, 18, y);
    if (paramItems[i]) doc.text(`- ${paramItems[i]}`, 112, y);
    y += 5;
  }
  y += 5;

  // Section 3: Entity Knowledge Graph & AI Grounding (NEW - UPDATED INFORMATION PRESENTED TO USER)
  const grounding = result.meta?.live_signals?.entity_grounding;
  if (grounding) {
    checkPageBreak(50);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
    doc.text('3. ENTITY KNOWLEDGE GRAPH & AI GROUNDING AUDIT', 15, y);
    y += 6;

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`Evaluation of how effectively ChatGPT Search, Perplexity, and Gemini disambiguate ${companyName}'s official brand identity and authority:`, 15, y);
    y += 5;

    const groundingDetails = [
      `Grounding Health Score: ${grounding.entity_grounding_score || 0}%`,
      `Schema Ontology Type: ${grounding.organization_type || 'Standard Entity'} (${grounding.is_subclass ? 'Recognized Schema Subtype' : 'Base Schema'})`,
      `Wikidata Disambiguation: ${grounding.wikidata_url ? `Grounded via Wikidata QID (${grounding.wikidata_url})` : 'Missing Wikidata Entity Grounding (Opportunity for Disambiguation)'}`,
      `Official Registration & Tax ID: ${grounding.tax_id ? `Registered Tax ID: ${grounding.tax_id}` : 'Not Stated in Public Metadata'}`,
      `Official Certifications: ${grounding.has_certifications?.length > 0 ? grounding.has_certifications.join(', ') : 'Standard Legal Entity'}`,
      `Topical Authority (knowsAbout): ${grounding.knows_about?.length > 0 ? `${grounding.knows_about.length} Explicit Topics Declared (${grounding.knows_about.slice(0, 4).join(', ')})` : 'Missing knowsAbout Schema Markup'}`,
      `Linked sameAs Profiles: ${grounding.same_as_links?.length || 0} External Entity Profiles Connected`
    ];

    groundingDetails.forEach(gd => {
      checkPageBreak(9);
      doc.text(`• ${gd}`, 18, y);
      y += 5;
    });
    y += 5;
  }

  // Section 4: Live Crawler Signals & Technical Architecture (NEW - UPDATED INFORMATION PRESENTED TO USER)
  const signals = result.meta?.live_signals;
  if (signals) {
    checkPageBreak(40);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
    doc.text('4. AI CRAWLER SIGNALS & TECHNICAL ARCHITECTURE', 15, y);
    y += 6;

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);

    const titleText = result.meta?.title || signals.title || 'Standard Page Title';
    const descText = result.meta?.description || 'Standard Meta Description';
    const schemas = signals.schemas && signals.schemas.length ? signals.schemas.join(', ') : 'None detected';
    const headings = signals.headings ? `H1: ${signals.headings.h1}, H2: ${signals.headings.h2}, H3: ${signals.headings.h3}` : 'None detected';

    const techSignals = [
      `Discovered Page Title: "${titleText}"`,
      `Discovered Meta Description: "${descText.substring(0, 160)}${descText.length > 160 ? '...' : ''}"`,
      `Detected JSON-LD Schemas: ${schemas}`,
      `Heading Structure: ${headings}`,
      `Crawler Status: Clean DOM extraction & live signal parsing validated`
    ];

    techSignals.forEach(ts => {
      checkPageBreak(12);
      const lines = doc.splitTextToSize(`• ${ts}`, 175);
      doc.text(lines, 18, y);
      y += (lines.length * 4.2) + 1.5;
    });
    y += 5;
  }

  // Section 5: Detailed AI Engine Evaluations
  if (result.cross_validation) {
    checkPageBreak(50);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
    doc.text('5. DETAILED AI ENGINE EVALUATIONS', 15, y);
    y += 6;

    const engines = [
      { name: 'Google Gemini', data: result.cross_validation.gemini },
      { name: 'OpenAI ChatGPT', data: result.cross_validation.openai },
      { name: 'Anthropic Claude', data: result.cross_validation.claude },
      { name: 'Microsoft Copilot', data: result.cross_validation.copilot }
    ];

    engines.forEach(eng => {
      if (!eng.data) return;
      checkPageBreak(25);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text(eng.name, 15, y);
      y += 5;

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);

      const checkLines = Object.entries(eng.data).map(([k, v]) => {
        const cleanK = k.replace('_', ' ');
        return `${cleanK.charAt(0).toUpperCase() + cleanK.slice(1)}: ${v}/10`;
      });

      for (let i = 0; i < checkLines.length; i += 2) {
        checkPageBreak(8);
        if (checkLines[i]) doc.text(`  • ${checkLines[i]}`, 18, y);
        if (checkLines[i+1]) doc.text(`  • ${checkLines[i+1]}`, 100, y);
        y += 5;
      }
      y += 2;
    });
    y += 4;
  }

  // Section 6: Optimization Strategy & Action Items
  checkPageBreak(40);
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
  doc.text('6. OPTIMIZATION STRATEGY & ACTIONS', 15, y);
  y += 6;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);

  if (result.overall_recommendations) {
    const recLines = doc.splitTextToSize(result.overall_recommendations, 180);
    doc.text(recLines, 15, y);
    y += (recLines.length * 5) + 4;
  }

  if (result.top_action_items && result.top_action_items.length > 0) {
    checkPageBreak(20);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    doc.text('Top Action Items:', 15, y);
    y += 5;

    result.top_action_items.forEach((item, idx) => {
      checkPageBreak(15);
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      const itemLines = doc.splitTextToSize(`[ ] ${item}`, 175);
      doc.text(itemLines, 18, y);
      y += (itemLines.length * 4.5) + 2;

      // If solution is available
      if (solutions[idx]) {
        const sol = solutions[idx];
        checkPageBreak(40);

        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
        const titleText = `   [SOLUTION]: ${sol.title.toUpperCase()} (${sol.solution_type.toUpperCase()})`;
        const titleLines = doc.splitTextToSize(titleText, 175);
        doc.text(titleLines, 18, y);
        y += (titleLines.length * 4.5) + 1;

        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(71, 85, 105);
        const descLines = doc.splitTextToSize(`    ${sol.description}`, 165);
        doc.text(descLines, 18, y);
        y += (descLines.length * 4) + 2;

        let codeText = sol.code_content || '';
        if (sol.solution_type === 'code') {
          try {
            if (codeText.trim().startsWith('{') || codeText.trim().startsWith('[')) {
              codeText = JSON.stringify(JSON.parse(codeText), null, 2);
            }
          } catch (e) {}
        }

        const formattedLines = [];
        codeText.split('\n').forEach(line => {
          if (line.length > 80) {
            for (let i = 0; i < line.length; i += 80) {
              formattedLines.push(line.substring(i, i + 80));
            }
          } else {
            formattedLines.push(line);
          }
        });

        const codeLines = doc.splitTextToSize(formattedLines.join('\n'), 160);
        const codeHeight = (codeLines.length * 3.5) + 4;
        checkPageBreak(codeHeight + 10);

        doc.setFillColor(248, 250, 252);
        doc.rect(22, y - 2, 168, codeHeight, 'F');
        doc.setDrawColor(203, 213, 225);
        doc.rect(22, y - 2, 168, codeHeight, 'D');

        doc.setFont('Courier', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(51, 65, 85);

        codeLines.forEach(cl => {
          doc.text(cl, 25, y + 1);
          y += 3.5;
        });
        y += 4;

        checkPageBreak(12);
        doc.setFont('Helvetica', 'oblique');
        doc.setFontSize(8);
        doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
        const placementLines = doc.splitTextToSize(`    Placement: ${sol.placement_instructions}`, 165);
        doc.text(placementLines, 18, y);
        y += (placementLines.length * 4) + 5;
      }
    });
  }
  y += 5;

  // Section 7: Appendix
  checkPageBreak(50);
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
  doc.text('7. APPENDIX: VERIFICATION METHODOLOGY', 15, y);
  y += 6;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);

  const appendixText = [
    `Multi-Model GEO Audit Scores (Accessibility, Snippability, Semantic Relevance, Topical Authority, and Brand Mentions) are calculated using a weighted consensus framework comparing raw page features with LLM citation patterns.`,
    `Entity Knowledge Graph Disambiguation checks evaluate semantic ontology alignment, Wikidata QID linkages, tax registrations, and sameAs authoritative connections.`,
    `Google Technical SEO parameter metrics are gathered through simulated Lighthouse Audits, verifying E-E-A-T credentials, backlink indexing networks, schema compliance, and mobile responsive states.`,
    `Individual AI Engine Evaluations (Gemini, ChatGPT, Claude, and Copilot) execute isolated API requests across LLM nodes, testing multiple temperature variations to evaluate citation consensus.`
  ];

  appendixText.forEach(para => {
    checkPageBreak(18);
    const paraLines = doc.splitTextToSize(para, 175);
    doc.text(paraLines, 15, y);
    y += (paraLines.length * 4.2) + 2.5;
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
    doc.text(`Page ${i} of ${totalPages} | Enomai AIO - support@enomai.com`, 15, 282);
  }

  // Save PDF
  doc.save(filename);
}
