import { z } from "zod";
import {
  CaseStateSchema,
  CaseTypeSchema,
  OutcomeSchema,
  PhaseSchema,
  RoleSchema,
} from "./enums.ts";

const IsoDateTime = z.iso.datetime();
const CitationId = z.string().min(1);
const Sha256 = z.string().regex(/^[0-9a-f]{64}$/);

export const CaseSchema = z.strictObject({
  id: z.string().min(1),
  type: CaseTypeSchema,
  title: z.string().min(1),
  state: CaseStateSchema,
  claimantName: z.string().min(1),
  claimantEmail: z.email(),
  respondentName: z.string().min(1),
  respondentEmail: z.email(),
  promise: z.string().min(1),
  actual: z.string().min(1),
  createdAt: IsoDateTime,
  lockedAt: IsoDateTime.nullable(),
});
export type Case = z.infer<typeof CaseSchema>;

export const ExhibitSchema = z.strictObject({
  id: CitationId,
  caseId: z.string().min(1),
  label: z.string().min(1),
  filename: z.string().min(1),
  mimeType: z.string().min(1),
  bytes: z.number().int().min(0),
  sha256: Sha256,
  excerpt: z.string().min(1),
  addedAt: IsoDateTime,
});
export type Exhibit = z.infer<typeof ExhibitSchema>;

export const TurnSchema = z.strictObject({
  id: z.string().min(1),
  caseId: z.string().min(1),
  index: z.number().int().min(0),
  phase: PhaseSchema,
  role: RoleSchema,
  agentName: z.string().min(1),
  text: z.string().min(1),
  citations: z.array(CitationId),
  discarded: z.boolean(),
  createdAt: IsoDateTime,
});
export type Turn = z.infer<typeof TurnSchema>;

export const VoteSchema = z.strictObject({
  id: z.string().min(1),
  caseId: z.string().min(1),
  juror: z.number().int().min(1),
  outcome: OutcomeSchema,
  confidence: z.number().min(0).max(1),
  rationale: z.string().min(1),
  citations: z.array(CitationId),
});
export type Vote = z.infer<typeof VoteSchema>;

export const FindingSchema = z.strictObject({
  text: z.string().min(1),
  citations: z.array(CitationId).min(1),
});
export type Finding = z.infer<typeof FindingSchema>;

export const DissentSchema = z.strictObject({
  juror: z.number().int().min(1),
  text: z.string().min(1),
});
export type Dissent = z.infer<typeof DissentSchema>;

export const VerdictSchema = z.strictObject({
  id: z.string().min(1),
  caseId: z.string().min(1),
  outcome: OutcomeSchema,
  majority: z.number().int().min(0),
  minority: z.number().int().min(0),
  findings: z.array(FindingSchema),
  dissent: DissentSchema.nullable(),
  status: z.enum(["provisional", "sealed", "hung"]),
  recordHash: Sha256.nullable(),
  signedBy: z.string().nullable(),
  signedAt: IsoDateTime.nullable(),
});
export type Verdict = z.infer<typeof VerdictSchema>;
