import { describe, expect, it } from "vitest";
import type { Outcome, Vote } from "@inquest/contracts";
import { tally } from "../src/tally.ts";

const ORDER: readonly Outcome[] = ["refund", "partial", "forfeit"];

function vote(juror: number, outcome: Outcome, confidence = 0.9): Vote {
  return {
    id: `V${juror}`,
    caseId: "FL-0001",
    juror,
    outcome,
    confidence,
    rationale: `rationale ${juror}`,
    citations: ["E1"],
  };
}

describe("tally", () => {
  it("returns the strictly-most-frequent outcome as winner", () => {
    const result = tally(
      [vote(1, "refund"), vote(2, "refund"), vote(3, "partial"), vote(4, "refund")],
      4,
      ORDER,
    );
    expect(result).toMatchObject({
      kind: "winner",
      outcome: "refund",
      majority: 3,
      minority: 1,
    });
  });

  it("hangs on a tie", () => {
    const result = tally(
      [vote(1, "refund"), vote(2, "refund"), vote(3, "partial"), vote(4, "partial")],
      4,
      ORDER,
    );
    expect(result.kind).toBe("hung");
    if (result.kind === "hung") {
      expect(result.reason).toBe("tie");
      expect(result.descriptiveOutcome).toBe("refund");
      expect(result.majority).toBe(2);
      expect(result.minority).toBe(2);
    }
  });

  it("hangs on a NaN confidence instead of inventing a winner", () => {
    const result = tally(
      [
        vote(1, "refund", Number.NaN),
        vote(2, "refund", 0.9),
        vote(3, "partial", 0.9),
      ],
      3,
      ORDER,
    );
    expect(result.kind).toBe("hung");
    if (result.kind === "hung") expect(result.reason).toBe("confidence");
  });

  it("hangs when the winner's mean confidence is below 0.6", () => {
    const result = tally(
      [
        vote(1, "refund", 0.55),
        vote(2, "refund", 0.5),
        vote(3, "refund", 0.6),
        vote(4, "partial", 0.95),
      ],
      4,
      ORDER,
    );
    expect(result.kind).toBe("hung");
    if (result.kind === "hung") {
      expect(result.reason).toBe("confidence");
      expect(result.majority).toBe(3);
      expect(result.minority).toBe(1);
    }
  });

  it("hangs with zero votes and complete accounting", () => {
    const result = tally([], 4, ORDER);
    expect(result).toMatchObject({
      kind: "hung",
      reason: "tie",
      majority: 0,
      minority: 4,
    });
  });

  it("accepts a unanimous winner", () => {
    const result = tally(
      [vote(1, "forfeit"), vote(2, "forfeit"), vote(3, "forfeit"), vote(4, "forfeit")],
      4,
      ORDER,
    );
    expect(result).toMatchObject({ kind: "winner", outcome: "forfeit", majority: 4, minority: 0 });
  });

  it("keeps majority + minority equal to jurorCount in every result", () => {
    const sets: Vote[][] = [
      [vote(1, "refund"), vote(2, "partial"), vote(3, "forfeit"), vote(4, "refund")],
      [vote(1, "refund"), vote(2, "refund"), vote(3, "refund"), vote(4, "forfeit")],
      [vote(1, "partial", 0.1), vote(2, "partial", 0.2), vote(3, "refund"), vote(4, "refund")],
    ];
    for (const votes of sets) {
      const result = tally(votes, 4, ORDER);
      expect(result.majority + result.minority).toBe(4);
    }
  });
});
