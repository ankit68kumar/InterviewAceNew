import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
dotenv.config();

async function test() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    console.error("No GEMINI_API_KEY env var");
    return;
  }

  try {
    console.log("Testing GoogleGenAI with enterprise: true...");
    const ai = new GoogleGenAI({
      apiKey: key,
      enterprise: true
    });
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: "Hello",
    });
    console.log("Success! Response:", response.text);
  } catch (err: any) {
    console.error("Error:", err.message);
  }
}

test();
