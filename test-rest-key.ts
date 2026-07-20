import dotenv from "dotenv";
dotenv.config();

async function test() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return;

  try {
    console.log("Testing raw REST API with ?key= query parameter...");
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: "Hello" }] }]
      })
    });

    const data = await response.json();
    console.log("Status:", response.status);
    console.log("Response:", JSON.stringify(data));
  } catch (err: any) {
    console.error("Error:", err.message);
  }
}

test();
