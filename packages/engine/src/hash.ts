import { createHash } from "node:crypto";
import type { Case, Exhibit, Turn, Verdict, Vote } from "@inquest/contracts";
import { mutationActive } from "./mutations.ts";

export function canonicalJson(value: unknown): string {
  return serialize(value);
}

function serialize(value: unknown): string {
  if (typeof value === "undefined") return "null";
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => serialize(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = mutationActive("hash-no-sort")
    ? Object.keys(record)
    : Object.keys(record).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${serialize(record[key])}`)
    .join(",")}}`;
}

export interface RecordHashInput {
  case: Case;
  exhibits: Exhibit[];
  turns: Turn[];
  votes: Vote[];
  verdict: Verdict;
}

export function computeRecordHash(input: RecordHashInput): string {
  const canonical = canonicalJson({
    case: { ...input.case, state: "sealed" },
    exhibits: input.exhibits,
    turns: input.turns,
    votes: input.votes,
    verdict: {
      ...input.verdict,
      status: "sealed",
      recordHash: null,
      signedBy: null,
      signedAt: null,
    },
  });
  return createHash("sha256").update(canonical).digest("hex");
}
