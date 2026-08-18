import fs from 'fs';
import path from 'path';

const baseDir = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/server';

function searchDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      searchDir(fullPath);
    } else if (file.endsWith('.js') || file.endsWith('.json')) {
      const content = fs.readFileSync(fullPath, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        if (line.includes('tokens_remaining') && (line.includes('5') || line.includes('update') || line.includes('set') || line.includes('='))) {
          console.log(`${fullPath}:${idx + 1}: ${line.trim()}`);
        }
      });
    }
  }
}

searchDir(baseDir);
