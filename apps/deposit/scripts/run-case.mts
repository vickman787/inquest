import { runTribunal } from "@inquest/engine";
import { randomUUID } from "node:crypto";
import type { Case, Exhibit, TribunalEvent, Verdict } from "@inquest/contracts";
import { depositConfig } from "../src/config/instantiation.ts";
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
  type: "deposit",
  title: "Room 4B",
  claimantName: "A. Okafor",
  claimantEmail: "okafor@example.com",
  respondentName: "M. Reyes",
  respondentEmail: "reyes@example.com",
  promise: "The unit was let with a working oven and no pre-existing damage.",
  actual:
    "The oven failed in week two and the deposit was withheld in full at handover.",
});
console.log(`case created: ${caseRecord.id}`);

const exhibitInputs: {
  label: string;
  filename: string;
  excerpt: string;
  content: string;
}[] = [
  {
    label: "Signed lease",
    filename: "lease.txt",
    excerpt:
      "Clause 4 (p. 4): the landlord shall provide a working oven, tested and functional, at handover.",
    content:
      "RESIDENTIAL LEASE — Room 4B\nClause 4: The landlord shall provide a working oven, tested and functional, at handover. Clause 9: The tenant shall return the unit in the condition received, fair wear excepted.",
  },
  {
    label: "Move-in inspection note",
    filename: "move-in.txt",
    excerpt:
      "Move-in inspection, 14 February: kitchen photographed, oven photographed working, no damage recorded.",
    content:
      "MOVE-IN INSPECTION NOTE — 14 February\nKitchen photographed. Oven photographed working at 12:40. No pre-existing damage recorded. Signed by both parties.",
  },
  {
    label: "Replacement invoice",
    filename: "invoice.txt",
    excerpt: "Oven replacement invoice dated 12 March. Cause of failure not stated.",
    content:
      "INVOICE — 12 March\nAppliance: oven replacement, Room 4B. Cause of failure: not stated. Amount: 240.",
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
    config: depositConfig,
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
