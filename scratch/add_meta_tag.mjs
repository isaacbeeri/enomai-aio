import fs from 'fs';

const filePath = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/index.html';
let html = fs.readFileSync(filePath, 'utf8');

const target = '<meta name="description" content="Enomai AIO helps you evaluate, fact-check, and optimize your brand\'s presence across Gemini, ChatGPT, Copilot, and Grok." />';
const replacement = target + '\n    <meta name="ahrefs-site-verification" content="bbb1bb1393e2e49de728c89a936eff2cdf2cd669d427cdd81b09c105733390a7">';

if (html.includes(target)) {
  html = html.replace(target, replacement);
  fs.writeFileSync(filePath, html, 'utf8');
  console.log('Successfully updated index.html');
} else {
  console.error('Target tag not found in index.html');
}
