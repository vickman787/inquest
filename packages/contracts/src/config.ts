import { z } from "zod";
import { CaseTypeSchema, OutcomeSchema } from "./enums.ts";

export const TribunalConfigSchema = z.strictObject({
  caseType: CaseTypeSchema,
  roleLabels: z.strictObject({
    advocate: z.string().min(1),
    challenger: z.string().min(1),
    jury: z.string().min(1),
    clerk: z.string().min(1),
  }),
  jurorCount: z.number().int().min(1).max(12),
  jurorLabel: z
    .string()
    .min(1)
    .refine((v) => v.includes("{n}"), "jurorLabel must contain {n}"),
  outcomes: z
    .array(OutcomeSchema)
    .min(1)
    .refine(
      (v) => new Set(v).size === v.length,
      "outcomes must be unique",
    ),
  prompts: z.strictObject({
    advocate: z.string().min(1),
    challenger: z.string().min(1),
    jury: z.string().min(1),
    clerk: z.string().min(1),
  }),
  proceduralCopy: z.strictObject({
    verdictReady: z.string().min(1),
  }),
});
export type TribunalConfig = z.infer<typeof TribunalConfigSchema>;
