import dotenv from "dotenv";
dotenv.config();

async function testModel(modelName: string) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return;

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${key}`
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: "Hello" }] }]
      })
    });

    const data = await response.json();
    console.log(`Model ${modelName} - Status: ${response.status}`);
    if (response.status !== 200) {
      console.log(`Reason: ${data.error?.details?.[0]?.reason || data.error?.message}`);
    } else {
      console.log(`Success!`);
    }
  } catch (err: any) {
    console.error(`Model ${modelName} - Error:`, err.message);
  }
}

async function main() {
  const models = [
    "gemini-2.5-flash",
    "gemini-2.5-pro",
    "gemini-1.5-flash",
    "gemini-1.5-pro",
    "gemini-3.5-flash",
  ];
  for (const m of models) {
    await testModel(m);
  }
}

main();
