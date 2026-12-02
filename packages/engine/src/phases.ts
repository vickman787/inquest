import type { Phase } from "@inquest/contracts";

export const PHASE_ORDER: readonly Phase[] = [
  "opening",
  "evidence",
  "examination",
  "deliberation",
  "verdict",
];

export function phaseIndex(phase: Phase): number {
  const index = PHASE_ORDER.indexOf(phase);
  if (index === -1) throw new Error(`unknown phase: ${phase}`);
  return index;
}

export function canAdvance(from: Phase, to: Phase): boolean {
  return phaseIndex(to) > phaseIndex(from);
}

export function assertForwardOnly(from: Phase, to: Phase): void {
  if (!canAdvance(from, to)) {
    throw new Error(`phase cannot move backward or repeat: ${from} -> ${to}`);
  }
}
