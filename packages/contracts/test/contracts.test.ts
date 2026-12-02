import { describe, expect, it } from "vitest";
import {
  CaseSchema,
  ExhibitSchema,
  TribunalConfigSchema,
  TribunalEventSchema,
  TurnSchema,
  VerdictSchema,
  VoteSchema,
} from "../src/index.ts";

const now = "2026-12-01T12:00:00.000Z";

describe("record schemas", () => {
  it("parses a valid case", () => {
    const parsed = CaseSchema.parse({
      id: "FL-0001",
      type: "deposit",
      title: "Room 4B",
      state: "draft",
      claimantName: "A. Okafor",
      claimantEmail: "a@example.com",
      respondentName: "M. Reyes",
      respondentEmail: "m@example.com",
      promise: "Working oven",
      actual: "Oven failed",
      createdAt: now,
      lockedAt: null,
    });
    expect(parsed.id).toBe("FL-0001");
  });

  it("rejects a bad state and a bad email", () => {
    expect(() =>
      CaseSchema.parse({
        id: "FL-0001",
        type: "deposit",
        title: "t",
        state: "finished",
        claimantName: "a",
        claimantEmail: "a@example.com",
        respondentName: "b",
        respondentEmail: "not-an-email",
        promise: "p",
        actual: "a",
        createdAt: now,
        lockedAt: null,
      }),
    ).toThrow();
  });

  it("rejects a non-hex sha256 on exhibits", () => {
    expect(() =>
      ExhibitSchema.parse({
        id: "E1",
        caseId: "FL-0001",
        label: "Lease",
        filename: "lease.pdf",
        mimeType: "application/pdf",
        bytes: 10,
        sha256: "zz",
        excerpt: "page 4",
        addedAt: now,
      }),
    ).toThrow();
  });

  it("rejects a turn with an unknown phase", () => {
    expect(() =>
      TurnSchema.parse({
        id: "T1",
        caseId: "FL-0001",
        index: 0,
        phase: "closing",
        role: "advocate",
        agentName: "Claimant",
        text: "hello",
        citations: [],
        discarded: false,
        createdAt: now,
      }),
    ).toThrow();
  });

  it("rejects confidence outside 0..1", () => {
    expect(() =>
      VoteSchema.parse({
        id: "V1",
        caseId: "FL-0001",
        juror: 1,
        outcome: "refund",
        confidence: 1.5,
        rationale: "r",
        citations: ["E1"],
      }),
    ).toThrow();
  });

  it("enforces at least one citation per finding (invariant 4)", () => {
    expect(() =>
      VerdictSchema.parse({
        id: "VD1",
        caseId: "FL-0001",
        outcome: "refund",
        majority: 3,
        minority: 1,
        findings: [{ text: "uncited finding", citations: [] }],
        dissent: null,
        status: "provisional",
        recordHash: null,
        signedBy: null,
        signedAt: null,
      }),
    ).toThrow();
    expect(
      VerdictSchema.parse({
        id: "VD1",
        caseId: "FL-0001",
        outcome: "refund",
        majority: 3,
        minority: 1,
        findings: [{ text: "cited", citations: ["E1"] }],
        dissent: { juror: 2, text: "I disagree" },
        status: "provisional",
        recordHash: null,
        signedBy: null,
        signedAt: null,
      }).dissent?.juror,
    ).toBe(2);
  });
});

describe("events", () => {
  it("parses the five event shapes from brief section 8", () => {
    expect(
      TribunalEventSchema.parse({ type: "phase", phase: "evidence" }).type,
    ).toBe("phase");
    const turnEvent = TribunalEventSchema.parse({
      type: "turn",
      role: "challenger",
      text: "The oven was replaced on 12 March.",
      citations: ["E7"],
      discarded: false,
    });
    if (turnEvent.type !== "turn") throw new Error("expected turn event");
    expect(turnEvent.citations).toEqual(["E7"]);
    expect(
      TribunalEventSchema.parse({
        type: "verdict",
        outcome: "refund",
        majority: 3,
        minority: 1,
        status: "provisional",
      }).type,
    ).toBe("verdict");
    const errorEvent = TribunalEventSchema.parse({
      type: "error",
      scope: "jury",
      message: "model timeout",
    });
    if (errorEvent.type !== "error") throw new Error("expected error event");
    expect(errorEvent.scope).toBe("jury");
    expect(TribunalEventSchema.parse({ type: "done" }).type).toBe("done");
  });

  it("rejects an unknown event type", () => {
    expect(() => TribunalEventSchema.parse({ type: "vote" })).toThrow();
  });
});

describe("tribunal config", () => {
  const valid = {
    caseType: "deposit",
    roleLabels: {
      advocate: "Claimant",
      challenger: "Respondent",
      jury: "Jury",
      clerk: "Clerk",
    },
    jurorCount: 4,
    jurorLabel: "Juror {n}",
    outcomes: ["refund", "partial", "forfeit"],
    prompts: {
      advocate: "Argue for {claimant}.",
      challenger: "Argue for {respondent}.",
      jury: "Weigh the evidence.",
      clerk: "Compile findings.",
    },
    proceduralCopy: { verdictReady: "Verdict prepared." },
  };

  it("parses a valid config", () => {
    expect(TribunalConfigSchema.parse(valid).jurorCount).toBe(4);
  });

  it("rejects duplicate outcomes and a jurorLabel without {n}", () => {
    expect(() =>
      TribunalConfigSchema.parse({
        ...valid,
        outcomes: ["refund", "refund"],
      }),
    ).toThrow();
    expect(() =>
      TribunalConfigSchema.parse({ ...valid, jurorLabel: "Juror" }),
    ).toThrow();
  });
});
