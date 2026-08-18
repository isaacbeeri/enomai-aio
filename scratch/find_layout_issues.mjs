import fs from 'fs';

const filePath = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/src/pages/Landing.jsx';
const content = fs.readFileSync(filePath, 'utf8');

const lines = content.split('\n');
lines.forEach((line, idx) => {
  if (line.includes('w-[') && !line.includes('w-[300px]') && !line.includes('w-[224px]') && !line.includes('w-[')) {
    console.log(`Width override: Line ${idx + 1}: ${line.trim()}`);
  }
  if (line.includes('min-w-[') || line.includes('max-w-[')) {
    console.log(`Min/Max width: Line ${idx + 1}: ${line.trim()}`);
  }
});
