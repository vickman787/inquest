# Tasks — 002 Tribunal UI

> Ordered; each independently verifiable — a task is complete only when the
> named command/run has been executed and its output shown. [M0]–[M5] map to
> BUILD-BRIEF.md §12. Task 2.6 is a prerequisite for spec 001 task 1.11.

- [ ] **2.1 [M0] Workspace scaffold**
  Root `package.json` (pnpm workspaces: `apps/*`, `packages/*`), root
  `tsconfig` (strict), `apps/deposit` as a Next.js 15 App Router app with
  Tailwind v4, `.env.example` (empty values), `.gitignore` covering `.env`
  and never covering `.kiro/`, MIT `LICENSE`, git init.
  Verify: `pnpm install` then `pnpm --filter deposit dev` serves the default
  page; `git status` shows `.kiro/` untracked-but-ignored=false.

- [ ] **2.2 [M0] Design tokens + base layout**
  CSS variables from UI-UX §3, fonts (Instrument Serif, IBM Plex Mono,
  Inter), nav (Docket / Protocol) and page shell per prototype: vignette,
  noise, 1px rule borders.
  Verify: dev server renders a page visually matching the prototype shell
  (nav, ground, vignette); `tsc --noEmit` clean.

- [ ] **2.3 [M0] Postgres + Drizzle baseline**
  Drizzle config + client wired to `DATABASE_URL`; migration runner works
  against local Postgres.
  Verify: `pnpm --filter deposit db:migrate` runs a no-op baseline migration
  without error; connection log line shown.

- [ ] **2.4 [M0] One model call returns text**
  Model client adapter (env: `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`);
  a `scripts/model-smoke.ts` printing the model's reply.
  Verify: script run shown printing a real completion; output not
  hardcoded.

- [ ] **2.5 [M0] Deployed hello page**
  Deploy `apps/deposit` to a public Node host (Fly.io/Railway/Render) with
  SSE-compatible runtime; hello page live.
  Verify: public URL returns 200 with the INQUEST shell; URL recorded in
  `docs/build-log.md`.

- [ ] **2.6 [M1] Drizzle schema + CaseRepository implementation**
  Tables per design §2 (`cases`, `exhibits` incl. append-only `bytea`
  content, `turns`, `votes`, `verdicts`); `FL-NNNN` id generation from a
  sequence; repository implementing spec 001's `CaseRepository` with Zod
  parsing on read/write; sealed-guard on writes.
  Verify: migration + repository unit tests (in-memory Postgres or local DB)
  green; sealed-guard test shows a write attempt rejected.

- [ ] **2.7 [M2] Case API: list, create, read**
  `GET /api/cases`, `POST /api/cases` (multipart, caps 8 files / 10 MB,
  typed excerpt per file, ≥1 exhibit, sha256 + bytes computed server-side),
  `GET /api/cases/:id`; 400 with field errors on invalid input.
  Verify: `curl` transcript shown — create with two small files then GET
  the case; oversize/too-many/empty-name cases return 400.

- [ ] **2.8 [M2] Run + SSE stream**
  `POST /api/cases/:id/run` (409 unless draft, returns immediately) and
  `GET /api/cases/:id/stream` emitting the exact §8 event shapes; run
  manager per design §4; heartbeat.
  Verify: curl a live run — events printed in order
  (`phase`, `turn`, …, `verdict`, `done`); second `run` POST returns 409;
  stream closes after `done`.

- [ ] **2.9 [M2] Docket page**
  `CaseRow` + `StatusChip` (76px rows, whole-row hit target, chip colors
  only per spec), counts line, empty state with inline CTA.
  Verify: browser screenshot against a seeded DB covering
  running/sealed/hung rows; keyboard-only traversal of rows shown.

- [ ] **2.10 [M2] Intake page**
  `Stepper` (sticky, clickable once valid), `EvidenceDrop` (count only,
  8 max, 10 MB, typed excerpt per file, inline "Add at least one piece of
  evidence."), parties + claims fields with inline validation, "what
  happens next" rail with all five phases; fixed case type per app.
  Verify: end-to-end manual pass — submit with no evidence shows the inline
  error and sends nothing; a valid submit creates a draft and navigates to
  the case (row visible on the docket).

- [ ] **2.11 [M2] Tribunal page**
  `PhaseRail` (five phases always visible, completed seal, active glow
  rule, `role="status"`), `TranscriptTurn` (typing 18ms/char cap 600ms,
  `aria-live="polite"`), `EvidenceChip` + `EvidencePopover` (filename, date,
  hash prefix; keyboard-reachable, Escape-dismissible), `AgentCard` roster
  with speaking glow + turn counter, `JumpToLivePill` with the
  pointer/scroll-up auto-scroll rules; jury votes render as juror turns;
  discarded turns show `⚠ uncited`.
  Verify: live run watched in browser — phases advance, turns type in,
  auto-scroll pauses on hover/scroll-up and the pill works; chip popover
  reachable and dismissible by keyboard only.

- [ ] **2.12 [M2] Error states**
  Agent failure → crimson-bordered agent card with "retry this turn" (run
  continues); model timeout → skeleton line + "Agent did not answer in
  time."; hung → crimson HUNG marker on the rail, docket flag.
  Verify: scripted model failure (env-forced timeout / invalid JSON) run
  shown in browser with all three states handled, run not aborted.

- [ ] **2.13 [M3] Sign & seal API**
  `POST /api/cases/:id/sign` — `{ name }` Zod-validated; computes
  `recordHash` via the engine hash over the sealed-state view; sets sealed
  state; 409 on sealed or non-draft-terminal states; sealed cases reject
  all writes.
  Verify: curl — sign once (hash returned), sign again → 409, run after
  sealed → 409; SQL shows record byte-identical before/after the 409
  attempts.

- [ ] **2.14 [M3] Verdict page**
  `VerdictSeal` (stamp animation, reduced-motion instant), ruling +
  majority line, `FindingItem` with evidence chips (uncited findings not
  rendered — engine guarantees none exist), dissent in full (ash under
  crimson rule), `SignatureField` + `SIGN & SEAL` gate (disabled until
  typed; inert after; hash line "Sealed. This record can no longer be
  changed."), provisional-vs-sealed state visible, Markdown export link.
  Verify: browser pass on a provisional verdict → sign → sealed rendering
  with hash line; refresh shows sealed persists; hung case renders the
  human-review state, not an invented verdict.

- [ ] **2.15 [M3] Markdown export**
  `GET /api/cases/:id/export?format=md` per design §8.
  Verify: exported file shown — contains all turns by phase (discarded
  marked), findings with citations, dissent, evidence appendix with
  sha256.

- [ ] **2.16 [M4] `apps/panel` instantiation**
  Second app folder, same routes/pages/components, its own
  `instantiation.ts` (hire/hold/reject, committee/chair labels, panel
  copy), no engine or ui changes.
  Verify: both apps run side by side; `git diff packages/` shows zero
  domain edits while adding the app; a panel case runs end to end.

- [ ] **2.17 [M4] Protocol page**
  `roles → rounds → verdict → signature` diagram + instantiation mapping
  table (UI-UX §4.5) in both apps.
  Verify: page renders in both apps with the correct per-app columns.

- [ ] **2.18 [M5] Accessibility + motion audit**
  Contrast pairs, focus rings (2px seal, 3px offset), tab order rail →
  transcript → roster → action, `aria-live`/`role=status`, popover Escape
  dismissal, `prefers-reduced-motion` kills all motion incl. typing.
  Verify: axe run + manual keyboard-only pass documented in
  `docs/build-log.md`; reduced-motion shown in browser emulator.

- [x] **2.19 [M5] End-to-end smoke script**
  Scripted stranger path: file → run → watch stream → sign → export, with
  a seeded model or live model; plus the hung path.
  Verify: script output shown once green; both paths reach a terminal
  state without intervention.
