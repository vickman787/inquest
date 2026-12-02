import { describe, expect, it } from "vitest";
import type { Finding, Vote } from "@inquest/contracts";
import {
  buildVerdict,
  filterFindings,
  selectDissent,
} from "../src/clerk.ts";
import { makeExhibits } from "./fixtures.ts";

const exhibits = makeExhibits();

function finding(text: string, citations: string[]): Finding {
  return { text, citations };
}

describe("filterFindings", () => {
  it("drops findings with no valid citations and strips unknown ids", () => {
    const kept = filterFindings(
      [
        finding("cited", ["E1", "E99"]),
        finding("uncited", []),
        finding("foreign", ["E88"]),
        finding("cited too", ["E7"]),
      ],
      exhibits,
    );
    expect(kept).toEqual([
      { text: "cited", citations: ["E1"] },
      { text: "cited too", citations: ["E7"] },
    ]);
  });
});

describe("selectDissent", () => {
  const vote = (juror: number, outcome: Vote["outcome"]): Vote => ({
    id: `V${juror}`,
    caseId: "FL-0001",
    juror,
    outcome,
    confidence: 0.9,
    rationale: `dissent ${juror}`,
    citations: ["E1"],
  });

  it("records the lowest-numbered dissenting juror verbatim", () => {
    const dissent = selectDissent(
      [
        vote(1, "refund"),
        vote(2, "partial"),
        vote(3, "forfeit"),
        vote(4, "refund"),
      ],
      "refund",
    );
    expect(dissent).toEqual({ juror: 2, text: "dissent 2" });
  });

  it("returns null when unanimous", () => {
    expect(
      selectDissent(
        [vote(1, "refund"), vote(2, "refund"), vote(3, "refund"), vote(4, "refund")],
        "refund",
      ),
    ).toBeNull();
  });
});

describe("buildVerdict", () => {
  const base = {
    id: "VD1",
    caseId: "FL-0001",
    outcome: "refund" as const,
    majority: 3,
    minority: 1,
    findings: [finding("The lease lists a working oven.", ["E1"])],
    dissent: { juror: 2, text: "I disagree." },
  };

  it("builds a provisional verdict", () => {
    const verdict = buildVerdict({ ...base, status: "provisional" }, 4);
    expect(verdict.status).toBe("provisional");
    expect(verdict.recordHash).toBeNull();
    expect(verdict.signedBy).toBeNull();
  });

  it("rejects counts that do not add up to jurorCount (invariant 6)", () => {
    expect(() =>
      buildVerdict({ ...base, majority: 2, minority: 1, status: "provisional" }, 4),
    ).toThrow();
  });

  it("rejects a non-hung verdict without findings (invariant 3)", () => {
    expect(() =>
      buildVerdict({ ...base, findings: [], status: "provisional" }, 4),
    ).toThrow();
  });

  it("allows a hung verdict with no findings", () => {
    const verdict = buildVerdict(
      { ...base, findings: [], dissent: null, status: "hung" },
      4,
    );
    expect(verdict.status).toBe("hung");
    expect(verdict.findings).toEqual([]);
  });
});
