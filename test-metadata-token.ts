import dotenv from "dotenv";
dotenv.config();

async function test() {
  try {
    console.log("Fetching service account token from metadata server...");
    const metaRes = await fetch("http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token", {
      headers: { "Metadata-Flavor": "Google" }
    });
    const tokenData = await metaRes.json();
    const token = tokenData.access_token;
    console.log("Fetched token successfully. Length:", token.length);

    console.log("\n1. Testing generativelanguage.googleapis.com with service account Bearer token...");
    const genRes = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: "Hello! Tell me in 5 words if this works." }] }]
      })
    });
    console.log("Status:", genRes.status);
    console.log("Response:", await genRes.text());

    console.log("\n2. Testing us-central1-aiplatform.googleapis.com with service account Bearer token...");
    const vertexRes = await fetch("https://us-central1-aiplatform.googleapis.com/v1/projects/ais-asia-east1-f0fc6a7ac31b4db/locations/us-central1/publishers/google/models/gemini-2.5-flash:predict", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        instances: [{ content: "Hello! Tell me in 5 words if this works." }]
      })
    });
    console.log("Status:", vertexRes.status);
    console.log("Response:", await vertexRes.text());

  } catch (err: any) {
    console.error("Error:", err.message);
  }
}

test();
