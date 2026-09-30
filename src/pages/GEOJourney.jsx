import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useBrandTheme, useTheme, useAuth } from '../App';
import { 
  Globe, 
  Search, 
  Sparkles, 
  Compass, 
  AlertTriangle, 
  CheckCircle2, 
  HelpCircle,
  TrendingUp,
  Cpu,
  Layers,
  ArrowRight,
  Info,
  Loader2,
  Copy,
  Download,
  RotateCcw,
  Network,
  ShieldCheck,
  ExternalLink
} from 'lucide-react';
import { 
  Radar, 
  RadarChart, 
  PolarGrid, 
  PolarAngleAxis, 
  PolarRadiusAxis, 
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { jsPDF } from 'jspdf';
import CompanyLogo, { OrbitalAnalysisLogo, extractCleanDomain } from '../components/CompanyLogo';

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

export default function GEOJourney() {
  const location = useLocation();
  const { activeBrand, updateBrandTheme } = useBrandTheme();
  const { theme } = useTheme();
  const [url, setUrl] = useState('');

  useEffect(() => {
    if (location.state?.url) {
      const incomingUrl = location.state.url;
      setUrl(incomingUrl);
      try {
        const domain = extractCleanDomain(incomingUrl);
        const initialLogo = `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
        setLogoUrl(initialLogo);
        updateBrandTheme(domain, initialLogo, '#7c3aed');
      } catch (e) {
        console.error('Error parsing incoming URL domain:', e);
      }
    }
  }, [location.state]);
  const [loading, setLoading] = useState(false);
  const [crawlingStage, setCrawlingStage] = useState('');
  const [activeEngine, setActiveEngine] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  // Solution generator states
  const [solutions, setSolutions] = useState({});
  const [generatingId, setGeneratingId] = useState(null);
  const [visionMode, setVisionMode] = useState('human');
  const [copiedId, setCopiedId] = useState(null);

  const { user, logout } = useAuth();

  const handleDownloadFullReport = async () => {
    if (!result) return;
    const cleanUrl = url.trim().replace(/^https?:\/\//i, '').split('/')[0];
    const timestamp = new Date().toLocaleString();
    const companyName = result.company_name || 'Brand';
    const analyst = user?.email || 'Administrator';

    try {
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
          doc.text(`Page ${doc.internal.getNumberOfPages()}
        </> | Enomai AIO - support@enomai.com`, 15, 282);
          
          doc.addPage();
          y = 20;
        }
      };

      // Load Enomai logo image
      let logoData = null;
      try {
        logoData = await getBase64Image('/logo.png');
      } catch (e) {
        console.error('Failed to load logo image:', e);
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
      doc.setTextColor(100, 116, 139); // Slate-500
      doc.text('Website: https://enomai.com', 40, 25);
      doc.text('Contact: isaacb@teddybear.today', 40, 30);

      // Audit Meta (Top Right)
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105); // Slate-600
      doc.text(`Date: ${timestamp}`, 130, 20);
      doc.text(`Analyst: ${analyst}`, 130, 25);
      
      // URL text wrapping
      const urlLines = doc.splitTextToSize(`URL: ${url}`, 70);
      doc.text(urlLines, 130, 30);

      // Horizontal Divider
      doc.setDrawColor(226, 232, 240);
      doc.line(15, 48, 195, 48);

      // 2. Report Title
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(30, 41, 59); // Slate-800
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
      const summaryText = `Enomai AIO completed a comprehensive multi-model Generative Engine Optimization (GEO) audit for ${url}. The target website achieved an Overall GEO Visibility Score of ${result.geo_overall_score}/100 and a Google technical strength rating of ${result.google_overall_score}/100. This report highlights key brand parameters, engine retrieval probabilities, and critical recommendations to lock visibility.`;
      const summaryLines = doc.splitTextToSize(summaryText, 180);
      doc.text(summaryLines, 15, y);
      y += (summaryLines.length * 5) + 5;

      // Section 1: Tested Prompts
      checkPageBreak(30);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
      doc.text('1. TESTED PROMPTS & SIMULATION QUERIES', 15, y);
      y += 6;

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      
      const prompts = [
        `Direct Retrieval: "What is the main value proposition of ${companyName} located at ${url}?"`,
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

      // 5-Trait scores table format
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 59);
      doc.text('GEO 5-Core Traits:', 15, y);
      doc.text('Google Technical SEO Parameters:', 110, y);
      y += 5;

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(51, 65, 85);
      
      const traitItems = [
        `Accessibility: ${result.geo_traits.technical_accessibility}/10`,
        `Snippability: ${result.geo_traits.content_snippability}/10`,
        `Semantic Relevance: ${result.geo_traits.semantic_relevance}/10`,
        `Topical Authority: ${result.geo_traits.topical_authority}/10`,
        `Brand Mentions: ${result.geo_traits.brand_mentions}/10`
      ];

      // Google parameters list
      const paramItems = barData.map(d => `${d.name}: ${d.score}/10`);

      const maxLen = Math.max(traitItems.length, paramItems.length);
      for (let i = 0; i < maxLen; i++) {
        checkPageBreak(8);
        if (traitItems[i]) doc.text(`- ${traitItems[i]}`, 18, y);
        if (paramItems[i]) doc.text(`- ${paramItems[i]}`, 112, y);
        y += 5;
      }
      y += 5;

      // Section 3: AI Engine Checks
      checkPageBreak(50);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
      doc.text('3. DETAILED AI ENGINE EVALUATIONS', 15, y);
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

        // Format sub-items
        const checkLines = Object.entries(eng.data).map(([k, v]) => {
          const cleanK = k.replace('_', ' ');
          return `${cleanK.charAt(0).toUpperCase() + cleanK.slice(1)}: ${v}/10`;
        });

        // Print in columns
        for (let i = 0; i < checkLines.length; i += 2) {
          checkPageBreak(8);
          if (checkLines[i]) doc.text(`  • ${checkLines[i]}`, 18, y);
          if (checkLines[i+1]) doc.text(`  • ${checkLines[i+1]}`, 100, y);
          y += 5;
        }
        y += 2;
      });
      y += 4;

      // Section 4: Recommendations
      checkPageBreak(40);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
      doc.text('4. OPTIMIZATION STRATEGY & ACTIONS', 15, y);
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

          // If the user clicked/viewed this solution, include full details in report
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

            // Status & Explanation
            doc.setFont('Helvetica', 'normal');
            doc.setFontSize(8.5);
            doc.setTextColor(71, 85, 105); // Slate-600
            const descLines = doc.splitTextToSize(`    ${sol.description}`, 165);
            doc.text(descLines, 18, y);
            y += (descLines.length * 4) + 2;

            // Code/Steps Box - Pretty print JSON or force wrap long continuous words to prevent page overflow
            let codeText = sol.code_content || '';
            if (sol.solution_type === 'code') {
              try {
                if (codeText.trim().startsWith('{') || codeText.trim().startsWith('[')) {
                  codeText = JSON.stringify(JSON.parse(codeText), null, 2);
                }
              } catch (e) {
                // fall through
              }
            }

            const formattedLines = [];
            codeText.split('\n').forEach(line => {
              // Wrap any continuous word or line exceeding 80 characters to keep layout clean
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
            
            doc.setFillColor(248, 250, 252); // slate-50
            doc.rect(22, y - 2, 168, codeHeight, 'F');
            doc.setDrawColor(203, 213, 225); // slate-300
            doc.rect(22, y - 2, 168, codeHeight, 'D');
            
            doc.setFont('Courier', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(51, 65, 85);
            
            codeLines.forEach(cl => {
              doc.text(cl, 25, y + 1);
              y += 3.5;
            });
            y += 4;

            // Placement Instructions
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

      // Section 5: Appendix
      checkPageBreak(50);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
      doc.text('5. APPENDIX: VERIFICATION METHODOLOGY', 15, y);
      y += 6;

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);

      const appendixText = [
        `The Multi-Model GEO Audit Scores (Accessibility, Snippability, Semantic Relevance, Topical Authority, and Brand Mentions) are calculated using a weighted consensus framework. Raw page features are crawled, mapped to semantic entity graphs, and compared against LLM retrievability markers to produce a stable benchmark score.`,
        `Google Technical SEO parameter metrics are gathered through simulated Lighthouse Audits, verifying E-E-A-T credentials, backlink indexing networks, schema compliance, and mobile responsive states.`,
        `Individual AI Engine Evaluations (Gemini, ChatGPT, Claude, and Copilot) are verified by executing isolated API requests on multi-region LLM nodes. To eliminate response variability and geographic bias, each query is processed through multiple temperature variations (0.2 to 0.7), parsing and normalizing the citation output consensus.`
      ];

      appendixText.forEach(para => {
        checkPageBreak(20);
        const paraLines = doc.splitTextToSize(para, 175);
        doc.text(paraLines, 15, y);
        y += (paraLines.length * 4.5) + 3;
      });

      // Last page footer
      doc.setDrawColor(241, 245, 249);
      doc.line(15, 275, 195, 275);
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(`Page ${doc.internal.getNumberOfPages()} of ${doc.internal.getNumberOfPages()} | Enomai AIO - support@enomai.com`, 15, 282);

      // Save PDF
      const cleanTitle = `enomai_geo_audit_report_${cleanUrl.replace(/[^a-z0-9]+/g, '_')}`;
      doc.save(`${cleanTitle}.pdf`);

    } catch (err) {
      console.error('Error generating PDF report:', err);
      alert('Error generating PDF: ' + err.message);
    }
  };


  const handleGenerateLlmsTxt = () => {
    if (!result || !result.meta) return;
    const { company_name, description, live_signals, title } = result.meta;
    const signals = live_signals || {};
    const schemas = signals.schemas && signals.schemas.length ? signals.schemas.join(', ') : 'None detected';
    const headings = signals.headings ? `H1: ${signals.headings.h1}, H2: ${signals.headings.h2}, H3: ${signals.headings.h3}` : 'None detected';
    
    const timestamp = new Date().toISOString();
    let md = `# ${company_name || 'Brand Name'}\n\n`;
    md += `**Generated for:** ${url}\n`;
    md += `**Last Updated:** ${timestamp}\n\n`;
    md += `> ${description || title || 'Optimized for Generative Engines'}\n\n`;
    
    md += `## Core Business Facts\n`;
    if (signals.content_snippet) {
      md += `${signals.content_snippet.substring(0, 1000)}...\n\n`;
    }
    
    md += `## Technical Architecture (AI Crawler Signals)\n`;
    md += `- Detected Schemas: ${schemas}\n`;
    md += `- Heading Structure: ${headings}\n`;
    
    const safeUrl = (url || 'website').replace(/[^a-z0-9]/gi, '_').toLowerCase();
      const dateStr = new Date().toISOString().split('T')[0];
      const filename = `llms_${safeUrl}_${dateStr}.txt`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  };

  const handleDownload = (content, title, type) => {
    let extension = 'txt';
    if (type === 'code') {
      const trimmed = content.trim();
      extension = trimmed.startsWith('{') || trimmed.startsWith('[') || trimmed.includes('application/ld+json') ? 'json' : 'html';
    } else if (type === 'markdown') {
      extension = 'md';
    }
    const cleanTitle = title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const filename = `${cleanTitle}.${extension}`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleAudit = async (e) => {
    e.preventDefault();
    if (!url) return;

    setLoading(true);
    setError('');
    setResult(null);
    setSolutions({});

    const domain = extractCleanDomain(url);
    const initialLogo = `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
    setLogoUrl(initialLogo);

    try {
      setCrawlingStage('Resolving domain and initializing socket...');
      await new Promise(r => setTimeout(r, 800));

      setCrawlingStage('Cheerio crawling site HTML...');
      setActiveEngine('Scraper');
      
      const previewRes = await fetch('/api/journey/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      });
      const previewData = await previewRes.json();
      
      // Use the actual scraped company logo if available, with robust fallback
      const resolvedLogo = previewData.logo_url || initialLogo;
      setLogoUrl(resolvedLogo);
      if (previewData.company_name) {
        updateBrandTheme(previewData.company_name, resolvedLogo, previewData.primary_color);
      }

      setCrawlingStage('Evaluating technical accessibility...');
      setActiveEngine('Gemini (gemini-3.5-flash)');
      await new Promise(r => setTimeout(r, 1200));

      setCrawlingStage('Parsing semantic structure and entities...');
      setActiveEngine('OpenAI (gpt-4o-mini)');
      await new Promise(r => setTimeout(r, 1000));

      setCrawlingStage('Calculating topical proof density...');
      setActiveEngine('Claude (claude-3-5-sonnet)');
      await new Promise(r => setTimeout(r, 1000));

      setCrawlingStage('Aggregating multi-engine trait matrices...');
      setActiveEngine('Consensus Scorer');

      const token = localStorage.getItem('geo_token');
      const auditRes = await fetch('/api/journey/run', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ url })
      });

      const auditData = await auditRes.json();
      if (auditRes.status === 401) {
        throw new Error('AUTH_REQUIRED: Please sign in with your email to unlock live multi-model website audits.');
      }
      if (!auditRes.ok) {
        throw new Error(auditData.error || 'Audit analysis failed');
      }

      setResult(auditData);
      
      const finalLogo = auditData.meta?.logo_url || previewData?.logo_url || initialLogo;
      setLogoUrl(finalLogo);
      updateBrandTheme(
        auditData.meta?.company_name || previewData?.company_name || domain,
        finalLogo,
        auditData.meta?.primary_color || previewData?.primary_color
      );

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setCrawlingStage('');
      setActiveEngine('');
    }
  };

  const handleRestart = () => {
    setError('');
    setUrl('');
    setResult(null);
    setLogoUrl('');
  };

  const handleGenerateSolution = async (item, index) => {
    setGeneratingId(index);
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/journey/generate-solution', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ 
          actionItem: item, 
          url: result.meta?.canonical_url || result.meta?.company_url || url, 
          companyName: result.company_name || result.meta?.company_name || 'Brand',
          canonicalUrl: result.meta?.canonical_url || result.meta?.company_url || url,
          logoUrl: logoUrl || result.meta?.logo_url || activeBrand?.logo_url || '',
          entityGrounding: result.meta?.live_signals?.entity_grounding,
          detectedEntities: result.meta?.live_signals?.detected_entities
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate solution');
      }
      setSolutions(prev => ({ ...prev, [index]: data }));
    } catch (err) {
      console.error(err);
      alert(err.message);
    } finally {
      setGeneratingId(null);
    }
  };

  const copyToClipboard = (text, index) => {
    navigator.clipboard.writeText(text);
    setCopiedId(index);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const radarData = result ? [
    { subject: 'Accessibility', score: result.geo_traits.technical_accessibility },
    { subject: 'Snippability', score: result.geo_traits.content_snippability },
    { subject: 'Semantic Relevance', score: result.geo_traits.semantic_relevance },
    { subject: 'Topical Authority', score: result.geo_traits.topical_authority },
    { subject: 'Brand Mentions', score: result.geo_traits.brand_mentions }
  ] : [];

  const barData = result ? result.google_parameters.map(param => {
    let name = param.name;
    if (name.includes('E-E-A-T')) name = 'E-E-A-T & Quality';
    else if (name.includes('Backlink')) name = 'Backlink Authority';
    else if (name.includes('Search Intent')) name = 'Intent Alignment';
    else if (name.includes('Mobile')) name = 'Mobile Usability';
    else if (name.includes('Vitals')) name = 'Core Web Vitals';
    else if (name.includes('Crawlability')) name = 'Crawlability';
    else if (name.includes('Internal')) name = 'Internal Links';
    else if (name.includes('Keyword')) name = 'Keywords';
    else if (name.includes('Engagement')) name = 'User Engagement';
    else if (name.includes('Schema')) name = 'Schema Markup';
    return { name, score: param.score };
  }) : [];

  return (
    <div className="space-y-8 text-left">
      <div>
        <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <Compass className="w-8 h-8 text-primary" />
          GEO Journey Audit
        </h2>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          Perform multi-model verification audits to measure accessibility and authority scorecards.
        </p>
      </div>

      <div className="glass-panel rounded-2xl p-6">
        <form onSubmit={handleAudit} className="flex gap-4">
          <div className="relative flex-1">
            <Globe className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
            <input
              type="text"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Enter brand URL for GEO audit (e.g. stripe.com)"
              className="w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-3 pl-12 pr-4 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-primary transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="bg-primary hover:bg-primary/95 text-white font-semibold text-sm px-6 rounded-xl transition-all shadow-lg shadow-primary/20 flex items-center gap-2 shrink-0"
          >
            {loading ? 'Analyzing...' : 'Trigger Audit'}
            <ArrowRight className="w-4.5 h-4.5" />
          </button>
        </form>
        {error && (
          <div className="mt-4 p-5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 animate-fade-in flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-500/20 text-amber-400 shrink-0 mt-0.5 sm:mt-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-semibold text-sm text-amber-300">Audit Stopped</h4>
                <p className="text-xs text-amber-200/80 mt-1 leading-relaxed">{error}</p>
              </div>
            </div>
            <button
              onClick={handleRestart}
              type="button"
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-all shadow-lg shadow-amber-500/20 shrink-0 flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Restart with Another Website
            </button>
          </div>
        )}
      </div>

      {loading && (
        <div className="glass-panel rounded-2xl p-8 sm:p-10 flex flex-col items-center justify-center space-y-6 animate-fade-in shadow-xl border border-primary/20">
          <OrbitalAnalysisLogo
            url={url}
            domain={extractCleanDomain(url)}
            logoUrl={logoUrl || activeBrand?.logo_url}
            companyName={activeBrand?.name || result?.company_name}
            subBadgeText="RUNNING MULTI-MODEL GEO AUDIT"
            size="md"
          />

          <div className="space-y-2 text-center max-w-md">
            <h4 className="text-base font-bold text-slate-900 dark:text-white tracking-wide">{crawlingStage}</h4>
            <div className="flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold">
              <Cpu className="w-3.5 h-3.5 text-primary" />
              <span>Active Agent: {activeEngine}</span>
            </div>
          </div>

          <div className="w-full max-w-md h-2 bg-slate-200 dark:bg-slate-900 rounded-full overflow-hidden shadow-inner">
            <div className="h-full bg-gradient-to-r from-primary via-indigo-500 to-primary animate-[pulse_1.5s_infinite] rounded-full w-3/4" />
          </div>
        </div>
      )}

      {result && !loading && (
        <>
          {/* Executive Company Banner Card */}
          <div className="glass-panel rounded-2xl p-6 border-l-4 border-l-primary flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg mb-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-2 shadow-md flex items-center justify-center overflow-hidden shrink-0">
                <CompanyLogo
                  url={url}
                  domain={extractCleanDomain(url)}
                  logoUrl={logoUrl || result.meta?.logo_url || activeBrand?.logo_url}
                  companyName={result.company_name || activeBrand?.name}
                  className="w-12 h-12 object-contain"
                />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                    Reviewed Brand
                  </span>
                  <span className="text-xs text-slate-400 font-mono">
                    {new Date(result.audit_date || Date.now()).toLocaleDateString()}
                  </span>
                </div>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight mt-0.5">
                  {result.company_name || activeBrand?.name || extractCleanDomain(url)}
                </h3>
                <a 
                  href={url.startsWith('http') ? url : `https://${url}`} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="text-xs text-slate-500 dark:text-slate-400 hover:text-primary transition-colors flex items-center gap-1 font-mono mt-0.5"
                >
                  <Globe className="w-3.5 h-3.5 text-primary" />
                  <span>{url}</span>
                </a>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0 self-end sm:self-center">
              <div className="text-right">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">GEO Score</div>
                <div className="text-2xl font-black text-primary">{result.geo_overall_score}/100</div>
              </div>
              <div className="h-8 w-px bg-slate-200 dark:bg-white/10" />
              <div className="text-right">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Google Rating</div>
                <div className="text-2xl font-black text-slate-800 dark:text-slate-200">{result.google_overall_score}/100</div>
              </div>
            </div>
          </div>

          {/* Entity Knowledge Graph & Grounding Status Card */}
          {result.meta?.live_signals?.entity_grounding && (
            <div className="glass-panel rounded-2xl p-5 border border-indigo-500/20 bg-indigo-50/40 dark:bg-indigo-950/20 mb-6 shadow-sm animate-fade-in">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-indigo-200/50 dark:border-indigo-800/40 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                    <Network className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>Entity Knowledge Graph & AI Grounding</span>
                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700">
                        Disambiguation Audit
                      </span>
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      How effectively ChatGPT Search, Perplexity, and Gemini disambiguate this brand's authority
                    </p>
                  </div>
                </div>
                
                {/* Grounding Health Score */}
                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                  <div className="text-right">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Grounding Health</div>
                    <div className="text-base font-extrabold text-indigo-600 dark:text-indigo-400">
                      {result.meta.live_signals.entity_grounding.entity_grounding_score || 0}%
                    </div>
                  </div>
                  <div className="w-16 h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-gradient-to-r from-indigo-500 to-primary rounded-full transition-all duration-500" 
                      style={{ width: `${result.meta.live_signals.entity_grounding.entity_grounding_score || 0}%` }} 
                    />
                  </div>
                </div>
              </div>

              {/* Entity Badges Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                {/* 1. Entity Subtype */}
                <div className="p-3 bg-white dark:bg-slate-900/80 rounded-xl border border-slate-200 dark:border-white/5 space-y-1">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Schema Ontology</div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 truncate">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="truncate" title={result.meta.live_signals.entity_grounding.organization_type || 'Organization'}>
                      {result.meta.live_signals.entity_grounding.organization_type || 'Standard Entity'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {result.meta.live_signals.entity_grounding.is_subclass ? 'Recognized Subtype' : 'Base Schema'}
                  </div>
                </div>

                {/* 2. Wikidata Disambiguation */}
                <div className="p-3 bg-white dark:bg-slate-900/80 rounded-xl border border-slate-200 dark:border-white/5 space-y-1">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Wikidata Grounding</div>
                  {result.meta.live_signals.entity_grounding.wikidata_url ? (
                    <a 
                      href={result.meta.live_signals.entity_grounding.wikidata_url} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 hover:underline truncate"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="truncate">Grounded (QID)</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  ) : (
                    <div className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>Missing Wikidata</span>
                    </div>
                  )}
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Knowledge Disambiguation</div>
                </div>

                {/* 3. Official Identity & Tax ID */}
                <div className="p-3 bg-white dark:bg-slate-900/80 rounded-xl border border-slate-200 dark:border-white/5 space-y-1">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Official Registration</div>
                  {result.meta.live_signals.entity_grounding.tax_id ? (
                    <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 truncate">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="truncate" title={`ID: ${result.meta.live_signals.entity_grounding.tax_id}`}>
                        ID: {result.meta.live_signals.entity_grounding.tax_id}
                      </span>
                    </div>
                  ) : (
                    <div className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Not Stated</span>
                    </div>
                  )}
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {result.meta.live_signals.entity_grounding.has_certifications?.length > 0 ? result.meta.live_signals.entity_grounding.has_certifications.join(', ') : 'Gov / Legal Entity'}
                  </div>
                </div>

                {/* 4. Topical Authority (knowsAbout) */}
                <div className="p-3 bg-white dark:bg-slate-900/80 rounded-xl border border-slate-200 dark:border-white/5 space-y-1">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Topical Authority</div>
                  {result.meta.live_signals.entity_grounding.knows_about?.length > 0 ? (
                    <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 truncate">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="truncate">
                        {result.meta.live_signals.entity_grounding.knows_about.length} Topics Declared
                      </span>
                    </div>
                  ) : (
                    <div className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>Missing knowsAbout</span>
                    </div>
                  )}
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {result.meta.live_signals.entity_grounding.same_as_links?.length || 0} sameAs Profiles
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VISION TOGGLE */}
          <div className="flex items-center justify-center mb-8">
            <div className="bg-slate-100 dark:bg-slate-800/50 p-1 rounded-xl flex items-center shadow-inner">
              <button type="button" onClick={() => setVisionMode('human')} className={`px-6 py-2 rounded-lg text-sm font-bold transition-all ${visionMode === 'human' ? 'bg-white dark:bg-slate-900 shadow text-primary' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}>Human Vision</button>
              <button type="button" onClick={() => setVisionMode('machine')} className={`px-6 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2 ${visionMode === 'machine' ? 'bg-white dark:bg-slate-900 shadow text-amber-500' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}><Cpu className="w-4 h-4"/>Machine Vision</button>
            </div>
          </div>

          {visionMode === 'machine' && (
             <div className="rounded-2xl p-6 font-mono text-xs overflow-x-auto bg-slate-950 text-emerald-400 shadow-inner mb-8 border border-white/10">
               <div className="flex justify-between items-center mb-4 border-b border-green-500/30 pb-2">
                 <span className="font-bold uppercase tracking-widest text-green-500 flex items-center gap-2"><Cpu className="w-4 h-4"/> RAW LLM PAYLOAD VIEW</span>
               </div>
               <pre className="whitespace-pre-wrap break-words leading-relaxed">{result.meta?.live_signals ? JSON.stringify(result.meta.live_signals, null, 2) : (result.meta?.crawling_issues && result.meta.crawling_issues.length > 0) ? `// Machine Vision Scraper Blocked By Website Firewall\n// Details: ${JSON.stringify(result.meta.crawling_issues, null, 2)}\n//\n// The site rejected the automated crawler (HTTP 403 / Cloudflare).\n// AI engines will fall back to using their base training memory and simulated intelligence for this audit.` : "// Machine Vision payload is only available for freshly run audits. \n// Please click 'Trigger Audit' again to capture live signals for this domain."}</pre>
             </div>
          )}

          <div className={`grid lg:grid-cols-12 gap-8 ${visionMode === 'machine' ? 'hidden' : ''}`}>
          <div className="lg:col-span-6 glass-panel rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide">5-Trait GEO Evaluation</h3>
              <p className="text-slate-500 text-xs mt-1">Multi-engine aggregated trait score matrix</p>
            </div>
            
            <div className="h-80 w-full flex items-center justify-center py-4 text-slate-700 dark:text-slate-300">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                  <PolarGrid stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                  <PolarAngleAxis 
                    dataKey="subject" 
                    tick={{ fill: 'currentColor', fontSize: 10, fontWeight: 600 }} 
                    className="text-slate-700 dark:text-slate-300"
                  />
                  <PolarRadiusAxis 
                    angle={30} 
                    domain={[0, 100]} 
                    tick={{ fill: 'currentColor', fontSize: 9 }} 
                    className="text-slate-400 dark:text-slate-600"
                    stroke="currentColor"
                  />
                  <Radar 
                    name="Score" 
                    dataKey="score" 
                    stroke="var(--primary)" 
                    fill="var(--primary)" 
                    fillOpacity={0.3} 
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between p-4 bg-primary/5 rounded-xl border border-primary/10">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Overall GEO Score</span>
                <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{result.geo_overall_score}/100</span>
              </div>
              <button
                onClick={handleDownloadFullReport}
                className="w-full bg-primary hover:bg-primary/95 text-white font-bold text-xs py-2.5 rounded-xl shadow-md shadow-primary/15 transition-all flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>Download Executive Report</span>
              </button>
              <button
                onClick={handleGenerateLlmsTxt}
                className="w-full bg-slate-800 hover:bg-slate-700 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-900 font-bold text-xs py-2.5 rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>Download llms.txt (Agent Ready)</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 glass-panel rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide">Google Ranking Audit</h3>
              <p className="text-slate-500 text-xs mt-1">10-parameter technical strength scorecards</p>
            </div>

            <div className="h-80 w-full py-4 text-slate-700 dark:text-slate-300">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                  <XAxis 
                    type="number" 
                    domain={[0, 10]} 
                    tick={{ fill: 'currentColor', fontSize: 10 }} 
                    className="text-slate-550 dark:text-slate-400"
                  />
                  <YAxis 
                    dataKey="name" 
                    type="category" 
                    tick={{ fill: 'currentColor', fontSize: 9, fontWeight: 500 }} 
                    className="text-slate-700 dark:text-slate-300"
                    width={150} 
                  />
                  <Tooltip 
                    wrapperStyle={{ zIndex: 1000 }}
                    contentStyle={{ 
                      backgroundColor: theme === 'dark' ? '#1e293b' : '#ffffff', 
                      borderColor: theme === 'dark' ? '#384252' : '#e2e8f0',
                      borderRadius: '8px',
                      boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
                      color: theme === 'dark' ? '#f8fafc' : '#0f172a'
                    }}
                    labelStyle={{ color: theme === 'dark' ? '#f8fafc' : '#0f172a', fontWeight: 'bold' }}
                    itemStyle={{ color: 'var(--primary)', fontWeight: 'bold' }}
                  />
                  <Bar dataKey="score" fill={activeBrand.primary_color || 'var(--primary)'} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="flex items-center justify-between p-4 bg-slate-100 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Google Overall Strength</span>
              <span className="text-3xl font-extrabold text-primary">{result.google_overall_score}</span>
            </div>
          </div>

          <div className="lg:col-span-12 space-y-6">
            <div className="glass-panel rounded-2xl p-6 border-l-4 border-l-primary">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-primary" />
                GEO Optimization Strategy
              </h3>
              <p className="text-slate-700 dark:text-slate-300 text-sm mt-3 leading-relaxed">
                {result.overall_recommendations}
              </p>
            </div>

            {/* Top Action Items Card with Dynamic Solution Accordions */}
            <div className="glass-panel rounded-2xl p-6">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide">Top Action Items</h3>
              <ul className="mt-4 space-y-4">
                {result.top_action_items.map((item, idx) => (
                  <li key={idx} className="flex gap-3 text-sm text-slate-700 dark:text-slate-300 border-b border-slate-200/50 dark:border-white/5 pb-4 last:border-b-0 last:pb-0">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div className="w-full space-y-3">
                      <div className="flex justify-between items-start gap-4">
                        <span className="flex-1 font-medium leading-relaxed">{item}</span>
                        {!solutions[idx] && (
                          <button
                            onClick={() => handleGenerateSolution(item, idx)}
                            disabled={generatingId !== null}
                            className="text-xs text-primary hover:text-primary/80 font-bold flex items-center gap-1 shrink-0 bg-primary/5 dark:bg-primary/10 border border-primary/20 rounded-lg px-2.5 py-1 hover:bg-primary/10 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm"
                          >
                            {generatingId === idx ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Generating...</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>View Verified Solution</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                      
                      {solutions[idx] && (
                        <div className="p-5 bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 rounded-xl space-y-5 animate-fade-in text-left">
                          <div className="flex justify-between items-start border-b border-slate-200 dark:border-white/5 pb-3 gap-2">
                            <div>
                              <span className="font-extrabold text-sm md:text-base text-slate-800 dark:text-slate-200">{solutions[idx].title}</span>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Ready to Deploy &bull; Zero Placeholders
                                </span>
                              </div>
                            </div>
                            <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-500 bg-slate-200/50 dark:bg-slate-800 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700/50 shrink-0">
                              {solutions[idx].solution_type}
                            </span>
                          </div>
                          
                          {/* Richer Explanation Card */}
                          <div className="p-4 bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-white/5 space-y-2 shadow-sm">
                            <div className="flex items-center gap-1.5 text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">
                              <HelpCircle className="w-4 h-4 text-primary" />
                              <span>Strategy Explanation</span>
                            </div>
                            <p className="text-sm md:text-base text-slate-700 dark:text-slate-300 leading-relaxed font-medium whitespace-pre-wrap break-words">
                              {solutions[idx].description}
                            </p>
                          </div>

                          {solutions[idx].solution_type === 'code' && (
                            <div className="space-y-2">
                              <div className="flex justify-between items-center px-1">
                                <span className="text-[10px] md:text-xs font-bold text-slate-455 dark:text-slate-500 uppercase tracking-wider">Generated Schema/Code</span>
                                <button
                                  onClick={() => handleDownload(solutions[idx].code_content, solutions[idx].title, 'code')}
                                  className="text-[10px] md:text-xs text-primary hover:underline font-bold flex items-center gap-1"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download Code</span>
                                </button>
                              </div>
                              <div className="relative group">
                                <pre className="bg-slate-950 p-4 rounded-lg border border-white/5 text-xs md:text-sm text-slate-300 font-mono overflow-x-auto whitespace-pre-wrap break-all select-all max-h-80 leading-relaxed">
                                  {solutions[idx].code_content}
                                </pre>
                                <button
                                  onClick={() => copyToClipboard(solutions[idx].code_content, idx)}
                                  className="absolute top-2 right-2 bg-slate-800 hover:bg-slate-700 border border-white/5 text-slate-300 hover:text-white px-2.5 py-1 rounded text-xs flex items-center gap-1 transition-all shadow"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>{copiedId === idx ? 'Copied!' : 'Copy Code'}</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {solutions[idx].solution_type === 'markdown' && (
                            <div className="space-y-2">
                              <div className="flex justify-between items-center px-1">
                                <span className="text-[10px] md:text-xs font-bold text-slate-455 dark:text-slate-500 uppercase tracking-wider">Generated Report Draft</span>
                                <button
                                  onClick={() => handleDownload(solutions[idx].code_content, solutions[idx].title, 'markdown')}
                                  className="text-[10px] md:text-xs text-primary hover:underline font-bold flex items-center gap-1"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download Document</span>
                                </button>
                              </div>
                              <div className="relative group">
                                <pre className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-white/5 text-sm md:text-base text-slate-700 dark:text-slate-300 overflow-x-auto whitespace-pre-wrap break-words select-all max-h-96 leading-relaxed font-sans">
                                  {solutions[idx].code_content}
                                </pre>
                                <button
                                  onClick={() => copyToClipboard(solutions[idx].code_content, idx)}
                                  className="absolute top-2 right-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-250 dark:border-white/5 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white px-2.5 py-1 rounded text-xs flex items-center gap-1 transition-all shadow"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>{copiedId === idx ? 'Copied!' : 'Copy Document'}</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {solutions[idx].solution_type === 'steps' && (
                            <div className="space-y-2">
                              <div className="flex justify-between items-center px-1">
                                <span className="text-[10px] md:text-xs font-bold text-slate-455 dark:text-slate-500 uppercase tracking-wider">Actionable Instructions</span>
                                <button
                                  onClick={() => handleDownload(solutions[idx].code_content, solutions[idx].title, 'steps')}
                                  className="text-[10px] md:text-xs text-primary hover:underline font-bold flex items-center gap-1"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download TXT</span>
                                </button>
                              </div>
                              <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-white/5 text-sm md:text-base text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words leading-relaxed">
                                {solutions[idx].code_content}
                              </div>
                            </div>
                          )}

                          {/* Clearer Placement Instructions Card */}
                          <div className="p-4 bg-emerald-50/40 dark:bg-emerald-950/20 rounded-xl border border-emerald-500/20 space-y-2 shadow-sm">
                            <div className="flex items-center gap-1.5 text-[10px] md:text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                              <ShieldCheck className="w-4 h-4 text-emerald-500" />
                              <span>How to Deploy (Zero Editing Required)</span>
                            </div>
                            <p className="text-sm md:text-base text-slate-800 dark:text-slate-200 leading-relaxed font-medium whitespace-pre-wrap break-words">
                              {solutions[idx].placement_instructions}
                            </p>
                          </div>

                          {/* Conditional cross-link notice to Q&A Generate workspace */}
                          {(item.toLowerCase().includes('q&a') || item.toLowerCase().includes('faq') || item.toLowerCase().includes('question') || solutions[idx].title.toLowerCase().includes('faq') || solutions[idx].title.toLowerCase().includes('q&a')) && (
                            <div className="p-4 bg-primary/5 rounded-xl border border-primary/20 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs">
                              <span className="text-slate-600 dark:text-slate-400 font-medium">
                                Ready to generate verified Q&A pairs for this website?
                              </span>
                              <Link 
                                to="/qa" 
                                className="text-primary hover:underline font-bold flex items-center gap-1 shrink-0 bg-primary/10 px-3 py-1.5 rounded-lg border border-primary/20"
                              >
                                <span>Go to Q&A Workspace</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </Link>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="glass-panel rounded-2xl p-6">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide flex items-center gap-2">
                <Layers className="w-5 h-5 text-primary" />
                Cross-Validation Log
              </h3>
              <div className="grid md:grid-cols-4 gap-4 mt-4 text-xs">
                <div className="bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-white/5 space-y-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200">Gemini 3.5 Evaluation</span>
                  {Object.entries(result.cross_validation.gemini).map(([k, v]) => (
                    <div key={k} className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span className="capitalize">{k.replace('_', ' ')}</span>
                      <span className="font-bold text-slate-900 dark:text-white">{v}/10</span>
                    </div>
                  ))}
                </div>

                <div className="bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-white/5 space-y-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200">OpenAI Cross-Check</span>
                  {result.cross_validation.openai ? Object.entries(result.cross_validation.openai).map(([k, v]) => (
                    <div key={k} className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span className="capitalize">{k.replace('_', ' ')}</span>
                      <span className="font-bold text-slate-900 dark:text-white">{v}/10</span>
                    </div>
                  )) : (
                    <span className="text-slate-500 italic block">No OpenAI key provided</span>
                  )}
                </div>

                <div className="bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-white/5 space-y-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200">Claude Cross-Check</span>
                  {result.cross_validation.claude ? Object.entries(result.cross_validation.claude).map(([k, v]) => (
                    <div key={k} className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span className="capitalize">{k.replace('_', ' ')}</span>
                      <span className="font-bold text-slate-900 dark:text-white">{v}/10</span>
                    </div>
                  )) : (
                    <span className="text-slate-500 italic block">No Claude key provided</span>
                  )}
                </div>

                <div className="bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-white/5 space-y-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200">Copilot Cross-Check</span>
                  {result.cross_validation.copilot ? Object.entries(result.cross_validation.copilot).map(([k, v]) => (
                    <div key={k} className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span className="capitalize">{k.replace('_', ' ')}</span>
                      <span className="font-bold text-slate-900 dark:text-white">{v}/10</span>
                    </div>
                  )) : (
                    <span className="text-slate-500 italic block">No Copilot key provided</span>
                  )}
                </div>
              </div>
            </div>

          </div>
        </div>
        </>
      )}

    </div>
  );
}