import dotenv from "dotenv";
dotenv.config();

async function test() {
  const payload = {
    model: "gemini-3.5-flash",
    systemInstruction: "You are a helpful assistant.",
    prompt: "What is Ansible",
    temperature: 0.4,
    answerLength: "concise"
  };

  try {
    console.log("Sending POST request to http://localhost:3000/api/ai/generate-stream...");
    const response = await fetch("http://localhost:3000/api/ai/generate-stream", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    console.log("Status:", response.status);
    const body = response.body;
    if (!body) {
      console.error("No body in response");
      return;
    }

    const reader = body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunkStr = decoder.decode(value);
      console.log("CHUNK:", chunkStr);
    }
  } catch (err: any) {
    console.error("Error:", err.message);
  }
}

test();
