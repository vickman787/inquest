import { afterAll, describe, expect, it } from "vitest";
import { filterCitations } from "../src/citations.ts";
import { computeRecordHash } from "../src/hash.ts";
import { InMemoryCaseRepository } from "../src/inmemory.ts";
import { PHASE_ORDER } from "../src/phases.ts";
import { runTribunal } from "../src/run.ts";
import { SealedCaseError } from "../src/types.ts";
import { tally } from "../src/tally.ts";
import { CASE_ID, makeCase, makeExhibits, testConfig } from "./fixtures.ts";
import type { TribunalEvent, Vote } from "@inquest/contracts";

const ORDER: readonly ("refund" | "partial" | "forfeit")[] = [
  "refund",
  "partial",
  "forfeit",
];

async function withMutation<T>(
  name: string,
  probe: () => T | Promise<T>,
): Promise<{ caught: boolean }> {
  process.env.INQUEST_MUTATION = name;
  let caught = false;
  try {
    await probe();
  } catch {
    caught = true;
  } finally {
    delete process.env.INQUEST_MUTATION;
  }
  return { caught };
}

function vote(
  juror: number,
  outcome: "refund" | "partial" | "forfeit",
  confidence: number,
): Vote {
  return {
    id: `V${juror}`,
    caseId: CASE_ID,
    juror,
    outcome,
    confidence,
    rationale: "rationale",
    citations: ["E1"],
  };
}

afterAll(() => {
  delete process.env.INQUEST_MUTATION;
});

describe("mutation checks — every property can fail", async () => {
  it("no-citation-filter breaks citation integrity and PBT catches it", async () => {
    const exhibits = makeExhibits();
    const probe = () => {
      const filtered = filterCitations(["E1", "E99"], exhibits);
      const known = new Set(exhibits.map((e) => e.id));
      for (const id of filtered) {
        if (!known.has(id)) throw new Error(`leaked: ${id}`);
      }
    };
    const mutated = await withMutation("no-citation-filter", probe);
    expect(mutated.caught).toBe(true);
    probe();
  });

  it("tally-allow-ties breaks tally correctness and PBT catches it", async () => {
    const probe = () => {
      const result = tally([vote(1, "refund", 0.9), vote(2, "partial", 0.9)], 2, ORDER);
      if (result.kind !== "hung") {
        throw new Error("a 1-1 tie produced a winner");
      }
    };
    const mutated = await withMutation("tally-allow-ties", probe);
    expect(mutated.caught).toBe(true);
    probe();
  });

  it("no-sealed-guard breaks immutability and PBT catches it", async () => {
    const probe = async () => {
      const repo = new InMemoryCaseRepository();
      repo.cases.set(CASE_ID, { ...makeCase(), state: "sealed" });
      repo.verdictsByCase.set(CASE_ID, {
        id: "VD",
        caseId: CASE_ID,
        outcome: "refund",
        majority: 2,
        minority: 0,
        findings: [{ text: "f", citations: ["E1"] }],
        dissent: null,
        status: "sealed",
        recordHash: "a".repeat(64),
        signedBy: "x",
        signedAt: "2026-12-01T12:00:00.000Z",
      });
      try {
        await repo.appendTurn({
          id: "T-X",
          caseId: CASE_ID,
          index: 99,
          phase: "opening",
          role: "advocate",
          agentName: "X",
          text: "late write",
          citations: ["E1"],
          discarded: false,
          createdAt: "2026-12-01T12:00:00.000Z",
        });
      } catch (error) {
        if (error instanceof SealedCaseError) return;
        throw error;
      }
      throw new Error("sealed repo accepted a turn");
    };
    const mutated = await withMutation("no-sealed-guard", probe);
    expect(mutated.caught).toBe(true);
    await probe();
  });

  it("hash-no-sort breaks hash stability and PBT catches it", async () => {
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

    const exhibits = makeExhibits();
    const caseRecord = makeCase();
    const verdict = {
      id: "VD",
      caseId: CASE_ID,
      outcome: "refund" as const,
      majority: 1,
      minority: 0,
      findings: [],
      dissent: null,
      status: "provisional" as const,
      recordHash: null,
      signedBy: null,
      signedAt: null,
    };
    const input = { case: caseRecord, exhibits, turns: [], votes: [], verdict };
    const shuffledInput = {
      case: reverseKeys(caseRecord) as typeof caseRecord,
      exhibits,
      turns: [],
      votes: [],
      verdict: reverseKeys(verdict) as typeof verdict,
    };
    const probe = () => {
      const a = computeRecordHash(input);
      const b = computeRecordHash(shuffledInput);
      if (a !== b) throw new Error("hash depends on key order");
    };
    const mutated = await withMutation("hash-no-sort", probe);
    expect(mutated.caught).toBe(true);
    probe();
  });

  it("phase-scramble breaks phase monotonicity and PBT catches it", async () => {
    const probe = async () => {
      const repo = new InMemoryCaseRepository();
      repo.cases.set(CASE_ID, { ...makeCase(), state: "draft" });
      repo.exhibitsByCase.set(CASE_ID, makeExhibits());
      const replies = [
        JSON.stringify({ text: "a", citations: ["E1"] }),
        JSON.stringify({ text: "b", citations: ["E7"] }),
        JSON.stringify({ text: "c", citations: ["E3"] }),
        JSON.stringify({ text: "d", citations: ["E3"] }),
        JSON.stringify({ text: "e", citations: ["E7"] }),
        JSON.stringify({ text: "f", citations: ["E1"] }),
        JSON.stringify({ text: "g", citations: ["E1"] }),
        JSON.stringify({ text: "h", citations: ["E1"] }),
        JSON.stringify({ outcome: "refund", confidence: 0.9, rationale: "r", citations: ["E1"] }),
        JSON.stringify({ outcome: "refund", confidence: 0.9, rationale: "r", citations: ["E1"] }),
        JSON.stringify({ findings: [{ text: "f", citations: ["E1"] }] }),
      ];
      const model = {
        calls: 0,
        async complete() {
          const reply = replies[this.calls];
          this.calls += 1;
          if (reply === undefined) throw new Error("exhausted");
          return reply;
        },
      };
      const events: TribunalEvent[] = [];
      await runTribunal(
        {
          repo,
          model,
          config: { ...testConfig, jurorCount: 2 },
          newId: () => `MX-${Math.random().toString(36).slice(2, 10)}`,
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
    };

    const mutated = await withMutation("phase-scramble", probe);
    expect(mutated.caught).toBe(true);
    await probe();
  });

  it("no-confidence-gate breaks the hung rule and PBT catches it", async () => {
    const probe = () => {
      const result = tally(
        [vote(1, "refund", 0.4), vote(2, "refund", 0.5), vote(3, "partial", 0.9)],
        3,
        ORDER,
      );
      if (result.kind !== "hung") {
        throw new Error("a below-threshold winner was not hung");
      }
    };
    const mutated = await withMutation("no-confidence-gate", probe);
    expect(mutated.caught).toBe(true);
    probe();
  });
});
