import fs from 'fs';

const filePath = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/src/pages/Landing.jsx';
let content = fs.readFileSync(filePath, 'utf8');

// Replace grid polygon generator
const oldGrid = `                      {[2.5, 5, 7.5, 10].map((level) => {
                        const points = Array.from({ length: 5 }).map((_, idx) => {
                          const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                          const x = 112 + Math.cos(angle) * 80 * (level / 10);
                          const y = 112 + Math.sin(angle) * 80 * (level / 10);
                          return \`\${x},\${y}\`;
                        }).join(' ');`;

const newGrid = `                      {[2.5, 5, 7.5, 10].map((level) => {
                        const points = Array.from({ length: 5 }).map((_, idx) => {
                          const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                          const x = 112 + Math.cos(angle) * 64 * (level / 10);
                          const y = 112 + Math.sin(angle) * 64 * (level / 10);
                          return \`\${x},\${y}\`;
                        }).join(' ');`;

// Replace Axes lines
const oldAxes = `                      {Array.from({ length: 5 }).map((_, idx) => {
                        const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                        const x = 112 + Math.cos(angle) * 80;
                        const y = 112 + Math.sin(angle) * 80;`;

const newAxes = `                      {Array.from({ length: 5 }).map((_, idx) => {
                        const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                        const x = 112 + Math.cos(angle) * 64;
                        const y = 112 + Math.sin(angle) * 64;`;

// Replace Labels position
const oldLabels = `                      {(() => {
                        const labels = ['Technical', 'Snippability', 'Relevance', 'Authority', 'Mentions'];
                        return labels.map((label, idx) => {
                          const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                          const x = 112 + Math.cos(angle) * 98;
                          const y = 112 + Math.sin(angle) * 98;`;

const newLabels = `                      {(() => {
                        const labels = ['Technical', 'Snippability', 'Relevance', 'Authority', 'Mentions'];
                        return labels.map((label, idx) => {
                          const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                          const x = 112 + Math.cos(angle) * 81;
                          const y = 112 + Math.sin(angle) * 81;`;

// Replace Score Polygon points
const oldScore = `                        const points = traits.map((val, idx) => {
                          const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                          const x = 112 + Math.cos(angle) * 80 * (val / 10);
                          const y = 112 + Math.sin(angle) * 80 * (val / 10);
                          return \`\${x},\${y}\`;
                        }).join(' ');`;

const newScore = `                        const points = traits.map((val, idx) => {
                          const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                          const x = 112 + Math.cos(angle) * 64 * (val / 10);
                          const y = 112 + Math.sin(angle) * 64 * (val / 10);
                          return \`\${x},\${y}\`;
                        }).join(' ');`;

// Check and replace
let replaced = 0;
if (content.includes(oldGrid)) { content = content.replace(oldGrid, newGrid); replaced++; }
if (content.includes(oldAxes)) { content = content.replace(oldAxes, newAxes); replaced++; }
if (content.includes(oldLabels)) { content = content.replace(oldLabels, newLabels); replaced++; }
if (content.includes(oldScore)) { content = content.replace(oldScore, newScore); replaced++; }

if (replaced === 4) {
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('Successfully adjusted radar chart scale and label coordinates.');
} else {
  // Let's do a line-by-line replacement to handle potential carriage return variations
  console.log('Executing line-by-line fallback replacement...');
  const lines = content.split(/\r?\n/);
  
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes('* 80 * (level / 10)')) {
      lines[i] = lines[i].replace('* 80', '* 64');
    }
    if (lines[i].includes('* 80;') && (lines[i-1].includes('angle') || lines[i-2].includes('angle'))) {
      lines[i] = lines[i].replace('* 80', '* 64');
    }
    if (lines[i].includes('* 98;') && (lines[i-1].includes('angle') || lines[i-2].includes('angle'))) {
      lines[i] = lines[i].replace('* 98', '* 81');
    }
    if (lines[i].includes('* 80 * (val / 10)')) {
      lines[i] = lines[i].replace('* 80', '* 64');
    }
  }
  
  fs.writeFileSync(filePath, lines.join('\r\n'), 'utf8');
  console.log('Successfully updated App.jsx via line string replacements');
}
