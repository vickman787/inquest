import type { Outcome, Vote } from "@inquest/contracts";
import { mutationActive } from "./mutations.ts";

export type TallyResult =
  | {
      kind: "winner";
      outcome: Outcome;
      majority: number;
      minority: number;
      confidenceAvg: number;
      descriptiveOutcome: Outcome;
    }
  | {
      kind: "hung";
      reason: "tie" | "confidence";
      descriptiveOutcome: Outcome;
      majority: number;
      minority: number;
    };

export const CONFIDENCE_THRESHOLD = 0.6;

export function tally(
  votes: Vote[],
  jurorCount: number,
  outcomeOrder: readonly Outcome[],
): TallyResult {
  const counts = new Map<Outcome, number>();
  for (const vote of votes) {
    counts.set(vote.outcome, (counts.get(vote.outcome) ?? 0) + 1);
  }

  const descriptive = descriptiveOutcome(counts, outcomeOrder);
  const descriptiveCount = counts.get(descriptive) ?? 0;

  if (counts.size === 0) {
    return {
      kind: "hung",
      reason: "tie",
      descriptiveOutcome: descriptive,
      majority: 0,
      minority: jurorCount,
    };
  }

  const max = Math.max(...counts.values());
  const atMax = [...counts.keys()].filter((o) => (counts.get(o) ?? 0) === max);
  const strictWinner =
    atMax.length === 1 ? atMax[0] : mutationActive("tally-allow-ties") ? atMax[0] : undefined;

  if (strictWinner === undefined) {
    return {
      kind: "hung",
      reason: "tie",
      descriptiveOutcome: descriptive,
      majority: descriptiveCount,
      minority: jurorCount - descriptiveCount,
    };
  }

  const winnerVotes = votes.filter((v) => v.outcome === strictWinner);
  const confidenceAvg =
    winnerVotes.reduce((sum, v) => sum + v.confidence, 0) / winnerVotes.length;

  if (
    !mutationActive("no-confidence-gate") &&
    (Number.isNaN(confidenceAvg) || confidenceAvg < CONFIDENCE_THRESHOLD)
  ) {
    return {
      kind: "hung",
      reason: "confidence",
      descriptiveOutcome: strictWinner,
      majority: max,
      minority: jurorCount - max,
    };
  }

  return {
    kind: "winner",
    outcome: strictWinner,
    majority: max,
    minority: jurorCount - max,
    confidenceAvg,
    descriptiveOutcome: strictWinner,
  };
}

function descriptiveOutcome(
  counts: Map<Outcome, number>,
  outcomeOrder: readonly Outcome[],
): Outcome {
  for (const outcome of outcomeOrder) {
    if (counts.has(outcome)) return outcome;
  }
  const first = [...counts.keys()][0];
  if (first !== undefined) return first;
  const fallback = outcomeOrder[0];
  if (fallback !== undefined) return fallback;
  throw new Error("tally requires at least one configured outcome");
}
