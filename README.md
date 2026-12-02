# Inquest

A dispute court where every finding must cite an exhibit, and no verdict is
real until a human signs it. Independent AI agents argue in adversarial
roles, a jury reaches a cited verdict, and a person seals it. Sealed records
are immutable.

Protocol plus two instantiations:

- **Inquest Deposit** (`apps/deposit`) — tenant versus landlord over a
  withheld deposit
- **Inquest Panel** (`apps/panel`) — hiring committee over a borderline
  candidate

Status: M0 scaffold (see `docs/build-log.md`). Spec and steering live in
`.kiro/`. Full architecture and Kiro write-up land at M6.

## Local setup

```bash
pnpm install
docker compose up -d
cp apps/deposit/.env.example apps/deposit/.env   # fill values
pnpm dev:deposit
```
