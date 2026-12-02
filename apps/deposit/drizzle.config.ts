import { readFileSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

function loadEnv(path: string): void {
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    return;
  }
  for (const line of raw.split(/\r?\n/)) {
    const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line.trim());
    const name = match?.[1];
    if (name && process.env[name] === undefined) {
      process.env[name] = match?.[2] ?? "";
    }
  }
}

loadEnv(".env");

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
