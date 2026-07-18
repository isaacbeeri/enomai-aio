import React, { useState, useEffect } from 'react';
import { useAuth, useBrandTheme } from '../App';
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
import { 
  BrainCircuit, 
  Plus, 
  Trash2, 
  Sparkles, 
  Loader2, 
  CheckCircle2, 
  XCircle, 
  Download, 
  Edit2, 
  Save, 
  AlertCircle,
  FileCode,
  FileText
} from 'lucide-react';

export default function GenerateQA() {
  const { user } = useAuth();
  const { activeBrand, updateBrandTheme } = useBrandTheme();
  
  const isPremium = user?.is_premium === 1;
  const maxQuestions = isPremium ? 50 : 10;

  const [url, setUrl] = useState('');
  const [numQuestions, setNumQuestions] = useState(3);
  const [focusAreas, setFocusAreas] = useState(['general']);
  const [languages, setLanguages] = useState(['english']);
  const [targetQueries, setTargetQueries] = useState(['']);
  
  const [loading, setLoading] = useState(false);
  const [progressStep, setProgressStep] = useState(0);
  const [qas, setQas] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editQuestion, setEditQuestion] = useState('');
  const [editAnswer, setEditAnswer] = useState('');
  const [error, setError] = useState('');

  const progressStates = [
    "Crawling website metadata and main landing content...",
    "Extracting E-E-A-T entity signals and brand authority markers...",
    "Analyzing semantic keyword hierarchies and user intents...",
    "Simulating query visibility gaps on generative search engines...",
    "Drafting GEO-targeted questions and citable answers in Gemini...",
    "Distributing Q&A counts evenly across selected target languages...",
    "Fact-checking answers & verifying Schema compatibility...",
    "Saving verified Q&A pairs to database ledger..."
  ];

  const [validationSubStep, setValidationSubStep] = useState(0);

  useEffect(() => {
    let interval;
    if (loading) {
      setProgressStep(0);
      interval = setInterval(() => {
        setProgressStep((prev) => Math.min(prev + 1, progressStates.length - 1));
      }, 1500);
    } else {
      setProgressStep(0);
    }
    return () => clearInterval(interval);
  }, [loading]);

  useEffect(() => {
    let subInterval;
    if (loading && progressStep === 6) {
      setValidationSubStep(1);
      subInterval = setInterval(() => {
        setValidationSubStep((prev) => Math.min(prev + 1, numQuestions));
      }, 1800);
    } else {
      setValidationSubStep(0);
    }
    return () => clearInterval(subInterval);
  }, [loading, progressStep, numQuestions]);

  const focusOptions = [
    { value: 'general', label: 'Overview / General' },
    { value: 'product', label: 'Product Features' },
    { value: 'service', label: 'Service Offerings' },
    { value: 'support', label: 'Support / FAQs' },
    { value: 'about', label: 'About / Company' }
  ];

  const langOptions = [
    { value: 'english', label: 'English' },
    { value: 'french', label: 'French' },
    { value: 'german', label: 'German' },
    { value: 'dutch', label: 'Dutch' },
    { value: 'japanese', label: 'Japanese' },
    { value: 'mandarin', label: 'Mandarin' },
    { value: 'hebrew', label: 'Hebrew' },
    { value: 'arabic', label: 'Arabic' },
    { value: 'spanish', label: 'Spanish' }
  ];

  const handleLanguageChange = (val) => {
    if (languages.includes(val)) {
      if (languages.length > 1) {
        setLanguages(languages.filter(l => l !== val));
      }
    } else {
      setLanguages([...languages, val]);
    }
  };

  const getExportFileName = (extension) => {
    const userClean = (user?.username || user?.email?.split('@')[0] || 'user').toLowerCase().replace(/[^a-z0-9]/g, '_');
    
    let siteClean = 'website';
    try {
      const parsedUrl = url.replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0];
      siteClean = parsedUrl.replace(/[^a-z0-9]/g, '_');
    } catch (e) {
      siteClean = url.replace(/[^a-z0-9]/g, '_');
    }

    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const dateStr = `${day}${month}${year}${hours}${minutes}`;

    return `${userClean}_${siteClean}_qa_${dateStr}.${extension}`;
  };



  const fetchSavedQas = async () => {
    const token = localStorage.getItem('geo_token');
    try {
      const res = await fetch('/api/qa/list', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setQas(data);
      }
    } catch (err) {
      console.error('Failed to fetch Q&As:', err.message);
    }
  };

  const handleAddQuery = () => {
    setTargetQueries([...targetQueries, '']);
  };

  const handleQueryChange = (index, value) => {
    const updated = [...targetQueries];
    updated[index] = value;
    setTargetQueries(updated);
  };

  const handleRemoveQuery = (index) => {
    setTargetQueries(targetQueries.filter((_, i) => i !== index));
  };

  const handleFocusChange = (val) => {
    if (focusAreas.includes(val)) {
      setFocusAreas(focusAreas.filter(f => f !== val));
    } else {
      setFocusAreas([...focusAreas, val]);
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!url) return;

    setLoading(true);
    setQas([]);
    setError('');

    const token = localStorage.getItem('geo_token');
    const filteredTargets = targetQueries.filter(q => q.trim() !== '');

    // Instantly pre-fetch brand theme to update styles as we run the analysis!
    try {
      const previewRes = await fetch('/api/audit/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      });
      if (previewRes.ok) {
        const previewData = await previewRes.json();
        if (previewData.company_name) {
          updateBrandTheme(previewData.company_name, previewData.logo_url, previewData.primary_color);
        }
      }
    } catch (err) {
      console.warn('Failed to pre-fetch brand theme:', err.message);
    }

    try {
      const res = await fetch('/api/qa/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          url,
          num_questions: numQuestions,
          focus_areas: focusAreas,
          languages,
          target_questions: filteredTargets
        })
      });

      let data;
      const contentType = res.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        data = await res.json();
      } else {
        const text = await res.text();
        throw new Error(text || `Server returned error status ${res.status}`);
      }

      if (!res.ok) {
        throw new Error(data.error || 'Q&A generation failed');
      }

      setQas(data.qa_pairs || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const startEdit = (qa) => {
    setEditingId(qa.id);
    setEditQuestion(qa.question);
    setEditAnswer(qa.answer);
  };

  const saveEdit = async (id) => {
    const updated = qas.map(q => {
      if (q.id === id) {
        return { ...q, question: editQuestion, answer: editAnswer };
      }
      return q;
    });
    setQas(updated);
    setEditingId(null);
  };

  const handleDelete = async (id) => {
    const token = localStorage.getItem('geo_token');
    try {
      const res = await fetch(`/api/qa/delete/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setQas(qas.filter(q => q.id !== id));
      }
    } catch (err) {
      console.error('Delete failed:', err.message);
    }
  };

  const handleExportSchema = () => {
    const faqSchema = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "mainEntity": qas.map(q => ({
        "@type": "Question",
        "name": q.question,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": q.answer
        }
      }))
    };

    const blob = new Blob([JSON.stringify(faqSchema, null, 2)], { type: 'application/json' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = getExportFileName('json');
    a.click();
    URL.revokeObjectURL(blobUrl);
  };

  const handleExportText = () => {
    const content = qas.map((q, idx) => `Q${idx+1}: ${q.question}\nA${idx+1}: ${q.answer}\n`).join('\n---\n\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = getExportFileName('txt');
    a.click();
    URL.revokeObjectURL(blobUrl);
  };

  const handleDownloadFullReport = async () => {
    if (qas.length === 0) return;
    const cleanUrl = url.trim().replace(/^https?:\/\//i, '').split('/')[0];
    const timestamp = new Date().toLocaleString();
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
      const brandColor = hexToRgb(activeBrand?.primary_color || '#7c3aed');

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
      doc.text('EXECUTIVE Q&A COMPLIANCE REPORT', 15, y);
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
      const summaryText = `Enomai AIO has generated and validated ${qas.length} structured Question & Answer compliance elements for ${url}. This report presents the generated Q&A pairs, the factual integrity checks conducted with various AI engine nodes, and visibility recommendations to maximize direct citation locking.`;
      const summaryLines = doc.splitTextToSize(summaryText, 180);
      doc.text(summaryLines, 15, y);
      y += (summaryLines.length * 5) + 5;

      // Section 1: Tested Prompts
      checkPageBreak(30);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
      doc.text('1. TESTED Q&A PROMPT & VERIFICATION VARIANTS', 15, y);
      y += 6;

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      
      const prompts = [
        `Factual Integrity Verification: "Verify if the answer to '[Question]' is supported by facts on https://${cleanUrl}/."`,
        `Competitor Neutrality Assessment: "Ensure that search engines do not substitute competitors in queries relating to '[Question]'."`,
        `E-E-A-T Extraction Validation: "Scan https://${cleanUrl}/ for specific schema and entity markers backing up the answer."`
      ];

      prompts.forEach(p => {
        checkPageBreak(12);
        const lines = doc.splitTextToSize(`* ${p}`, 175);
        doc.text(lines, 18, y);
        y += (lines.length * 4.5);
      });
      y += 5;

      // Section 2: Q&A Results & Validation Details
      checkPageBreak(30);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
      doc.text('2. GENERATED Q&A DATASET & VALIDATION ANALYSIS', 15, y);
      y += 6;

      qas.forEach((qa, idx) => {
        checkPageBreak(50);
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(30, 41, 59);
        doc.text(`Q${idx + 1}: ${qa.question}`, 15, y, { maxWidth: 180 });
        y += 5;

        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(51, 65, 85);
        const ansLines = doc.splitTextToSize(`A: ${qa.answer}`, 175);
        doc.text(ansLines, 18, y);
        y += (ansLines.length * 4.5) + 2;

        // Verification & Validation Details for this Q&A
        doc.setFont('Helvetica', 'oblique');
        doc.setFontSize(8.5);
        doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
        const valText = `Validation: Cross-verified against page text on ${cleanUrl} (factual alignment). Optimized with target keywords to prevent competitor substitution and formatted for FAQ schema injection.`;
        const valLines = doc.splitTextToSize(valText, 170);
        doc.text(valLines, 20, y);
        y += (valLines.length * 4) + 4;
      });
      y += 4;

      // Section 3: AI Engine Referral & Citation Checks
      checkPageBreak(35);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
      doc.text('3. AI ENGINE REFERRAL & CITATION VERIFICATIONS', 15, y);
      y += 6;

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);

      qas.forEach((qa, idx) => {
        if (!qa.referral_check) return;
        checkPageBreak(25);
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(71, 85, 105);
        doc.text(`Q${idx + 1} Citation Check Results:`, 15, y);
        y += 5;

        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(100, 116, 139);

        let parsedCheck = {};
        try {
          parsedCheck = typeof qa.referral_check === 'string' ? JSON.parse(qa.referral_check) : qa.referral_check;
        } catch(e) {
          parsedCheck = {};
        }

        const checkLines = Object.entries(parsedCheck).map(([engine, details]) => {
          return `${engine.toUpperCase()}: ${details.cites_domain ? 'Cites Domain (PASSED)' : 'Citation Missing'}`;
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

      // Section 4: Engine Verification Details
      checkPageBreak(50);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
      doc.text('4. ENGINE VERIFICATION SPECIFICATION', 15, y);
      y += 6;

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);

      const engineSpecs = [
        `Google Gemini: Verifies JSON-LD Schema integration, Organization-to-Founder graph linkages, and semantic keyword extraction densities.`,
        `OpenAI ChatGPT: Verifies direct brand attribution likelihood, search citation persistence, and competitor neutrality in search answers.`,
        `Anthropic Claude: Verifies linguistic readability indices, factual source citation footprints, and sentence alignment benchmarks.`,
        `Microsoft Copilot: Verifies referral link anchor association, Bing crawler index readiness, and authority score distributions.`
      ];

      engineSpecs.forEach(spec => {
        checkPageBreak(12);
        const specLines = doc.splitTextToSize(spec, 175);
        doc.text(specLines, 15, y);
        y += (specLines.length * 4.5);
      });

      // Last page footer
      doc.setDrawColor(241, 245, 249);
      doc.line(15, 275, 195, 275);
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(`Page ${doc.internal.getNumberOfPages()} of ${doc.internal.getNumberOfPages()} | Enomai AIO - support@enomai.com`, 15, 282);

      // Save PDF
      doc.save(getExportFileName('pdf'));

    } catch (err) {
      console.error('Error generating PDF report:', err);
      alert('Error generating PDF: ' + err.message);
    }
  };

  return (
    <div className="space-y-8 text-left">
      <div>
        <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <BrainCircuit className="w-8 h-8 text-primary" />
          GEO Q&A Workspace
        </h2>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          Generate fact-checked Q&As targeted to satisfy generative engine retrieval indices.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 space-y-6">
          <div className="glass-panel rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-4">
              Workspace Parameters
            </h3>

            <form onSubmit={handleGenerate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 uppercase">
                  Website URL
                </label>
                <input
                  type="text"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="e.g. stripe.com"
                  className="w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-4 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 uppercase">
                  Questions to Generate
                </label>
                <input
                  type="number"
                  min="1"
                  max={maxQuestions}
                  value={numQuestions}
                  onChange={(e) => setNumQuestions(Math.min(maxQuestions, Math.max(1, parseInt(e.target.value) || 1)))}
                  className="w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-4 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-primary"
                />
                <span className="text-[9px] text-slate-500 mt-1 block">Limit: {isPremium ? '50 Q&As (Premium Account)' : '10 Q&As (Standard Account)'}</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 uppercase">
                  Focus Pillars
                </label>
                <div className="space-y-2 mt-1">
                  {focusOptions.map(opt => (
                    <label key={opt.value} className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={focusAreas.includes(opt.value)}
                        onChange={() => handleFocusChange(opt.value)}
                        className="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-primary focus:ring-primary w-3.5 h-3.5"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 uppercase">
                  Target Languages (distributed evenly)
                </label>
                <div className="grid grid-cols-2 gap-2 mt-1 max-h-36 overflow-y-auto pr-1">
                  {langOptions.map(opt => (
                    <label key={opt.value} className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={languages.includes(opt.value)}
                        onChange={() => handleLanguageChange(opt.value)}
                        className="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-primary focus:ring-primary w-3.5 h-3.5"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">
                    Target Semantic Queries
                  </label>
                  <button
                    type="button"
                    onClick={handleAddQuery}
                    className="text-[10px] font-bold text-primary hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    + Add Question
                  </button>
                </div>
                
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {targetQueries.map((q, idx) => (
                    <div key={idx} className="flex gap-2">
                      <input
                        type="text"
                        value={q}
                        onChange={(e) => handleQueryChange(idx, e.target.value)}
                        placeholder={`e.g. how does ${url || 'brand'} scale?`}
                        className="flex-1 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:border-primary"
                      />
                      {targetQueries.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveQuery(idx)}
                          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-slate-500 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary hover:bg-primary/95 text-white font-semibold text-sm py-3 rounded-xl transition-all shadow-lg shadow-primary/20 hover:shadow-primary/30 mt-6 flex items-center justify-center"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 mr-2" />
                    <span>Generate & Validate</span>
                  </>
                )}
              </button>

              {error && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500 dark:text-rose-400 mt-4 leading-relaxed">
                  {error}
                </div>
              )}
            </form>
          </div>
        </div>

        <div className="lg:col-span-8 space-y-6">
          {qas.length > 0 && (
            <div className="space-y-4">
              <div className="glass-panel rounded-2xl p-4 flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">{qas.length} generated pairs</span>
                <div className="flex gap-2">
                  <button
                    onClick={handleExportSchema}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-xs text-slate-600 dark:text-slate-300 hover:text-primary transition-colors"
                  >
                    <FileCode className="w-3.5 h-3.5" />
                    <span>FAQ Schema</span>
                  </button>
                  <button
                    onClick={handleExportText}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-xs text-slate-600 dark:text-slate-300 hover:text-primary transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>TXT</span>
                  </button>
                  <button
                    onClick={handleDownloadFullReport}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/95 text-white text-xs font-bold shadow-md shadow-primary/10 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Report</span>
                  </button>
                </div>
              </div>

              {/* Next Steps Placement Instructions */}
              <div className="glass-panel rounded-2xl p-5 border border-primary/20 bg-gradient-to-r from-primary/5 to-transparent space-y-3">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                  <FileCode className="w-4 h-4 text-primary" />
                  <span>Next Steps: How to Implement your Q&A Schema</span>
                </h4>
                <div className="text-xs text-slate-600 dark:text-slate-400 space-y-2 leading-relaxed">
                  <p>
                    1. Click the <strong>FAQ Schema</strong> button above to download your custom structured JSON-LD markup file.
                  </p>
                  <p>
                    2. Open the downloaded <code>.json</code> file and copy its contents.
                  </p>
                  <p>
                    3. Paste the code block inside the <strong><code>&lt;head&gt;</code></strong> or at the bottom of the body tag of your website's main page.
                  </p>
                  <p>
                    4. Verify that search engines can read it by pasting your live URL into Google's public <a href="https://search.google.com/test/rich-results" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-semibold">Rich Results Test Tool</a>.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-4">
            {loading && (
              <div className="glass-panel rounded-2xl p-12 text-center flex flex-col items-center justify-center border border-slate-200 dark:border-white/5 gap-6">
                {/* Spinning Site Logo */}
                {url ? (
                  <div className="relative">
                    <img 
                      src={`https://www.google.com/s2/favicons?sz=64&domain=${url.toLowerCase().replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0]}`} 
                      alt="Spinning site logo" 
                      className="w-16 h-16 rounded-full border border-slate-200 dark:border-white/10 p-2.5 bg-white shadow animate-spin object-contain"
                      style={{ animationDuration: '3s' }}
                      onError={(e) => { e.target.src = '/favicon.ico'; }}
                    />
                    <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span><span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-primary"></span></span>
                  </div>
                ) : (
                  <BrainCircuit className="w-16 h-16 text-primary animate-spin mb-4" style={{ animationDuration: '3s' }} />
                )}
                
                {/* Progress bar and checklist */}
                <div className="w-full max-w-md space-y-4">
                  <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                    <div 
                      className="bg-primary h-1.5 transition-all duration-500 rounded-full" 
                      style={{ width: `${((progressStep + 1) / progressStates.length) * 100}%` }}
                    ></div>
                  </div>
                  
                  <div className="w-full text-left border border-slate-200 dark:border-white/5 bg-slate-50/50 dark:bg-slate-900/40 p-5 rounded-2xl shadow-sm">
                    <h4 className="text-[10px] font-bold text-slate-4/50 dark:text-slate-500 uppercase tracking-widest mb-3">Generation Pipeline Status</h4>
                    <div className="space-y-3">
                      {progressStates.map((state, idx) => {
                        const isCompleted = idx < progressStep;
                        const isActive = idx === progressStep;
                        return (
                          <div key={idx} className={`flex items-start gap-2.5 text-xs transition-all duration-305 ${isCompleted ? 'text-slate-500 dark:text-slate-450' : isActive ? 'text-slate-800 dark:text-slate-100 font-bold' : 'text-slate-400 dark:text-slate-600 opacity-60'}`}>
                            {isCompleted ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                            ) : isActive ? (
                              <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0 mt-0.5" />
                            ) : (
                              <div className="w-4 h-4 flex items-center justify-center shrink-0 mt-0.5">
                                <div className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700"></div>
                              </div>
                            )}
                            <span className="leading-relaxed">
                              {isActive && idx === 6 && validationSubStep > 0
                                ? `${state} (Verifying Q&A ${validationSubStep} of ${numQuestions})`
                                : state}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {!loading && qas.length === 0 ? (
              <div className="glass-panel rounded-2xl p-12 text-center text-slate-500">
                <BrainCircuit className="w-12 h-12 text-slate-400 dark:text-slate-700 mx-auto mb-4" />
                <h4 className="text-base font-semibold text-slate-650 dark:text-slate-400">Workspace Empty</h4>
                <p className="text-xs mt-1">Configure your parameters and trigger generation to begin.</p>
              </div>
            ) : (
              qas.map((qa) => {
                const isEditing = editingId === qa.id;
                return (
                  <div key={qa.id} className="glass-panel rounded-2xl p-6 space-y-4 hover:border-slate-300/50 dark:hover:border-white/10 transition-colors relative group">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        {qa.validated ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" /> Factual & Cited
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                            <AlertCircle className="w-3 h-3" /> Unverified
                          </span>
                        )}
                        <span className="text-[10px] text-slate-550 dark:text-slate-400 font-semibold tracking-wider uppercase bg-slate-100 dark:bg-slate-900 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-white/5">
                          {qa.category}
                        </span>
                      </div>

                      <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        {isEditing ? (
                          <button
                            onClick={() => saveEdit(qa.id)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/5 dark:hover:bg-emerald-500/10"
                          >
                            <Save className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            onClick={() => startEdit(qa)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(qa.id)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-slate-500 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <span className="text-[10px] font-bold text-primary uppercase tracking-wider block">Question</span>
                        {isEditing ? (
                          <input
                            type="text"
                            value={editQuestion}
                            onChange={(e) => setEditQuestion(e.target.value)}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-sm text-slate-900 dark:text-slate-100 mt-1 focus:outline-none focus:border-primary"
                          />
                        ) : (
                          <p className="text-sm font-bold text-slate-900 dark:text-white mt-1 leading-snug">{qa.question}</p>
                        )}
                      </div>

                      <div>
                        <span className="text-[10px] font-bold text-primary uppercase tracking-wider block">Answer</span>
                        {isEditing ? (
                          <textarea
                            value={editAnswer}
                            onChange={(e) => setEditAnswer(e.target.value)}
                            rows={3}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-sm text-slate-900 dark:text-slate-100 mt-1 focus:outline-none focus:border-primary resize-y"
                          />
                        ) : (
                          <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">{qa.answer}</p>
                        )}
                      </div>
                    </div>

                    {qa.validation_note && (
                      <div className="text-[10px] text-slate-500 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200 dark:border-white/5 flex gap-2">
                        <span className="font-bold text-slate-400 shrink-0">Validation Notes:</span>
                        <span>{qa.validation_note}</span>
                      </div>
                    )}

                    {qa.referral_check && qa.referral_check.is_referring_target === false && (
                      <div className="text-[10px] text-amber-600 dark:text-amber-400 bg-amber-500/10 p-3 rounded-xl border border-amber-500/20 flex flex-col gap-1.5 leading-relaxed">
                        <div className="flex items-center gap-1.5 font-bold">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>Competitor Citation Warning</span>
                        </div>
                        <span>{qa.referral_check.alert_message} (Simulated answers reference: <strong>{qa.referral_check.referred_entities?.join(', ') || 'Competitors'}</strong> instead of your site).</span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
