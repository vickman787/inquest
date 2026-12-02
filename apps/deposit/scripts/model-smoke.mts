import { createModelClient } from "../src/lib/model.ts";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const client = createModelClient({
  baseUrl: requireEnv("LLM_BASE_URL"),
  apiKey: requireEnv("LLM_API_KEY"),
  model: requireEnv("LLM_MODEL"),
});

const reply = await client.complete({
  system: "You are a connectivity smoke test for the Inquest tribunal.",
  messages: [
    { role: "user", content: "Reply with exactly these four words: INQUEST MODEL LINK OK" },
  ],
});

console.log(`model: ${process.env.LLM_MODEL}`);
console.log(`reply: ${reply}`);
