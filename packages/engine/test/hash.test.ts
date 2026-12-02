import { describe, expect, it } from "vitest";
import { canonicalJson, computeRecordHash } from "../src/hash.ts";
import { makeCase, makeExhibits } from "./fixtures.ts";

describe("canonicalJson", () => {
  it("sorts object keys recursively", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(
      '{"a":{"c":3,"d":2},"b":1}',
    );
  });

  it("preserves array order", () => {
    expect(canonicalJson({ list: [3, 1, 2] })).toBe('{"list":[3,1,2]}');
  });
});

describe("computeRecordHash", () => {
  const caseRecord = makeCase();
  const exhibits = makeExhibits();
  const turn = {
    id: "T1",
    caseId: caseRecord.id,
    index: 0,
    phase: "opening" as const,
    role: "advocate" as const,
    agentName: "Claimant",
    text: "The lease lists a working oven.",
    citations: ["E1"],
    discarded: false,
    createdAt: "2026-12-01T12:00:00.000Z",
  };
  const vote = {
    id: "V1",
    caseId: caseRecord.id,
    juror: 1,
    outcome: "refund" as const,
    confidence: 0.9,
    rationale: "The lease is explicit.",
    citations: ["E1"],
  };
  const verdict = {
    id: "VD1",
    caseId: caseRecord.id,
    outcome: "refund" as const,
    majority: 3,
    minority: 1,
    findings: [{ text: "The lease lists a working oven.", citations: ["E1"] }],
    dissent: { juror: 2, text: "The invoice is unclear." },
    status: "provisional" as const,
    recordHash: null,
    signedBy: null,
    signedAt: null,
  };

  const input = {
    case: caseRecord,
    exhibits,
    turns: [turn],
    votes: [vote],
    verdict,
  };

  it("is key-order independent", () => {
    const shuffled = {
      verdict: {
        status: "provisional" as const,
        recordHash: null,
        id: "VD1",
        findings: [{ citations: ["E1"], text: "The lease lists a working oven." }],
        minority: 1,
        majority: 3,
        outcome: "refund" as const,
        signedAt: null,
        signedBy: null,
        dissent: { text: "The invoice is unclear.", juror: 2 },
        caseId: caseRecord.id,
      },
      votes: [vote],
      turns: [turn],
      exhibits,
      case: caseRecord,
    };
    expect(computeRecordHash(shuffled)).toBe(computeRecordHash(input));
  });

  it("excludes recordHash, signedBy and signedAt from its own input", () => {
    const sealedish = {
      ...input,
      verdict: {
        ...verdict,
        recordHash: "d".repeat(64),
        signedBy: "The Signer",
        signedAt: "2026-12-02T12:00:00.000Z",
      },
    };
    expect(computeRecordHash(sealedish)).toBe(computeRecordHash(input));
  });

  it("changes when the record changes", () => {
    const altered = {
      ...input,
      turns: [
        { ...turn, text: "The lease lists a broken oven." },
      ],
    };
    expect(computeRecordHash(altered)).not.toBe(computeRecordHash(input));
  });
});
