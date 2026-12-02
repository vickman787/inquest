import {
  CaseSchema,
  ExhibitSchema,
  TurnSchema,
  VerdictSchema,
  VoteSchema,
  type Case,
  type CaseState,
  type Exhibit,
  type Turn,
  type Verdict,
  type Vote,
} from "@inquest/contracts";
import { SealedCaseError, type CaseRepository } from "./types.ts";
import { mutationActive } from "./mutations.ts";

export class InMemoryCaseRepository implements CaseRepository {
  readonly cases = new Map<string, Case>();
  readonly exhibitsByCase = new Map<string, Exhibit[]>();
  readonly turnsByCase = new Map<string, Turn[]>();
  readonly votesByCase = new Map<string, Vote[]>();
  readonly verdictsByCase = new Map<string, Verdict>();
  readonly stateHistory: CaseState[] = [];

  async getCase(id: string): Promise<Case> {
    const record = this.cases.get(id);
    if (!record) throw new Error(`case not found: ${id}`);
    return CaseSchema.parse(record);
  }

  async getExhibits(id: string): Promise<Exhibit[]> {
    return ExhibitSchema.array().parse(this.exhibitsByCase.get(id) ?? []);
  }

  private assertWritable(caseId: string): void {
    if (mutationActive("no-sealed-guard")) return;
    if (this.verdictsByCase.get(caseId)?.status === "sealed") {
      throw new SealedCaseError(caseId);
    }
    if (this.cases.get(caseId)?.state === "sealed") {
      throw new SealedCaseError(caseId);
    }
  }

  async appendTurn(turn: Turn): Promise<void> {
    this.assertWritable(turn.caseId);
    const parsed = TurnSchema.parse(turn);
    const list = this.turnsByCase.get(parsed.caseId) ?? [];
    list.push(parsed);
    this.turnsByCase.set(parsed.caseId, list);
  }

  async saveVotes(votes: Vote[]): Promise<void> {
    const parsed = VoteSchema.array().parse(votes);
    for (const vote of parsed) this.assertWritable(vote.caseId);
    for (const vote of parsed) {
      const list = this.votesByCase.get(vote.caseId) ?? [];
      list.push(vote);
      this.votesByCase.set(vote.caseId, list);
    }
  }

  async saveVerdict(v: Verdict): Promise<void> {
    this.assertWritable(v.caseId);
    const parsed = VerdictSchema.parse(v);
    this.verdictsByCase.set(parsed.caseId, parsed);
  }

  async updateCaseState(id: string, state: CaseState): Promise<void> {
    const record = this.cases.get(id);
    if (!record) throw new Error(`case not found: ${id}`);
    if (record.state === "sealed") throw new SealedCaseError(id);
    record.state = state;
    this.stateHistory.push(state);
  }
}
