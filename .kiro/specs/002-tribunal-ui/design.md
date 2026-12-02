# Design — 002 Tribunal UI

> Implements `requirements.md`. Behavior: BUILD-BRIEF.md §8–§9. Appearance:
> `UI-UX.md` + `prototype.html` (authoritative for palette, type, spacing,
> motion).

## 1. App architecture

Both apps are thin: same routes, same pages, same API — different
instantiation config and copy. Everything shared lives in `packages/ui`,
`packages/contracts`, `packages/engine`, and a shared app-kit module
(DB schema, repository, run manager) — kept in a shared location so both
apps import one implementation rather than duplicating it (apps differ only
in config and copy).

```
apps/deposit, apps/panel (identical shape)
  app/(pages)         /, /file, /case/[id], /case/[id]/verdict, /protocol
  app/api/cases/...   route handlers (§3)
  config/instantiation.ts   TribunalConfig + UI copy (labels, outcomes, intake copy)
packages/ui           13 components, one per file
shared (per structure steering) — drizzle schema, CaseRepository impl, run manager
```

Each app's `instantiation.ts` is validated with the `TribunalConfig` Zod
schema at load (a boundary), then handed to engine and UI.

Instantiations:

| | Deposit | Panel |
|---|---|---|
| Roles | Claimant, Respondent, Jury, Clerk | Advocate, Challenger, Committee, Chair |
| Outcomes | refund, partial, forfeit | hire, hold, reject |
| Exhibits | lease, photos, inventory, messages | CV, work sample, interview notes |
| Signature copy | property manager | hiring chair |

## 2. Data layer (Drizzle + Postgres)

| Table | Columns of note |
|---|---|
| `cases` | id (`FL-NNNN`, see §6), type, title, state, claimant/respondent name+email, promise, actual, created_at, locked_at |
| `exhibits` | id, case_id, label (`E1`…), filename, mime_type, bytes (size), sha256, excerpt, added_at, **content (bytea — append-only)** |
| `turns` | id, case_id, index (unique per case), phase, role, agent_name, text, citations (jsonb), discarded, created_at |
| `votes` | id, case_id, juror, outcome, confidence, rationale, citations |
| `verdicts` | id, case_id, outcome, majority, minority, findings (jsonb), dissent (jsonb, null), status, record_hash, signed_by, signed_at |

`CaseRepository` (spec 001 interface) is implemented over these tables with
Zod parsing on every read and write (boundary rule). Sealed-guard at the
repository level too: any write against a sealed case throws before SQL.

Exhibit labels are assigned per case at intake (`E1`, `E2`, … by insert
order) so transcript citations stay short.

## 3. API surface (brief §8)

| Method | Route | Notes |
|---|---|---|
| GET | `/api/cases` | docket: newest first; includes verdict outcome for sealed rows |
| POST | `/api/cases` | multipart: fields + files; Zod-validated; sha256 + size computed server-side; returns created id |
| GET | `/api/cases/:id` | case + exhibits + turns (index order) + votes + verdict |
| POST | `/api/cases/:id/run` | 409 unless draft; starts run manager; returns `{ ok: true }` immediately |
| GET | `/api/cases/:id/stream` | SSE; live-only; `done` closes |
| POST | `/api/cases/:id/sign` | `{ name }`; seals; 409 if sealed; validation error on empty name |
| GET | `/api/cases/:id/export?format=md` | markdown transcript + findings + evidence appendix |

SSE route: Next.js route handler returning a `text/event-stream`
`ReadableStream`. Events are serialized from `TribunalEvent` (contracts) —
shapes are already §8-exact, no translation layer.

## 4. Run manager

Single-process design (one Node host; SSE deployment constraint noted in
tech.md):

- `POST /run` → look up draft case → engine `runTribunal` with
  Drizzle-backed repo, HTTP model client (env-configured), per-case event
  sink. The route returns before awaiting completion; the run holds the
  sink.
- `GET /stream` → subscribes to the case's sink (events from subscription
  onward), heartbeats every 15s to keep proxies from buffering.
- A completed or hung run closes its sink and drops the registration; late
  subscribers hydrate from `GET /api/cases/:id` (state is terminal).
- Process restart mid-run: the case stays `running`/`deliberating` with no
  active sink — treated as an aborted run, surfaced on the docket as
  awaiting attention (manual re-file path documented in README; no auto
  resume — anti-goal: no appeals/re-run machinery).

Model client adapter (app layer, not engine): `fetch` against
`LLM_BASE_URL`/`LLM_API_KEY`/`LLM_MODEL`, OpenAI-compatible chat completions,
`json` mode flag mapped; the engine's `withBounds` wrapper enforces
45s + 1 retry.

## 5. Pages and components

Hydration flow for `/case/:id`: server component fetches the case snapshot;
client component subscribes to `/stream`; events append turns, update
phase/agents; `done` triggers refetch for terminal state.

| Screen | Shared components (packages/ui) |
|---|---|
| Docket | `CaseRow`, `StatusChip` |
| Intake | `Stepper`, `EvidenceDrop` |
| Tribunal | `PhaseRail`, `TranscriptTurn`, `EvidenceChip`, `EvidencePopover`, `AgentCard`, `JumpToLivePill` |
| Verdict | `VerdictSeal`, `FindingItem`, `EvidenceChip` (+ popover), `SignatureField` |
| Protocol | static composition (diagram + table) |

State → chip mapping (Docket, Tribunal): `draft` → OPEN ash ·
`running`/`deliberating` → DELIBERATING seal · `provisional` → awaiting
signature (seal) · `sealed` → SEALED bone (+outcome) · `hung` → HUNG JURY
crimson.

Auto-scroll logic (Transcript): track `isPointerOver`, and "user scrolled
up" = scroll position > (bottom − threshold); follow only when neither;
`JumpToLivePill` visible when not following; click → smooth-scroll to
bottom and resume (instant under reduced-motion).

## 6. Visual system

Tokens (CSS variables, Tailwind v4 theme): `--void #08090A`, `--cell
#101214`, `--bone #EDE7DA`, `--ash #8C8779`, `--rule #2A2C2B`, `--seal
#C7A03A`, `--crimson #B32B2B`. Fonts: Instrument Serif (display, INQUEST +
verdict headlines only), IBM Plex Mono (labels/phases/statuses, 11–13px
uppercase tracked), Inter (body 15–16px / transcript 15px, 1.7 line height).
Surfaces: 1px `--rule` borders only; vignette 8% black at page edges; 3%
noise on panels, never over text; candlelight radial glow
`rgba(199,160,58,0.10)` behind the active agent card only. Crimson reserved
for outcomes/dissent/errors.

Motion budget: typing 18ms/char capped 600ms; phase crossfade 240ms with
the active rule growing 0 → 100%; seal stamp 1.4 → 1.0 with 90ms overshoot +
4% dim; all disabled under `prefers-reduced-motion` (typing instant).

Case ids: `FL-NNNN` (e.g. `FL-0007`) generated from a Postgres sequence at
insert — matches UI-UX/prototype; `Case.id` is that string.

## 7. Accessibility implementation

- Contrast: bone/void and ash/void pairs only for text (AA holds).
- Focus: `:focus-visible` ring 2px `--seal` at 3px offset, never removed.
- Transcript: `aria-live="polite"`, `role="log"`.
- Phase changes: the active phase element gets `role="status"` (screen
  readers announce the new phase).
- Tab order: rail → transcript (turns, chips, popovers) → roster → primary
  action; skip link to transcript on Tribunal.
- Evidence popovers: focusable, Escape-dismissible, `aria-expanded` on the
  chip.
- Reduced motion: single media query kills animations/transitions/typing.

## 8. Export (Markdown)

Rendered server-side from the stored record (no re-running anything):
case header (id, type, parties), promise/actual, transcript grouped by
phase (turns in order; discarded marked `⚠ uncited`), findings with
`[E#]` citations, dissent section when present, evidence appendix
(label, filename, sha256, excerpt). Content-Disposition attachment.

## 9. Decisions and flags

1. **PDF export omitted** (flagged in requirements): brief §8 defines
   `format=md` only.
2. **Hung microcopy** revised to match single-pass deliberation.
3. **Run manager is single-process** — acceptable for a hackathon demo on
   one Node host; documented as a known limit in the README, consistent
   with the SSE deployment note.
4. **Aborted-run recovery is manual** — no re-run machinery (anti-goal:
   no appeals workflow); the brief's 409-on-non-draft stands.
5. **Exhibit content is `bytea` in Postgres, append-only** — the immutability
   claim keeps one durable store.
