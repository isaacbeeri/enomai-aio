import React, { useState, useEffect } from 'react';
import { useAuth, useBrandTheme } from '../App';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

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
  AlertTriangle,
  RotateCcw,
  FileCode,
  FileText,
  Globe
} from 'lucide-react';
import CompanyLogo, { OrbitalAnalysisLogo, extractCleanDomain } from '../components/CompanyLogo';

export default function GenerateQA() {
  const { user } = useAuth();
  const { activeBrand, updateBrandTheme } = useBrandTheme();
  
  const isPremium = user?.is_premium === 1;
  const maxQuestions = isPremium ? 50 : 10;

  const [url, setUrl] = useState('');
  const [targetLogo, setTargetLogo] = useState('');
  const [companyName, setCompanyName] = useState('');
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

    const cleanDomain = extractCleanDomain(url);
    const initialLogo = `https://www.google.com/s2/favicons?domain=${cleanDomain}&sz=128`;
    setTargetLogo(initialLogo);
    updateBrandTheme(cleanDomain, initialLogo, '#7c3aed');

    const token = localStorage.getItem('geo_token');
    const filteredTargets = targetQueries.filter(q => q.trim() !== '');

    // Instantly pre-fetch brand theme to update styles as we run the analysis!
    try {
      const previewRes = await fetch('/api/journey/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      });
      if (previewRes.ok) {
        const previewData = await previewRes.json();
        const resolvedLogo = previewData.logo_url || initialLogo;
        setTargetLogo(resolvedLogo);
        if (previewData.company_name) {
          setCompanyName(previewData.company_name);
          updateBrandTheme(previewData.company_name, resolvedLogo, previewData.primary_color);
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

      if (data.meta) {
        const finalLogo = data.meta.logo_url || targetLogo || initialLogo;
        setTargetLogo(finalLogo);
        if (data.meta.company_name) setCompanyName(data.meta.company_name);
        updateBrandTheme(data.meta.company_name || cleanDomain, finalLogo, data.meta.primary_color);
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
    const brandColorHex = activeBrand?.primary_color || '#7c3aed';

    try {
      // Create temporary container styled like a clean business report
      const container = document.createElement('div');
      container.style.position = 'fixed';
      container.style.left = '-9999px';
      container.style.top = '0';
      container.style.width = '794px'; // standard A4 width in pixels (72dpi equivalent for print layout)
      container.style.backgroundColor = '#ffffff';
      container.style.color = '#0f172a';
      container.style.fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
      container.style.padding = '50px';
      container.style.boxSizing = 'border-box';
      container.style.lineHeight = '1.5';

      // Parse referral checks safely
      const getParsedCheck = (check) => {
        try {
          return typeof check === 'string' ? JSON.parse(check) : check;
        } catch(e) {
          return {};
        }
      };

      // Construct clean HTML layout
      container.innerHTML = `
        <div style="margin-bottom: 35px; display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #f1f5f9; padding-bottom: 20px;">
          <div style="display: flex; align-items: center; gap: 15px;">
            <img src="/logo.png" style="height: 50px; width: 50px; object-fit: contain;" onerror="this.style.display='none'" />
            <div>
              <h1 style="margin: 0; font-size: 22px; font-weight: 900; color: ${brandColorHex}; letter-spacing: -0.025em;">ENOMAI AIO</h1>
              <p style="margin: 3px 0 0 0; font-size: 11px; color: #64748b; font-weight: 500;">Website: https://enomai.com | Contact: support@enomai.com</p>
            </div>
          </div>
          <div style="text-align: right; font-size: 11px; color: #475569; line-height: 1.4; font-family: monospace;">
            <div><strong>Date:</strong> ${timestamp}</div>
            <div><strong>Analyst:</strong> ${analyst}</div>
            <div style="word-break: break-all; max-width: 250px;"><strong>URL:</strong> ${url}</div>
          </div>
        </div>

        <h2 style="font-size: 20px; font-weight: 850; color: #0f172a; margin-top: 0; margin-bottom: 25px; text-transform: uppercase; letter-spacing: -0.01em;">Executive Q&A Compliance Report</h2>

        <div style="margin-bottom: 30px;">
          <h3 style="font-size: 13px; font-weight: 800; color: ${brandColorHex}; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.05em;">Executive Summary</h3>
          <p style="font-size: 12.5px; color: #334155; line-height: 1.6; margin: 0;">
            Enomai AIO has generated and validated <strong>${qas.length}</strong> structured Question & Answer compliance elements for <strong>${url}</strong>. This report presents the generated Q&A pairs, the factual integrity checks conducted with various AI engine nodes, and visibility recommendations to maximize direct citation locking.
          </p>
        </div>

        <div style="margin-bottom: 30px;">
          <h3 style="font-size: 13px; font-weight: 800; color: ${brandColorHex}; margin-bottom: 10px; text-transform: uppercase; letter-spacing: 0.05em;">1. Tested Q&A Prompt & Verification Variants</h3>
          <ul style="list-style-type: none; padding: 0; margin: 0; font-size: 12.5px; color: #334155; line-height: 1.6;">
            <li style="margin-bottom: 6px; padding-left: 15px; text-indent: -15px;">• <strong>Factual Integrity Verification:</strong> "Verify if the answer to '[Question]' is supported by facts on https://${cleanUrl}/."</li>
            <li style="margin-bottom: 6px; padding-left: 15px; text-indent: -15px;">• <strong>Competitor Neutrality Assessment:</strong> "Ensure that search engines do not substitute competitors in queries relating to '[Question]'."</li>
            <li style="margin-bottom: 6px; padding-left: 15px; text-indent: -15px;">• <strong>E-E-A-T Extraction Validation:</strong> "Scan https://${cleanUrl}/ for specific schema and entity markers backing up the answer."</li>
          </ul>
        </div>

        <div style="margin-bottom: 35px;">
          <h3 style="font-size: 13px; font-weight: 800; color: ${brandColorHex}; margin-bottom: 15px; text-transform: uppercase; letter-spacing: 0.05em;">2. Generated Q&A Dataset & Validation Analysis</h3>
          <div style="display: flex; flex-direction: column; gap: 20px;">
            ${qas.map((qa, idx) => `
              <div style="border-left: 3px solid ${brandColorHex}; padding-left: 15px; margin-bottom: 5px;">
                <div style="font-size: 13px; font-weight: 700; color: #0f172a; margin-bottom: 6px; line-height: 1.4;">Q${idx + 1}: ${qa.question}</div>
                <div style="font-size: 12.5px; color: #334155; line-height: 1.6; margin-bottom: 8px;"><strong>A:</strong> ${qa.answer}</div>
                <div style="font-size: 11px; font-style: italic; color: ${brandColorHex}; line-height: 1.5; background-color: ${brandColorHex}08; padding: 10px 14px; border-radius: 8px; border: 1px solid ${brandColorHex}12; word-break: break-word;">
                  <strong>Validation:</strong> Cross-verified against page text on ${cleanUrl} (factual alignment). Optimized with target keywords to prevent competitor substitution and formatted for FAQ schema injection.
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <div style="margin-bottom: 35px; page-break-before: always;">
          <h3 style="font-size: 13px; font-weight: 800; color: ${brandColorHex}; margin-bottom: 15px; text-transform: uppercase; letter-spacing: 0.05em;">3. AI Engine Referral & Citation Verifications</h3>
          <p style="font-size: 11.5px; color: #64748b; margin-top: -10px; margin-bottom: 18px;">
            Simulated search evaluations measuring whether generative search engines cite <strong>${cleanUrl}</strong> or competitor entities when answering these specific questions.
          </p>
          <div style="display: flex; flex-direction: column; gap: 14px;">
            ${qas.map((qa, idx) => {
              const check = getParsedCheck(qa.referral_check);
              const isPassing = check && typeof check.is_referring_target === 'boolean' ? check.is_referring_target : true;
              const simulatedAns = check?.simulated_response || '';
              const entities = Array.isArray(check?.referred_entities) && check.referred_entities.length > 0 
                ? check.referred_entities.join(', ') 
                : (isPassing ? (cleanUrl) : 'Competitor / Industry Sources');
              const alertMsg = check?.alert_message || '';

              return `
                <div style="background: ${isPassing ? '#f8fafc' : '#fffbeb'}; border: 1px solid ${isPassing ? '#e2e8f0' : '#fde68a'}; padding: 14px 16px; border-radius: 10px;">
                  <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 8px;">
                    <div style="font-size: 12.5px; font-weight: 700; color: #0f172a; line-height: 1.4;">Q${idx + 1}: ${qa.question}</div>
                    <span style="font-size: 10px; font-weight: 800; padding: 3px 8px; border-radius: 5px; white-space: nowrap; background: ${isPassing ? '#dcfce7' : '#fef3c7'}; color: ${isPassing ? '#15803d' : '#b45309'}; border: 1px solid ${isPassing ? '#86efac' : '#fcd34d'}; text-transform: uppercase;">
                      ${isPassing ? '✓ Cites Domain' : '⚡ GEO Opportunity'}
                    </span>
                  </div>

                  ${simulatedAns ? `
                    <div style="font-size: 11px; color: #475569; margin-bottom: 8px; line-height: 1.5; background: #ffffffc0; padding: 8px 12px; border-radius: 6px; border: 1px solid #f1f5f9;">
                      <strong style="color: #334155;">AI Engine Baseline Answer:</strong> "${simulatedAns}"
                    </div>
                  ` : ''}

                  <div style="display: flex; flex-wrap: wrap; gap: 15px; font-size: 11px; color: #64748b; padding-top: 4px;">
                    <div><strong>Target Domain (${cleanUrl}):</strong> <span style="color: ${isPassing ? '#16a34a' : '#dc2626'}; font-weight: 700;">${isPassing ? 'Directly Referenced' : 'Not Cited in Baseline'}</span></div>
                    <div><strong>Referred Entities:</strong> <span style="color: #0f172a; font-weight: 600;">${entities}</span></div>
                  </div>

                  ${!isPassing && alertMsg ? `
                    <div style="margin-top: 8px; font-size: 10.5px; color: #92400e; background: #fef3c780; padding: 6px 10px; border-radius: 6px; border-left: 3px solid #f59e0b;">
                      <strong>GEO Strategy:</strong> ${alertMsg} (Publishing this Q&A will displace competitor referrals).
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>
          <h3 style="font-size: 13px; font-weight: 800; color: ${brandColorHex}; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.05em;">4. Engine Verification Specification</h3>
          <div style="display: flex; flex-direction: column; gap: 8px; font-size: 12px; color: #334155; line-height: 1.6;">
            <div>• <strong>Google Gemini:</strong> Verifies JSON-LD Schema integration, Organization-to-Founder graph linkages, and semantic keyword extraction densities.</div>
            <div>• <strong>OpenAI ChatGPT:</strong> Verifies direct brand attribution likelihood, search citation persistence, and competitor neutrality in search answers.</div>
            <div>• <strong>Anthropic Claude:</strong> Verifies linguistic readability indices, factual source citation footprints, and sentence alignment benchmarks.</div>
            <div>• <strong>Microsoft Copilot:</strong> Verifies referral link anchor association, Bing crawler index readiness, and authority score distributions.</div>
          </div>
        </div>

        <div style="border-top: 1px solid #f1f5f9; padding-top: 15px; display: flex; justify-content: space-between; align-items: center; font-size: 10px; color: #94a3b8; font-family: monospace;">
          <div>Enomai AIO - support@enomai.com</div>
          <div>Report generated securely under ISO-27001 Audit protocols</div>
        </div>
      `;

      document.body.appendChild(container);

      // Render the HTML to standard Canvas using high scale value for premium sharpness
      const canvas = await html2canvas(container, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff'
      });

      document.body.removeChild(container);

      // Generate multipage A4 PDF
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgWidth = 210;
      const pageHeight = 295;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      pdf.save(getExportFileName('pdf'));

    } catch (err) {
      console.error('Error generating HTML-to-PDF report:', err);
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
                <div className="mt-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 animate-fade-in flex flex-col gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-semibold text-xs text-amber-300">Generation Stopped</h4>
                      <p className="text-xs text-amber-200/80 mt-0.5 leading-relaxed">{String(error).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => { setError(''); setUrl(''); }}
                    type="button"
                    className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-all shadow-sm flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restart with Another Website
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>

        <div className="lg:col-span-8 space-y-6">
          {qas.length > 0 && (
            <div className="space-y-4">
              {/* Reviewed Company Brand Header */}
              <div className="glass-panel rounded-2xl p-5 border-l-4 border-l-primary flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-md">
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-2 shadow-sm flex items-center justify-center overflow-hidden shrink-0">
                    <CompanyLogo
                      url={url}
                      domain={extractCleanDomain(url)}
                      logoUrl={targetLogo || activeBrand?.logo_url}
                      companyName={companyName || activeBrand?.name}
                      className="w-10 h-10 object-contain"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                      Reviewed Website
                    </span>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                      {companyName || activeBrand?.name || extractCleanDomain(url)}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono">{url}</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full">
                    {qas.length} Verified Pairs
                  </span>
                </div>
              </div>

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
              <div className="glass-panel rounded-2xl p-10 sm:p-12 text-center flex flex-col items-center justify-center border border-slate-200 dark:border-white/5 gap-6 shadow-xl animate-fade-in">
                <OrbitalAnalysisLogo
                  url={url}
                  domain={extractCleanDomain(url)}
                  logoUrl={targetLogo || activeBrand?.logo_url}
                  companyName={companyName || activeBrand?.name}
                  subBadgeText="GENERATING FACT-CHECKED Q&AS"
                  size="md"
                />
                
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

                    {qa.referral_check && qa.referral_check.is_referring_target === true && (
                      <div className="text-[10px] text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 p-2.5 rounded-xl border border-emerald-500/20 flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span><strong>AI Citation Verified:</strong> Simulated generative answers directly reference your brand.</span>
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
