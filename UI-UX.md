# Inquest — UI/UX Specification

A tribunal where independent AI agents argue a real dispute in adversarial roles, a jury reaches a verdict, and a human signs it. Skeleton Crew candidate: the engine is a template, with two instantiations (Deposit, Panel).

## 1. Design principles

1. **Nothing asserted without a receipt.** Every claim in the transcript carries an evidence reference the user can open.
2. **Process is visible.** The five phases are always on screen. The user never wonders whether it is still thinking.
3. **Human last word.** A verdict is provisional until a person signs it. The seal is a deliberate, unskippable gate.
4. **Ceremony over decoration.** The spookiness comes from restraint — engraved rules, bone palette, one crimson accent — not from cobwebs.
5. **Readable at demo distance.** Body text at 16px minimum, transcript at 15px with 1.7 line height, so it survives video compression.

## 2. Information architecture

```
Inquest
├── Docket          /                 all cases, statuses
├── File a case     /file             intake, 4 steps
├── Tribunal        /case/:id         live adversarial run
├── Verdict         /case/:id/verdict sealed ruling + signature
└── Protocol        /protocol         the reusable engine (Skeleton Crew)
```

The two template instantiations reuse everything except the phase labels and the evidence schema:

| | Inquest Deposit | Inquest Panel |
|---|---|---|
| Case | Tenant vs landlord over a withheld deposit | Hiring committee over a borderline candidate |
| Roles | Claimant, Respondent, Jury, Clerk | Advocate, Challenger, Committee, Chair |
| Evidence | Photos, inventory, lease, messages | CV, work sample, interview notes |
| Verdict | Refund / Partial / Forfeit | Hire / Hold / Reject |

## 3. Visual system

### Palette

| Token | Value | Use |
|---|---|---|
| `--void` | `#08090A` | page ground |
| `--cell` | `#101214` | panels |
| `--bone` | `#EDE7DA` | primary text |
| `--ash` | `#8C8779` | secondary text, metadata |
| `--rule` | `#2A2C2B` | hairlines, borders |
| `--seal` | `#C7A03A` | actions, active phase, signature |
| `--crimson` | `#B32B2B` | verdict, dissent, errors |

Crimson is reserved for outcomes. Nothing else in the interface is red — so when the verdict lands, the only red on screen is the ruling.

### Type

- **Display** — Instrument Serif, 48–72px, `-0.02em`, for the word INQUEST and verdict headlines only
- **Interface** — IBM Plex Mono, 11–13px, `0.14em` tracking, uppercase, for labels, phases, statuses
- **Body** — Inter, 15–16px, 1.7 line height, for transcript and prose

### Surface rules

- 1px `--rule` borders only; no shadows except a 1px inner glow on the active phase
- Vignette on the page edges, 8% black, to pull focus center
- Subtle noise at 3% opacity over panels; never over text
- One radial candlelight glow behind the active agent card, `rgba(199,160,58,0.10)`

### Motion

- Transcript turns type in at 18ms/char, capped at 600ms per turn
- Phase advance: 240ms crossfade, active rule grows from 0 → 100% width
- Verdict seal: scales 1.4 → 1.0 with a single 90ms overshoot, then a 4% screen dim
- All motion disabled under `prefers-reduced-motion`

## 4. Screens

### 4.1 Docket `/`

```
INQUEST                                    PROTOCOL   RECORD
──────────────────────────────────────────────────────────────
 THE DOCKET
 14 cases. 3 awaiting signature.

 ┌────────────────────────────────────────────────────────┐
 │ FL-0007  Deposit · Room 4B          DELIBERATING  1m42 │
 │ Claimant: A. Okafor      Respondent: M. Reyes          │
 ├────────────────────────────────────────────────────────┤
 │ FL-0006  Deposit · Studio 2          SEALED     Refund │
 ├────────────────────────────────────────────────────────┤
 │ FL-0005  Deposit · Unit 11           HUNG JURY          │
 └────────────────────────────────────────────────────────┘

                                    [ FILE A CASE ]
```

- Row height 76px, entire row is the hit target
- Status chips: `OPEN` ash · `DELIBERATING` seal · `SEALED` bone · `HUNG JURY` crimson
- Empty state: "No cases yet. Open the first one." with the CTA inline

### 4.2 Intake `/file`

```
01 CASE TYPE   02 PARTIES   03 CLAIMS    04 REVIEW
──────────────────────────────────────────────────────────────
 CASE TYPE
 ◉ Deposit dispute      ○ Panel decision

 PARTIES
 Claimant   [ name, email ]
 Respondent [ name, email ]

 CLAIM
 [ What was promised?                              ]
 [ What actually happened?                         ]

 EVIDENCE
 [ drop files ]  3 of 8 attached

                                    [ CONTINUE → ]
```

- Stepper is sticky; steps are clickable once valid
- Right rail (desktop): "What happens next" — the five phases with one line each. This is the first place the product explains itself
- Evidence drop accepts images, PDF, text; shows count, not thumbnails (keeps the page calm)
- Validation is inline and specific: "Add at least one piece of evidence."

### 4.3 Tribunal `/case/:id` — the centerpiece

```
FL-0007 · DEPOSIT · ROOM 4B                    DELIBERATING
┌───────────────┬──────────────────────────────┬───────────────┐
│ PHASES        │ TRANSCRIPT                   │ AGENTS        │
│ █ OPENING     │ 14:02 CLAIMANT               │ ● Claimant    │
│ ░ EVIDENCE    │ The lease lists a working    │   speaking    │
│ ░ EXAMINATION │ oven. Evidence E3 is the     │               │
│ ░ DELIBERATION│ move-in photo. [E3]          │ ○ Respondent  │
│ ░ VERDICT     │                              │   idle        │
│               │ 14:02 RESPONDENT             │ ○ Jury        │
│ HUMAN CLERK   │ The oven was replaced on     │   idle        │
│ ┌───────────┐ │ 12 March; invoice E7. [E7]   │ ○ Clerk       │
│ │ awaiting  │ │                              │   idle        │
│ │ signature │ │ ▍                            │               │
│ └───────────┘ │                              │ 14 turns      │
└───────────────┴──────────────────────────────┴───────────────┘
```

- **Left rail** — five phases, completed ones filled seal, active one has a glow rule, future ones at 40% opacity
- **Center** — transcript, newest at bottom, auto-scroll unless the pointer is over it or the user has scrolled up (then a "jump to live" pill appears)
- **Right rail** — agent roster with a live dot; the speaking agent gets the candlelight glow; turn counter at the base
- Evidence renders as an inline chip `[E3]` in ash, hover reveals a popover with excerpt, source, and a hash prefix
- Role tags are uppercase mono in ash except the speaking role, which is bone

**Empty and error states**

- Agent failed: the card goes crimson-bordered with "retry this turn"; the run does not abort
- Hung jury (no majority after N rounds): phase rail shows a crimson `HUNG` marker and the case returns to the docket flagged for human review
- Model timeout: skeleton line in place, "Agent did not answer in time. Retry or continue with 3 of 4."

### 4.4 Verdict `/case/:id/verdict`

```
████████████████████████████████████████████████████████████
                        SEALED
                   REFUND · 3–1

 FINDINGS
 1. The lease lists a working oven.        [E1]
 2. The move-in photo shows a damaged unit.[E3]
 3. Replacement invoice postdates the lease.[E7]

 DISSENT — Juror 2
 The invoice date does not establish who caused the damage.

 ─────────────────────────────────────────────────────────────
 SIGNED BY ______________________   [ SIGN & SEAL ]
```

- The seal is the only large crimson element in the product; it stamps in on load
- Findings always cite at least one evidence reference; a finding without a reference is not rendered
- Dissent is never hidden — if one exists it is shown in full, in ash with a crimson rule
- `SIGN & SEAL` requires a typed name; after signing the case becomes immutable and shows a record hash
- Export: Markdown and PDF of the full transcript with evidence appendix

### 4.5 Protocol `/protocol` — the Skeleton Crew page

Shows the reusable engine as a diagram: `roles → rounds → verdict → signature`, with a table mapping both instantiations to the same primitives. This page is what makes the template claim legible to a judge in fifteen seconds.

## 5. Component inventory

`CaseRow` · `StatusChip` · `PhaseRail` · `AgentCard` · `TranscriptTurn` · `EvidenceChip` + `EvidencePopover` · `VerdictSeal` · `FindingItem` · `SignatureField` · `Stepper` · `EvidenceDrop` · `JumpToLivePill`

## 6. Accessibility

- Body contrast `--bone` on `--void` ≈ 14.8:1; `--ash` on `--void` ≈ 5.3:1 (both AA)
- Transcript container is `aria-live="polite"`; phases announced via `role="status"`
- Full keyboard path: Tab order follows left rail → transcript → right rail → primary action
- Focus ring is 2px `--seal` at 3px offset, never removed
- Motion respects `prefers-reduced-motion`; typing becomes instant
- Evidence popovers are focusable and dismissible with Escape

## 7. Microcopy

| Moment | Copy |
|---|---|
| Empty docket | No cases yet. Open the first one. |
| Intake, missing evidence | Add at least one piece of evidence. |
| Agent failure | This agent did not answer. Retry the turn, or continue with the others. |
| Hung jury | No majority after five rounds. This case needs a human ruling. |
| Awaiting signature | The tribunal has ruled. Only a person can seal it. |
| After signing | Sealed. This record can no longer be changed. |

## 8. Demo mapping (under 3 minutes)

| Beat | Screen | Seconds |
|---|---|---|
| The problem | Docket, one stale case | 0:00–0:15 |
| Intake | `/file`, three steps fast | 0:15–0:35 |
| The run | Tribunal, agents argue, phases advance | 0:35–1:30 |
| Receipts | Hover an evidence chip | 1:30–1:45 |
| The verdict | Seal stamps, dissent shown | 1:45–2:15 |
| Human gate | Type name, sign | 2:15–2:30 |
| The template | `/protocol`, two apps | 2:30–2:50 |

## 9. Open questions

- Do jurors deliberate in a visibly separate panel, or is deliberation a single collapsed turn? (Separate panel is more faithful to Curia's design; a collapsed turn is faster to demo.)
- Should evidence hashes be shown by default or on demand? (On demand — default-on reads as noise to a non-technical judge.)
- Is the signature typed name sufficient, or should it also accept an uploaded signature image?
