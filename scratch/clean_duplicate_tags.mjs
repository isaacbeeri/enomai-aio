import fs from 'fs';

const paths = [
  'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/src/pages/GenerateQA.jsx',
  'C:/Users/isaac/.gemini/antigravity/scratch/geo-optiqa/src/pages/GenerateQA.jsx'
];

paths.forEach(p => {
  let lines = fs.readFileSync(p, 'utf8').split(/\r?\n/);
  
  // Find where the duplicate occurred around Section 3
  const sec3Idx = lines.findIndex(l => l.includes('3. AI Engine Referral & Citation Verifications'));
  if (sec3Idx !== -1) {
    // Search forward for the first `.join('')}` and the second `.join('')}`
    const firstJoin = lines.findIndex((l, idx) => idx > sec3Idx && l.includes("}).join('')}"));
    if (firstJoin !== -1) {
      const secondJoin = lines.findIndex((l, idx) => idx > firstJoin && l.includes("}).join('')}"));
      if (secondJoin !== -1 && secondJoin - firstJoin < 10) {
        // Remove lines from firstJoin + 3 to secondJoin + 2
        console.log(`Found duplicate join in ${p} at lines ${firstJoin + 1} and ${secondJoin + 1}`);
        lines.splice(firstJoin + 3, secondJoin - firstJoin + 2);
        fs.writeFileSync(p, lines.join('\n'), 'utf8');
        console.log(`Cleaned duplicate join in ${p}`);
      }
    }
  }
});
