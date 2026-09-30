import { scrapeWebsiteMeta } from '../server/scraper.js';
import { generateActionSolution } from '../server/services/geminiService.js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../server/.env') });

const TEST_SITES = [
  { url: 'https://wolfsonfriends.com', type: 'NGO / Hospital Foundation' },
  { url: 'https://enomai.com', type: 'AI Tech Platform' },
  { url: 'https://detectandtrack.com', type: 'Asset Tracking / SaaS' },
  { url: 'https://traceroot.ai', type: 'DevTools / AI Observability' },
  { url: 'https://teddybear.today', type: 'Creative Agency / Studio' },
  { url: 'https://kacpa.co.il', type: 'CPA / Accounting Firm' },
  { url: 'https://www.yotpo.com', type: 'E-commerce Marketing SaaS' },
  { url: 'https://www.goldfarb.com', type: 'Law Firm / Legal Enterprise' },
  { url: 'https://www.flightradar24.com', type: 'Flight Tracking Portal' },
  { url: 'https://stripe.com', type: 'Global FinTech' }
];

async function runBatchTests() {
  console.log('================================================================');
  console.log('🚀 STARTING COMPREHENSIVE GEO JOURNEY BATCH TEST (10 SITES)');
  console.log('================================================================\n');

  const results = [];

  for (let i = 0; i < TEST_SITES.length; i++) {
    const { url, type } = TEST_SITES[i];
    console.log(`\n[${i + 1}/${TEST_SITES.length}] Testing: ${url} (${type})`);
    console.log('----------------------------------------------------------------');

    const testSummary = {
      url,
      type,
      scrape_success: false,
      company_name: null,
      canonical_url: null,
      detected_schemas: [],
      subclass_detected: false,
      organization_type: null,
      entity_grounding_score: 0,
      tax_id: null,
      wikidata_url: null,
      same_as_count: 0,
      solution_test: {
        success: false,
        zero_placeholders: false,
        placeholder_violations: [],
        canonical_domain_match: false,
        solution_title: null,
        solution_type: null
      }
    };

    try {
      // 1. Scrape & Crawl Site
      const meta = await scrapeWebsiteMeta(url);

      if (meta.is_unreachable) {
        console.warn(`  ⚠️ Site reported unreachable: ${meta.unreachable_message || meta.unreachable_reason}`);
        testSummary.error = meta.unreachable_message;
        results.push(testSummary);
        continue;
      }

      testSummary.scrape_success = true;
      testSummary.company_name = meta.company_name;
      testSummary.canonical_url = meta.canonical_url;
      testSummary.detected_schemas = meta.live_signals?.schemas || [];

      const eg = meta.live_signals?.entity_grounding || {};
      testSummary.organization_type = eg.organization_type;
      testSummary.subclass_detected = eg.is_subclass;
      testSummary.entity_grounding_score = eg.entity_grounding_score || 0;
      testSummary.tax_id = eg.tax_id;
      testSummary.wikidata_url = eg.wikidata_url;
      testSummary.same_as_count = eg.same_as_links?.length || 0;

      console.log(`  ✓ Brand Name: ${testSummary.company_name}`);
      console.log(`  ✓ Canonical URL: ${testSummary.canonical_url}`);
      console.log(`  ✓ Detected Schemas (${testSummary.detected_schemas.length}):`, testSummary.detected_schemas);
      console.log(`  ✓ Entity Grounding Score: ${testSummary.entity_grounding_score}/100`);
      console.log(`  ✓ Org Type: ${testSummary.organization_type || 'None'} (Subclass: ${testSummary.subclass_detected})`);
      if (testSummary.tax_id) console.log(`  ✓ Official Tax/Reg ID: ${testSummary.tax_id}`);
      if (testSummary.wikidata_url) console.log(`  ✓ Wikidata Grounding: ${testSummary.wikidata_url}`);

      // 2. Test Solution Generator with Action Item
      console.log('  ⚙️ Testing Solution Generation for Action Item: "Enrich Organization Schema with Entity Knowledge Graph & Grounding"...');
      
      const context = {
        canonicalUrl: meta.canonical_url,
        logoUrl: meta.logo_url,
        entityGrounding: eg,
        detectedEntities: meta.live_signals?.detected_entities || []
      };

      const solution = await generateActionSolution(
        'Enrich Organization Schema with Entity Knowledge Graph and Wikidata Grounding',
        meta.canonical_url || url,
        meta.company_name || 'Brand',
        context
      );

      if (solution && solution.code_content) {
        testSummary.solution_test.success = true;
        testSummary.solution_test.solution_title = solution.title;
        testSummary.solution_test.solution_type = solution.solution_type;

        // Check for placeholder violations
        const code = solution.code_content;
        const violations = [];
        const forbiddenPatterns = [
          /YOUR_LOGO/i,
          /YOUR_IMAGE/i,
          /YOUR_HERO/i,
          /YOUR_PHONE/i,
          /YOUR_NAME/i,
          /YOUR_CITY/i,
          /YOUR_STREET/i,
          /example\.com/i,
          /placeholder/i
        ];

        for (const pattern of forbiddenPatterns) {
          if (pattern.test(code)) {
            violations.push(pattern.toString());
          }
        }

        testSummary.solution_test.zero_placeholders = violations.length === 0;
        testSummary.solution_test.placeholder_violations = violations;

        // Check canonical domain match
        const canonicalHost = new URL(testSummary.canonical_url).hostname.replace(/^www\./, '');
        testSummary.solution_test.canonical_domain_match = code.includes(canonicalHost);

        console.log(`  ✓ Generated Solution Title: "${solution.title}"`);
        console.log(`  ✓ Zero Placeholders Verified: ${testSummary.solution_test.zero_placeholders ? 'YES (100% Clean)' : 'FAIL (' + violations.join(', ') + ')'}`);
        console.log(`  ✓ Canonical Domain Matched: ${testSummary.solution_test.canonical_domain_match ? 'YES' : 'NO'}`);
      } else {
        console.warn('  ⚠️ Failed to generate code content for solution.');
      }

    } catch (err) {
      console.error(`  ❌ Error during test for ${url}:`, err.message);
      testSummary.error = err.message;
    }

    results.push(testSummary);
  }

  console.log('\n================================================================');
  console.log('📊 COMPREHENSIVE BATCH AUDIT RESULTS SUMMARY');
  console.log('================================================================\n');

  console.table(results.map(r => ({
    Domain: r.url.replace('https://', '').replace('http://', ''),
    Brand: r.company_name ? r.company_name.substring(0, 20) : 'N/A',
    Schemas: r.detected_schemas.length,
    OrgType: r.organization_type ? r.organization_type.substring(0, 18) : 'None',
    Subclass: r.subclass_detected ? 'Yes' : 'No',
    GroundingScore: `${r.entity_grounding_score}%`,
    TaxID: r.tax_id ? 'Yes' : 'No',
    ZeroPlaceholders: r.solution_test.zero_placeholders ? 'PASS' : 'FAIL',
    CanonicalMatch: r.solution_test.canonical_domain_match ? 'PASS' : 'FAIL'
  })));

  return results;
}

runBatchTests().catch(console.error);
