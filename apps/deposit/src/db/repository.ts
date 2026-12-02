import { createHash } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  CaseListItemSchema,
  CaseSchema,
  ExhibitSchema,
  TurnSchema,
  VerdictSchema,
  VoteSchema,
  type Case,
  type CaseListItem,
  type CaseState,
  type CaseType,
  type Exhibit,
  type Turn,
  type Verdict,
  type Vote,
} from "@inquest/contracts";
import {
  SealedCaseError,
  computeRecordHash,
  type CaseRepository,
} from "@inquest/engine";
import { getDb } from "./client.ts";
import { cases, exhibits, turns, verdicts, votes } from "./schema.ts";

function iso(value: Date): string {
  return value.toISOString();
}

function isoOrNull(value: Date | null): string | null {
  return value === null ? null : iso(value);
}

export class DrizzleCaseRepository implements CaseRepository {
  async getCase(id: string): Promise<Case> {
    const rows = await getDb()
      .select()
      .from(cases)
      .where(eq(cases.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) throw new Error(`case not found: ${id}`);
    return CaseSchema.parse({
      id: row.id,
      type: row.type,
      title: row.title,
      state: row.state,
      claimantName: row.claimantName,
      claimantEmail: row.claimantEmail,
      respondentName: row.respondentName,
      respondentEmail: row.respondentEmail,
      promise: row.promise,
      actual: row.actual,
      createdAt: iso(row.createdAt),
      lockedAt: isoOrNull(row.lockedAt),
    });
  }

  async getExhibits(id: string): Promise<Exhibit[]> {
    const rows = await getDb()
      .select({
        id: exhibits.id,
        caseId: exhibits.caseId,
        label: exhibits.label,
        filename: exhibits.filename,
        mimeType: exhibits.mimeType,
        bytes: exhibits.bytes,
        sha256: exhibits.sha256,
        excerpt: exhibits.excerpt,
        addedAt: exhibits.addedAt,
      })
      .from(exhibits)
      .where(eq(exhibits.caseId, id));
    return ExhibitSchema.array().parse(
      rows.map((row) => ({
        ...row,
        addedAt: iso(row.addedAt),
      })),
    );
  }

  private async assertWritable(caseId: string): Promise<void> {
    const verdictRow = (
      await getDb()
        .select({ status: verdicts.status })
        .from(verdicts)
        .where(eq(verdicts.caseId, caseId))
        .limit(1)
    )[0];
    if (verdictRow?.status === "sealed") throw new SealedCaseError(caseId);
    const caseRow = (
      await getDb()
        .select({ state: cases.state })
        .from(cases)
        .where(eq(cases.id, caseId))
        .limit(1)
    )[0];
    if (caseRow?.state === "sealed") throw new SealedCaseError(caseId);
  }

  async appendTurn(turn: Parameters<CaseRepository["appendTurn"]>[0]): Promise<void> {
    await this.assertWritable(turn.caseId);
    const parsed = TurnSchema.parse(turn);
    await getDb().insert(turns).values({
      id: parsed.id,
      caseId: parsed.caseId,
      index: parsed.index,
      phase: parsed.phase,
      role: parsed.role,
      agentName: parsed.agentName,
      text: parsed.text,
      citations: parsed.citations,
      discarded: parsed.discarded,
      createdAt: new Date(parsed.createdAt),
    });
  }

  async saveVotes(voteList: Vote[]): Promise<void> {
    const parsed = VoteSchema.array().parse(voteList);
    for (const vote of parsed) {
      await this.assertWritable(vote.caseId);
    }
    for (const vote of parsed) {
      await getDb().insert(votes).values({
        id: vote.id,
        caseId: vote.caseId,
        juror: vote.juror,
        outcome: vote.outcome,
        confidence: vote.confidence,
        rationale: vote.rationale,
        citations: vote.citations,
      });
    }
  }

  async saveVerdict(v: Verdict): Promise<void> {
    await this.assertWritable(v.caseId);
    const parsed = VerdictSchema.parse(v);
    await getDb().insert(verdicts).values({
      id: parsed.id,
      caseId: parsed.caseId,
      outcome: parsed.outcome,
      majority: parsed.majority,
      minority: parsed.minority,
      findings: parsed.findings,
      dissent: parsed.dissent,
      status: parsed.status,
      recordHash: parsed.recordHash,
      signedBy: parsed.signedBy,
      signedAt:
        parsed.signedAt === null ? null : new Date(parsed.signedAt),
    });
  }

  async updateCaseState(id: string, state: CaseState): Promise<void> {
    const row = (
      await getDb().select({ state: cases.state }).from(cases).where(eq(cases.id, id)).limit(1)
    )[0];
    if (!row) throw new Error(`case not found: ${id}`);
    if (row.state === "sealed") throw new SealedCaseError(id);
    await getDb().update(cases).set({ state }).where(eq(cases.id, id));
  }

  async createCase(input: {
    type: CaseType;
    title: string;
    claimantName: string;
    claimantEmail: string;
    respondentName: string;
    respondentEmail: string;
    promise: string;
    actual: string;
  }): Promise<Case> {
    const next = await getDb().execute<{ n: string | number }>(
      sql`select nextval('inquest_case_no') as n`,
    );
    const raw = next.rows[0]?.n;
    if (raw === undefined) throw new Error("case number sequence failed");
    const id = `FL-${String(Number(raw)).padStart(4, "0")}`;
    const createdAt = new Date();
    const inserted = await getDb()
      .insert(cases)
      .values({
        id,
        type: input.type,
        title: input.title,
        state: "draft",
        claimantName: input.claimantName,
        claimantEmail: input.claimantEmail,
        respondentName: input.respondentName,
        respondentEmail: input.respondentEmail,
        promise: input.promise,
        actual: input.actual,
        createdAt,
        lockedAt: null,
      })
      .returning();
    const row = inserted[0];
    if (!row) throw new Error("case insert failed");
    return CaseSchema.parse({
      id: row.id,
      type: row.type,
      title: row.title,
      state: row.state,
      claimantName: row.claimantName,
      claimantEmail: row.claimantEmail,
      respondentName: row.respondentName,
      respondentEmail: row.respondentEmail,
      promise: row.promise,
      actual: row.actual,
      createdAt: iso(row.createdAt),
      lockedAt: isoOrNull(row.lockedAt),
    });
  }

  async addExhibit(input: {
    caseId: string;
    label: string;
    filename: string;
    mimeType: string;
    excerpt: string;
    content: Buffer;
  }): Promise<Exhibit> {
    const existing = await getDb()
      .select({ id: exhibits.id })
      .from(exhibits)
      .where(eq(exhibits.caseId, input.caseId));
    const nextNumber = existing.length + 1;
    const id = `E${nextNumber}`;
    const addedAt = new Date();
    const inserted = await getDb()
      .insert(exhibits)
      .values({
        id,
        caseId: input.caseId,
        label: input.label,
        filename: input.filename,
        mimeType: input.mimeType,
        bytes: input.content.length,
        sha256: createHash("sha256").update(input.content).digest("hex"),
        excerpt: input.excerpt,
        addedAt,
        content: input.content,
      })
      .returning({
        id: exhibits.id,
        caseId: exhibits.caseId,
        label: exhibits.label,
        filename: exhibits.filename,
        mimeType: exhibits.mimeType,
        bytes: exhibits.bytes,
        sha256: exhibits.sha256,
        excerpt: exhibits.excerpt,
        addedAt: exhibits.addedAt,
      });
    const row = inserted[0];
    if (!row) throw new Error("exhibit insert failed");
    return ExhibitSchema.parse({
      ...row,
      addedAt: iso(row.addedAt),
    });
  }

  async getVerdict(caseId: string): Promise<Verdict | null> {
    const rows = await getDb()
      .select()
      .from(verdicts)
      .where(eq(verdicts.caseId, caseId))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return VerdictSchema.parse({
      id: row.id,
      caseId: row.caseId,
      outcome: row.outcome,
      majority: row.majority,
      minority: row.minority,
      findings: row.findings,
      dissent: row.dissent,
      status: row.status,
      recordHash: row.recordHash,
      signedBy: row.signedBy,
      signedAt: isoOrNull(row.signedAt),
    });
  }

  async getTurns(caseId: string): Promise<Turn[]> {
    const rows = await getDb()
      .select()
      .from(turns)
      .where(eq(turns.caseId, caseId))
      .orderBy(turns.index);
    return TurnSchema.array().parse(
      rows.map((row) => ({
        id: row.id,
        caseId: row.caseId,
        index: row.index,
        phase: row.phase,
        role: row.role,
        agentName: row.agentName,
        text: row.text,
        citations: row.citations,
        discarded: row.discarded,
        createdAt: iso(row.createdAt),
      })),
    );
  }

  async getVotes(caseId: string): Promise<Vote[]> {
    const rows = await getDb()
      .select()
      .from(votes)
      .where(eq(votes.caseId, caseId))
      .orderBy(votes.juror);
    return VoteSchema.array().parse(
      rows.map((row) => ({
        id: row.id,
        caseId: row.caseId,
        juror: row.juror,
        outcome: row.outcome,
        confidence: row.confidence,
        rationale: row.rationale,
        citations: row.citations,
      })),
    );
  }

  async listDocket(caseType: CaseType): Promise<CaseListItem[]> {
    const rows = await getDb()
      .select({
        id: cases.id,
        type: cases.type,
        title: cases.title,
        state: cases.state,
        claimantName: cases.claimantName,
        respondentName: cases.respondentName,
        outcome: verdicts.outcome,
        createdAt: cases.createdAt,
      })
      .from(cases)
      .leftJoin(verdicts, eq(verdicts.caseId, cases.id))
      .where(eq(cases.type, caseType))
      .orderBy(desc(cases.createdAt));
    return CaseListItemSchema.array().parse(
      rows.map((row) => ({
        ...row,
        outcome: row.outcome ?? null,
        createdAt: iso(row.createdAt),
      })),
    );
  }

  async sealVerdict(input: {
    caseId: string;
    name: string;
    signedAt: string;
  }): Promise<Verdict> {
    const caseRecord = await this.getCase(input.caseId);
    const existing = await this.getVerdict(input.caseId);
    if (caseRecord.state === "sealed" || existing?.status === "sealed") {
      throw new SealedCaseError(input.caseId);
    }
    if (caseRecord.state !== "provisional" || existing?.status !== "provisional") {
      throw new Error(
        `case ${input.caseId} is ${caseRecord.state}; only a provisional verdict can be sealed`,
      );
    }

    const exhibits = await this.getExhibits(input.caseId);
    const turns = await this.getTurns(input.caseId);
    const votes = await this.getVotes(input.caseId);

    const sealedAt = new Date(input.signedAt);

    const sealed = await getDb().transaction(async (tx) => {
      const caseUpdated = await tx
        .update(cases)
        .set({ state: "sealed", lockedAt: sealedAt })
        .where(
          and(eq(cases.id, input.caseId), eq(cases.state, "provisional")),
        )
        .returning();
      const caseRow = caseUpdated[0];
      if (!caseRow) throw new SealedCaseError(input.caseId);

      const sealedCase = CaseSchema.parse({
        id: caseRow.id,
        type: caseRow.type,
        title: caseRow.title,
        state: caseRow.state,
        claimantName: caseRow.claimantName,
        claimantEmail: caseRow.claimantEmail,
        respondentName: caseRow.respondentName,
        respondentEmail: caseRow.respondentEmail,
        promise: caseRow.promise,
        actual: caseRow.actual,
        createdAt: iso(caseRow.createdAt),
        lockedAt: isoOrNull(caseRow.lockedAt),
      });

      const recordHash = computeRecordHash({
        case: sealedCase,
        exhibits,
        turns,
        votes,
        verdict: existing,
      });

      const verdictUpdated = await tx
        .update(verdicts)
        .set({
          status: "sealed",
          recordHash,
          signedBy: input.name,
          signedAt: sealedAt,
        })
        .where(
          and(
            eq(verdicts.caseId, input.caseId),
            eq(verdicts.status, "provisional"),
          ),
        )
        .returning();
      const verdictRow = verdictUpdated[0];
      if (!verdictRow) throw new SealedCaseError(input.caseId);

      return VerdictSchema.parse({
        id: verdictRow.id,
        caseId: verdictRow.caseId,
        outcome: verdictRow.outcome,
        majority: verdictRow.majority,
        minority: verdictRow.minority,
        findings: verdictRow.findings,
        dissent: verdictRow.dissent,
        status: verdictRow.status,
        recordHash: verdictRow.recordHash,
        signedBy: verdictRow.signedBy,
        signedAt: isoOrNull(verdictRow.signedAt),
      });
    });

    return sealed;
  }
}
