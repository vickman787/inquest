import {
  PhaseSchema,
  RoleSchema,
  TurnSchema,
  type Phase,
  type Role,
  type Turn,
} from "@inquest/contracts";

export const MAX_TURNS_PER_SIDE_PER_PHASE = 3;
export const MAX_TOTAL_TURNS = 24;

export function withinSideBudget(committedThisSideThisPhase: number): boolean {
  return committedThisSideThisPhase < MAX_TURNS_PER_SIDE_PER_PHASE;
}

export function withinTotalBudget(committedTotal: number): boolean {
  return committedTotal < MAX_TOTAL_TURNS;
}

export interface TurnInput {
  id: string;
  caseId: string;
  index: number;
  phase: Phase;
  role: Role;
  agentName: string;
  text: string;
  citations: string[];
  discarded: boolean;
  createdAt: string;
}

export function buildTurn(input: TurnInput): Turn {
  return TurnSchema.parse({
    id: input.id,
    caseId: input.caseId,
    index: input.index,
    phase: PhaseSchema.parse(input.phase),
    role: RoleSchema.parse(input.role),
    agentName: input.agentName,
    text: input.text,
    citations: input.citations,
    discarded: input.discarded,
    createdAt: input.createdAt,
  });
}

export function buildProceduralTurn(input: {
  id: string;
  caseId: string;
  index: number;
  phase: Phase;
  text: string;
  createdAt: string;
}): Turn {
  return buildTurn({
    id: input.id,
    caseId: input.caseId,
    index: input.index,
    phase: input.phase,
    role: "clerk",
    agentName: "Clerk",
    text: input.text,
    citations: [],
    discarded: false,
    createdAt: input.createdAt,
  });
}
