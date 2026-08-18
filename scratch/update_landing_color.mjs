import fs from 'fs';

const filePath = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/src/pages/Landing.jsx';
let content = fs.readFileSync(filePath, 'utf8');

const target = `'--brand-accent': getBrandColor(showcaseResult.website_url || showcaseUrl),`;
const replacement = `'--brand-accent': showcaseResult.primary_color || getBrandColor(showcaseResult.website_url || showcaseUrl),`;

if (content.includes(target)) {
  content = content.replace(target, replacement);
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('Successfully updated Landing.jsx with CRLF-safe search');
} else {
  console.error('Target style property line not found in Landing.jsx');
}
