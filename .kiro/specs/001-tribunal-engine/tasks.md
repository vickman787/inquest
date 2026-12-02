# Tasks — 001 Tribunal Engine

> Ordered; each task independently verifiable. A task is complete only when
> the named command has been run and its output shown. Milestone tags map to
> BUILD-BRIEF.md §12.

- [x] **1.1 [M1] Contracts package: enums + records + config schema**
  Create `packages/contracts` with Zod schemas for `CaseType`, `CaseState`,
  `Phase`, `Role`, `Outcome`, `Case`, `Exhibit`, `Turn`, `Vote`, `Verdict`
  (brief §6.1) and `TribunalConfig`. Export inferred TS types.
  Verify: `pnpm -r tsc --noEmit` clean; `pnpm vitest run packages/contracts`
  (parse tests: valid fixtures parse, invalid reject) green.

- [x] **1.2 [M1] canonicalJson + computeRecordHash**
  `packages/engine/src/hash.ts`. Recursively key-sorted serialization;
  exclusions per design §8.
  Verify: `pnpm vitest run packages/engine` — hash unit tests green
  (key-shuffle invariance, exclusion of recordHash/signedAt/signedBy).

- [x] **1.3 [M1] Citation module**
  `citations.ts`: `filterCitations(ids, exhibits)`, `hasCitation`,
  membership index. 
  Verify: unit tests — unknown IDs dropped, known kept, empty-after-filter
  detection.

- [x] **1.4 [M1] Phase machine**
  `phases.ts`: `PHASE_ORDER`, `canAdvance(from, to)`, guard that throws on
  backward/loop transitions.
  Verify: unit tests incl. backward-transition rejection.

- [x] **1.5 [M1] Tally**
  `tally.ts` per design §6: strict winner, tie → hung, mean confidence
  < 0.6 → hung, majority/minority arithmetic (Req 6).
  Verify: unit tests — 2–2 tie, 3–1 win, low-confidence majority, unanimous,
  zero-votes → hung.

- [x] **1.6 [M1] Bounded model wrapper**
  `model.ts`: `withBounds(model)` — 45s timeout, exactly 1 retry; injected
  clock for tests. Zod-parse of JSON responses happens at call sites per
  use (turn/vote/verdict schemas).
  Verify: unit tests with fake timers — timeout path, retry-then-succeed,
  retry-then-fail surfaces `error` semantics.

- [x] **1.7 [M1] Prompt builder**
  `prompts.ts`: role system prompts from config templates (advocate,
  challenger, jury, clerk per brief §7.3); jury message list = transcript +
  exhibits only (no other votes); corrective citation message (exact text,
  real IDs substituted).
  Verify: snapshot-style unit tests; jury-independence test asserts no vote
  data appears in any jury call input.

- [x] **1.8 [M1] Turn assembly + budgets**
  `turns.ts`: index assignment, per-side per-phase cap 3, total cap 24,
  `discarded` flag, procedural-turn construction (design §9).
  Verify: unit tests — cap enforcement, index monotonicity, procedural turn
  shape.

- [x] **1.9 [M1] Clerk compilation + verdict assembly**
  `clerk.ts`: findings filtering (each ≥1 valid citation), dissent
  extraction (D-dissent), provisional and hung shapes (D-hung), clerk-failure
  → hung path.
  Verify: unit tests — cited findings kept, uncited finding rejected +
  retry, hung shape fields (findings [], majority+minority === jurorCount),
  dissent verbatim, unanimous → null.

- [x] **1.10 [M1] Orchestrator `runTribunal`**
  `run.ts` per design §4: draft-only guard, forward-only phases, parallel
  jury calls, votes-as-turns (D-delib), event emission (phase/turn/verdict/
  error/done), terminal states provisional | hung.
  Verify: full-run integration test with scripted `ModelClient` +
  `InMemoryCaseRepository`: asserts invariants 1,5,6 (Req 1,5,6), event
  sequence, and terminal state; second test drives a chaotic model
  (invalid JSON, timeouts, uncited turns) and asserts the run survives with
  discarded/error events.

- [ ] **1.11 [M1] In-memory repository + headless CLI (M1 gate)**
  `inmemory.ts` (test kit); `apps/deposit/scripts/run-case.ts` — wires the
  Drizzle-backed repository (built in spec 002 task 2.6), real config, real
  model client; writes turns/votes/verdict to Postgres.
  Verify: `pnpm vitest run packages/engine` green; CLI run against local
  Postgres, then SQL query shown listing committed turns/votes/verdict rows
  for the run's case id.

- [x] **1.12 [M5] Property-based test suite**
  fast-check properties 1–6 (design §11) + one mutation check per property
  (deliberately broken implementation → test fails; then restored).
  Verify: `pnpm vitest run packages/engine` — all properties green; mutation
  script run shown failing then passing; catches logged to
  `docs/kiro-usage.md` + `docs/build-log.md`.

- [x] **1.13 [M5] Engine purity guard**
  Static scan (test or lint rule) asserting `packages/engine` imports
  resolve to nothing in { react, next, the drizzle/pg driver, apps/* }.
  Verify: scan test green; a deliberate bad import shown failing it, then
  reverted.

## Dependencies

1.11 requires spec 002 task 2.6 (Drizzle repository) for the DB-backed CLI;
the in-memory portion of 1.11 is independent. 1.12 requires 1.2–1.10.
