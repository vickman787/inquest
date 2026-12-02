import {
  VerdictSchema,
  type Exhibit,
  type Finding,
  type Outcome,
  type Verdict,
  type Vote,
} from "@inquest/contracts";
import { filterCitations } from "./citations.ts";

export function filterFindings(
  findings: Finding[],
  exhibits: Exhibit[],
): Finding[] {
  return findings
    .map((f) => ({ ...f, citations: filterCitations(f.citations, exhibits) }))
    .filter((f) => f.citations.length > 0);
}

export function selectDissent(
  votes: Vote[],
  referenceOutcome: Outcome,
): { juror: number; text: string } | null {
  const minority = votes
    .filter((v) => v.outcome !== referenceOutcome)
    .sort((a, b) => a.juror - b.juror);
  const first = minority[0];
  return first ? { juror: first.juror, text: first.rationale } : null;
}

export interface VerdictInput {
  id: string;
  caseId: string;
  outcome: Outcome;
  majority: number;
  minority: number;
  findings: Finding[];
  dissent: { juror: number; text: string } | null;
  status: "provisional" | "hung";
}

export function buildVerdict(input: VerdictInput, jurorCount: number): Verdict {
  if (input.majority + input.minority !== jurorCount) {
    throw new Error(
      `majority + minority must equal jurorCount: ${input.majority} + ${input.minority} !== ${jurorCount}`,
    );
  }
  if (input.status !== "hung" && input.findings.length === 0) {
    throw new Error("a non-hung verdict must carry at least one finding");
  }
  return VerdictSchema.parse({
    id: input.id,
    caseId: input.caseId,
    outcome: input.outcome,
    majority: input.majority,
    minority: input.minority,
    findings: input.findings,
    dissent: input.dissent,
    status: input.status,
    recordHash: null,
    signedBy: null,
    signedAt: null,
  });
}
