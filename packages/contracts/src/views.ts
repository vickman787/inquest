import { z } from "zod";
import { CaseStateSchema, CaseTypeSchema, OutcomeSchema } from "./enums.ts";
import {
  CaseSchema,
  ExhibitSchema,
  TurnSchema,
  VerdictSchema,
  VoteSchema,
} from "./records.ts";

const IsoDateTime = z.iso.datetime();

export const CaseListItemSchema = z.strictObject({
  id: z.string().min(1),
  type: CaseTypeSchema,
  title: z.string().min(1),
  state: CaseStateSchema,
  claimantName: z.string().min(1),
  respondentName: z.string().min(1),
  outcome: OutcomeSchema.nullable(),
  createdAt: IsoDateTime,
});
export type CaseListItem = z.infer<typeof CaseListItemSchema>;

export const CaseDetailSchema = z.strictObject({
  case: CaseSchema,
  exhibits: z.array(ExhibitSchema),
  turns: z.array(TurnSchema),
  votes: z.array(VoteSchema),
  verdict: VerdictSchema.nullable(),
});
export type CaseDetail = z.infer<typeof CaseDetailSchema>;

export const ExhibitFileSchema = z.strictObject({
  filename: z.string().min(1),
  mimeType: z
    .string()
    .refine(
      (v) =>
        v.startsWith("image/") ||
        v === "application/pdf" ||
        v.startsWith("text/"),
      "Accepted exhibit types: images, PDF, text",
    ),
  excerpt: z.string().min(1).max(500),
});
export type ExhibitFile = z.infer<typeof ExhibitFileSchema>;

export const CreateCaseFormSchema = z.strictObject({
  title: z.string().min(1).max(120),
  claimantName: z.string().min(1).max(120),
  claimantEmail: z.email(),
  respondentName: z.string().min(1).max(120),
  respondentEmail: z.email(),
  promise: z.string().min(1).max(2000),
  actual: z.string().min(1).max(2000),
  exhibits: z
    .array(ExhibitFileSchema)
    .min(1, "Add at least one piece of evidence.")
    .max(8, "At most 8 exhibits can be attached."),
});
export type CreateCaseForm = z.infer<typeof CreateCaseFormSchema>;
