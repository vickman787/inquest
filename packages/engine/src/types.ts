import type {
  Case,
  CaseState,
  Exhibit,
  TribunalConfig,
  TribunalEvent,
  Turn,
  Verdict,
  Vote,
} from "@inquest/contracts";

export interface CaseRepository {
  getCase(id: string): Promise<Case>;
  getExhibits(id: string): Promise<Exhibit[]>;
  appendTurn(turn: Turn): Promise<void>;
  saveVotes(votes: Vote[]): Promise<void>;
  saveVerdict(v: Verdict): Promise<void>;
  updateCaseState(id: string, state: CaseState): Promise<void>;
}

export interface Msg {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ModelRequest {
  system: string;
  messages: Msg[];
  json?: boolean;
}

export interface ModelClient {
  complete(req: ModelRequest): Promise<string>;
}

export interface RunDeps {
  repo: CaseRepository;
  model: ModelClient;
  config: TribunalConfig;
  newId: () => string;
  now: () => string;
  emit: (event: TribunalEvent) => void;
}

export class CaseNotDraftError extends Error {
  constructor(caseId: string) {
    super(`case ${caseId} is not in draft state`);
    this.name = "CaseNotDraftError";
  }
}

export class SealedCaseError extends Error {
  constructor(caseId: string) {
    super(`case ${caseId} is sealed and rejects all further writes`);
    this.name = "SealedCaseError";
  }
}
