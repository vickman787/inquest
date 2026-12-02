# Requirements — 001 Tribunal Engine

> Derived from `BUILD-BRIEF.md` §6 (domain model) and §7 (engine design),
> plus session decisions 2026-12-01: jurorCount is a config value shipping at 4
> in both apps; jury votes render as transcript turns.

## Overview

The tribunal engine is a framework-agnostic TypeScript package
(`packages/engine`) that runs an adversarial case: opening → evidence →
examination → deliberation → verdict. It consumes a `CaseRepository`, a
`ModelClient`, an instantiation `TribunalConfig`, and an event callback. It
never imports React, Next.js, or the database driver, and it contains no
domain logic (nothing about leases or CVs).

The engine's data vocabulary is defined once in `packages/contracts` as Zod
schemas: `Case`, `Exhibit`, `Turn`, `Vote`, `Verdict`, and the enums
`CaseType`, `CaseState`, `Phase`, `Role`, `Outcome` (brief §6.1).

## Requirements

### Requirement 1 — Citations are case-scoped (invariant §6.2.1)

The engine shall commit no turn and no finding whose citations reference an
exhibit that does not belong to the same case.

#### Scenario: Model returns a foreign exhibit ID

- **WHEN** a model turn cites an exhibit ID that is not among the case's
  exhibits
- **THEN** the engine drops that ID before committing, and the committed
  turn cites only exhibits of the case

#### Scenario: Finding cites a foreign exhibit ID

- **WHEN** the clerk produces a finding citing an exhibit ID outside the case
- **THEN** the engine rejects the finding and retries per Requirement 9; the
  verdict is never assembled with a foreign citation

### Requirement 2 — Sealed records are immutable (invariant §6.2.2)

The engine shall reject every attempt to update, delete, or re-sign a verdict
with `status = "sealed"`.

#### Scenario: Mutate a sealed verdict

- **WHEN** any write is attempted against a sealed verdict (update, delete,
  re-sign, further turn append on the case)
- **THEN** the operation is rejected with an error, and the stored record is
  byte-identical afterwards

### Requirement 3 — Non-hung verdicts carry findings (invariant §6.2.3)

The engine shall not produce a verdict with `status != "hung"` and an empty
`findings` array.

#### Scenario: Verdict assembled without findings

- **WHEN** a non-hung verdict would be saved with `findings.length === 0`
- **THEN** the engine refuses to save it (the clerk is retried; see
  Requirement 14) and never downgrades the record silently

### Requirement 4 — Every finding cites at least one exhibit (invariant §6.2.4)

The engine shall reject any finding with zero valid citations.

#### Scenario: Clerk emits an uncited finding

- **WHEN** the clerk's output contains `{ text, citations: [] }` for a
  non-hung verdict
- **THEN** the finding is rejected per the citation-enforcement pipeline
  (Requirement 9), never committed

### Requirement 5 — Phases only move forward (invariant §6.2.5)

The engine shall emit phase transitions in non-decreasing order along
`opening → evidence → examination → deliberation → verdict`.

#### Scenario: Out-of-order transition attempted

- **WHEN** any code path would emit a phase earlier than the current one
- **THEN** the transition is rejected by the phase guard

### Requirement 6 — Majority accounting is complete (invariant §6.2.6)

The engine shall guarantee `majority + minority === jurorCount` for every
verdict it saves.

#### Scenario: Tally produces counts

- **WHEN** a verdict is assembled from N votes
- **THEN** `majority` is the winning outcome's count, `minority` is
  `jurorCount - majority`, and their sum equals the config's `jurorCount`

### Requirement 7 — recordHash is canonical and key-order independent (invariant §6.2.7)

The engine shall compute `recordHash` as `sha256(canonicalJson({ case,
exhibits, turns, votes, verdict }))`, where `canonicalJson` sorts object keys
recursively, and shall exclude `recordHash`, `signedAt`, and `signedBy` from
the hash's own input.

#### Scenario: Key-shuffled record

- **WHEN** the same record is serialized with object keys in a different
  order
- **THEN** the digest is identical

### Requirement 8 — Domain model is a single validated vocabulary

The engine shall parse every record crossing its boundaries (repository
reads, model JSON output, config) through the Zod schemas in
`packages/contracts`. No type is redefined elsewhere.

#### Scenario: Malformed model output

- **WHEN** the model returns JSON that fails the turn/vote/verdict schema
- **THEN** the engine treats it as a failed call (Requirement 10), never as
  raw data to use

### Requirement 9 — Citation enforcement pipeline (brief §7.2)

For every model-generated turn the engine shall: validate the model's JSON
against Zod; drop citation IDs not present in the case's exhibits; if
citations are then empty, retry once with a corrective system message naming
the valid exhibit IDs ("You must cite at least one exhibit ID from: E1, E3,
E7. Respond with JSON only."); if it still fails, commit the turn with
`discarded = true` for visible `⚠ uncited` marking. Never silently accept an
uncited claim.

#### Scenario: Model cites nothing

- **WHEN** a model turn returns `citations: []` (or only unknown IDs)
- **THEN** one corrective retry is issued, and on second failure the turn is
  committed with `discarded = true`

#### Scenario: Procedural clerk line

- **WHEN** the engine emits its own config-authored procedural line (e.g.
  "Verdict prepared. Awaiting human signature.")
- **THEN** it is committed with `citations: []`, `discarded: false`, rendered
  as a system line, and never marked `⚠ uncited` (it is not a model claim;
  see design.md "Procedural turns")

### Requirement 10 — Model calls are bounded (brief §7.1)

Each model call shall have a 45s timeout and at most 1 retry. A call that
fails after retry yields no turn, emits an `error` event with a scope, and
the run continues — a single agent failure never aborts the tribunal.

#### Scenario: Model times out

- **WHEN** a model call exceeds 45s twice (initial + retry)
- **THEN** the engine emits `error { scope }`, skips that turn, and the run
  proceeds with the remaining agents

#### Scenario: All jurors fail

- **WHEN** every jury call fails
- **THEN** no votes are saved, and the case ends `hung` (the system never
  invents a verdict)

### Requirement 11 — Run loop is a forward-only state machine (brief §7.1)

The engine shall accept a run only when `case.state === "draft"`; it shall
move the case through `running` (phases opening, evidence, examination) and
`deliberating`, and terminate in `provisional` (verdict saved) or `hung`.
Phases run in order; turns are indexed monotonically; the total turn budget
is 24, with at most 3 turns per side per phase.

#### Scenario: Re-run a non-draft case

- **WHEN** `run` is called on a case whose state is not `draft`
- **THEN** the engine throws before any side effect

#### Scenario: Budgets respected

- **WHEN** a phase would exceed 3 turns for a side, or the run would exceed
  24 total turns
- **THEN** the engine advances to the next phase (or ends the run) without
  issuing the excess call

### Requirement 12 — Roles are independent and adversarial (brief §7.3)

The engine shall build role prompts from config templates: the advocate
argues for the claimant and must cite exhibits; the challenger argues for the
respondent, must cite exhibits, and must attack the weakest citation; each
juror receives the full transcript and exhibits but never another juror's
vote, and votes independently; the clerk offers no opinions and compiles
findings strictly from cited turns, recording dissent verbatim. The N jury
calls run in parallel.

#### Scenario: Jury independence

- **WHEN** jurors are polled
- **THEN** each jury call's input contains the transcript and exhibits and
  zero information about other jurors' votes

### Requirement 13 — Tally rules (brief §7.4)

The engine shall compute the winner as the outcome with the strictly highest
vote count; a tie yields `hung`; a winner whose average confidence is below
0.6 yields `hung`; `hung` sets `case.state = "hung"`.

#### Scenario: Tie

- **WHEN** votes split with no strict maximum (e.g. 2–2)
- **THEN** the result is `hung`

#### Scenario: Low-confidence majority

- **WHEN** an outcome wins on count but its voters' mean confidence < 0.6
- **THEN** the result is `hung`

### Requirement 14 — Verdict assembly and hung shape

On a winning tally the clerk shall compile findings (each with ≥1 valid
citation) and record dissent verbatim from a minority juror when one exists;
the verdict is saved `provisional` and `case.state` becomes `provisional`.
On `hung` the engine shall save a verdict with `status: "hung"`, empty
findings, counts as tallied, and set `case.state = "hung"`. If the clerk
cannot produce a schema-valid cited verdict after its retry, the engine shall
emit `error { scope: "clerk" }` and end the case `hung` rather than invent a
ruling.

#### Scenario: Dissent exists

- **WHEN** the tally has a minority juror
- **THEN** `dissent` carries that juror's rationale verbatim

#### Scenario: Unanimous

- **WHEN** every juror votes the winning outcome
- **THEN** `dissent` is `null`

### Requirement 15 — Engine purity

`packages/engine` shall not import React, Next.js, or the database driver.
All I/O is injected: `CaseRepository`, `ModelClient`, an id generator, an
event callback, and the app's `TribunalConfig`.

#### Scenario: Static purity check

- **WHEN** the engine package's imports are scanned
- **THEN** none resolve to `react`, `next`, the database driver, or any app
  package

### Requirement 16 — Domain lives in config, not code

The engine shall branch on nothing domain-specific. Role labels, juror count,
outcome sets, prompt templates, and procedural copy come from
`TribunalConfig` (validated with Zod at load).

#### Scenario: Second instantiation

- **WHEN** `apps/panel` supplies its config and `apps/deposit` supplies its
  own
- **THEN** the engine code is identical; no `case.type` branch exists inside
  the engine

## Requirement → verification map

| Req | Verified by |
|---|---|
| 1, 4 | PBT-1 citation integrity; unit: citation filter |
| 2 | PBT-3 immutability; unit: seal guard; API 409 (spec 002) |
| 3, 14 | Unit: verdict assembly incl. hung; PBT-1 |
| 5 | PBT-5 phase monotonicity; unit: phase guard |
| 6 | Unit: tally counts; PBT-2 |
| 7 | PBT-4 hash stability; unit: canonicalJson |
| 9 | Unit: enforcement pipeline (retry, corrective message, discarded) |
| 10 | Unit: timeout/retry wrapper with fake clock |
| 11 | Unit: run-loop guards; PBT-5 |
| 13 | PBT-2 tally correctness; PBT-6 hung on low confidence |
| 15 | Static import scan in CI/test run |
| 16 | Engine test suite runs unchanged against both app configs |
