import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
dotenv.config();

async function test() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return;

  // Temporarily delete env var and set apiKey empty
  delete process.env.GEMINI_API_KEY;

  try {
    console.log("Testing GoogleGenAI with cleared GEMINI_API_KEY env, vertexai: true, and Bearer...");
    const ai = new GoogleGenAI({
      vertexai: true,
      apiKey: "",
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
          'Authorization': `Bearer ${key}`
        }
      }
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
