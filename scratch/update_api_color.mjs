import fs from 'fs';

const filePath = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/server/routes/api.js';
let content = fs.readFileSync(filePath, 'utf8');

const target = `      geo_overall_score: overallScore,
      geo_traits: traits,
      meta: {`;

const replacement = `      geo_overall_score: overallScore,
      geo_traits: traits,
      primary_color: meta.primary_color || null,
      meta: {`;

if (content.includes(target)) {
  content = content.replace(target, replacement);
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('Successfully updated server/routes/api.js in OneDrive');
} else {
  console.error('Target JSON properties not found in api.js');
}
