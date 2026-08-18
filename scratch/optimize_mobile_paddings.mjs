import fs from 'fs';

// 1. Update src/pages/Landing.jsx
const landingPath = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/src/pages/Landing.jsx';
if (fs.existsSync(landingPath)) {
  let content = fs.readFileSync(landingPath, 'utf8');
  
  // Make outer page wrapper padding responsive (p-4 sm:p-6 instead of p-6)
  content = content.replace(
    `className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col items-center justify-start p-6 relative overflow-y-auto font-sans transition-colors duration-300"`,
    `className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col items-center justify-start p-3 sm:p-6 relative overflow-y-auto font-sans transition-colors duration-300"`
  );

  // Make showcase card padding responsive (p-4 sm:p-6 md:p-8 instead of p-6 md:p-8)
  content = content.replace(
    `className="bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-white/5 rounded-3xl p-6 md:p-8 shadow-2xl space-y-6"`,
    `className="bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-white/5 rounded-3xl p-4 sm:p-6 md:p-8 shadow-2xl space-y-6"`
  );

  // Make showcase outcomes card padding responsive
  content = content.replace(
    `className="p-6 rounded-2xl bg-slate-100/50 dark:bg-slate-950/45 border border-slate-200/55 dark:border-white/5 space-y-6 animate-scale-up text-left"`,
    `className="p-4 sm:p-6 rounded-2xl bg-slate-100/50 dark:bg-slate-950/45 border border-slate-200/55 dark:border-white/5 space-y-6 animate-scale-up text-left"`
  );

  fs.writeFileSync(landingPath, content, 'utf8');
  console.log('Successfully updated Landing.jsx responsive paddings.');
}

// 2. Update src/App.jsx
const appPath = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/src/App.jsx';
if (fs.existsSync(appPath)) {
  let content = fs.readFileSync(appPath, 'utf8');
  
  // Make main children container padding responsive (p-3 sm:p-6 md:p-8 instead of p-4 md:p-8)
  content = content.replace(
    `className="p-4 md:p-8 relative z-10 flex-1 flex flex-col min-w-0"`,
    `className="p-3 sm:p-6 md:p-8 relative z-10 flex-1 flex flex-col min-w-0"`
  );

  fs.writeFileSync(appPath, content, 'utf8');
  console.log('Successfully updated App.jsx responsive layout paddings.');
}
