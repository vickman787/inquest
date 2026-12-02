import { z } from "zod";

export const CaseTypeSchema = z.enum(["deposit", "panel"]);
export type CaseType = z.infer<typeof CaseTypeSchema>;

export const CaseStateSchema = z.enum([
  "draft",
  "running",
  "deliberating",
  "provisional",
  "sealed",
  "hung",
]);
export type CaseState = z.infer<typeof CaseStateSchema>;

export const PhaseSchema = z.enum([
  "opening",
  "evidence",
  "examination",
  "deliberation",
  "verdict",
]);
export type Phase = z.infer<typeof PhaseSchema>;

export const RoleSchema = z.enum(["advocate", "challenger", "jury", "clerk"]);
export type Role = z.infer<typeof RoleSchema>;

export const OutcomeSchema = z.enum([
  "refund",
  "partial",
  "forfeit",
  "hire",
  "hold",
  "reject",
]);
export type Outcome = z.infer<typeof OutcomeSchema>;
