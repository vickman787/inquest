# Product Steering — Inquest

> Source of truth: `BUILD-BRIEF.md` (behavior) and `UI-UX.md` (appearance).
> Where they conflict, the brief wins on behavior; UI-UX wins on appearance.

## What Inquest is

Inquest is a tribunal, not a chatbot. A dispute is filed, independent AI agents
argue it in adversarial roles, a jury reaches a verdict with cited findings,
and a human signs it. Once signed, the record is immutable.

It is a protocol plus two instantiations:

- **Inquest Deposit** (`apps/deposit`) — tenant versus landlord over a
  withheld deposit.
- **Inquest Panel** (`apps/panel`) — hiring committee over a borderline
  candidate.

The engine knows nothing about leases or CVs. Everything domain-specific lives
in the instantiation config.

**One-sentence pitch:** *A dispute court where every finding must cite an
exhibit, and no verdict is real until a human signs it.*

**Venue:** Kiroween 2026 (Devpost), category **Skeleton Crew** — a lean,
reusable foundation plus two distinct applications built from it.

## The five non-negotiable rules

These are what the judges will remember. They are trade-off anchors: when
implementation pressure forces a choice, these win. Never trade them away for
breadth.

1. **No uncited claim.** Every turn and every finding carries an array of
   exhibit IDs. The server validates each ID exists before the turn is
   committed. An uncited turn is never silently accepted: it is committed with
   `discarded = true` and a visible `⚠ uncited` marker.
2. **Process is visible.** All five phases (opening, evidence, examination,
   deliberation, verdict) are on screen at all times, with the active one
   marked. The user never wonders whether it is still thinking.
3. **Human signature required.** A verdict is `PROVISIONAL` until a person
   types a name and signs. Signed (sealed) records reject all further writes.
4. **Dissent is shown.** If any juror disagrees, it is displayed in full —
   never suppressed, never summarized away.
5. **Hung jury is a valid outcome.** No strict majority, or winner confidence
   below threshold (0.6), returns the case to the docket for human ruling.
   The system must never invent a verdict.

## Who the user is

- **A stranger with a dispute.** Files a case, watches the tribunal run, and
  signs the verdict — *without instructions*. That is the acceptance bar.
- **A hackathon judge** watching a sub-3-minute demo at distance. The UI must
  be readable at demo distance, and the template claim must be legible in
  fifteen seconds on `/protocol`.
- There are no accounts, no roles, no admin (see anti-goals). Anyone who can
  reach the app is the human of record.

## What "done" means

Done is `BUILD-BRIEF.md` §13, not a green checkmark list:

- A stranger can file a case, watch it run, and sign a verdict without
  instructions.
- Every finding in the sealed record cites a real exhibit.
- Sealed records reject modification — demonstrated, not claimed.
- The hung jury path works and is reachable.
- Both apps run from the same engine with no domain branching.
- `.kiro/` committed with steering, two specs, and hooks.
- The PBT suite passes and at least one property caught a real bug (documented).
- README documents architecture, Kiro usage, setup, and what is not built.
- Demo video under 3 minutes, public, no copyrighted audio. LICENSE (MIT)
  visible in the repo About section.

A task is never "complete" without running the relevant test or build command
and showing the output. Compilation success is not verification.

**Schedule rule:** no new features after milestone M5. Only fixes.

## Anti-goals — do not build

User accounts, multi-tenancy, payments, email notifications, an admin panel, a
model picker, dark/light toggle, i18n, a mobile app, blockchain, an appeals
workflow, a second model provider, or a chat interface. This is a court, not a
conversation.
