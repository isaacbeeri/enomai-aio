import fs from 'fs';
import path from 'path';

const baseDir = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/src';

function searchDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      searchDir(fullPath);
    } else if (file.endsWith('.jsx') || file.endsWith('.js')) {
      const content = fs.readFileSync(fullPath, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        if (line.includes('UnauthenticatedLayout') || line.includes('AuthenticatedLayout')) {
          console.log(`${fullPath}:${idx + 1}: ${line.trim()}`);
        }
      });
    }
  }
}

searchDir(baseDir);
