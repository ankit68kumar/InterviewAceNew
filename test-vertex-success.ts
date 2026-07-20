import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
dotenv.config();

async function test() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    console.log("No GEMINI_API_KEY env variable found.");
    return;
  }

  // Configure the SDK for Vertex AI with access token
  process.env.GOOGLE_GENAI_ACCESS_TOKEN = key;
  const projectId = "ais-asia-east1-f0fc6a7ac31b4db";

  try {
    console.log(`Testing Vertex AI with project ID: ${projectId}...`);
    const ai = new GoogleGenAI({
      vertexai: true,
      project: projectId,
      location: "asia-east1"
    });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: "Hello! Tell me in 5 words if this works.",
    });

    console.log("SUCCESS! Response:", response.text);
  } catch (err: any) {
    console.error("Vertex AI Error:", err.message);
  }
}

test();
