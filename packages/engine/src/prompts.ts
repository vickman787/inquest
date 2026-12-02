import type {
  Case,
  Exhibit,
  TribunalConfig,
  Turn,
} from "@inquest/contracts";
import type { Msg } from "./types.ts";

export function fillTemplate(
  template: string,
  vars: Record<string, string>,
): string {
  return template.replace(/\{(\w+)\}/g, (whole: string, key: string) => {
    const value = Object.prototype.hasOwnProperty.call(vars, key)
      ? vars[key]
      : undefined;
    return value === undefined ? "" : value;
  });
}

export function formatExhibits(exhibits: Exhibit[]): string {
  return exhibits
    .map((e) => `${e.id} — ${e.label}: ${e.excerpt}`)
    .join("\n");
}

export function renderSystemPrompt(
  role: "advocate" | "challenger" | "jury" | "clerk",
  config: TribunalConfig,
  caseRecord: Case,
  exhibits: Exhibit[],
): string {
  const vars: Record<string, string> = {
    caseTitle: caseRecord.title,
    claimant: caseRecord.claimantName,
    respondent: caseRecord.respondentName,
    promise: caseRecord.promise,
    actual: caseRecord.actual,
    advocateLabel: config.roleLabels.advocate,
    challengerLabel: config.roleLabels.challenger,
    juryLabel: config.roleLabels.jury,
    clerkLabel: config.roleLabels.clerk,
    jurorCount: String(config.jurorCount),
    outcomes: config.outcomes.join(", "),
    exhibitIds: exhibits.map((e) => e.id).join(", "),
    exhibits: formatExhibits(exhibits),
    roleLabel: config.roleLabels[role],
  };
  return fillTemplate(config.prompts[role], vars);
}

export function formatTranscript(transcript: Turn[]): string {
  return transcript
    .map(
      (t) =>
        `[${t.phase}/${t.role} ${t.agentName}]${t.discarded ? " (uncited)" : ""} ${t.text}${t.citations.length > 0 ? ` [${t.citations.join(", ")}]` : ""}`,
    )
    .join("\n");
}

const CASE_BLOCK = (caseRecord: Case): string =>
  [
    "CASE",
    `${caseRecord.claimantName} claims the promise: ${caseRecord.promise}`,
    `${caseRecord.respondentName} answers what actually happened: ${caseRecord.actual}`,
  ].join("\n");

const EXHIBITS_BLOCK = (exhibits: Exhibit[]): string =>
  `EXHIBITS\n${formatExhibits(exhibits)}`;

const TRANSCRIPT_BLOCK = (transcript: Turn[]): string =>
  transcript.length === 0
    ? "TRANSCRIPT\n(no turns yet)"
    : `TRANSCRIPT\n${formatTranscript(transcript)}`;

export const TURN_JSON_INSTRUCTION =
  'Respond with JSON only: {"text": string, "citations": string[]}. Cite the exhibit IDs you rely on.';

export function correctiveCitationMessage(exhibitIds: string[]): string {
  return `You must cite at least one exhibit ID from: ${exhibitIds.join(", ")}. Respond with JSON only.`;
}

const PHASE_INSTRUCTION: Record<string, string> = {
  opening: "Deliver your opening statement.",
  evidence: "Present your strongest evidence.",
  examination:
    "Rebut the other side's most recent turn. Attack its weakest citation.",
};

export function buildTurnMessages(input: {
  role: "advocate" | "challenger";
  phase: "opening" | "evidence" | "examination";
  caseRecord: Case;
  exhibits: Exhibit[];
  transcript: Turn[];
  corrective?: string;
}): Msg[] {
  const instruction = input.corrective ?? PHASE_INSTRUCTION[input.phase];
  const content = [
    CASE_BLOCK(input.caseRecord),
    EXHIBITS_BLOCK(input.exhibits),
    TRANSCRIPT_BLOCK(input.transcript),
    input.corrective ?? `${instruction} ${TURN_JSON_INSTRUCTION}`,
  ].join("\n\n");
  return [{ role: "user", content }];
}

export function jurorName(config: TribunalConfig, juror: number): string {
  return config.jurorLabel.replace("{n}", String(juror));
}

export function buildJuryMessages(input: {
  config: TribunalConfig;
  caseRecord: Case;
  exhibits: Exhibit[];
  transcript: Turn[];
  juror: number;
}): Msg[] {
  const content = [
    CASE_BLOCK(input.caseRecord),
    EXHIBITS_BLOCK(input.exhibits),
    TRANSCRIPT_BLOCK(input.transcript),
    `You are ${jurorName(input.config, input.juror)}. Vote independently. Choose exactly one outcome from: ${input.config.outcomes.join(", ")}. Give a confidence between 0 and 1, a short rationale, and the exhibit IDs your rationale relies on.`,
    'Respond with JSON only: {"outcome": string, "confidence": number, "rationale": string, "citations": string[]}.',
  ].join("\n\n");
  return [{ role: "user", content }];
}

export function buildClerkMessages(input: {
  caseRecord: Case;
  exhibits: Exhibit[];
  transcript: Turn[];
}): Msg[] {
  const exhibitIds = input.exhibits.map((e) => e.id).join(", ");
  const content = [
    CASE_BLOCK(input.caseRecord),
    EXHIBITS_BLOCK(input.exhibits),
    TRANSCRIPT_BLOCK(input.transcript),
    `Compile the findings of fact strictly from the cited turns. You offer no opinions. Each finding must cite at least one exhibit ID from: ${exhibitIds}.`,
    'Respond with JSON only: {"findings": [{"text": string, "citations": string[]}]}.',
  ].join("\n\n");
  return [{ role: "user", content }];
}
