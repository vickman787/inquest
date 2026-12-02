# Kiro Usage

Written as we go, answering the judges' questions: which Kiro surface we used
and how they differed, which custom agents we created, which hooks fired and
what they saved us, how the spec was structured and how spec-driven differed
from vibe coding, what steering changed in the output, whether MCP was used
and why, and which properties PBT caught.

Sections marked *(pending)* are filled at the milestone that performs the
work. Nothing here is decorative: every claim will point at a commit, a file,
or a test run.

## Surfaces used

- **Kiro CLI 3.8.0 (headless, V3 harness)** — installed from the official
  checksum-verified MSI; the owner completed a one-time GitHub sign-in; both
  working sessions after that were driven end-to-end via
  `kiro-cli chat --v3 --no-interactive --trust-all-tools` with precise,
  scope-limited prompts. The CLI shares the workspace `.kiro/`
  configuration, so the steering and specs authored earlier were loaded by
  Kiro itself when its agent ran.
- **Hooks** — all four required by the brief were created by Kiro's agent
  (not hand-written), as `.kiro/hooks/*.json` in the v1 schema. The
  `Stop` typecheck hook fired during the creation session and reported
  clean; the `PostTaskExec` build-log hook is armed for spec-task
  completion; the two `PostFileSave` hooks are scoped by regex to
  `packages/engine` and `packages/contracts`.
- **IDE / Web / Crew** — not used. Crew (available via winget as
  `Amazon.KiroCrew`) is a 24/7 agent daemon and was unnecessary for this
  scope; we chose not to pad the surface list.

## Steering

- `product.md`, `tech.md`, `structure.md` authored from BUILD-BRIEF.md
  §3, §4, §5 before any code, so every subsequent agent session inherits the
  five non-negotiable rules, the stack table, the Zod-at-every-boundary
  convention, and the apps-differ-only-by-config rule as persistent context.
- Steering is expected to change output by removing the two classic hackathon
  failure modes: domain logic leaking into the engine, and acceptance of
  uncited model output. Both are steering-level rules, enforced again by
  specs and tests.

## Spec structure

- Two specs: `001-tribunal-engine` (brief §6–§7, pure engine: schema
  invariants, run loop, citation enforcement, tally, canonical hash) and
  `002-tribunal-ui` (brief §8–§9, HTTP/SSE surface + the five screens).
- Requirements are numbered and written as testable WHEN/THEN scenarios;
  the seven invariants from §6.2 appear as numbered requirements so PBT
  properties can reference them by id.
- tasks.md entries are ordered and independently verifiable — a task is not
  checked off without running the named command and showing output.
- Spec-driven vs. vibe coding: implementation is blocked until the human
  approves the spec (session rule 2), and open questions are asked rather
  than invented (session rule 1).

## Decisions log

- **2026-12-01 — Second instantiation shipped with zero engine changes.**
  `apps/panel` is the deposit app's structure re-identified: its own
  `instantiation.ts` (hire/hold/reject, Committee/Chair, panel prompts) and
  its own copy (Candidate/Hiring manager labels, role-focused intake
  placeholders). `packages/engine` and `packages/contracts` were untouched
  during M4; `packages/ui` gained one optional `partyLabels` presentation
  prop so each app passes its party vocabulary from config — presentation
  configurability, not domain branching. The docket query filters by the
  app's configured case type, so both apps share one Postgres while keeping
  separate dockets.
- **2026-12-01 — CLI id collision caught by the second app.** The first
  panel run crashed on `turns_pkey` — the demo scripts generated
  `ID-001`-style ids that are only unique within one case, and the turns
  primary key is global. The API run route was already safe
  (`crypto.randomUUID`); both CLIs now match it. The definition-of-done
  line "Both apps run from the same engine with no domain branching" was
  only provable by running the second app — and it caught this immediately.

- **2026-12-01 — Browser-driven verification caught two real bugs that green
  tests missed.** (1) The `hung` flag was mis-derived for snapshot-loaded hung
  cases, so the rail showed "Verdict" and the human-ruling banner was absent;
  (2) the SSE `error` listener collided with EventSource's native error
  event — parsing `undefined` crashed the handler, so tribunal error events
  never reached the agent cards. Both fixed and re-verified live against a
  deliberately failing model. This is the argument for screen-level
  verification over compile-only claims.
- **2026-12-01 — Three live verdicts, three different outcomes.** FL-0001
  (CLI, M1): 2–2 → hung. FL-0002 (API+SSE, M2): partial 3–1 → provisional.
  FL-0004 (browser session): refund 4–0 unanimous. FL-0003/FL-0005 (dead
  model): full error cascade → hung 0–4 without aborting. Winner, hung,
  total-failure — all exercised on real infrastructure, not fixtures.
- **2026-12-01 — Intake title field added.** The Case schema requires
  `title` (docket shows "Deposit · Room 4B") but UI-UX's intake mock has no
  title input; a "Case title" field was added to the parties step. Small
  spec-silent gap, flagged here rather than invented silently.
- **2026-12-01 — Stepper simplified to scroll-to-section.** The sticky
  stepper marks section validity and scrolls on click; full wizard-step
  navigation was judged heavier than M2 needs. Noted in case judges compare
  against the "clickable once valid" wording.
- **2026-12-01 — Next dev hot-reloads .env**, discovered mid-verification:
  restoring the real model URL flipped live runs back to the real provider
  without a restart (FL-0004 ran real while the mock was assumed active).
  Noted for future verification planning; production reads env at boot only.

- **2026-12-01 — The first live run went hung, and that is the strongest
  evidence the engine is honest.** The M1 gate run (real model, real
  Postgres) produced a 2–2 jury split and the engine refused to invent a
  verdict: verdict row `hung` with empty findings, dissent recorded
  verbatim, case returned to the docket for human ruling. Product rule 5 was
  exercised by reality, not by a staged fixture. The engine unit suite had
  already pinned the same path (tie → hung) before the live call.
- **2026-12-01 — Repository interface extension, flagged.** The brief's
  5-method `CaseRepository` has no way to persist case-state transitions the
  run loop explicitly performs (§7.1 "set state = running"). Added
  `updateCaseState(id, state)` to the interface (engine `types.ts`) and
  implemented it in both the in-memory and Drizzle repositories. This is a
  mechanical completion of an approved design behavior; it will be listed
  for the owner's review with the alternative (derived state, no column
  updates) explained.
- **2026-12-01 — Exhibit identity decision, flagged.** Exhibit `id` is the
  short citation id ("E1", "E2", …) assigned per case at insert — that is
  what turns cite and what the corrective message lists, matching the
  brief's `E1, E3, E7` examples; `label` is the human title. Spec 002
  design.md §2 note said "label (E1…)" — an erratum to fix at the next spec
  review.

- **2026-12-01 — M0 verification friction, logged honestly.** Three tool-chain
  realities surfaced while proving tasks, each resolved and re-verified with
  shown output: (1) pnpm 12 blocks dependency postinstall scripts —
  `pnpm approve-builds --all`, persisted as `allowBuilds: esbuild` in
  pnpm-workspace.yaml; (2) a typecheck skipped after a schema change was
  caught by the VPS docker build (`pgSequence` option is `startWith`, not
  `start`) — reinforcing the never-complete-without-running rule: run
  `tsc --noEmit` after every change, not once per day; (3) tool-killed
  `next build` runs left `.next` in a state that deadlocked the trace step —
  `rm -rf .next` restored clean builds.
- **2026-12-01 — Standalone output gated.** Next's standalone trace step
  cannot create symlinks on Windows (EPERM), so `output: "standalone"` is
  enabled only via `BUILD_STANDALONE=1` in the VPS Docker build. Local
  builds stay on the default output.
- **2026-12-01 — VPS deployment follows an isolation runbook.** Shared host
  (Janus proxy, STYX, Forma, Ikenga): Inquest writes only under
  `/opt/inquest`, binds loopback only, joins the shared Caddy via backup →
  validate → graceful reload, and its containers run resource-capped with
  `cap_drop ALL` + read-only fs. Neighbor evidence captured before/after:
  all four existing sites byte-identical, ikenga service unchanged, forma's
  pre-existing healthcheck failure shown to predate the work.

- **2026-12-01 — Steering authored first (step 2a).** Content extracted from
  the brief rather than paraphrased from memory, so later sessions cannot
  drift from the graded constraints.
- **2026-12-01 — Open questions surfaced, not invented.** UI-UX.md §9 marks
  three questions open (deliberation visibility, hash display, signature
  modality). Signature-by-typed-name is resolved by brief §8 (`POST /sign`
  takes `{ name }`); hash display resolves to on-demand via brief §9
  ("chips ... reveal filename, date, and hash prefix"). The genuinely
  unspecified parameters (jury size, deliberation rendering, exhibit excerpt
  source, evidence storage/caps, per-app case-type scope) were put to the
  human before spec authoring.
- **2026-12-01 — Conflict noted.** UI-UX microcopy says "No majority after
  five rounds"; the brief's run loop has a single deliberation pass. Per the
  session rule (brief wins on behavior), behavior is single-pass; the
  microcopy will be revised in spec 002 and flagged for approval.
- **2026-12-01 — Human decisions folded into the specs.** Jury = config
  value shipping at 4 in both apps; deliberation renders as juror
  transcript turns (reuses the brief §8 `turn` SSE event — no new event
  type); exhibit excerpts typed at intake (no PDF-parsing library needed);
  exhibit bytes in Postgres, 8 max, 10 MB/file; each app files only its
  own case type.
- **2026-12-01 — Two conflict resolutions applied under the session rule
  (brief wins on behavior).** (1) UI-UX hung microcopy "No majority after
  five rounds" vs the single-pass deliberation loop: copy revised to
  "No majority after deliberation." (2) UI-UX "Markdown and PDF" export vs
  brief §8's `format=md`: PDF omitted, flagged for approval.
- **2026-12-01 — Engine design decisions flagged rather than buried.**
  Hung verdicts still save a `status:"hung"` record with descriptive
  outcome and empty findings; dissent selects the lowest-numbered
  dissenting juror; `recordHash` is computed over the sealed-state view
  excluding `recordHash/signedAt/signedBy`; procedural clerk lines are
  citation-free system turns outside the model-citation pipeline. All four
  await human approval before implementation.
- **Hooks: to be generated by Kiro** (brief §10: let Kiro choose the on-disk
  format) — engine vitest on save, `tsc --noEmit` after task completion,
  build-log append on spec task completion, property suite on contracts
  change. *(pending — M0/M5)*

## Custom agents

*(pending)*

## MCP usage

*(pending)*

## PBT catches

- **2026-12-01 — M5 fast-check suite: six properties, six deliberate
  mutations, all six caught.** The mutations are injected through a single
  `INQUEST_MUTATION` env hook read at call time (`src/mutations.ts`), so
  production behavior is untouched unless a mutation is named:
  `no-citation-filter`, `tally-allow-ties`, `no-sealed-guard`,
  `hash-no-sort`, `phase-scramble`, `no-confidence-gate`. Each mutation test
  proves two things — the property FAILS against the broken implementation,
  and the restored implementation PASSES the same probe. Writing them
  caught three of our own test bugs (un-awaited async rejections; a
  fast-check 32-bit float constraint; and a PBT-6 generator that produced
  ties — which the property correctly rejected, tightening the
  precondition). Plus the earlier M3 catch below, that's **two real
  engine-class bugs** (hash ordering, CLI id uniqueness) and **three test
  bugs** caught by verification rather than review.
- **2026-12-01 — Kiro's own verification session caught a third real bug
  our runs had passed by seed luck.** During the headless spec-verification
  session, Kiro re-ran the engine suite with a fresh fast-check seed and
  PBT-6 failed with `conf: NaN`: `fc.float` emits NaN by default, and
  `NaN < 0.6` evaluates false, so a corrupted-confidence jury would have
  returned a **winner instead of hanging** — the exact "invented verdict"
  the brief forbids. In production the Zod schema blocks NaN today, but the
  engine's confidence gate still had the hole, and an independent
  verification pass found it. Fix: `tally` treats NaN confidence as hung,
  all float generators now carry `noNaN: true` (matching the schema
  domain), and a NaN regression test pins it — suite now 55/55 across two
  consecutive runs. This is the judges' story in one line: spec-driven
  verification through Kiro found a defect that our own repeated runs
  missed, and the property suite now guarantees it stays fixed.
- **2026-12-01 — Hash-stability check caught a real seal bug before the PBT
  suite exists (M3, scripts/verify-hash.mts).** The first implementation
  hashed the case record *before* the seal operation set `case.lockedAt`,
  so the stored digest covered `lockedAt: null` while any recomputation from
  the sealed record saw the locked value — a guaranteed mismatch. Exactly
  the class of failure brief §11 property 4 (hash stability) exists to
  catch. Fix: the seal now runs in one DB transaction, updates the case to
  its sealed state first, hashes the sealed-state view (the brief's three
  exclusions only), and writes the verdict row under a
  `status = 'provisional'` guard. Records sealed after the fix (FL-0002,
  FL-0004, FL-0007) all recompute byte-identically: **stored = computed,
  MATCH**. First item for the judges' "at least one property caught a real
  bug" checklist.

*(pending — each documented as a failing mutation plus the test that caught
it)*
