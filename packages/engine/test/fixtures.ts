import type {
  Case,
  Exhibit,
  TribunalConfig,
} from "@inquest/contracts";

export const testConfig: TribunalConfig = {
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
    advocate:
      "You are {roleLabel}, arguing for {claimant} in the case of {caseTitle}. Cite exhibits. Never invent exhibits.",
    challenger:
      "You are {roleLabel}, arguing for {respondent}. Cite exhibits and attack the weakest citation.",
    jury: "You are {juryLabel}. Weigh the evidence and vote independently.",
    clerk:
      "You are {clerkLabel}. You offer no opinions; compile findings strictly from cited turns.",
  },
  proceduralCopy: {
    verdictReady: "Verdict prepared. Awaiting human signature.",
  },
};

export const CASE_ID = "FL-0001";

export function makeCase(): Case {
  return {
    id: CASE_ID,
    type: "deposit",
    title: "Room 4B",
    state: "draft",
    claimantName: "A. Okafor",
    claimantEmail: "okafor@example.com",
    respondentName: "M. Reyes",
    respondentEmail: "reyes@example.com",
    promise: "The unit was let with a working oven and no pre-existing damage.",
    actual:
      "The oven failed in week two and the deposit was withheld in full at handover.",
    createdAt: "2026-12-01T12:00:00.000Z",
    lockedAt: null,
  };
}

export function makeExhibits(): Exhibit[] {
  return [
    {
      id: "E1",
      caseId: CASE_ID,
      label: "Signed lease",
      filename: "lease.pdf",
      mimeType: "application/pdf",
      bytes: 1204,
      sha256: "a".repeat(64),
      excerpt: "The landlord shall provide a working oven (p. 4).",
      addedAt: "2026-12-01T12:00:00.000Z",
    },
    {
      id: "E3",
      caseId: CASE_ID,
      label: "Move-in photograph",
      filename: "move-in.jpg",
      mimeType: "image/jpeg",
      bytes: 8412,
      sha256: "b".repeat(64),
      excerpt: "Kitchen photographed at move-in, 14 February.",
      addedAt: "2026-12-01T12:00:00.000Z",
    },
    {
      id: "E7",
      caseId: CASE_ID,
      label: "Replacement invoice",
      filename: "invoice.pdf",
      mimeType: "application/pdf",
      bytes: 640,
      sha256: "c".repeat(64),
      excerpt: "Oven replacement invoice dated 12 March.",
      addedAt: "2026-12-01T12:00:00.000Z",
    },
  ];
}
