CREATE TABLE "cases" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"state" text NOT NULL,
	"claimant_name" text NOT NULL,
	"claimant_email" text NOT NULL,
	"respondent_name" text NOT NULL,
	"respondent_email" text NOT NULL,
	"promise" text NOT NULL,
	"actual" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"locked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "exhibits" (
	"id" text NOT NULL,
	"case_id" text NOT NULL,
	"label" text NOT NULL,
	"filename" text NOT NULL,
	"mime_type" text NOT NULL,
	"bytes" integer NOT NULL,
	"sha256" text NOT NULL,
	"excerpt" text NOT NULL,
	"added_at" timestamp with time zone NOT NULL,
	"content" "bytea" NOT NULL,
	CONSTRAINT "exhibits_id_case_id_pk" PRIMARY KEY("id","case_id")
);
--> statement-breakpoint
CREATE TABLE "turns" (
	"id" text PRIMARY KEY NOT NULL,
	"case_id" text NOT NULL,
	"index" integer NOT NULL,
	"phase" text NOT NULL,
	"role" text NOT NULL,
	"agent_name" text NOT NULL,
	"text" text NOT NULL,
	"citations" jsonb NOT NULL,
	"discarded" boolean NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "turns_case_index" UNIQUE("case_id","index")
);
--> statement-breakpoint
CREATE TABLE "verdicts" (
	"id" text PRIMARY KEY NOT NULL,
	"case_id" text NOT NULL,
	"outcome" text NOT NULL,
	"majority" integer NOT NULL,
	"minority" integer NOT NULL,
	"findings" jsonb NOT NULL,
	"dissent" jsonb,
	"status" text NOT NULL,
	"record_hash" text,
	"signed_by" text,
	"signed_at" timestamp with time zone,
	CONSTRAINT "verdicts_case_id_unique" UNIQUE("case_id")
);
--> statement-breakpoint
CREATE TABLE "votes" (
	"id" text PRIMARY KEY NOT NULL,
	"case_id" text NOT NULL,
	"juror" integer NOT NULL,
	"outcome" text NOT NULL,
	"confidence" double precision NOT NULL,
	"rationale" text NOT NULL,
	"citations" jsonb NOT NULL,
	CONSTRAINT "votes_case_juror" UNIQUE("case_id","juror")
);
--> statement-breakpoint
ALTER TABLE "exhibits" ADD CONSTRAINT "exhibits_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turns" ADD CONSTRAINT "turns_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verdicts" ADD CONSTRAINT "verdicts_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "votes" ADD CONSTRAINT "votes_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;