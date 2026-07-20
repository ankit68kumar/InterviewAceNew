import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
dotenv.config();

async function test() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return;

  process.env.GOOGLE_GENAI_ACCESS_TOKEN = key;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GOOGLE_GENAI_API_KEY;

  const projectId = "535882466120";

  try {
    console.log(`Testing with project number: ${projectId} and us-central1...`);
    const ai = new GoogleGenAI({
      vertexai: true,
      project: projectId,
      location: "us-central1"
    });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: "Hello",
    });

    console.log("Success! Response:", response.text);
  } catch (err: any) {
    console.error("Error:", err.message);
  }
}

test();
