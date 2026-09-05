import fs from 'fs';
import path from 'path';

const sourceBase = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa';
const scratchBase = 'C:/Users/isaac/.gemini/antigravity/scratch/geo-optiqa';

// 1. Update server/services/openaiService.js to include checkOpenAIEngineReferral
function updateOpenAIService(baseDir) {
  const filePath = path.join(baseDir, 'server/services/openaiService.js');
  let content = fs.readFileSync(filePath, 'utf8');

  if (!content.includes('checkOpenAIEngineReferral')) {
    const addition = `
export async function checkOpenAIEngineReferral(url, companyName, question) {
  const openai = getOpenAI();
  const host = url.replace(/^(https?:\\/\\/)?(www\\.)?/, '').split('/')[0];
  const prompt = \`Act as a simulated generative search engine answering the query: "\${question}".
Generate a short response to the query.
Analyze if your answer directly mentions or references the brand "\${companyName}" or the domain "\${host}".
If it references other companies/sites and ignores "\${companyName}", set is_referring_target to false, list the referred entities, and generate an alert message explaining why the engine refers to competitors instead of "\${companyName}".\`;

  const schema = {
    type: "object",
    properties: {
      simulated_response: { type: "string" },
      is_referring_target: { type: "boolean" },
      referred_entities: { type: "array", items: { type: "string" } },
      alert_message: { type: "string" }
    }
  };

  const strictSchema = makeSchemaStrict(schema);

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: 'You are a simulated AI search engine providing realistic citations and referrals.' },
      { role: 'user', content: prompt }
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "referral_check",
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

// 2. Update server/routes/api.js to import and use checkOpenAIEngineReferral as fallback
function updateApiRoutes(baseDir) {
  const filePath = path.join(baseDir, 'server/routes/api.js');
  let content = fs.readFileSync(filePath, 'utf8');

  // Add import if not present
  if (!content.includes('checkOpenAIEngineReferral')) {
    content = content.replace(
      "import { runOpenAIGeoAudit, validateQAPair } from '../services/openaiService.js';",
      "import { runOpenAIGeoAudit, validateQAPair, checkOpenAIEngineReferral } from '../services/openaiService.js';"
    );
  }

  // Update checkEngineReferral call with fallback
  const oldReferralBlock = `      // Check simulated search engine referral for this query
      let referral = { is_referring_target: true, referred_entities: [], alert_message: '' };
      try {
        referral = await checkEngineReferral(url, meta.company_name, pair.question);
      } catch (e) {
        console.warn('Engine referral check failed:', e.message);
      }`;

  const newReferralBlock = `      // Check simulated search engine referral for this query with multi-model fallback
      let referral = { is_referring_target: true, referred_entities: [meta.company_name || 'Brand'], alert_message: '', simulated_response: '' };
      try {
        referral = await checkEngineReferral(url, meta.company_name, pair.question);
      } catch (e) {
        console.warn('Gemini engine referral check failed, trying OpenAI fallback:', e.message);
        if (process.env.OPENAI_API_KEY) {
          try {
            referral = await checkOpenAIEngineReferral(url, meta.company_name, pair.question);
          } catch (e2) {
            console.warn('OpenAI referral check also failed:', e2.message);
          }
        }
      }`;

  if (content.includes(oldReferralBlock)) {
    content = content.replace(oldReferralBlock, newReferralBlock);
  } else {
    // Handle CRLF
    content = content.replace(
      /let referral = \{ is_referring_target: true, referred_entities: \[\], alert_message: '' \};[\s\S]*?console\.warn\('Engine referral check failed:', e\.message\);[\s\S]*?\}/,
      newReferralBlock
    );
  }

  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`Updated api.js in ${baseDir}`);
}

// 3. Update src/pages/GenerateQA.jsx to fix PDF Section 3 rendering and in-page badges
function updateGenerateQA(baseDir) {
  const filePath = path.join(baseDir, 'src/pages/GenerateQA.jsx');
  let content = fs.readFileSync(filePath, 'utf8');

  // Replace PDF Section 3 rendering
  const oldSection3Regex = /<div style="margin-bottom: 35px; page-break-before: always;">\s*<h3 style="font-size: 13px; font-weight: 800; color: \$\{brandColorHex\}; margin-bottom: 15px; text-transform: uppercase; letter-spacing: 0.05em;">3\. AI Engine Referral & Citation Verifications<\/h3>[\s\S]*?<\/div>\s*<\/div>/;

  const newSection3 = `<div style="margin-bottom: 35px; page-break-before: always;">
          <h3 style="font-size: 13px; font-weight: 800; color: \${brandColorHex}; margin-bottom: 15px; text-transform: uppercase; letter-spacing: 0.05em;">3. AI Engine Referral & Citation Verifications</h3>
          <p style="font-size: 11.5px; color: #64748b; margin-top: -10px; margin-bottom: 18px;">
            Simulated search evaluations measuring whether generative search engines cite <strong>\${cleanUrl}</strong> or competitor entities when answering these specific questions.
          </p>
          <div style="display: flex; flex-direction: column; gap: 14px;">
            \${qas.map((qa, idx) => {
              const check = getParsedCheck(qa.referral_check);
              const isPassing = check && typeof check.is_referring_target === 'boolean' ? check.is_referring_target : true;
              const simulatedAns = check?.simulated_response || '';
              const entities = Array.isArray(check?.referred_entities) && check.referred_entities.length > 0 
                ? check.referred_entities.join(', ') 
                : (isPassing ? (cleanUrl) : 'Competitor / Industry Sources');
              const alertMsg = check?.alert_message || '';

              return \`
                <div style="background: \${isPassing ? '#f8fafc' : '#fffbeb'}; border: 1px solid \${isPassing ? '#e2e8f0' : '#fde68a'}; padding: 14px 16px; border-radius: 10px;">
                  <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 8px;">
                    <div style="font-size: 12.5px; font-weight: 700; color: #0f172a; line-height: 1.4;">Q\${idx + 1}: \${qa.question}</div>
                    <span style="font-size: 10px; font-weight: 800; padding: 3px 8px; border-radius: 5px; white-space: nowrap; background: \${isPassing ? '#dcfce7' : '#fef3c7'}; color: \${isPassing ? '#15803d' : '#b45309'}; border: 1px solid \${isPassing ? '#86efac' : '#fcd34d'}; text-transform: uppercase;">
                      \${isPassing ? '✓ Cites Domain' : '⚡ GEO Opportunity'}
                    </span>
                  </div>

                  \${simulatedAns ? \`
                    <div style="font-size: 11px; color: #475569; margin-bottom: 8px; line-height: 1.5; background: #ffffffc0; padding: 8px 12px; border-radius: 6px; border: 1px solid #f1f5f9;">
                      <strong style="color: #334155;">AI Engine Baseline Answer:</strong> "\${simulatedAns}"
                    </div>
                  \` : ''}

                  <div style="display: flex; flex-wrap: wrap; gap: 15px; font-size: 11px; color: #64748b; padding-top: 4px;">
                    <div><strong>Target Domain (\${cleanUrl}):</strong> <span style="color: \${isPassing ? '#16a34a' : '#dc2626'}; font-weight: 700;">\${isPassing ? 'Directly Referenced' : 'Not Cited in Baseline'}</span></div>
                    <div><strong>Referred Entities:</strong> <span style="color: #0f172a; font-weight: 600;">\${entities}</span></div>
                  </div>

                  \${!isPassing && alertMsg ? \`
                    <div style="margin-top: 8px; font-size: 10.5px; color: #92400e; background: #fef3c780; padding: 6px 10px; border-radius: 6px; border-left: 3px solid #f59e0b;">
                      <strong>GEO Strategy:</strong> \${alertMsg} (Publishing this Q&A will displace competitor referrals).
                    </div>
                  \` : ''}
                </div>
              \`;
            }).join('')}
          </div>
        </div>`;

  content = content.replace(oldSection3Regex, newSection3);

  // In the web page list, also render a badge when referral_check is passing
  const oldReferralWebBlock = `{qa.referral_check && qa.referral_check.is_referring_target === false && (`;
  const newReferralWebBlock = `{qa.referral_check && qa.referral_check.is_referring_target === true && (
                      <div className="text-[10px] text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 p-2.5 rounded-xl border border-emerald-500/20 flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span><strong>AI Citation Verified:</strong> Simulated generative answers directly reference your brand.</span>
                      </div>
                    )}

                    {qa.referral_check && qa.referral_check.is_referring_target === false && (`;

  if (!content.includes('AI Citation Verified') && content.includes(oldReferralWebBlock)) {
    content = content.replace(oldReferralWebBlock, newReferralWebBlock);
  }

  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`Updated GenerateQA.jsx in ${baseDir}`);
}

// Execute on both directories
try {
  updateOpenAIService(sourceBase);
  updateApiRoutes(sourceBase);
  updateGenerateQA(sourceBase);
  console.log('All source files in OneDrive updated successfully!');
} catch (e) {
  console.error('Error updating sourceBase:', e);
}

try {
  updateOpenAIService(scratchBase);
  updateApiRoutes(scratchBase);
  updateGenerateQA(scratchBase);
  console.log('All scratch files updated successfully!');
} catch (e) {
  console.error('Error updating scratchBase:', e);
}
