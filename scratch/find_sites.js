import fs from 'fs';
import path from 'path';

const brainDir = 'C:/Users/isaac/.gemini/antigravity/brain';
const dirs = fs.readdirSync(brainDir).filter(d => {
  try {
    return fs.statSync(path.join(brainDir, d)).isDirectory();
  } catch {
    return false;
  }
});

const foundUrls = new Set();
const ignoreDomains = [
  'google.com', 'googleapis.com', 'gstatic.com', 'github.com', 
  'schema.org', 'mozilla.org', 'localhost', 'cloudflare.com',
  'w3.org', 'microsoft.com', 'npm', 'yarn', 'vitejs.dev'
];

for (const d of dirs) {
  const logPath = path.join(brainDir, d, '.system_generated', 'logs', 'transcript.jsonl');
  if (fs.existsSync(logPath)) {
    try {
      const content = fs.readFileSync(logPath, 'utf8');
      const matches = content.match(/https?:\/\/[a-zA-Z0-9.-]+(?:\.[a-zA-Z]{2,})[^\s"'<>\\}]*/g) || [];
      for (const m of matches) {
        try {
          const u = new URL(m);
          const host = u.hostname.toLowerCase();
          if (!ignoreDomains.some(ig => host.includes(ig)) && host.includes('.')) {
            foundUrls.add(u.origin);
          }
        } catch { /* ignore probe error */ }
      }
    } catch { /* ignore probe error */ }
  }
}

console.log('--- FOUND ANALYZED WEBSITES ACROSS LOGS ---');
const sorted = [...foundUrls].sort();
console.log(JSON.stringify(sorted, null, 2));
