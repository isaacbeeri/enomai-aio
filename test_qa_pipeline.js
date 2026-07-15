import dotenv from 'dotenv';
dotenv.config({ path: 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/.env' });

import { generateGeminiQA, validateGeminiQAPair, checkEngineReferral } from './server/services/geminiService.js';

async function test() {
  const url = "https://teddybear.today";
  const companyName = "Teddy Bear Today";
  
  try {
    console.log("1. Generating Q&As...");
    const pairs = await generateGeminiQA(url, companyName, 2, ["Product Features"], ["english"]);
    console.log("Generated pairs:", JSON.stringify(pairs, null, 2));

    if (pairs.length > 0) {
      console.log("2. Validating Q&A pair...");
      const validation = await validateGeminiQAPair(url, companyName, pairs[0].question, pairs[0].answer);
      console.log("Validation result:", JSON.stringify(validation, null, 2));

      console.log("3. Checking engine referral...");
      const referral = await checkEngineReferral(url, companyName, pairs[0].question);
      console.log("Referral result:", JSON.stringify(referral, null, 2));
    }
  } catch (err) {
    console.error("Test failed with full error details:");
    console.error(err);
  }
}

test();
