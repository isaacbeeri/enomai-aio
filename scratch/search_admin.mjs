import fs from 'fs';

const filePath = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/src/pages/Admin.jsx';
const lines = fs.readFileSync(filePath, 'utf8').split('\n');

lines.forEach((line, idx) => {
  if (line.toLowerCase().includes('token') || line.toLowerCase().includes('credit') || line.toLowerCase().includes('updateuser') || line.toLowerCase().includes('save')) {
    console.log(`${idx + 1}: ${line.trim()}`);
  }
});
