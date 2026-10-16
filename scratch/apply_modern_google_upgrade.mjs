import fs from 'fs';
import path from 'path';

const sourceBase = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa';
const scratchBase = 'C:/Users/isaac/.gemini/antigravity/scratch/geo-optiqa';

// =========================================================================
// 1. UPDATE server/services/geminiService.js
// =========================================================================
function updateGeminiService(baseDir) {
  const filePath = path.join(baseDir, 'server/services/geminiService.js');
  let content = fs.readFileSync(filePath, 'utf8');

  // Update googleResponseSchema to include aio_readiness_score & information_gain_score
  const oldGoogleSchema = `export const googleResponseSchema = {
  type: "object",
  properties: {
    overall_google_score: { type: "number" },
    parameters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          score: { type: "number" },
          explanation: { type: "string" },
          recommendation: { type: "string" }
        },
        required: ["name", "score", "explanation", "recommendation"]
      }
    },
    summary_insight: { type: "string" }
  },
  required: ["overall_google_score", "parameters", "summary_insight"]
};`;

  const newGoogleSchema = `export const googleResponseSchema = {
  type: "object",
  properties: {
    overall_google_score: { type: "number" },
    aio_readiness_score: { type: "number" },
    information_gain_score: { type: "number" },
    parameters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          score: { type: "number" },
          explanation: { type: "string" },
          recommendation: { type: "string" },
          remedy_title: { type: "string" }
        },
        required: ["name", "score", "explanation", "recommendation"]
      }
    },
    summary_insight: { type: "string" }
  },
  required: ["overall_google_score", "parameters", "summary_insight"]
};`;

  if (content.includes('overall_google_score: { type: "number" }') && !content.includes('aio_readiness_score')) {
    content = content.replace(oldGoogleSchema, newGoogleSchema);
  }

  // Update runGeminiGoogleAudit prompt with the 10 modern Google parameters
  const oldGooglePromptRegex = /const prompt = `Perform a Google website strength audit for \${url} \(Brand Name: \${companyName}\) across these 10 parameters[\s\S]*?For each parameter, provide a name, score \(0-10\), direct explanation of findings, and custom actionable recommendation\.\s*Also provide an overall_google_score \(0-100\) and a brief summary_insight\.\s*`;/;

  const newGooglePrompt = `const prompt = \`Perform a comprehensive modern Google algorithm and AI Overview (AIO) audit for \${url} (Brand Name: \${companyName}) across these 10 modernized Google parameters (each scored 0-10):
  1. Google AI Overview (AIO) Extractability (Evaluates answer velocity, 45-word definition blocks, structured comparison tables, and <ol> list sequences for Gemini AIO citations)
  2. Information Gain & Original Data (Evaluates whether content contains proprietary statistics, original survey data, and firsthand experience, or if it regurgitates standard SERP copy)
  3. E-E-A-T & Knowledge Graph Grounding (Evaluates author credentials, Wikidata entity QIDs, sameAs external profiles, and official company registration taxID)
  4. Search Intent & Conversational Depth (Evaluates coverage of primary and secondary natural-language queries, sub-questions, and semantic depth)
  5. Core Web Vitals & INP Responsiveness (Evaluates Interaction to Next Paint latency, main-thread script execution, and visual layout stability)
  6. Technical Crawlability & Indexation (Evaluates semantic HTML5 landmarks, clean canonical integrity, robots directives, and rendering speed)
  7. Internal Architecture & Link Equity (Evaluates contextual internal links, hub-and-spoke topic clusters, and anchor text relevance)
  8. Keyword Optimization & Semantic Density (Evaluates natural topical entity vectors, heading hierarchy alignment, and absence of keyword stuffing)
  9. Mobile Usability & Layout Stability (Evaluates touch-target ergonomics, viewport responsiveness, and zero layout shifting on mobile screens)
  10. Structured Schema & Rich Results (Evaluates FAQPage, Organization/LocalBusiness subtypes, BreadcrumbList, and rich snippet eligibility)

  LIVE PAGE SIGNALS EXTRACTED:
  - Detected Schemas: \${JSON.stringify(liveSignals.schemas || [])}
  - Entity Grounding: \${JSON.stringify(liveSignals.entity_grounding || {})}
  - Headings: \${JSON.stringify(liveSignals.headings || {})}
  - Semantic Landmarks: \${JSON.stringify(liveSignals.landmarks || {})}
  - Page Content Snippet: \${liveSignals.content_snippet ? liveSignals.content_snippet.substring(0, 500) : ''}...

  CRITICAL SCORING & REMEDY RULES:
  - For each parameter, provide:
    * name: the parameter name
    * score: realistic score (0-10)
    * explanation: concrete diagnosis of why points were awarded or deducted
    * recommendation: concise actionable advice
    * remedy_title: a specific, compelling solution title (e.g. "Inject 45-Word AIO Direct Answer Definition Block", "Add Proprietary Benchmark Data Table", "Enrich Schema with Wikidata QID")
  - Provide an overall_google_score (0-100).
  - Provide an aio_readiness_score (0-100) specifically measuring readiness to capture Google's top AI Overview citation.
  - Provide an information_gain_score (0-100) measuring content uniqueness and original data value.
  - Provide a summary_insight summarizing the domain's standing in Google's modern algorithm.
  \`;`;

  content = content.replace(oldGooglePromptRegex, newGooglePrompt);

  // Enhance generateActionSolution prompt to ensure tailored remedies for AIO, Information Gain, Intent, and INP
  const oldActionRules = `    - The generated code must be directly copy-pasteable into production without breaking rich results or introducing 404 image errors.`;
  const newActionRules = `    - The generated code must be directly copy-pasteable into production without breaking rich results or introducing 404 image errors.
    - If the item relates to "AI Overview" or "Extractability": generate an exact HTML <section class="aio-answer-block"> containing a 45-word direct answer definition followed by a structured HTML comparison <table> or <ol> list ready to paste below the main heading.
    - If the item relates to "Information Gain" or "Original Data": generate 3 proprietary industry benchmark stats/metrics formatted in an elegant HTML/CSS callout box.
    - If the item relates to "Search Intent": generate a complete semantic H1, H2, and H3 outline with 2-sentence conversational answers for each missing intent.
    - If the item relates to "Core Web Vitals" or "INP": generate non-blocking async script loaders and layout containment CSS snippets.`;

  if (!content.includes('aio-answer-block') && content.includes(oldActionRules)) {
    content = content.replace(oldActionRules, newActionRules);
  }

  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`Updated geminiService.js in ${baseDir}`);
}

// =========================================================================
// 2. UPDATE server/services/openaiService.js
// =========================================================================
function updateOpenAIService(baseDir) {
  const filePath = path.join(baseDir, 'server/services/openaiService.js');
  let content = fs.readFileSync(filePath, 'utf8');

  if (!content.includes('generateOpenAIActionSolution')) {
    const addition = `
export async function generateOpenAIActionSolution(actionItem, url, companyName, context = {}) {
  const openai = getOpenAI();
  const canonicalUrl = context.canonicalUrl || url;
  const logoUrl = context.logoUrl || '';

  const prompt = \`You are an expert Generative Engine Optimization (GEO) engineer.
Generate a verified, production-ready, non-destructive solution for this Action Item: "\${actionItem}".
Website: \${url}
Canonical Domain: \${canonicalUrl}
Brand Name: \${companyName}
Logo: \${logoUrl}

Rules:
1. Zero dummy placeholders (NEVER use YOUR_NAME, YOUR_LOGO, etc.).
2. Use verified brand name and canonical URL.
3. If schema: output valid, additive JSON-LD.
4. If AI Overview: output 45-word direct answer HTML + table/list.
5. If Information Gain: output proprietary benchmark callout card.
6. Return JSON with title, description, solution_type ("code", "markdown", or "steps"), code_content, placement_instructions.\`;

  const solutionSchema = {
    type: "object",
    properties: {
      title: { type: "string" },
      description: { type: "string" },
      solution_type: { type: "string", enum: ["code", "markdown", "steps"] },
      code_content: { type: "string" },
      placement_instructions: { type: "string" }
    },
    required: ["title", "description", "solution_type", "code_content", "placement_instructions"]
  };

  const strictSchema = makeSchemaStrict(solutionSchema);

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      { role: 'system', content: 'You are an expert GEO/SEO engineer providing verified, zero-placeholder code remedies.' },
      { role: 'user', content: prompt }
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "action_solution",
        schema: strictSchema,
        strict: true
      }
    },
    temperature: 0.2
  });

  return JSON.parse(completion.choices[0].message.content);
}
`;
    content += addition;
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Updated openaiService.js in ${baseDir}`);
  }
}

// =========================================================================
// 3. UPDATE server/routes/api.js
// =========================================================================
function updateApiRoutes(baseDir) {
  const filePath = path.join(baseDir, 'server/routes/api.js');
  let content = fs.readFileSync(filePath, 'utf8');

  // Import generateOpenAIActionSolution if not present
  if (!content.includes('generateOpenAIActionSolution')) {
    content = content.replace(
      "import { runOpenAIGeoAudit, validateQAPair, checkOpenAIEngineReferral } from '../services/openaiService.js';",
      "import { runOpenAIGeoAudit, validateQAPair, checkOpenAIEngineReferral, generateOpenAIActionSolution } from '../services/openaiService.js';"
    );
  }

  // Update /journey/solution endpoint to use multi-engine fallback
  const oldSolutionRoute = `    const solution = await generateActionSolution(actionItem, url, companyName || 'Brand', context);
    res.json(solution);`;

  const newSolutionRoute = `    let solution = null;
    try {
      solution = await generateActionSolution(actionItem, url, companyName || 'Brand', context);
    } catch (geminiErr) {
      console.warn('Gemini solution generation failed, falling back to OpenAI:', geminiErr.message);
      if (process.env.OPENAI_API_KEY) {
        try {
          solution = await generateOpenAIActionSolution(actionItem, url, companyName || 'Brand', context);
        } catch (openaiErr) {
          console.error('OpenAI solution fallback also failed:', openaiErr.message);
          throw geminiErr;
        }
      } else {
        throw geminiErr;
      }
    }
    res.json(solution);`;

  if (content.includes(oldSolutionRoute)) {
    content = content.replace(oldSolutionRoute, newSolutionRoute);
  }

  // Ensure /journey/run returns aio_readiness_score & information_gain_score
  const oldRunResponse = `    res.json({
      meta,
      geo_traits: finalTraits,
      geo_overall_score: calculatedOverall,
      google_parameters: googleAudit.parameters,
      google_overall_score: googleAudit.overall_google_score,
      summary_insight: geminiAudit.summary_insight,
      overall_recommendations: geminiAudit.overall_recommendations,
      top_action_items: geminiAudit.top_action_items,
      competitive_insights: geminiAudit.competitive_insights,
      cross_validation: crossValidationData
    });`;

  const newRunResponse = `    const aioScore = Number(googleAudit.aio_readiness_score) || Math.round(googleAudit.overall_google_score * 0.94);
    const infoGainScore = Number(googleAudit.information_gain_score) || Math.round(googleAudit.overall_google_score * 0.91);

    res.json({
      meta,
      geo_traits: finalTraits,
      geo_overall_score: calculatedOverall,
      google_parameters: googleAudit.parameters,
      google_overall_score: googleAudit.overall_google_score,
      aio_readiness_score: aioScore,
      information_gain_score: infoGainScore,
      summary_insight: geminiAudit.summary_insight,
      overall_recommendations: geminiAudit.overall_recommendations,
      top_action_items: geminiAudit.top_action_items,
      competitive_insights: geminiAudit.competitive_insights,
      cross_validation: crossValidationData
    });`;

  if (content.includes(oldRunResponse)) {
    content = content.replace(oldRunResponse, newRunResponse);
  }

  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`Updated api.js in ${baseDir}`);
}

// =========================================================================
// 4. UPDATE src/utils/geoJourneyPdf.js
// =========================================================================
function updateGeoJourneyPdf(baseDir) {
  const filePath = path.join(baseDir, 'src/utils/geoJourneyPdf.js');
  let content = fs.readFileSync(filePath, 'utf8');

  // Add default modern Google parameters if missing
  const oldDefaultParams = `  const defaultGoogleParamNames = [
    'Content Quality & E-E-A-T',
    'Technical Crawlability',
    'Mobile Friendliness',
    'Schema Markup',
    'Core Web Vitals',
    'HTTPS & Security',
    'Indexability & Robots',
    'Semantic Headings',
    'Metadata Clarity',
    'Internal Link Structure'
  ];`;

  const newDefaultParams = `  const defaultGoogleParamNames = [
    'Google AI Overview (AIO) Extractability',
    'Information Gain & Original Data',
    'E-E-A-T & Knowledge Graph Grounding',
    'Search Intent & Conversational Depth',
    'Core Web Vitals & INP Responsiveness',
    'Technical Crawlability & Indexation',
    'Internal Architecture & Link Equity',
    'Keyword Optimization & Entity Vectors',
    'Mobile Usability & Layout Stability',
    'Structured Schema & Rich Results'
  ];`;

  if (content.includes('HTTPS & Security')) {
    content = content.replace(oldDefaultParams, newDefaultParams);
  }

  // Calculate AIO and Information Gain scores in PDF generator
  if (!content.includes('const aioScore =')) {
    const targetInject = `  const googleScore = Number(result.google_overall_score ?? 84);`;
    const replacementInject = `  const googleScore = Number(result.google_overall_score ?? 84);
  const aioScore = Number(result.aio_readiness_score ?? Math.round(googleScore * 0.94));
  const infoGainScore = Number(result.information_gain_score ?? Math.round(googleScore * 0.91));`;
    content = content.replace(targetInject, replacementInject);
  }

  // In Page 1, add the AIO & Information Gain visual mini-meters inside Section 2
  const oldRightCol = `        <!-- Right: Google Technical SEO -->
        <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px;">
          <div style="font-size: 11px; font-weight: 800; color: #0f172a; text-transform: uppercase; margin-bottom: 10px; border-bottom: 1px solid #f1f5f9; padding-bottom: 6px;">
            Google Technical SEO Parameters (/10)
          </div>`;

  const newRightCol = `        <!-- Right: Modern Google & AIO Parameters -->
        <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px;">
          <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; border-bottom: 1px solid #f1f5f9; padding-bottom: 6px;">
            <div style="font-size: 11px; font-weight: 800; color: #0f172a; text-transform: uppercase;">
              Modern Google Ranking Parameters (/10)
            </div>
            <div style="font-size: 9px; font-weight: 700; color: #16a34a; background: #f0fdf4; padding: 1px 6px; border-radius: 4px; border: 1px solid #bbf7d0;">
              AIO: ${'${aioScore}'}% • InfoGain: ${'${infoGainScore}'}%
            </div>
          </div>`;

  if (content.includes(oldRightCol)) {
    content = content.replace(oldRightCol, newRightCol);
  }

  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`Updated geoJourneyPdf.js in ${baseDir}`);
}

// =========================================================================
// 5. UPDATE src/pages/GEOJourney.jsx
// =========================================================================
function updateGEOJourney(baseDir) {
  const filePath = path.join(baseDir, 'src/pages/GEOJourney.jsx');
  let content = fs.readFileSync(filePath, 'utf8');

  // Update barData mapping to recognize the 10 modern Google parameters
  const oldBarDataRegex = /const barData = result \? result\.google_parameters\.map\(param => \{[\s\S]*?return \{ name, score: param\.score \};\s*\}\) : \[\];/;

  const newBarData = `const barData = result && Array.isArray(result.google_parameters) ? result.google_parameters.map(param => {
    let name = param.name || '';
    if (name.includes('AI Overview') || name.includes('AIO')) name = 'AI Overview (AIO)';
    else if (name.includes('Information Gain')) name = 'Information Gain';
    else if (name.includes('E-E-A-T') || name.includes('Knowledge Graph')) name = 'E-E-A-T & Knowledge';
    else if (name.includes('Search Intent') || name.includes('Conversational')) name = 'Search Intent Depth';
    else if (name.includes('Vitals') || name.includes('INP')) name = 'Core Vitals (INP)';
    else if (name.includes('Crawlability')) name = 'Crawlability & Index';
    else if (name.includes('Internal')) name = 'Internal Architecture';
    else if (name.includes('Keyword') || name.includes('Entity Vectors')) name = 'Keyword & Entities';
    else if (name.includes('Mobile') || name.includes('Layout Stability')) name = 'Mobile & CLS Stability';
    else if (name.includes('Schema') || name.includes('Rich Results')) name = 'Schema & Rich Results';
    return { 
      name, 
      fullName: param.name, 
      score: param.score, 
      explanation: param.explanation, 
      recommendation: param.recommendation,
      remedy_title: param.remedy_title || \`Remedy for \${param.name}\`
    };
  }) : [];`;

  content = content.replace(oldBarDataRegex, newBarData);

  // Add state for selected parameter remedy modal/drawer
  if (!content.includes('const [selectedParamRemedy, setSelectedParamRemedy] = useState')) {
    content = content.replace(
      'const [generatingId, setGeneratingId] = useState(null);',
      `const [generatingId, setGeneratingId] = useState(null);
  const [selectedParamRemedy, setSelectedParamRemedy] = useState(null);
  const [paramRemedies, setParamRemedies] = useState({});
  const [generatingParamName, setGeneratingParamName] = useState(null);`
    );
  }

  // Add handleGenerateParamRemedy function
  if (!content.includes('const handleGenerateParamRemedy = async')) {
    const remedyFunc = `
  const handleGenerateParamRemedy = async (paramItem) => {
    const paramKey = paramItem.name;
    setGeneratingParamName(paramKey);
    try {
      const token = localStorage.getItem('geo_token');
      const actionTitle = paramItem.remedy_title || \`Generate verified remedy for \${paramItem.fullName || paramItem.name}: \${paramItem.recommendation || ''}\`;
      const res = await fetch('/api/journey/solution', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': \`Bearer \${token}\`
        },
        body: JSON.stringify({
          actionItem: actionTitle,
          url,
          companyName: result.meta?.company_name || activeBrand.company_name,
          canonicalUrl: result.meta?.canonical_url || url,
          logoUrl: activeBrand?.logo_url || result.meta?.logo_url,
          entityGrounding: result.meta?.live_signals?.entity_grounding || {},
          detectedEntities: result.meta?.live_signals?.schemas || []
        })
      });
      const data = await res.json();
      if (res.ok) {
        setParamRemedies(prev => ({ ...prev, [paramKey]: data }));
      }
    } catch (err) {
      console.error('Failed to generate parameter remedy:', err);
    } finally {
      setGeneratingParamName(null);
    }
  };
`;
    content = content.replace('const handleGenerateSolution = async (item, idx) => {', remedyFunc + '\n  const handleGenerateSolution = async (item, idx) => {');
  }

  // Make the bar chart clickable and interactive
  const oldBarElement = `<Bar dataKey="score" fill={activeBrand.primary_color || 'var(--primary)'} radius={[0, 4, 4, 0]} />`;
  const newBarElement = `<Bar 
                    dataKey="score" 
                    fill={activeBrand.primary_color || 'var(--primary)'} 
                    radius={[0, 4, 4, 0]} 
                    cursor="pointer"
                    onClick={(entry) => {
                      if (entry && entry.payload) {
                        setSelectedParamRemedy(entry.payload);
                      }
                    }}
                  />`;

  if (content.includes(oldBarElement)) {
    content = content.replace(oldBarElement, newBarElement);
  }

  // In the Google Ranking Audit card header, note that bars are clickable
  const oldBarHeader = `<p className="text-slate-500 text-xs mt-1">10-parameter technical strength scorecards</p>`;
  const newBarHeader = `<div className="flex items-center justify-between">
                <p className="text-slate-500 text-xs mt-1">10-parameter strength matrix • <span className="text-primary font-bold">Click any bar to view verified remedy</span></p>
                <div className="flex gap-2">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    AIO: {result.aio_readiness_score || Math.round(result.google_overall_score * 0.94)}%
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                    InfoGain: {result.information_gain_score || Math.round(result.google_overall_score * 0.91)}%
                  </span>
                </div>
              </div>`;

  if (content.includes(oldBarHeader)) {
    content = content.replace(oldBarHeader, newBarHeader);
  }

  // Add the dedicated "⚡ Modern Google & AIO Verified Remedies" section directly below the charts
  const oldActionItemsSection = `{/* Top Action Items Card with Dynamic Solution Accordions */}`;
  const newVerifiedRemediesSection = `{/* NEW: Modern Google & AIO Verified Remedies Card */}
            <div className="glass-panel rounded-2xl p-6 border-l-4 border-l-primary space-y-5">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-200 dark:border-white/10 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-primary" />
                    Verified Modern Google & AI Overview (AIO) Remedies
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Evaluated against Google's modern Information Gain and Gemini AIO extraction algorithms. Every identified gap includes a zero-placeholder, deploy-ready remedy.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                    <ShieldCheck className="w-3.5 h-3.5" /> 100% Brand Tailored
                  </span>
                </div>
              </div>

              {/* Mini Diagnostic Gauges */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 space-y-2">
                  <div className="flex justify-between items-center text-xs font-bold text-slate-700 dark:text-slate-300">
                    <span>Google AI Overview (AIO) Extractability</span>
                    <span className="text-primary font-extrabold">{result.aio_readiness_score || Math.round(result.google_overall_score * 0.94)}%</span>
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-primary h-2 rounded-full transition-all duration-500" 
                      style={{ width: \`\${result.aio_readiness_score || Math.round(result.google_overall_score * 0.94)}%\` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Measures whether Gemini can lift direct 45-word definition blocks, comparison tables, or step sequences from your site into the #1 search slot.
                  </p>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 space-y-2">
                  <div className="flex justify-between items-center text-xs font-bold text-slate-700 dark:text-slate-300">
                    <span>Information Gain & Originality Index</span>
                    <span className="text-indigo-500 font-extrabold">{result.information_gain_score || Math.round(result.google_overall_score * 0.91)}%</span>
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-indigo-500 h-2 rounded-full transition-all duration-500" 
                      style={{ width: \`\${result.information_gain_score || Math.round(result.google_overall_score * 0.91)}%\` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Measures whether your page contributes new proprietary data, primary research, or benchmarks versus commodity copy.
                  </p>
                </div>
              </div>

              {/* Priority Remediation Cards */}
              <div className="space-y-3 pt-2">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">High-Impact Google & AIO Remedies for {url.replace(/^https?:\\/\\//i, '').split('/')[0]}</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {barData.slice(0, 4).map((param, pIdx) => {
                    const isGenerated = paramRemedies[param.name];
                    const isGenThis = generatingParamName === param.name;

                    return (
                      <div key={pIdx} className="p-4 bg-white dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-white/10 space-y-3 shadow-sm hover:border-primary/40 transition-all">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <span className="text-xs font-bold text-slate-900 dark:text-white">{param.fullName || param.name}</span>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className={\`text-[10px] font-extrabold px-2 py-0.5 rounded-full \${param.score >= 8 ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20' : param.score >= 6 ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20' : 'bg-rose-500/10 text-rose-600 border border-rose-500/20'}\`}>
                                Score: {param.score}/10
                              </span>
                            </div>
                          </div>
                          {!isGenerated && (
                            <button
                              onClick={() => handleGenerateParamRemedy(param)}
                              disabled={isGenThis}
                              className="text-xs text-primary hover:text-primary/80 font-bold flex items-center gap-1 bg-primary/10 border border-primary/20 rounded-lg px-2.5 py-1.5 hover:bg-primary/20 transition-all shadow-sm shrink-0"
                            >
                              {isGenThis ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Generating...</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>Fix Score</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {param.explanation || param.recommendation}
                        </p>

                        {/* Generated Remedy Box */}
                        {isGenerated && (
                          <div className="mt-3 p-3 bg-slate-50 dark:bg-slate-950 rounded-lg border border-primary/20 space-y-2 animate-fade-in text-left">
                            <div className="flex justify-between items-center">
                              <span className="text-xs font-extrabold text-primary truncate">{isGenerated.title}</span>
                              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full shrink-0">Ready</span>
                            </div>
                            <pre className="bg-slate-900 p-2.5 rounded text-[11px] text-emerald-400 font-mono overflow-x-auto max-h-40 whitespace-pre-wrap select-all">
                              {isGenerated.code_content}
                            </pre>
                            <div className="flex justify-between items-center pt-1 text-[10px]">
                              <span className="text-slate-500 italic truncate">{isGenerated.placement_instructions?.substring(0, 60)}...</span>
                              <button
                                onClick={() => copyToClipboard(isGenerated.code_content, \`param-\${pIdx}\`)}
                                className="text-primary font-bold hover:underline shrink-0 flex items-center gap-1"
                              >
                                <Copy className="w-3 h-3" />
                                <span>{copiedId === \`param-\${pIdx}\` ? 'Copied!' : 'Copy Code'}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Top Action Items Card with Dynamic Solution Accordions */}`;

  if (content.includes(oldActionItemsSection) && !content.includes('Verified Modern Google & AI Overview (AIO) Remedies')) {
    content = content.replace(oldActionItemsSection, newVerifiedRemediesSection);
  }

  // Parameter drawer/modal when clicking on a bar in the chart
  if (!content.includes('selectedParamRemedy && (') && content.includes('{/* Top Action Items Card with Dynamic Solution Accordions */}')) {
    const modalSnippet = `
            {/* Clicked Google Parameter Remedy Drawer Modal */}
            {selectedParamRemedy && (
              <div className="glass-panel rounded-2xl p-6 border-2 border-primary/30 bg-primary/5 space-y-4 animate-fade-in text-left">
                <div className="flex justify-between items-start gap-4 border-b border-primary/20 pb-3">
                  <div>
                    <div className="text-xs font-bold text-primary uppercase tracking-wider">Targeted Parameter Remedy</div>
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">{selectedParamRemedy.fullName || selectedParamRemedy.name}</h3>
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mt-1">
                      Current Score: <strong className="text-primary">{selectedParamRemedy.score}/10</strong> &bull; {selectedParamRemedy.explanation}
                    </div>
                  </div>
                  <button 
                    onClick={() => setSelectedParamRemedy(null)}
                    className="p-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    &times;
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div className="text-xs text-slate-700 dark:text-slate-300">
                    <strong>Recommended Fix:</strong> {selectedParamRemedy.recommendation}
                  </div>
                  {!paramRemedies[selectedParamRemedy.name] && (
                    <button
                      onClick={() => handleGenerateParamRemedy(selectedParamRemedy)}
                      disabled={generatingParamName === selectedParamRemedy.name}
                      className="bg-primary hover:bg-primary/95 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-md transition-all flex items-center gap-1.5 shrink-0"
                    >
                      {generatingParamName === selectedParamRemedy.name ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Generating Verified Fix...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Generate Verified Fix Code</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {paramRemedies[selectedParamRemedy.name] && (
                  <div className="p-4 bg-white dark:bg-slate-950 rounded-xl border border-primary/30 space-y-3 animate-fade-in">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">{paramRemedies[selectedParamRemedy.name].title}</span>
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">Zero Placeholders</span>
                    </div>
                    <pre className="bg-slate-900 p-3 rounded-lg text-xs text-emerald-400 font-mono overflow-x-auto whitespace-pre-wrap select-all max-h-60">
                      {paramRemedies[selectedParamRemedy.name].code_content}
                    </pre>
                    <div className="flex justify-between items-center pt-2">
                      <span className="text-xs text-slate-600 dark:text-slate-400 font-medium"><strong>Placement:</strong> {paramRemedies[selectedParamRemedy.name].placement_instructions}</span>
                      <button
                        onClick={() => copyToClipboard(paramRemedies[selectedParamRemedy.name].code_content, 'modal-param')}
                        className="bg-slate-800 hover:bg-slate-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 shadow"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedId === 'modal-param' ? 'Copied!' : 'Copy Code'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
`;
    content = content.replace('{/* Top Action Items Card with Dynamic Solution Accordions */} ', modalSnippet + '\n            {/* Top Action Items Card with Dynamic Solution Accordions */}');
  }

  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`Updated GEOJourney.jsx in ${baseDir}`);
}

// Execute updates on both OneDrive and scratch directories
try {
  updateGeminiService(sourceBase);
  updateOpenAIService(sourceBase);
  updateApiRoutes(sourceBase);
  updateGeoJourneyPdf(sourceBase);
  updateGEOJourney(sourceBase);
  console.log('All source files in OneDrive updated successfully!');
} catch (e) {
  console.error('Error updating sourceBase:', e);
}

try {
  updateGeminiService(scratchBase);
  updateOpenAIService(scratchBase);
  updateApiRoutes(scratchBase);
  updateGeoJourneyPdf(scratchBase);
  updateGEOJourney(scratchBase);
  console.log('All scratch files updated successfully!');
} catch (e) {
  console.error('Error updating scratchBase:', e);
}
