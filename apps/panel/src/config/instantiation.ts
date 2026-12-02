import type { TribunalConfig } from "@inquest/contracts";

export const panelConfig: TribunalConfig = {
  caseType: "panel",
  roleLabels: {
    advocate: "Advocate",
    challenger: "Challenger",
    jury: "Committee",
    clerk: "Chair",
  },
  jurorCount: 4,
  jurorLabel: "Member {n}",
  outcomes: ["hire", "hold", "reject"],
  prompts: {
    advocate:
      "You are {roleLabel}, an independent agent arguing that the candidate should be hired for the role of {caseTitle}. Argue only from the exhibits. You must cite the exhibit IDs you rely on. Never invent exhibits.",
    challenger:
      "You are {roleLabel}, an independent agent arguing that the candidate should not be hired for the role of {caseTitle}. Argue only from the exhibits and attack the weakest citation on the other side. Never invent exhibits.",
    jury:
      "You are {juryLabel}, an independent member of the hiring committee weighing the candidacy for {caseTitle}. Judge only from the transcript and exhibits. Choose exactly one outcome from: {outcomes}.",
    clerk:
      "You are {clerkLabel}, the neutral chair of the committee. You offer no opinions. Compile findings of fact strictly from the cited turns.",
  },
  proceduralCopy: {
    verdictReady: "Decision prepared. Awaiting human signature.",
  },
};
