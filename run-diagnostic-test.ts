import fs from "fs";
import { spawn } from "child_process";
import path from "path";

async function main() {
  console.log("=== STARTING DIAGNOSTIC DIAGNOSIS ===");

  // 1. Read /server.ts
  const serverContent = fs.readFileSync("./server.ts", "utf8");

  // 2. Modify port and bypass Vite dev server
  let modifiedContent = serverContent.replace("const port = 3000;", "const port = 3050;");
  
  // Replace the Vite middleware setup to avoid starting Vite in the standalone test server
  const viteRegex = /} else \{\s+const vite = await createViteServer\([\s\S]+?app\.use\(vite\.middlewares\);\s+\}/;
  modifiedContent = modifiedContent.replace(viteRegex, "} else { console.log('Bypassed Vite middleware for testing.'); }");

  // 3. Write server-test.ts
  fs.writeFileSync("./server-test.ts", modifiedContent, "utf8");
  console.log("Created server-test.ts with port 3050 and Vite bypassed.");

  // 4. Spawn server-test.ts
  const serverProc = spawn("npx", ["tsx", "server-test.ts"], {
    env: { ...process.env, NODE_ENV: "development" }
  });

  serverProc.stdout.on("data", (data) => {
    const lines = data.toString().split("\n");
    for (const line of lines) {
      if (line.trim()) {
        console.log(`[SERVER LOG] ${line}`);
      }
    }
  });

  serverProc.stderr.on("data", (data) => {
    const lines = data.toString().split("\n");
    for (const line of lines) {
      if (line.trim()) {
        console.error(`[SERVER ERR] ${line}`);
      }
    }
  });

  // Wait 3 seconds for server to start
  await new Promise((resolve) => setTimeout(resolve, 3000));

  const questions = [
    "What is Ansible",
    "Explain CI/CD",
    "Difference between Ansible and Terraform"
  ];

  for (const q of questions) {
    console.log(`\n========================================`);
    console.log(`TESTING PROMPT: "${q}"`);
    console.log(`========================================`);

    const payload = {
      model: "gemini-3.5-flash",
      systemInstruction: "You are a senior systems engineer. Give real-time verbal answers.",
      prompt: q,
      temperature: 0.4,
      answerLength: "concise"
    };

    try {
      const response = await fetch("http://localhost:3050/api/ai/generate-stream", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      console.log(`[CLIENT] Response Status: ${response.status}`);
      const body = response.body;
      if (!body) {
        console.log("[CLIENT] No body in response stream.");
        continue;
      }

      const reader = body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          console.log("[CLIENT] Stream fully consumed.");
          break;
        }
        const chunkStr = decoder.decode(value);
        console.log(`[CLIENT RECEIVE CHUNK] ${chunkStr.trim()}`);
      }
    } catch (err: any) {
      console.error(`[CLIENT ERR] Request failed: ${err.message}`);
    }
  }

  // 5. Cleanup
  console.log("\n=== DIAGNOSTIC END, CLEANING UP ===");
  serverProc.kill();
  try {
    fs.unlinkSync("./server-test.ts");
    console.log("Deleted server-test.ts temporary file.");
  } catch (e) {}
}

main().catch(err => {
  console.error("Diagnostic main loop failed:", err);
});
