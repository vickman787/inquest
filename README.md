<div align="center">

<img src="docs/brand/logo-seal.svg" alt="Inquest seal" width="96" />

# Inquest

**Four agents argue. A jury decides. A person seals it.**

A dispute tribunal where every turn and every finding must cite an exhibit, a
jury of four reaches a majority verdict, and nothing is real until a human
signs it. Sealed records are immutable.

[Live app](https://inquest.verdiktlabs.site) · [Second instantiation](https://panel.verdiktlabs.site) · [Product tour](#product-tour) · [How it works](#how-it-works) · [Record integrity](#record-integrity) · [Verification](#verification) · [Run locally](#run-locally) · [Documentation](#documentation)

</div>

Inquest runs a tribunal for a dispute. Independent AI agents argue in
adversarial roles, a neutral clerk compiles findings of fact, a jury of four
deliberates on the record, and a human registrar signs the verdict. Every
advocate turn must cite the exhibits it relies on, uncited turns are discarded,
and the sealed record carries a content hash. The engine is pure, shared
TypeScript, and it powers two separate applications from the same code.

![The Inquest docket showing a sealed refund case filed on the live site](docs/screenshots/docket.jpeg)

## At a glance

| Area | Implementation |
| --- | --- |
| Workflow | File a case with promise, actual outcome and exhibits, watch the tribunal live, review the verdict, sign and seal, export |
| Phases | Opening, evidence, examination, deliberation, verdict, streamed to the browser over SSE |
| Roles | Claimant and respondent advocates, a neutral clerk, four independent jurors |
| Citations | Every committed turn cites exhibit IDs; uncited turns are discarded and shown as struck |
| Jury | Four jurors deliberate as transcript turns; majority required; no majority records a hung verdict |
| Human control | A named registrar signs the verdict; one signature only; hung verdicts refuse signature |
| Integrity | SHA 256 record hash over the sealed state view; exhibit hashes in the export |
| Instantiations | Deposit disputes (refund, partial, forfeit) and hiring panels (hire, hold, reject) from one engine |
| AI | Any OpenAI compatible chat completions endpoint, configured per environment |
| Storage | Postgres 17 via Drizzle, exhibit bytes stored in the database, max 8 files of 10 MB each |
| Hosting | Vultr VM, Docker Compose, Caddy HTTPS |
| License | [MIT](LICENSE) |

## Product tour

These are captures of the live applications. The case shown was filed through
the production intake form by the committed end to end smoke script with
fictional parties, then argued, deliberated and sealed by the real system end
to end. Nothing on the live site is hand edited.

### The docket

Open cases appear on the docket with their state. A case moves from filed to
provisional when the jury reports, and to sealed when a registrar signs.

![Docket listing case FL 0001 as sealed with outcome refund](docs/screenshots/docket.jpeg)

### The tribunal transcript

During the run the page shows the five phases, the four agents with their
state, and each turn as it lands. Advocates cite exhibits inline; the citations
link to the evidence appendix. Discarded uncited turns stay visible as struck
entries, so nothing silently disappears from the record.

![Tribunal transcript for FL 0001 with phases rail, agents panel and cited advocate turns](docs/screenshots/tribunal.jpeg)

### The verdict, sign and seal

The jury reports an outcome with a majority count and findings of fact. Each
finding cites the exhibits that support it. A registrar types their name to
seal. After sealing the record hash appears and the sign button is gone; a
second signature attempt is refused by the API.

![Sealed verdict page showing refund, 4 0 majority, two cited findings, signer and record hash](docs/screenshots/verdict.jpeg)

### Two apps, one engine

The second instantiation, the panel, is a hiring committee tribunal over the
same engine and contracts package, with its own labels, its own outcomes
(hire, hold, reject) and its own docket. It runs as a separate app and
database schema on the same VM, which is the working proof that the engine is
genuinely case type agnostic.

![The panel app docket, the second instantiation of the same engine](docs/screenshots/panel.jpeg)

### The protocol

The protocol page states the rules of the tribunal in plain language: who
argues, who deliberates, what counts as evidence, what a seal means.

![Protocol page describing the tribunal rules](docs/screenshots/protocol.jpeg)

## How it works

1. **File a case.** The claimant's promise, the actual outcome, and up to 8
   exhibits, each with a typed excerpt taken at intake. The excerpt is what
   agents may quote.
2. **Run the tribunal.** The engine drives five phases. The claimant opens, the
   respondent answers, both examine the evidence, the clerk compiles findings
   of fact from cited turns only, and four jurors deliberate as transcript
   turns.
3. **The jury reports.** Each juror picks one outcome with a confidence and a
   reason. A majority records a provisional verdict with cited findings; the
   lowest numbered dissenting juror's dissent is preserved.
4. **A human seals.** The registrar signs by name. The record hash is computed
   over the sealed state view and stored. The case is immutable from then on,
   and the API refuses any second signature.
5. **Export.** The full record exports as markdown: transcript with
   citations, verdict, dissent, evidence appendix with exhibit hashes, and the
   signer line.

## Record integrity

- **Cited or silent.** The engine discards any advocate or juror turn without
  an exhibit citation. Discards are shown, never hidden.
- **Majority or hung.** With four jurors a verdict needs a majority. No
  majority records a hung verdict with status `hung`; the case cannot be
  signed and the API returns 409 on signature attempts.
- **Seal means sealed.** Signing stores a SHA 256 hash over the sealed state
  view of the record. Sealed cases refuse mutation, including a repeated
  signature.
- **Exhibits are hashed.** The markdown export carries each exhibit's SHA 256,
  so the evidence a verdict relied on can be independently checked.

## Verification

The engine is a pure package with no database or network access, which makes
the hard claims testable:

- **55 engine tests**, including 6 property based properties (fast check) and
  6 mutation checks that assert specific code changes break specific tests.
- **A purity guard** test that fails the build if the engine imports anything
  impure.
- **10 contracts tests** covering the zod schemas that are the protocol's
  source of truth.
- **An end to end smoke script** (`apps/deposit/scripts/e2e-smoke.mts`) that
  drives the full stranger path against a running server: create, run, verify
  the stream (phase order, turn citations, verdict shape), sign, verify the
  refusal of a second signature, and verify the export. It has a happy path
  and a hung path (driven by a failing model endpoint).
- **A contrast audit script** for the interface palette.

The property tests earned their keep: they caught three real defects during
the build, an ordering bug in the record hash, duplicate turn identifiers from
the CLI driver, and a NaN confidence that slipped past the hung jury gate. All
three are documented with their failing properties in `docs/build-log.md`.

Useful commands:

```bash
pnpm -r typecheck                      # all packages
pnpm --filter @inquest/engine test     # 55 engine tests
pnpm --filter @inquest/contracts test  # 10 contracts tests
node --env-file=.env scripts/e2e-smoke.mts http://localhost:3000 --hung
```

## Kiro

This project was built spec first with Kiro. The `.kiro/` directory in this
repo contains:

- **Steering** (`product.md`, `tech.md`, `structure.md`) that every session
  inherits.
- **Two numbered specs** with requirements, design and task lists
  (`001-tribunal-engine`, `002-tribunal-ui`), ticked only after the
  verification command for each task was shown green.
- **Four hooks** created by Kiro's own agent: engine tests on save for engine
  files, property tests on save for contracts files, a typecheck on stop, and
  a build log reminder on task completion.
- **A headless Kiro verification session** that re-ran the property suite with
  a fresh seed and surfaced the NaN confidence defect described above.

`docs/kiro-usage.md` is the judge facing write up of what was used and what it
caught.

## Architecture

```mermaid
flowchart TD
    B[Browser] --> C[Caddy HTTPS]
    subgraph VM[Vultr VM, Docker Compose]
        C --> D[Next.js deposit app]
        C --> P[Next.js panel app]
        D --> DB[(Postgres 17)]
        P --> DB
    end
    D --> E["@inquest/engine (in process, pure)"]
    P --> E
    E --> M[OpenAI compatible model API]
    R[Human registrar] -->|sign and seal| D
```

- `packages/contracts` holds the zod schemas for every event, record and view.
  Both apps and the engine validate against the same schemas.
- `packages/engine` implements the tribunal as a pure state machine: given a
  config (labels, outcomes, prompts) and a model adapter, it produces the
  event stream. It knows nothing about HTTP or Postgres.
- `packages/ui` holds the shared tribunal components both apps render.
- `apps/deposit` and `apps/panel` are two Next.js instantiations that differ
  only in their `TribunalConfig` and environment.
- Streaming uses server sent events; the run manager persists every event so
  a refresh or a reconnect lands on the same record.

## Run locally

Requires Node.js 24+ and pnpm 12.

```bash
pnpm install
docker compose up -d                   # Postgres 17 on 127.0.0.1:5432
cp apps/deposit/.env.example apps/deposit/.env
pnpm --filter @inquest/deposit db:migrate
pnpm dev:deposit                       # http://localhost:3000
```

Fill in the `.env`: `DATABASE_URL` (the compose defaults are
`postgresql://inquest:inquest@127.0.0.1:5432/inquest`), plus `LLM_BASE_URL`,
`LLM_API_KEY` and `LLM_MODEL` for any OpenAI compatible endpoint. Keep secrets
out of Git; only `.env.example` templates are committed.

To run the second instantiation against the same database:

```bash
cp apps/panel/.env.example apps/panel/.env
pnpm --filter @inquest/panel exec next dev -p 3001
```

Drive a full case without the browser:

```bash
cd apps/deposit
node --env-file=.env scripts/e2e-smoke.mts http://localhost:3000
```

## Deployment

The live site runs on a small Vultr VM with Docker Compose: Postgres, both
Next.js apps and Caddy, which terminates HTTPS with automatically issued
Let's Encrypt certificates for `inquest.verdiktlabs.site` and
`panel.verdiktlabs.site`. Images are built on the box from the same repo with
parameterized Dockerfiles, and migrations run as a one shot container.
`deploy/vps/` has the full stack definition and `docs/vps-deploy.md` walks
through the whole procedure, including the neighbor isolation evidence from
the shared host considered before choosing a dedicated VM.

## Repository layout

```text
apps/deposit/         Deposit dispute tribunal (Next.js)
apps/panel/           Hiring panel tribunal (Next.js)
packages/engine/      Pure tribunal state machine and its 55 tests
packages/contracts/   Zod schemas for events, records and views
packages/ui/          Shared tribunal interface components
deploy/vps/           Production Dockerfiles, compose stack, Caddyfile
.kiro/                Steering, two specs with task lists, four hooks
docs/                 Build log, Kiro write up, deploy guide, brand, screenshots
```

## Documentation

| Document | Contents |
| --- | --- |
| [Build log](docs/build-log.md) | Every milestone with the commands that verified it |
| [Kiro usage](docs/kiro-usage.md) | Surfaces used, spec process, hooks, what verification caught |
| [VPS deploy](docs/vps-deploy.md) | VM choice, isolation evidence, full deployment procedure |
| [Brand](docs/brand/concepts.html) | The seal logo concepts and the chosen mark |
| [Build brief](BUILD-BRIEF.md) | The challenge brief this build answers |
| [UI spec](UI-UX.md) | The appearance contract the interface follows |

## Limitations

Stated plainly: PDF export was scoped out; each app files only its own case
type; exhibits are capped at 8 files of 10 MB each; there is no public demo
seeding, the docket starts empty; the tribunal judges only from what was filed
at intake, it cannot browse.

## License

MIT, copyright 2026 vickman787. See [LICENSE](LICENSE). Third party
dependencies retain their respective licenses.
