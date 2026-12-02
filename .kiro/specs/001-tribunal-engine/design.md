# Design — 001 Tribunal Engine

> Implements the requirements in `requirements.md`. Source: `BUILD-BRIEF.md`
> §6–§7. Everything here is framework-agnostic and pure unless explicitly
> injected as an interface.

## 1. Context and scope

The engine turns a draft case into either a provisional cited verdict or a
hung case. It is invoked by the app layer (HTTP route or CLI) with everything
it needs handed in:

```
runTribunal(deps, caseId)
  deps: { repo: CaseRepository, model: ModelClient, config: TribunalConfig,
          newId: () => string, emit: (e: TribunalEvent) => void, now: () => string }
```

Out of scope for the engine: HTTP, SSE transport, auth, uploads, file
parsing, display. Out of scope by law: domain knowledge (leases, CVs).

## 2. Module map

```
packages/contracts/src/
  enums.ts          CaseType, CaseState, Phase, Role, Outcome
  records.ts        Case, Exhibit, Turn, Vote, Verdict schemas
  events.ts         TribunalEvent union (phase | turn | verdict | error | done)
  config.ts         TribunalConfig schema (app instantiation)
packages/engine/src/
  hash.ts           canonicalJson, computeRecordHash
  citations.ts      filterCitations, hasCitation, exhibitIndexFor
  phases.ts         PHASE_ORDER, canAdvance, assertForwardOnly
  tally.ts          tally(votes, config) -> { winner } | { hung: "tie" | "confidence" }
  prompts.ts         buildSystemPrompt(role, config), buildJuryMessages, buildClerkMessages
  model.ts          withBounds(model) — 45s timeout + 1 retry wrapper
  turns.ts          Turn assembly: indices, budgets, discarded flag
  clerk.ts          findings compilation, dissent extraction, verdict assembly (incl. hung shape)
  run.ts            runTribunal orchestrator — the only stateful entry point
  inmemory.ts       InMemoryCaseRepository (tests + CLI dry-run)
```

## 3. Interfaces (fixed by brief §7, plus session decisions)

```ts
interface CaseRepository {
  getCase(id: string): Promise<Case>
  getExhibits(id: string): Promise<Exhibit[]>
  appendTurn(turn: Turn): Promise<void>
  saveVotes(votes: Vote[]): Promise<void>
  saveVerdict(v: Verdict): Promise<void>
}

interface ModelClient {
  complete(req: { system: string; messages: Msg[]; json?: boolean }): Promise<string>
}
```

`TribunalConfig` (validated at load; Zod schema in `packages/contracts`):

```ts
{
  caseType: CaseType
  roleLabels: { advocate: string; challenger: string; jury: string; clerk: string }
  jurorCount: number            // 4 in both shipped apps
  jurorLabel: string            // "Juror {n}" template
  outcomes: Outcome[]           // config-canonical order; used only for hung tie labeling
  prompts: { advocate: string; challenger: string; jury: string; clerk: string }
  proceduralCopy: { verdictReady: string }   // e.g. "Verdict prepared. Awaiting human signature."
}
```

The engine's event union matches brief §8's SSE payloads exactly, so the
route layer serializes without translation:

```ts
type TribunalEvent =
  | { type: "phase";   phase: Phase }
  | { type: "turn";    role: Role; text: string; citations: string[]; discarded: boolean }
  | { type: "verdict"; outcome: Outcome; majority: number; minority: number; status: "provisional" | "hung" }
  | { type: "error";   scope: string; message: string }
  | { type: "done" }
```

## 4. Run loop

```
runTribunal(deps, caseId):
  case = repo.getCase(caseId)
  if case.state !== "draft": throw CaseNotDraftError
  setState(running)

  phase OPENING      emit phase; advocate 1 turn; challenger 1 turn          (2 turns)
  phase EVIDENCE     each side 1 presentation turn; citations required      (2 turns)
  phase EXAMINATION  up to 2 rebuttal exchanges:
                       exchange = challenger turn then advocate turn        (≤ 4 turns)
  phase DELIBERATION emit phase; N jurors vote in parallel
                       each vote saved via saveVotes AND committed as a
                       transcript turn (role=jury, agentName=Juror n,
                       text=rationale, citations=vote citations)            (N turns)
  tally(votes)
    hung  -> saveVerdict(hung shape); setState(hung); emit verdict{status:"hung"}; done
    winner -> phase VERDICT
  phase VERDICT      clerk call compiles findings + dissent
                       procedural line from config.proceduralCopy.verdictReady
                       saveVerdict(provisional); setState(provisional)
                       emit verdict{status:"provisional"}; done
```

Budgets (brief §7.1): per-side per-phase cap 3; total turn cap 24. With
N=4 jurors and 2 exchanges the maximum is 2+2+4+4+1 = 13 committed turns —
comfortably inside the cap; the caps are safety bounds, not targets. The
engine advances past a phase as soon as its scripted shape is complete; it
never loops on model output.

Turn indices are assigned by the engine (0-based, monotonic across the run)
via an injected `newId()` for ids and `now()` for timestamps — keeping the
engine deterministic under test with injected fakes.

**Decision D-delib (approved):** each juror's rationale is committed as a
transcript turn during deliberation (process visible) *and* stored as a Vote
record. The SSE surface stays exactly brief §8's.

## 5. Citation enforcement (per model turn)

1. Model call with `json: true`; response parsed as `{ text, citations: string[] }`
   through Zod (Requirement 8).
2. `filterCitations(citations, caseExhibits)` drops IDs not in the case
   (Requirement 1). Excerpts are irrelevant here; only IDs are validated.
3. If empty → one corrective retry. The corrective system message is exact:
   `"You must cite at least one exhibit ID from: E1, E3, E7. Respond with
   JSON only."` with the case's real exhibit IDs substituted.
4. If still empty → commit with `discarded = true`. The UI shows `⚠ uncited`
   (spec 002). The turn is committed — never silently dropped and never
   silently accepted.

Findings go through the same filter at verdict assembly: a finding with zero
valid citations is rejected; the clerk gets one retry; on second failure the
case ends `hung` with `error { scope: "clerk" }` (Requirement 14 — the system
never invents a verdict).

## 6. Tally

```
counts      = countBy(votes, v => v.outcome)          // over config.outcomes only
strictWinner = unique outcome with strictly highest count, else none
if strictWinner is none                     -> hung("tie")
if mean(confidence | winner votes) < 0.6    -> hung("confidence")
winner: { outcome, majority: count, minority: jurorCount - count }
```

Votes with an outcome outside `config.outcomes` fail schema validation at
model-output parse time (Requirement 8) and are treated as failed juror calls
(Requirement 10). Confidence is Zod-bound to `[0, 1]`.

## 7. Verdict assembly

**Winning case.** The clerk receives the transcript and exhibits and returns
`{ findings: [{ text, citations }...] }`. Each finding's citations are
filtered (§5). Verdict saved:

```
{ id, caseId, outcome: winner.outcome, majority, minority,
  findings, dissent, status: "provisional",
  recordHash: null, signedBy: null, signedAt: null }
```

`dissent`: when at least one juror voted a non-winning outcome, the
lowest-numbered dissenting juror's rationale, verbatim; `null` when
unanimous. (Schema admits a single dissent; deterministic selection, no
model discretion. **Decision D-dissent** — flag for approval.)

**Hung case (Decision D-hung — flag for approval).** A verdict record is
still saved with `status: "hung"`: `outcome` = the top-count outcome (the
config-canonical first among tied leaders — descriptive only, no ruling
asserted), `majority` = its count, `minority` = jurorCount − count (so
Requirement 6 holds), `findings: []` (explicitly permitted by invariant
§6.2.3's "non-hung" wording), `dissent` = minority rationale when a strict
minority exists. `case.state = "hung"`; the docket shows the crimson HUNG
JURY chip and the case awaits human ruling.

**Clerk failure.** If the clerk's output fails schema/citation validation
after its retry, emit `error { scope: "clerk" }`, save the hung shape, end
`hung`.

## 8. Canonical record hash

```
canonicalJson(value):
  objects: keys sorted lexicographically, then recurse
  arrays: order preserved, recurse
  primitives: JSON.stringify

computeRecordHash(case, exhibits, turns, votes, verdict):
  sha256(canonicalJson({ case, exhibits, turns, votes, verdict }))
```

The hashed `verdict` excludes `recordHash`, `signedAt`, `signedBy` (brief
§7.5). The hash is computed at seal time over the sealed-state view:
`case.state = "sealed"`, `verdict.status = "sealed"`
(**Decision D-hash-moment**: the digest covers the record *as sealed* minus
the three excluded fields; recomputation at any later time is byte-identical —
that is the immutability demonstration). Pure function; `node:crypto` only.

## 9. Procedural turns (Decision D-clerk-turns)

The engine commits config-authored procedural lines as Turns with
`role: "clerk"`, `citations: []`, `discarded: false` — e.g. the
`verdictReady` line. These are not model claims, so the §5 enforcement
pipeline does not apply; the product rule "no uncited claim" concerns claims
of fact, and Requirement 9's scenario makes this explicit. The UI renders
them as system lines in mono ash, not as claims with `⚠`.

## 10. Error model

| Failure | Behavior |
|---|---|
| Model JSON invalid after retry | No turn; `error { scope: role }`; run continues |
| Model timeout (45s × 2) | Same as above |
| Juror fails | Vote absent; tally proceeds on received votes; zero votes → hung |
| Clerk fails | §7 clerk-failure path → hung |
| Repo write fails | Run aborts; `error { scope: "repository" }`; no invented state |

The run never aborts on a single agent failure (brief §7.2 / UI-UX "the run
does not abort").

## 11. Property-based tests (brief §11 — required)

| # | Property | Generator | Oracle |
|---|---|---|---|
| 1 | Citation integrity | arbitrary turn sets | no committed finding/turn cites outside case exhibits |
| 2 | Tally correctness | arbitrary vote multisets | winner = strictly-most-frequent, else hung |
| 3 | Immutability | arbitrary sealed verdicts | every mutation rejects; record byte-identical |
| 4 | Hash stability | arbitrary records | key-shuffled copy → same digest |
| 5 | Phase monotonicity | arbitrary scripted runs | emitted phases non-decreasing |
| 6 | Hung on low confidence | vote sets with winner mean < 0.6 | result is hung |

Each property ships with a mutation check: a flag deliberately breaks the
implementation (e.g. `skipConfidenceGate = true`) and the test must fail.
The catch is documented in `docs/kiro-usage.md`.

## 12. Flagged decisions (need your approval at review)

1. **D-hung** — hung cases save a `status:"hung"` verdict with descriptive
   outcome and empty findings (rather than no verdict row).
2. **D-dissent** — with multiple dissenters, the lowest-numbered juror's
   rationale is recorded (schema admits one dissent).
3. **D-hash-moment** — hash computed over the sealed-state view minus
   `recordHash/signedAt/signedBy`.
4. **D-clerk-turns** — procedural clerk lines committed as citation-free
   system turns.
5. **Microcopy conflict** — UI-UX "No majority after five rounds" vs the
   brief's single deliberation pass: behavior follows the brief; spec 002
   revises the copy.
