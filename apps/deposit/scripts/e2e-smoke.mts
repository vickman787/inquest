import { createHash } from "node:crypto";

const BASE = process.argv[2] ?? "http://localhost:3000";
const HUNG = process.argv.includes("--hung");

function fail(message: string): never {
  console.error(`E2E FAIL: ${message}`);
  process.exit(1);
}

function exhibit(name: string, content: string, excerpt: string): { file: Blob; excerpt: string } {
  return {
    file: new Blob([content], { type: "text/plain" }),
    excerpt,
  };
}

async function main(): Promise<void> {
  console.log(`E2E smoke against ${BASE} (${HUNG ? "hung path" : "happy path"})`);

  const lease = exhibit(
    "lease.txt",
    "RESIDENTIAL LEASE - Unit 9. Clause 4: the landlord shall provide a working boiler, serviced, at handover.",
    "Lease clause 4 requires a serviced working boiler at handover",
  );
  const report = exhibit(
    "inspection.txt",
    "MOVE-IN INSPECTION - Unit 9, handover day. Boiler photographed running, service certificate in the meter cupboard, no defects recorded.",
    "Handover inspection: boiler running, service certificate present, no defects",
  );

  const form = new FormData();
  form.set("title", "Unit 9");
  form.set("claimantName", "V. Osei");
  form.set("claimantEmail", "osei@example.com");
  form.set("respondentName", "B. Krause");
  form.set("respondentEmail", "krause@example.com");
  form.set("promise", "A serviced, working boiler at handover");
  form.set("actual", "The boiler failed within a week and the full deposit was withheld");
  form.append("files", lease.file, "lease.txt");
  form.append("excerpts", lease.excerpt);
  form.append("files", report.file, "inspection.txt");
  form.append("excerpts", report.excerpt);

  const created = await fetch(`${BASE}/api/cases`, { method: "POST", body: form });
  if (created.status !== 201) fail(`case creation returned ${created.status}: ${await created.text()}`);
  const { id } = (await created.json()) as { id: string };
  console.log(`1. case created: ${id}`);

  const stream = await fetch(`${BASE}/api/cases/${id}/stream`);
  if (!stream.body) fail("stream body missing");

  const run = await fetch(`${BASE}/api/cases/${id}/run`, { method: "POST" });
  if (run.status !== 200) fail(`run start returned ${run.status}`);
  console.log("2. tribunal started");
  const reader = stream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const phases: string[] = [];
  const turnEvents: { role: string; citations: string[]; discarded: boolean }[] = [];
  let verdict: { outcome: string; majority: number; minority: number; status: string } | null = null;
  let done = false;
  const deadline = Date.now() + 12 * 60 * 1000;

  while (!done && Date.now() < deadline) {
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      const eventLine = frame.split("\n").find((l) => l.startsWith("event: "));
      const dataLine = frame.split("\n").find((l) => l.startsWith("data: "));
      if (!eventLine || !dataLine) continue;
      const type = eventLine.slice(7).trim();
      const data = JSON.parse(dataLine.slice(6)) as Record<string, unknown>;
      if (type === "phase") phases.push(String(data.phase));
      if (type === "turn") {
        turnEvents.push({
          role: String(data.role),
          citations: (data.citations as string[]) ?? [],
          discarded: Boolean(data.discarded),
        });
      }
      if (type === "verdict") {
        verdict = data as unknown as {
          outcome: string;
          majority: number;
          minority: number;
          status: string;
        };
      }
      if (type === "done") done = true;
    }
  }
  if (!done) fail("stream ended without a done event");

  const ranks: Record<string, number> = {
    opening: 0,
    evidence: 1,
    examination: 2,
    deliberation: 3,
    verdict: 4,
  };
  for (let i = 1; i < phases.length; i++) {
    const current = ranks[phases[i] ?? ""];
    const previous = ranks[phases[i - 1] ?? ""];
    if (current === undefined || previous === undefined) fail("unknown phase in stream");
    if (current < previous) {
      fail(`phase sequence decreased: ${phases.join(" -> ")}`);
    }
  }
  if (HUNG) {
    if (turnEvents.length !== 0) {
      fail(`hung path should commit no turns, got ${turnEvents.length}`);
    }
    if (phases.length !== 4) {
      fail(`hung path should emit 4 phases (no verdict phase), got ${phases.length}`);
    }
  } else {
    if (turnEvents.length < 8) fail(`only ${turnEvents.length} turns committed`);
    if (phases.length !== 5) fail(`happy path should emit 5 phases, got ${phases.length}`);
  }
  for (const t of turnEvents) {
    if (t.discarded) continue;
    if (t.role === "clerk") continue;
    if (t.citations.length === 0) fail(`uncited ${t.role} turn committed`);
  }
  console.log(`3. stream verified: ${phases.length} phases, ${turnEvents.length} turns, verdict ${verdict ? `${verdict.outcome} ${verdict.majority}-${verdict.minority} (${verdict.status})` : "none"}`);

  const detail = await fetch(`${BASE}/api/cases/${id}`);
  if (detail.status !== 200) fail(`case read returned ${detail.status}`);
  const record = (await detail.json()) as {
    case: { state: string };
    verdict: { status: string; outcome: string; majority: number; minority: number; findings: { text: string; citations: string[] }[]; dissent: { juror: number; text: string } | null; recordHash: string | null } | null;
  };
  const expectedState = HUNG ? "hung" : "provisional";
  if (record.case.state !== expectedState) fail(`case state is ${record.case.state}, expected ${expectedState}`);
  if (!record.verdict) fail("no verdict record");
  if (record.verdict && record.verdict.status !== (HUNG ? "hung" : "provisional")) {
    fail(`verdict status is ${record.verdict.status}`);
  }
  if (record.verdict && !HUNG) {
    if (record.verdict.findings.length === 0) fail("provisional verdict without findings");
    for (const finding of record.verdict.findings) {
      if (finding.citations.length === 0) fail("finding without citations");
    }
  }
  if (record.verdict && record.verdict.dissent && record.verdict.dissent.text.length === 0) {
    fail("empty dissent recorded");
  }
  console.log(`4. record verified: state ${record.case.state}, verdict ${record.verdict?.status}, findings ${record.verdict?.findings.length ?? 0}`);

  const sign = await fetch(`${BASE}/api/cases/${id}/sign`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "E2E Registrar" }),
  });
  if (HUNG) {
    if (sign.status !== 409) fail(`signing a hung case returned ${sign.status}, expected 409`);
    console.log("5. hung case refuses signature: 409 as designed");
  } else {
    if (sign.status !== 200) fail(`sign returned ${sign.status}: ${await sign.text()}`);
    const sealed = (await sign.json()) as { status: string; recordHash: string; signedBy: string };
    if (sealed.status !== "sealed" || !sealed.recordHash || sealed.signedBy !== "E2E Registrar") {
      fail(`sealed verdict incomplete: ${JSON.stringify(sealed).slice(0, 200)}`);
    }
    const resign = await fetch(`${BASE}/api/cases/${id}/sign`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "E2E Registrar" }),
    });
    if (resign.status !== 409) fail(`re-sign returned ${resign.status}, expected 409`);
    console.log(`5. sealed by ${sealed.signedBy}, hash ${sealed.recordHash.slice(0, 12)}..., re-sign 409`);
  }

  const exported = await fetch(`${BASE}/api/cases/${id}/export?format=md`);
  if (exported.status !== 200) fail(`export returned ${exported.status}`);
  const markdown = await exported.text();
  if (!markdown.includes("## Transcript")) fail("export missing transcript");
  if (!markdown.includes("## Evidence appendix")) fail("export missing evidence appendix");
  if (HUNG && !markdown.includes("Hung jury")) fail("export missing hung verdict section");
  if (!HUNG && !markdown.includes("Signed by: E2E Registrar")) fail("export missing signer");
  const sha = createHash("sha256").update("x").digest("hex").slice(0, 8);
  if (!markdown.match(/[0-9a-f]{64}/)) fail("export missing exhibit sha256");
  console.log(`6. export verified (${markdown.length} bytes, ${sha ? "sha256 present" : "sha missing"})`);

  console.log(`\nE2E PASS: ${id} completed the full stranger path (${HUNG ? "hung" : "sealed"}).`);
}

main().catch((error: unknown) => {
  fail(error instanceof Error ? error.message : String(error));
});
