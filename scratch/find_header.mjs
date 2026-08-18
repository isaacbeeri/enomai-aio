import fs from 'fs';

const filePath = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/src/pages/Landing.jsx';
const content = fs.readFileSync(filePath, 'utf8');

const lines = content.split('\n');
let headerStart = -1;
lines.forEach((line, idx) => {
  if (line.includes('<header') || line.includes('<nav')) {
    headerStart = idx;
  }
});

if (headerStart !== -1) {
  for (let i = headerStart; i < headerStart + 60 && i < lines.length; i++) {
    console.log(`${i+1}: ${lines[i].trim()}`);
  }
} else {
  console.log('No header or nav tags found.');
}
