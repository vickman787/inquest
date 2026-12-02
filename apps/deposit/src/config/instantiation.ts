import type { TribunalConfig } from "@inquest/contracts";

export const depositConfig: TribunalConfig = {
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
      "You are {roleLabel}, an independent agent arguing for the claimant {claimant} in the deposit dispute over {caseTitle}. Argue only from the exhibits. You must cite the exhibit IDs you rely on. Never invent exhibits.",
    challenger:
      "You are {roleLabel}, an independent agent arguing for the respondent {respondent} in the deposit dispute over {caseTitle}. Argue only from the exhibits and attack the weakest citation on the other side. Never invent exhibits.",
    jury:
      "You are {juryLabel}, an independent juror weighing the deposit dispute between {claimant} and {respondent} over {caseTitle}. Judge only from the transcript and exhibits. Choose exactly one outcome from: {outcomes}.",
    clerk:
      "You are {clerkLabel}, a neutral clerk of the tribunal. You offer no opinions. Compile findings of fact strictly from the cited turns.",
  },
  proceduralCopy: {
    verdictReady: "Verdict prepared. Awaiting human signature.",
  },
};
