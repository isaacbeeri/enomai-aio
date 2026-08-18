import fs from 'fs';

const filePath = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/src/pages/Landing.jsx';
const content = fs.readFileSync(filePath, 'utf8');

const lines = content.split('\n');
lines.forEach((line, idx) => {
  if (line.includes('grid-cols') && !line.includes('md:grid-cols') && !line.includes('sm:grid-cols')) {
    console.log(`Grid without mobile layout: Line ${idx + 1}: ${line.trim()}`);
  }
});
