# Requirements — 002 Tribunal UI

> Derived from `BUILD-BRIEF.md` §8 (API surface) and §9 (UI requirements).
> Appearance rules come from `UI-UX.md` and `prototype.html`; behavior comes
> from the brief. Session decisions 2026-12-01: exhibit bytes in Postgres,
> max 8 exhibits, 10 MB/file; excerpts typed at intake; each app files only
> its own case type; jury votes render as transcript turns.

## Overview

Two Next.js 15 App Router applications (`apps/deposit`, `apps/panel`) built
from shared `packages/ui` components and the shared API/DB layer. Screens:
Docket `/`, Intake `/file`, Tribunal `/case/:id`, Verdict `/case/:id/verdict`,
Protocol `/protocol`. Both apps import the same engine (spec 001).

## A. API requirements (brief §8)

### Requirement 1 — Docket list

`GET /api/cases` shall return the docket: cases with id, type, title,
parties, state, verdict outcome where present, ordered newest first.

#### Scenario: Empty docket

- **WHEN** no cases exist
- **THEN** the response is an empty list (the screen shows the empty state)

### Requirement 2 — Create draft case with uploads

`POST /api/cases` (multipart) shall create a `draft` case with parties,
promise, actual, and exhibit files. Validation, all server-side (Zod):
case fields per the `Case` schema; at least one exhibit ("Add at least one
piece of evidence."); at most 8 exhibits, each ≤ 10 MB, mime among image /
PDF / text; a typed excerpt per file; the app's fixed case type (each app
files only its own type — deposit in `apps/deposit`, panel in `apps/panel`).
The server computes `sha256` and `bytes` itself; it never trusts client
metadata. File bytes are stored in Postgres alongside the record.

#### Scenario: Oversize or too many files

- **WHEN** a file exceeds 10 MB or the upload exceeds 8 files
- **THEN** the request is rejected with a field-level validation error, and
  no case or exhibit is persisted

#### Scenario: Ninth exhibit on a full case

- **WHEN** a case already has 8 exhibits and a ninth is uploaded
- **THEN** the request is rejected with the same validation error

### Requirement 3 — Read a case

`GET /api/cases/:id` shall return the full case: record, exhibits,
turns (in index order, including discarded ones), votes, and verdict if
present.

### Requirement 4 — Start the tribunal

`POST /api/cases/:id/run` shall start the tribunal and return immediately
(HTTP response does not wait for the run). If the case state is not
`draft`, it shall reject with 409. Run progress is delivered only via the
stream (Requirement 5); persistence happens as the engine commits.

#### Scenario: Re-run

- **WHEN** `run` is posted twice
- **THEN** the second call returns 409 (state is not draft)

### Requirement 5 — Live stream (SSE)

`GET /api/cases/:id/stream` shall emit Server-Sent Events with these exact
shapes (brief §8):

```
event: phase   data: {"phase":"evidence"}
event: turn    data: {"role":"challenger","text":"...","citations":["E7"],"discarded":false}
event: verdict data: {"outcome":"refund","majority":3,"minority":1,"status":"provisional"}
event: error   data: {"scope":"jury","message":"..."}
event: done    data: {}
```

The stream is live-only: past turns are fetched via `GET /api/cases/:id`,
then the client subscribes. On `done` the stream closes. A hung run emits
`verdict` with `"status":"hung"` then `done`.

#### Scenario: Client joins mid-run

- **WHEN** the stream is opened after turns have committed
- **THEN** the client hydrates the transcript from `GET /api/cases/:id` and
  receives subsequent events live without gaps in rendered order

### Requirement 6 — Sign & seal

`POST /api/cases/:id/sign` with `{ name }` shall seal the record: set
`signedBy`, `signedAt`, compute `recordHash` (engine's canonical hash), set
verdict `status = "sealed"`, case `state = "sealed"`. If already sealed it
shall reject with 409. Sealed cases reject all further writes — sign, run,
or any mutation — with 409.

#### Scenario: Double sign

- **WHEN** sign is posted twice
- **THEN** the second returns 409 and the stored record is unchanged

#### Scenario: Empty name

- **WHEN** `{ name: "" }` is posted
- **THEN** the request is rejected with a validation error (the UI keeps the
  button disabled anyway)

### Requirement 7 — Export

`GET /api/cases/:id/export?format=md` shall return the full record as
Markdown: case header, parties, promise/actual, transcript (phases and
turns, discarded turns marked `⚠ uncited`), findings with citations, dissent
when present, and an evidence appendix (label, filename, sha256, excerpt).

### Requirement 8 — Zod at every HTTP boundary

Every request body, multipart field, and response payload shall be parsed
through `packages/contracts` schemas. Validation failures return 400 with
field-specific messages the intake can render inline.

### Requirement 9 — Exhibit durability

Exhibit bytes shall live in Postgres (a bytes column on the exhibits table,
written once at intake); `sha256` is computed and stored server-side and is
never updatable. Exhibit records are append-only.

## B. Screen requirements (brief §9; appearance per UI-UX.md)

### Requirement 10 — Docket `/`

- Case rows 76px tall; the entire row is one hit target navigating to the
  case (running/provisional) or its verdict (sealed/hung).
- Status chips use only the specified colors: `OPEN` ash · `DELIBERATING`
  seal · `SEALED` bone · `HUNG JURY` crimson; sealed rows also show the
  outcome.
- Counts line ("14 cases · 3 awaiting signature").
- Empty state: "No cases yet. Open the first one." with the CTA inline.

#### Scenario: States visible at a glance

- **WHEN** the docket lists a running, a sealed, and a hung case
- **THEN** each chip color is exactly per spec and no other element is red

### Requirement 11 — Intake `/file`

- Four steps: `01 CASE TYPE`, `02 PARTIES`, `03 CLAIMS`, `04 REVIEW` —
  sticky stepper; steps clickable once valid; current step marked.
- Case type is fixed per app (shown as the selected type, not a choice).
- Parties: claimant and respondent, name + email each.
- Claims: promise and actual.
- Evidence drop: accepts image/PDF/text; shows a count ("3 of 8 attached"),
  never thumbnails; each file gets a typed excerpt line; at least one
  exhibit required; 8 max; 10 MB per file, validated inline.
- Validation is inline and specific (e.g. "Add at least one piece of
  evidence.").
- Right rail (desktop): "What happens next" listing all five phases with
  one line each.
- On submit: POST creates the draft and navigates to the case.

#### Scenario: Submit without evidence

- **WHEN** the filer presses submit with zero files
- **THEN** the inline evidence error appears and no request is sent

### Requirement 12 — Tribunal `/case/:id` (centerpiece)

- Desktop: phase rail, transcript, agent roster on screen simultaneously;
  mobile: stacks with the rail above the transcript.
- Phase rail (left): five phases always visible; completed filled seal;
  active phase marked with glow rule; future at 40% opacity; active
  announced via `role="status"`; a crimson `HUNG` marker replaces the
  verdict phase marker when hung.
- Transcript (center): newest at bottom; `aria-live="polite"`; turns type
  in at 18ms/char capped at 600ms/turn; auto-scrolls unless the pointer is
  over it or the user has scrolled up — then a "jump to live" pill appears.
- Jury deliberation renders as juror transcript turns (rationale + citations)
  during the deliberation phase; per session decision, votes-as-turns.
- Discarded turns show the `⚠ uncited` marker.
- Right rail: agent roster with live dots; the speaking agent gets the
  candlelight glow (`rgba(199,160,58,0.10)`); turn counter at base.
- Evidence chips `[E3]` inline in ash; keyboard-focusable; hover/focus
  reveals a popover with filename, date, and hash prefix; popover is
  focusable and dismissible with Escape.
- Error states, none of which abort the page: agent failure → the agent
  card goes crimson-bordered with "retry this turn"; model timeout →
  skeleton line with "Agent did not answer in time. Retry or continue
  with 3 of 4."; hung → crimson marker, case flagged on the docket for
  human review.

#### Scenario: Scroll behavior

- **WHEN** the user scrolls up during a live run
- **THEN** auto-scroll stops, the jump pill appears, and clicking it
  resumes following

### Requirement 13 — Verdict `/case/:id/verdict`

- The seal (`SEALED`, crimson, the only large crimson element) stamps in on
  load: scale 1.4 → 1.0 with a single 90ms overshoot, then a 4% screen dim;
  instant under `prefers-reduced-motion`.
- Ruling headline + majority line (`REFUND · 3–1`).
- Findings listed; each cites at least one exhibit rendered as evidence
  chips; a finding without a citation is not rendered.
- Dissent shown in full when present — ash text under a crimson rule,
  labeled "Dissent — Juror N"; never suppressed.
- Signature: `SIGN & SEAL` disabled until a name is typed; after signing
  the button becomes inert and the hash line appears ("Sealed. This record
  can no longer be changed." + record hash).
- Export button (Markdown) linking to Requirement 7.
- Provisional vs sealed is visible: the page states "sealed pending
  signature" until signed.

#### Scenario: Signature gate

- **WHEN** the page loads with a provisional verdict
- **THEN** the button is disabled with an empty name field; typing any name
  enables it; clicking seals via Requirement 6 and the page re-renders
  sealed with no further write path

### Requirement 14 — Protocol `/protocol`

Shows the engine as a diagram — `roles → rounds → verdict → signature` —
and a table mapping both instantiations (Deposit, Panel) onto the same
primitives: roles, exhibits, outcomes, signature. A judge must understand
the template claim in fifteen seconds.

### Requirement 15 — Accessibility and motion (UI-UX §6)

- Body contrast WCAG AA (`--bone` on `--void` ≈ 14.8:1; `--ash` ≈ 5.3:1).
- Transcript `aria-live="polite"`; phase changes announced via
  `role="status"`.
- Full keyboard path: tab order left rail → transcript → right rail →
  primary action; evidence popovers reachable and dismissible by keyboard.
- Focus ring 2px `--seal` at 3px offset, never removed.
- All motion (typing, crossfades, seal stamp) disabled under
  `prefers-reduced-motion`; typing becomes instant.
- Phase advance: 240ms crossfade.

### Requirement 16 — Microcopy

Fixed strings (UI-UX §7), with one revision: hung copy becomes
"No majority after deliberation. This case needs a human ruling." —
UI-UX said "after five rounds", but the brief's run loop has a single
deliberation pass, and the brief wins on behavior (flagged for approval).

| Moment | Copy |
|---|---|
| Empty docket | No cases yet. Open the first one. |
| Intake, missing evidence | Add at least one piece of evidence. |
| Agent failure | This agent did not answer. Retry the turn, or continue with the others. |
| Hung jury | No majority after deliberation. This case needs a human ruling. |
| Awaiting signature | The tribunal has ruled. Only a person can seal it. |
| After signing | Sealed. This record can no longer be changed. |

### Requirement 17 — Shared UI package

All components live in `packages/ui`, one component per file, and are
consumed unchanged by both apps: `CaseRow`, `StatusChip`, `PhaseRail`,
`AgentCard`, `TranscriptTurn`, `EvidenceChip`, `EvidencePopover`,
`VerdictSeal`, `FindingItem`, `SignatureField`, `Stepper`, `EvidenceDrop`,
`JumpToLivePill`. Apps differ only in config and copy (instantiation config
per spec 001; nav labels per UI-UX IA).

## Flagged for approval

1. **PDF export omitted** — UI-UX mentions "Markdown and PDF", but brief §8
   defines only `format=md`. Implementing md only; PDF would be a new
   feature past the API spec.
2. **Hung microcopy revision** (Requirement 16) — per the brief-wins rule.
