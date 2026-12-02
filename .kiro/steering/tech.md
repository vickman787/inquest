# Technology Steering — Inquest

## Stack (defaults — deviate only with a reason, and ask first)

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 15, App Router, TypeScript (strict) | one deploy target; server routes for the orchestrator |
| Styling | Tailwind CSS v4 + CSS variables from `UI-UX.md` | tokens map 1:1 to the visual spec |
| Database | Postgres + Drizzle ORM | durable records matter for the immutability claim |
| Streaming | Server-Sent Events | simpler than websockets; sufficient for the one-way transcript |
| Model access | OpenAI-compatible HTTP, configurable via env | works with any provider; no SDK lock-in |
| Validation | Zod | schemas shared by client, server, and tests |
| Property tests | fast-check | required for the PBT write-up judges ask about |
| Unit tests | Vitest | fast; no DOM needed for the engine |

Any library not in this table must be proposed before it is installed.

## Environment

```
DATABASE_URL=postgres://...
LLM_BASE_URL=https://api.example.com/v1
LLM_API_KEY=...
LLM_MODEL=model-name
NEXT_PUBLIC_APP_ORIGIN=http://localhost:3000
```

- Never commit `.env`. Ship `.env.example` with empty values.
- Deployment: any Node host that supports SSE (Fly.io, Railway, Render).
  Vercel is acceptable only if the streaming route is not buffered.

## Hard technical constraints

1. **TypeScript strict mode** everywhere, no exceptions.
2. **Zod at every boundary.** HTTP request bodies and responses, database
   reads and writes, and model outputs are all parsed through a schema from
   `packages/contracts` before use.
3. **The engine is framework-agnostic.** `packages/engine` must not import
   React, Next.js, or the database driver. It receives a `CaseRepository`
   interface and a `ModelClient` interface.
4. **No domain logic in the engine.** Nothing in `packages/engine` knows about
   leases or CVs. Domain wording, outcome sets, prompt templates, and role
   labels live in app config.
5. **Citations validated server-side.** Every turn and every finding carries
   exhibit IDs; the server validates each ID exists before the turn is
   committed.

## Conventions

- One component per file in `packages/ui`.
- The engine exports pure functions plus one orchestrator.
- Canonical JSON for hashing sorts object keys recursively; `recordHash` never
   includes `recordHash`, `signedAt`, or `signedBy` in its own input.
- Do not copy code from any reference repo. Reference material informs
  architecture only. Borrowed open-source code must be license-compatible and
  disclosed in the README.
- Model calls are bounded: 45s timeout, 1 retry.
- Engine turn budgets: max 3 turns per side per phase, max 24 turns total.

## Testing expectations

- **Unit tests (Vitest)** pin the engine: citation filtering, tally rules,
  canonical hashing, phase transitions.
- **Property-based tests (fast-check)** must exist for all six properties in
  `BUILD-BRIEF.md` §11:
  1. **Citation integrity** — no committed finding references an exhibit ID
     outside the case's exhibits.
  2. **Tally correctness** — the winner is the strictly-most-frequent
     outcome, or the result is hung on a tie.
  3. **Immutability** — every mutation attempt on a sealed verdict rejects;
     the stored record is byte-identical afterwards.
  4. **Hash stability** — hashing a key-shuffled copy yields the same digest.
  5. **Phase monotonicity** — the emitted phase sequence is non-decreasing.
  6. **Hung on low confidence** — a winner averaging below 0.6 yields hung.
- Each property must be able to fail: include a mutation check that
  deliberately breaks the implementation and confirms the test catches it.
- Verification is shown, not claimed: run the command, show the output.
