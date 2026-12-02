import { z } from "zod";
import { OutcomeSchema, PhaseSchema, RoleSchema } from "./enums.ts";

export const TribunalEventSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("phase"), phase: PhaseSchema }),
  z.strictObject({
    type: z.literal("turn"),
    role: RoleSchema,
    text: z.string(),
    citations: z.array(z.string()),
    discarded: z.boolean(),
  }),
  z.strictObject({
    type: z.literal("verdict"),
    outcome: OutcomeSchema,
    majority: z.number().int().min(0),
    minority: z.number().int().min(0),
    status: z.enum(["provisional", "hung"]),
  }),
  z.strictObject({
    type: z.literal("error"),
    scope: z.string().min(1),
    message: z.string().min(1),
  }),
  z.strictObject({ type: z.literal("done") }),
]);
export type TribunalEvent = z.infer<typeof TribunalEventSchema>;
