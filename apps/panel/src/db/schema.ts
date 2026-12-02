import {
  boolean,
  customType,
  doublePrecision,
  integer,
  jsonb,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import type { Dissent, Finding } from "@inquest/contracts";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const caseNo = pgSequence("inquest_case_no", { startWith: 1 });

export const cases = pgTable("cases", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  title: text("title").notNull(),
  state: text("state").notNull(),
  claimantName: text("claimant_name").notNull(),
  claimantEmail: text("claimant_email").notNull(),
  respondentName: text("respondent_name").notNull(),
  respondentEmail: text("respondent_email").notNull(),
  promise: text("promise").notNull(),
  actual: text("actual").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  lockedAt: timestamp("locked_at", { withTimezone: true }),
});

export const exhibits = pgTable(
  "exhibits",
  {
    id: text("id").notNull(),
    caseId: text("case_id")
      .notNull()
      .references(() => cases.id),
    label: text("label").notNull(),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    bytes: integer("bytes").notNull(),
    sha256: text("sha256").notNull(),
    excerpt: text("excerpt").notNull(),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull(),
    content: bytea("content").notNull(),
  },
  (t) => [primaryKey({ columns: [t.id, t.caseId] })],
);

export const turns = pgTable(
  "turns",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => cases.id),
    index: integer("index").notNull(),
    phase: text("phase").notNull(),
    role: text("role").notNull(),
    agentName: text("agent_name").notNull(),
    text: text("text").notNull(),
    citations: jsonb("citations").$type<string[]>().notNull(),
    discarded: boolean("discarded").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (t) => [unique("turns_case_index").on(t.caseId, t.index)],
);

export const votes = pgTable(
  "votes",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => cases.id),
    juror: integer("juror").notNull(),
    outcome: text("outcome").notNull(),
    confidence: doublePrecision("confidence").notNull(),
    rationale: text("rationale").notNull(),
    citations: jsonb("citations").$type<string[]>().notNull(),
  },
  (t) => [unique("votes_case_juror").on(t.caseId, t.juror)],
);

export const verdicts = pgTable("verdicts", {
  id: text("id").primaryKey(),
  caseId: text("case_id")
    .notNull()
    .unique()
    .references(() => cases.id),
  outcome: text("outcome").notNull(),
  majority: integer("majority").notNull(),
  minority: integer("minority").notNull(),
  findings: jsonb("findings").$type<Finding[]>().notNull(),
  dissent: jsonb("dissent").$type<Dissent>(),
  status: text("status").notNull(),
  recordHash: text("record_hash"),
  signedBy: text("signed_by"),
  signedAt: timestamp("signed_at", { withTimezone: true }),
});
