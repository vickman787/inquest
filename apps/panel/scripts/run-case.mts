import { runTribunal } from "@inquest/engine";
import { randomUUID } from "node:crypto";
import type { Case, Exhibit, TribunalEvent, Verdict } from "@inquest/contracts";
import { panelConfig } from "../src/config/instantiation.ts";
import { createModelClient } from "../src/lib/model.ts";
import { DrizzleCaseRepository } from "../src/db/repository.ts";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

function printEvent(event: TribunalEvent): void {
  switch (event.type) {
    case "phase":
      console.log(`--- phase: ${event.phase.toUpperCase()}`);
      break;
    case "turn":
      console.log(
        `[${event.role}]${event.discarded ? " (uncited)" : ""} ${event.text}${event.citations.length > 0 ? ` [${event.citations.join(", ")}]` : ""}`,
      );
      break;
    case "error":
      console.log(`!! error (${event.scope}): ${event.message}`);
      break;
    case "verdict":
      console.log(
        `### verdict: ${event.outcome} ${event.majority}-${event.minority} (${event.status})`,
      );
      break;
    case "done":
      console.log("--- done");
      break;
  }
}

const repo = new DrizzleCaseRepository();

const caseRecord: Case = await repo.createCase({
  type: "panel",
  title: "Senior Backend Engineer",
  claimantName: "R. Adeyemi",
  claimantEmail: "adeyemi@example.com",
  respondentName: "T. Larsen",
  respondentEmail: "larsen@example.com",
  promise:
    "The role requires five years of distributed-systems experience, production Go ownership, and strong system design.",
  actual:
    "The candidate shows strong system design and shipped Go services, but under three years of distributed-systems experience and one gap in production ownership.",
});
console.log(`case created: ${caseRecord.id}`);

const exhibitInputs: {
  label: string;
  filename: string;
  excerpt: string;
  content: string;
}[] = [
  {
    label: "Candidate CV",
    filename: "cv.txt",
    excerpt:
      "CV: four years backend engineering, two years Go in production; systems-design course completed; no distributed-systems tenure listed.",
    content:
      "CANDIDATE CV — R. Adeyemi\nExperience: Backend Engineer, 2022-2026 (4 years). Languages: Go (2 years, production), Rust (familiar). Education: BSc Computer Science. Notes: shipped payment-processing service in Go; no listed distributed-systems experience.",
  },
  {
    label: "Work sample",
    filename: "work-sample.txt",
    excerpt:
      "Work sample: a Go rate-limiter with tests and a design doc; reviewer notes call the design 'clean, production-shaped.'",
    content:
      "WORK SAMPLE — Rate-limiter in Go\nRepository contains a token-bucket rate limiter with unit tests and a short design document. Internal reviewer note: 'clean, production-shaped design; handles hot-reload correctly.'",
  },
  {
    label: "Interview notes",
    filename: "interview-notes.txt",
    excerpt:
      "Interview notes: strong on system design; hesitated on operational ownership questions (on-call, incident command).",
    content:
      "INTERVIEW NOTES — Panel round\nCandidate presented a solid caching design and reasoned about failure modes well. Hesitated on operational ownership: could not describe an incident they commanded end-to-end. Committee flagged on-call readiness as a gap.",
  },
];

const savedExhibits: Exhibit[] = [];
for (const input of exhibitInputs) {
  const exhibit = await repo.addExhibit({
    caseId: caseRecord.id,
    label: input.label,
    filename: input.filename,
    mimeType: "text/plain",
    excerpt: input.excerpt,
    content: Buffer.from(input.content, "utf8"),
  });
  savedExhibits.push(exhibit);
  console.log(
    `exhibit attached: ${exhibit.id} (${exhibit.filename}, sha ${exhibit.sha256.slice(0, 4)}…)`,
  );
}

const model = createModelClient({
  baseUrl: requireEnv("LLM_BASE_URL"),
  apiKey: requireEnv("LLM_API_KEY"),
  model: requireEnv("LLM_MODEL"),
});

let counter = 0;
await runTribunal(
  {
    repo,
    model,
    config: panelConfig,
    newId: () => randomUUID(),
    now: () => new Date().toISOString(),
    emit: printEvent,
  },
  caseRecord.id,
);

const finalCase = await repo.getCase(caseRecord.id);
const verdict: Verdict | null = await repo.getVerdict(caseRecord.id);
console.log(`\ncase ${caseRecord.id} final state: ${finalCase.state}`);
if (verdict) {
  console.log(
    `verdict: ${verdict.status} ${verdict.outcome} ${verdict.majority}-${verdict.minority}, findings: ${verdict.findings.length}`,
  );
  for (const finding of verdict.findings) {
    console.log(`  - ${finding.text} [${finding.citations.join(", ")}]`);
  }
  if (verdict.dissent) {
    console.log(
      `  dissent (juror ${verdict.dissent.juror}): ${verdict.dissent.text}`,
    );
  }
}
