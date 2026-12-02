import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function listSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listSourceFiles(full));
    } else if (entry.name.endsWith(".ts")) {
      out.push(full);
    }
  }
  return out;
}

const FORBIDDEN: RegExp[] = [
  /^react($|\/)/,
  /^next($|\/)/,
  /^@inquest\/ui$/,
  /^@inquest\/deposit$/,
  /^@inquest\/panel$/,
  /^drizzle-orm($|\/)/,
  /^pg$/,
  /^postgres($|\/)/,
];

describe("engine purity guard", () => {
  it("imports no framework, database driver, or application package", () => {
    const files = listSourceFiles(join(process.cwd(), "src"));
    expect(files.length).toBeGreaterThan(0);
    const violations: string[] = [];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      const specs = [
        ...source.matchAll(/from\s+["']([^"']+)["']/g),
        ...source.matchAll(/import\s+["']([^"']+)["']/g),
        ...source.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g),
      ];
      for (const [, specifier] of specs) {
        if (
          FORBIDDEN.some((pattern) => pattern.test(specifier ?? ""))
        ) {
          violations.push(`${file}: ${specifier}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
