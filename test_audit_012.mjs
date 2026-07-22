import dotenv from 'dotenv';
import { scrapeWebsiteMeta } from './server/scraper.js';
import { runGeminiGeoAudit, runGeminiGoogleAudit } from './server/services/geminiService.js';

dotenv.config();

async function main() {
  const url = '012.net.il';
  console.log('Running test for:', url);
  try {
    const meta = await scrapeWebsiteMeta(url);
    console.log('Scrape Meta Result:', meta);
    
    console.log('Running Gemini GEO Audit...');
    const geo = await runGeminiGeoAudit(url, meta.company_name, meta.crawling_issues);
    console.log('Gemini GEO Audit Result:', geo);

    console.log('Running Gemini Google Audit...');
    const google = await runGeminiGoogleAudit(url, meta.company_name);
    console.log('Gemini Google Audit Result:', google);
    
    console.log('All audits completed successfully!');
  } catch (err) {
    console.error('CRITICAL AUDIT ERROR:', err);
  }
}

main();
