import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Exhibit, TribunalEvent, Turn, Verdict, Vote } from "@inquest/contracts";
import { filterCitations } from "../src/citations.ts";
import { canonicalJson, computeRecordHash } from "../src/hash.ts";
import { InMemoryCaseRepository } from "../src/inmemory.ts";
import { PHASE_ORDER } from "../src/phases.ts";
import { runTribunal } from "../src/run.ts";
import { SealedCaseError } from "../src/types.ts";
import { tally } from "../src/tally.ts";
import { CASE_ID, makeCase, makeExhibits, testConfig } from "./fixtures.ts";

const ORDER: readonly ("refund" | "partial" | "forfeit")[] = [
  "refund",
  "partial",
  "forfeit",
];

const validCitationArb = fc.constantFrom("E1", "E3", "E7");
const emailArb = fc
  .string({ minLength: 1, maxLength: 8 })
  .map((value) => `${value.replace(/[^a-zA-Z0-9]/g, "x")}@example.com`);

const voteArb = fc.record({
  id: fc.string({ minLength: 1 }),
  caseId: fc.constant(CASE_ID),
  juror: fc.integer({ min: 1, max: 12 }),
  outcome: fc.constantFrom(...ORDER),
  confidence: fc.float({ min: 0, max: 1, noNaN: true }),
  rationale: fc.string({ minLength: 1, maxLength: 60 }),
  citations: fc.array(validCitationArb),
});

function reverseKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).reverse();
    const out: Record<string, unknown> = {};
    for (const [key, item] of entries) out[key] = reverseKeys(item);
    return out;
  }
  return value;
}

describe("PBT 1 — citation integrity over full runs", () => {
  const exhibits = makeExhibits();
  const exhibitIds = new Set(exhibits.map((e) => e.id));

  const turnReplyArb = fc.record({
    text: fc.string({ minLength: 1, maxLength: 80 }),
    citations: fc.array(validCitationArb, { minLength: 1, maxLength: 3 }),
  });
  const voteReplyArb = fc.record({
    outcome: fc.constantFrom(...ORDER),
    confidence: fc.float({ min: 0, max: 1, noNaN: true }),
    rationale: fc.string({ minLength: 1, maxLength: 60 }),
    citations: fc.array(validCitationArb),
  });
  const findingsReplyArb = fc.record({
    findings: fc.array(
      fc.record({
        text: fc.string({ minLength: 1, maxLength: 60 }),
        citations: fc.array(validCitationArb, { minLength: 1, maxLength: 2 }),
      }),
      { maxLength: 4 },
    ),
  });

  const scriptArb = fc.record({
    argumentReplies: fc.array(turnReplyArb, { minLength: 8, maxLength: 8 }),
    voteReplies: fc.array(voteReplyArb, { minLength: 2, maxLength: 2 }),
    clerkReply: findingsReplyArb,
  });

  it("no committed turn or finding cites an exhibit outside the case", async () => {
    await fc.assert(
      fc.asyncProperty(scriptArb, async (script) => {
        const repo = new InMemoryCaseRepository();
        repo.cases.set(CASE_ID, { ...makeCase(), state: "draft" });
        repo.exhibitsByCase.set(CASE_ID, exhibits);

        const replies = [
          ...script.argumentReplies.map((r) => JSON.stringify(r)),
          ...script.voteReplies.map((r) => JSON.stringify(r)),
          JSON.stringify(script.clerkReply),
        ];
        const model = {
          calls: 0,
          async complete() {
            const reply = replies[this.calls];
            this.calls += 1;
            if (reply === undefined) throw new Error("scripted exhausted");
            return reply;
          },
        };

        await runTribunal(
          {
            repo,
            model,
            config: { ...testConfig, jurorCount: 2 },
            newId: () => `PB-${Math.random().toString(36).slice(2, 10)}`,
            now: () => "2026-12-01T12:00:00.000Z",
            emit: () => {},
          },
          CASE_ID,
        );

        for (const turn of repo.turnsByCase.get(CASE_ID) ?? []) {
          for (const citation of turn.citations) {
            if (!exhibitIds.has(citation)) {
              throw new Error(`turn cites foreign exhibit: ${citation}`);
            }
          }
        }
        const verdict = repo.verdictsByCase.get(CASE_ID);
        if (verdict && verdict.status === "provisional") {
          if (verdict.findings.length === 0) {
            throw new Error("provisional verdict without findings");
          }
          for (const finding of verdict.findings) {
            if (finding.citations.length === 0) {
              throw new Error("finding without a citation");
            }
            for (const citation of finding.citations) {
              if (!exhibitIds.has(citation)) {
                throw new Error(`finding cites foreign exhibit: ${citation}`);
              }
            }
          }
        }
        if (verdict) {
          if (verdict.majority + verdict.minority !== 2) {
            throw new Error("majority + minority !== jurorCount");
          }
        }
      }),
      { numRuns: 30 },
    );
  });
});

describe("PBT 2 — tally correctness", () => {
  it("returns the strictly-most-frequent outcome or hangs on a tie", async () => {
    await fc.assert(
      fc.property(
        fc.array(voteArb),
        fc.integer({ min: 1, max: 12 }),
        (votes, jurorCount) => {
          const result = tally(votes, jurorCount, ORDER);
          if (result.majority + result.minority !== jurorCount) {
            throw new Error("majority + minority !== jurorCount");
          }
          const counts = new Map<string, number>();
          for (const vote of votes) {
            counts.set(vote.outcome, (counts.get(vote.outcome) ?? 0) + 1);
          }
          if (votes.length === 0) {
            if (result.kind !== "hung") {
              throw new Error("zero votes must hang");
            }
            return;
          }
          const max = Math.max(...counts.values());
          const atMax = [...counts.keys()].filter(
            (o) => (counts.get(o) ?? 0) === max,
          );
          if (atMax.length !== 1) {
            if (result.kind !== "hung") {
              throw new Error(`tie must hang: ${atMax.join(",")}`);
            }
            return;
          }
          const winnerVotes = votes.filter((v) => v.outcome === atMax[0]);
          const avg =
            winnerVotes.reduce((s, v) => s + v.confidence, 0) /
            winnerVotes.length;
          if (avg < 0.6) {
            if (result.kind !== "hung") {
              throw new Error("low-confidence winner must hang");
            }
            return;
          }
          if (result.kind !== "winner" || result.outcome !== atMax[0]) {
            throw new Error(`wrong winner: ${JSON.stringify(result)}`);
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe("PBT 3 — sealed records are immutable", () => {
  const sealedCaseArb = fc.record({
    id: fc.constant(CASE_ID),
    type: fc.constantFrom("deposit" as const, "panel" as const),
    title: fc.string({ minLength: 1, maxLength: 40 }),
    state: fc.constant("sealed" as const),
    claimantName: fc.string({ minLength: 1, maxLength: 40 }),
    claimantEmail: emailArb,
    respondentName: fc.string({ minLength: 1, maxLength: 40 }),
    respondentEmail: emailArb,
    promise: fc.string({ minLength: 1, maxLength: 80 }),
    actual: fc.string({ minLength: 1, maxLength: 80 }),
    createdAt: fc.constant("2026-12-01T12:00:00.000Z"),
    lockedAt: fc.constant("2026-12-01T13:00:00.000Z"),
  });
  const sealedVerdictArb = fc.record({
    id: fc.string({ minLength: 1 }),
    caseId: fc.constant(CASE_ID),
    outcome: fc.constantFrom(...ORDER),
    majority: fc.integer({ min: 0, max: 4 }),
    minority: fc.integer({ min: 0, max: 4 }),
    findings: fc.array(
      fc.record({
        text: fc.string({ minLength: 1, maxLength: 40 }),
        citations: fc.array(validCitationArb, { minLength: 1, maxLength: 2 }),
      }),
    ),
    dissent: fc.option(
      fc.record({
        juror: fc.integer({ min: 1, max: 4 }),
        text: fc.string({ minLength: 1, maxLength: 40 }),
      }),
      { nil: null },
    ),
    status: fc.constant("sealed" as const),
    recordHash: fc.constant("a".repeat(64)),
    signedBy: fc.string({ minLength: 1, maxLength: 40 }),
    signedAt: fc.constant("2026-12-01T13:00:00.000Z"),
  });
  const strayTurnArb = fc.record({
    id: fc.string({ minLength: 1 }),
    caseId: fc.constant(CASE_ID),
    index: fc.integer({ min: 0, max: 50 }),
    phase: fc.constantFrom(...PHASE_ORDER),
    role: fc.constantFrom("advocate", "challenger", "jury", "clerk" as const),
    agentName: fc.string({ minLength: 1, maxLength: 30 }),
    text: fc.string({ minLength: 1, maxLength: 60 }),
    citations: fc.array(validCitationArb),
    discarded: fc.boolean(),
    createdAt: fc.constant("2026-12-01T12:00:00.000Z"),
  });

  it("rejects every mutation and stays byte-identical", async () => {
    await fc.assert(
      fc.asyncProperty(
        sealedCaseArb,
        sealedVerdictArb,
        strayTurnArb,
        async (caseRecord, verdict, strayTurn) => {
          const repo = new InMemoryCaseRepository();
          repo.cases.set(CASE_ID, caseRecord);
          repo.verdictsByCase.set(CASE_ID, verdict);
          const before = canonicalJson({
            cases: repo.cases.get(CASE_ID),
            verdict: repo.verdictsByCase.get(CASE_ID),
            turns: repo.turnsByCase.get(CASE_ID) ?? [],
            votes: repo.votesByCase.get(CASE_ID) ?? [],
          });

          const attempts: (() => Promise<void>)[] = [
            () => repo.appendTurn(strayTurn as Turn),
            () =>
              repo.saveVotes([
                {
                  ...({} as Vote),
                  id: "V-X",
                  caseId: CASE_ID,
                  juror: 1,
                  outcome: "refund",
                  confidence: 0.9,
                  rationale: "x",
                  citations: ["E1"],
                },
              ]),
            () => repo.saveVerdict({ ...verdict, majority: 0 }),
            () => repo.updateCaseState(CASE_ID, "running"),
          ];
          for (const attempt of attempts) {
            let threw = false;
            try {
              await attempt();
            } catch (error) {
              threw = error instanceof SealedCaseError;
            }
            if (!threw) {
              throw new Error("a mutation of a sealed record was accepted");
            }
          }

          const after = canonicalJson({
            cases: repo.cases.get(CASE_ID),
            verdict: repo.verdictsByCase.get(CASE_ID),
            turns: repo.turnsByCase.get(CASE_ID) ?? [],
            votes: repo.votesByCase.get(CASE_ID) ?? [],
          });
          if (before !== after) {
            throw new Error("sealed record changed after mutation attempts");
          }
        },
      ),
      { numRuns: 150 },
    );
  });
});

describe("PBT 4 — hash stability under key shuffling", () => {
  const exhibitArb = fc.record({
    id: fc.constantFrom("E1", "E3", "E7"),
    caseId: fc.constant(CASE_ID),
    label: fc.string({ minLength: 1, maxLength: 20 }),
    filename: fc.string({ minLength: 1, maxLength: 20 }),
    mimeType: fc.string({ minLength: 1, maxLength: 20 }),
    bytes: fc.integer({ min: 0, max: 4096 }),
    sha256: fc.stringMatching(/^[0-9a-f]{64}$/),
    excerpt: fc.string({ minLength: 1, maxLength: 30 }),
    addedAt: fc.constant("2026-12-01T12:00:00.000Z"),
  });

  it("hashing a key-shuffled record yields the same digest", async () => {
    await fc.assert(
      fc.property(
        fc.record({ a: fc.string(), b: fc.integer(), c: fc.boolean() }),
        fc.array(exhibitArb, { maxLength: 3 }),
        (nested, exhibits) => {
          const record = { case: nested, exhibits };
          const direct = computeRecordHash({
            case: { ...makeCase(), promise: nested.a.toString() },
            exhibits: exhibits as Exhibit[],
            turns: [],
            votes: [],
            verdict: {
              id: "VD",
              caseId: CASE_ID,
              outcome: "refund",
              majority: 1,
              minority: 0,
              findings: [],
              dissent: null,
              status: "provisional",
              recordHash: null,
              signedBy: null,
              signedAt: null,
            },
          });
          const shuffled = computeRecordHash({
            case: reverseKeys({
              ...makeCase(),
              promise: nested.a.toString(),
            }) as ReturnType<typeof makeCase>,
            exhibits: reverseKeys(exhibits) as Exhibit[],
            turns: [],
            votes: [],
            verdict: reverseKeys({
              id: "VD",
              caseId: CASE_ID,
              outcome: "refund",
              majority: 1,
              minority: 0,
              findings: [],
              dissent: null,
              status: "provisional",
              recordHash: null,
              signedBy: null,
              signedAt: null,
            }) as Verdict,
          });
          if (direct !== shuffled) {
            throw new Error("hash depends on key order");
          }
          if (canonicalJson({ b: 1, a: 2 }) !== '{"a":2,"b":1}') {
            throw new Error("canonicalJson does not sort keys");
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe("PBT 5 — phase monotonicity over full runs", () => {
  it("the emitted phase sequence is non-decreasing", async () => {
    const exhibits = makeExhibits();
    const reply = (text: string, citations: string[]) =>
      JSON.stringify({ text, citations });
    const voteReply = (outcome: string, confidence: number) =>
      JSON.stringify({
        outcome,
        confidence,
        rationale: "rationale",
        citations: ["E1"],
      });
    const script = fc.record({
      outcomeA: fc.constantFrom(...ORDER),
      outcomeB: fc.constantFrom(...ORDER),
      confA: fc.float({ min: 0, max: 1, noNaN: true }),
      confB: fc.float({ min: 0, max: 1, noNaN: true }),
    });

    await fc.assert(
      fc.asyncProperty(script, async (shape) => {
        const repo = new InMemoryCaseRepository();
        repo.cases.set(CASE_ID, { ...makeCase(), state: "draft" });
        repo.exhibitsByCase.set(CASE_ID, exhibits);
        const replies = [
          reply("opening claim", ["E1"]),
          reply("opening answer", ["E7"]),
          reply("evidence claim", ["E3"]),
          reply("evidence answer", ["E3"]),
          reply("rebuttal one", ["E7"]),
          reply("rebuttal two", ["E1"]),
          reply("rebuttal three", ["E1"]),
          reply("rebuttal four", ["E1"]),
          voteReply(shape.outcomeA, shape.confA),
          voteReply(shape.outcomeB, shape.confB),
          JSON.stringify({
            findings: [
              { text: "a cited finding", citations: ["E1"] },
            ],
          }),
        ];
        const model = {
          calls: 0,
          async complete() {
            const value = replies[this.calls];
            this.calls += 1;
            if (value === undefined) throw new Error("exhausted");
            return value;
          },
        };
        const events: TribunalEvent[] = [];
        await runTribunal(
          {
            repo,
            model,
            config: { ...testConfig, jurorCount: 2 },
            newId: () => `PM-${Math.random().toString(36).slice(2, 10)}`,
            now: () => "2026-12-01T12:00:00.000Z",
            emit: (event) => events.push(event),
          },
          CASE_ID,
        );
        const phases = events
          .filter(
            (event): event is Extract<TribunalEvent, { type: "phase" }> =>
              event.type === "phase",
          )
          .map((event) => PHASE_ORDER.indexOf(event.phase));
        for (let i = 1; i < phases.length; i++) {
          if ((phases[i] ?? 0) < (phases[i - 1] ?? 0)) {
            throw new Error("phase sequence decreased");
          }
        }
      }),
      { numRuns: 30 },
    );
  });
});

describe("PBT 6 — hung on low confidence", () => {
  it("a strict-count winner with mean confidence below 0.6 hangs", async () => {
    const winnerArb = fc.record({
      majority: fc.integer({ min: 3, max: 5 }),
      extra: fc.integer({ min: 1, max: 2 }),
      conf: fc.float({ min: 0, max: Math.fround(0.59), noNaN: true }),
      otherConf: fc.float({ min: 0, max: 1, noNaN: true }),
      winnerOutcome: fc.constantFrom(...ORDER),
      otherOutcome: fc.constantFrom("refund", "partial", "forfeit"),
    });

    await fc.assert(
      fc.property(winnerArb, (shape) => {
        if (shape.winnerOutcome === shape.otherOutcome) return;
        const votes: Vote[] = [];
        for (let i = 1; i <= shape.majority; i++) {
          votes.push({
            id: `W${i}`,
            caseId: CASE_ID,
            juror: i,
            outcome: shape.winnerOutcome,
            confidence: shape.conf,
            rationale: "winner vote",
            citations: ["E1"],
          });
        }
        for (let i = 1; i <= shape.extra; i++) {
          votes.push({
            id: `O${i}`,
            caseId: CASE_ID,
            juror: 100 + i,
            outcome: shape.otherOutcome,
            confidence: shape.otherConf,
            rationale: "other vote",
            citations: ["E3"],
          });
        }
        const jurorCount = shape.majority + shape.extra;
        const result = tally(votes, jurorCount, ORDER);
        if (result.kind !== "hung" || result.reason !== "confidence") {
          throw new Error(
            `low-confidence winner did not hang: ${JSON.stringify(result)}`,
          );
        }
        if (result.majority + result.minority !== jurorCount) {
          throw new Error("majority + minority !== jurorCount");
        }
      }),
      { numRuns: 200 },
    );
  });
});

describe("PBT 0 — citation filter is closed over the exhibit set", () => {
  it("never returns an id outside the case's exhibits", async () => {
    const exhibits = makeExhibits();
    const idsArb = fc.array(
      fc.constantFrom("E1", "E3", "E7", "E99", "E1x", ""),
      { maxLength: 8 },
    );
    await fc.assert(
      fc.property(idsArb, (ids) => {
        const filtered = filterCitations(ids, exhibits);
        const known = new Set(exhibits.map((e) => e.id));
        for (const id of filtered) {
          if (!known.has(id)) {
            throw new Error(`filter leaked foreign id: ${id}`);
          }
        }
      }),
      { numRuns: 300 },
    );
  });
});
