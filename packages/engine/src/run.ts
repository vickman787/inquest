import {
  CaseSchema,
  ExhibitSchema,
  TribunalConfigSchema,
  TurnSchema,
  VerdictSchema,
  VoteSchema,
  type Case,
  type Exhibit,
  type Finding,
  type Outcome,
  type Phase,
  type Turn,
  type Vote,
} from "@inquest/contracts";
import { z } from "zod";
import { filterCitations } from "./citations.ts";
import { buildVerdict, filterFindings, selectDissent } from "./clerk.ts";
import { withBounds } from "./model.ts";
import { assertForwardOnly, phaseIndex } from "./phases.ts";
import { mutationActive } from "./mutations.ts";
import {
  buildClerkMessages,
  buildJuryMessages,
  buildTurnMessages,
  correctiveCitationMessage,
  jurorName,
  renderSystemPrompt,
} from "./prompts.ts";
import { tally } from "./tally.ts";
import {
  buildProceduralTurn,
  buildTurn,
  withinSideBudget,
  withinTotalBudget,
} from "./turns.ts";
import { CaseNotDraftError, type RunDeps } from "./types.ts";

const TurnJson = z.strictObject({
  text: z.string().min(1),
  citations: z.array(z.string()),
});

const ClerkJson = z.strictObject({
  findings: z.array(
    z.strictObject({
      text: z.string().min(1),
      citations: z.array(z.string()),
    }),
  ),
});

function parseModelJson(raw: string): unknown {
  const stripped = raw
    .trim()
    .replace(/^```[a-zA-Z]*\s*/u, "")
    .replace(/```\s*$/u, "")
    .trim();
  return JSON.parse(stripped);
}

export async function runTribunal(
  deps: RunDeps,
  caseId: string,
): Promise<void> {
  const config = TribunalConfigSchema.parse(deps.config);
  const caseRecord = CaseSchema.parse(await deps.repo.getCase(caseId));
  if (caseRecord.state !== "draft") throw new CaseNotDraftError(caseId);
  const exhibits = ExhibitSchema.array().parse(
    await deps.repo.getExhibits(caseId),
  );
  const exhibitIds = exhibits.map((e) => e.id);
  const model = withBounds(deps.model);

  let phase: Phase = "opening";
  const transcript: Turn[] = [];
  let committed = 0;
  let index = 0;
  const sideBudget = new Map<string, number>();

  function enterPhase(next: Phase): void {
    assertForwardOnly(phase, next);
    phase = next;
    deps.emit({ type: "phase", phase: next });
    if (mutationActive("phase-scramble") && phaseIndex(next) > 0) {
      deps.emit({ type: "phase", phase: "opening" });
    }
  }

  async function commitTurn(input: {
    role: Turn["role"];
    agentName: string;
    text: string;
    citations: string[];
    discarded: boolean;
  }): Promise<void> {
    const turn = buildTurn({
      id: deps.newId(),
      caseId,
      index: index++,
      phase,
      role: input.role,
      agentName: input.agentName,
      text: input.text,
      citations: input.citations,
      discarded: input.discarded,
      createdAt: deps.now(),
    });
    await deps.repo.appendTurn(TurnSchema.parse(turn));
    transcript.push(turn);
    committed++;
    deps.emit({
      type: "turn",
      role: input.role,
      text: input.text,
      citations: input.citations,
      discarded: input.discarded,
    });
  }

  async function modelTurn(input: {
    role: "advocate" | "challenger";
    corrective?: string;
  }): Promise<
    { ok: true; text: string; citations: string[] } | { ok: false }
  > {
    try {
      const raw = await model.complete({
        system: renderSystemPrompt(input.role, config, caseRecord, exhibits),
        messages: buildTurnMessages({
          role: input.role,
          phase: phase as "opening" | "evidence" | "examination",
          caseRecord,
          exhibits,
          transcript,
          corrective: input.corrective,
        }),
        json: true,
      });
      const parsed = TurnJson.parse(parseModelJson(raw));
      return {
        ok: true,
        text: parsed.text,
        citations: filterCitations(parsed.citations, exhibits),
      };
    } catch {
      return { ok: false };
    }
  }

  async function claimTurn(role: "advocate" | "challenger"): Promise<void> {
    if (!withinTotalBudget(committed)) return;
    const key = `${phase}:${role}`;
    if (!withinSideBudget(sideBudget.get(key) ?? 0)) return;

    const agentName = config.roleLabels[role];
    const first = await modelTurn({ role });
    if (!first.ok) {
      deps.emit({
        type: "error",
        scope: role,
        message: `${agentName} did not answer during ${phase}`,
      });
      return;
    }
    if (first.citations.length > 0) {
      await commitTurn({
        role,
        agentName,
        text: first.text,
        citations: first.citations,
        discarded: false,
      });
      sideBudget.set(key, (sideBudget.get(key) ?? 0) + 1);
      return;
    }
    const second = await modelTurn({
      role,
      corrective: correctiveCitationMessage(exhibitIds),
    });
    if (second.ok && second.citations.length > 0) {
      await commitTurn({
        role,
        agentName,
        text: second.text,
        citations: second.citations,
        discarded: false,
      });
      sideBudget.set(key, (sideBudget.get(key) ?? 0) + 1);
      return;
    }
    const finalAttempt = second.ok ? second : first;
    await commitTurn({
      role,
      agentName,
      text: finalAttempt.text,
      citations: [],
      discarded: true,
    });
    sideBudget.set(key, (sideBudget.get(key) ?? 0) + 1);
  }

  async function juryVote(juror: number): Promise<Vote | null> {
    const VoteJson = z.strictObject({
      outcome: z.enum(config.outcomes as [Outcome, ...Outcome[]]),
      confidence: z.number().min(0).max(1),
      rationale: z.string().min(1),
      citations: z.array(z.string()),
    });
    try {
      const raw = await model.complete({
        system: renderSystemPrompt("jury", config, caseRecord, exhibits),
        messages: buildJuryMessages({
          config,
          caseRecord,
          exhibits,
          transcript,
          juror,
        }),
        json: true,
      });
      const parsed = VoteJson.parse(parseModelJson(raw));
      return VoteSchema.parse({
        id: deps.newId(),
        caseId,
        juror,
        outcome: parsed.outcome,
        confidence: parsed.confidence,
        rationale: parsed.rationale,
        citations: filterCitations(parsed.citations, exhibits),
      });
    } catch {
      return null;
    }
  }

  async function finishHung(
    descriptiveOutcome: Outcome,
    majority: number,
    minority: number,
    votes: Vote[],
  ): Promise<void> {
    const verdict = buildVerdict(
      {
        id: deps.newId(),
        caseId,
        outcome: descriptiveOutcome,
        majority,
        minority,
        findings: [],
        dissent: selectDissent(votes, descriptiveOutcome),
        status: "hung",
      },
      config.jurorCount,
    );
    await deps.repo.saveVerdict(VerdictSchema.parse(verdict));
    await deps.repo.updateCaseState(caseId, "hung");
    deps.emit({
      type: "verdict",
      outcome: descriptiveOutcome,
      majority,
      minority,
      status: "hung",
    });
    deps.emit({ type: "done" });
  }

  await deps.repo.updateCaseState(caseId, "running");
  deps.emit({ type: "phase", phase: "opening" });

  await claimTurn("advocate");
  await claimTurn("challenger");

  enterPhase("evidence");
  await claimTurn("advocate");
  await claimTurn("challenger");

  enterPhase("examination");
  for (let exchange = 0; exchange < 2; exchange++) {
    await claimTurn("challenger");
    await claimTurn("advocate");
  }

  enterPhase("deliberation");
  await deps.repo.updateCaseState(caseId, "deliberating");
  const jurors = Array.from(
    { length: config.jurorCount },
    (_, i) => i + 1,
  );
  const settled = await Promise.all(jurors.map((n) => juryVote(n)));
  const votes = settled.filter((v): v is Vote => v !== null);
  settled.forEach((vote, i) => {
    if (!vote) {
      deps.emit({
        type: "error",
        scope: "jury",
        message: `${jurorName(config, i + 1)} did not answer; continuing with the others`,
      });
    }
  });
  if (votes.length > 0) {
    await deps.repo.saveVotes(VoteSchema.array().parse(votes));
    for (const vote of votes) {
      if (!withinTotalBudget(committed)) break;
      await commitTurn({
        role: "jury",
        agentName: jurorName(config, vote.juror),
        text: vote.rationale,
        citations: vote.citations,
        discarded: false,
      });
    }
  }

  const result = tally(votes, config.jurorCount, config.outcomes);

  if (result.kind === "hung") {
    await finishHung(
      result.descriptiveOutcome,
      result.majority,
      result.minority,
      votes,
    );
    return;
  }

  enterPhase("verdict");
  const clerkCall = async (): Promise<Finding[] | null> => {
    try {
      const raw = await model.complete({
        system: renderSystemPrompt("clerk", config, caseRecord, exhibits),
        messages: buildClerkMessages({ caseRecord, exhibits, transcript }),
        json: true,
      });
      const parsed = ClerkJson.parse(parseModelJson(raw));
      return filterFindings(parsed.findings, exhibits);
    } catch {
      return null;
    }
  };

  let findings = await clerkCall();
  if (!findings || findings.length === 0) findings = await clerkCall();
  if (!findings || findings.length === 0) {
    deps.emit({
      type: "error",
      scope: "clerk",
      message:
        "the clerk could not compile a cited verdict; escalating to human ruling",
    });
    await finishHung(
      result.outcome,
      result.majority,
      result.minority,
      votes,
    );
    return;
  }

  const verdict = buildVerdict(
    {
      id: deps.newId(),
      caseId,
      outcome: result.outcome,
      majority: result.majority,
      minority: result.minority,
      findings,
      dissent: selectDissent(votes, result.outcome),
      status: "provisional",
    },
    config.jurorCount,
  );
  await deps.repo.saveVerdict(VerdictSchema.parse(verdict));

  if (withinTotalBudget(committed)) {
    const procedural = buildProceduralTurn({
      id: deps.newId(),
      caseId,
      index: index++,
      phase: "verdict",
      text: config.proceduralCopy.verdictReady,
      createdAt: deps.now(),
    });
    await deps.repo.appendTurn(TurnSchema.parse(procedural));
    transcript.push(procedural);
    committed++;
    deps.emit({
      type: "turn",
      role: "clerk",
      text: procedural.text,
      citations: [],
      discarded: false,
    });
  }

  await deps.repo.updateCaseState(caseId, "provisional");
  deps.emit({
    type: "verdict",
    outcome: result.outcome,
    majority: result.majority,
    minority: result.minority,
    status: "provisional",
  });
  deps.emit({ type: "done" });
}
