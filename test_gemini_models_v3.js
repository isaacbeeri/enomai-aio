import { GoogleGenerativeAI } from '@google/generative-ai';

const apiKey = "AIzaSyD2LCRy7hQFNhWtxp4Htim9T1vwta5QyBQ";
const genAI = new GoogleGenerativeAI(apiKey);

const modelsToTest = [
  'gemini-3.1-pro-preview',
  'gemini-3.5-flash',
  'gemini-2.0-flash'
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
    } catch (err) {
      console.error(`-> FAILED for ${modelName}:`, err.message);
    }
  }
}

run();
