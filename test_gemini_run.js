import { GoogleGenerativeAI } from '@google/generative-ai';

const apiKey = "AIzaSyD2LCRy7hQFNhWtxp4Htim9T1vwta5QyBQ";
const genAI = new GoogleGenerativeAI(apiKey);

const modelsToTest = [
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest'
];

async function run() {
  for (const modelName of modelsToTest) {
    try {
      console.log(`Testing model: ${modelName}...`);
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: "object",
            properties: {
              success: { type: "boolean" }
            },
            required: ["success"]
          }
        }
      });

      const result = await model.generateContent("Return JSON success true");
      console.log(`-> SUCCESS for ${modelName}:`, result.response.text());
      return; // Stop on first success
    } catch (err) {
      console.error(`-> FAILED for ${modelName}:`, err.message);
    }
  }
}

run();
