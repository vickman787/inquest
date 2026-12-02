# Inquest on the shared VPS — isolation runbook

**Constraint (owner, 2026-12-01):** the VPS also runs STYX, Janus, Forma and
the Ikenga worker. Inquest must not affect any of them. Every step below is
written to keep the blast radius inside `/opt/inquest` and the single shared
Caddy config, with backup + validate + reload + rollback.

## Environment observed (2026-12-01)

- Host: `instance-20261103-1100`, Ubuntu 24.04 ARM64, Docker 29.9.2, ~29G
  free disk, ~10Gi available RAM
- Shared proxy: container `deploy-proxy-1` (caddy:2) owns public 80/443
- Loopback ports in use: 3000 (forma-web), 4317 (forma-preview), 4173 (styx)
- Project roots: `/opt/janus`, `/opt/styx`, `/opt/forma`, `/opt/ikenga-worker`,
  `/opt/backups`, `/opt/unified-monitoring-agent`
- Inquest gets: `/opt/inquest`, network `inquest_private`, container alias
  `inquest-app`, loopback port `3417` (verified free before bind)

## Hard rules

1. **Write only under `/opt/inquest`.** Never modify, move or delete anything
   under `/opt/janus`, `/opt/styx`, `/opt/forma`, `/opt/ikenga-worker`,
   `/opt/backups`, `/opt/unified-monitoring-agent`. Read-only inspection
   allowed.
2. **The only shared file Inquest may touch is the Caddy config.** Before any
   edit: timestamped backup. After any edit: `caddy validate`, then
   `caddy reload` (graceful, no restart, no dropped connections for other
   sites). On validation failure: restore from backup and stop.
3. **Never restart or recreate `deploy-proxy-1`.** Reload only. A restart
   would briefly take down Janus, STYX and Forma TLS.
4. **Own names only:** docker resources created with `inquest_` prefix; the
   app answers to alias `inquest-app` on `inquest_private`, so no name or
   DNS collision with `styx-app` or forma services.
5. **Bind host ports on loopback only** (`127.0.0.1:3417`). Nothing new is
   ever published on 0.0.0.0 — public traffic arrives exclusively through the
   existing Caddy proxy.
6. **Resource limits:** the app container runs with `mem_limit`, CPU limit,
   `cap_drop: ALL`, `no-new-privileges`, read-only root fs, tmpfs /tmp, and
   10m-rotated logs — it cannot starve the neighbors or fill the disk.
7. **Separate database, later:** when the app needs Postgres on the VPS, it
   will be a new container under `/opt/inquest` with its own volume — never
   forma-db, never a shared instance, no host port exposure.
8. **Read-only use of STYX's private model config:** the NEAR AI credentials
   are read from `/opt/styx/private/runtime.env` at the owner's direction and
   copied into Inquest's own env store; that file is never modified.

## Pre/post verification (run at every deploy)

Before: `sudo docker ps` snapshot; HTTP 200 checks on every site the proxy
serves (Janus, STYX, Forma); `df -h` sanity.
After: same three checks must be byte-identical for the neighbors, plus the
new Inquest URL returning 200. Any neighbor regression = restore the Caddy
backup, `caddy reload` again, and report.

## Rollback

`cd /opt/inquest && sudo docker compose down` (Inquest container only) +
restore Caddyfile backup + `caddy reload`. Neighbors are untouched by any
step of the rollback.

## Deployment record — 2026-12-01 (M0 hello page)

- Build context transferred as a verified tarball (`.env` excluded, checked
  by listing the archive; only the empty `.env.example` matched). Extracted
  under `/opt/inquest/releases/m0`; image `inquest:m0` built on the VPS with
  `deploy/vps/Dockerfile` (node:24-bookworm-slim, pnpm 12.18.0, Next 15.5.29
  standalone, runs as `node`, tagged `inquest:prepared`).
- `inquest-app-1` runs from `/opt/inquest/compose.yaml`: loopback
  `127.0.0.1:3417` only, `inquest_private` network, read-only rootfs, tmpfs
  `/tmp`, `cap_drop ALL`, `no-new-privileges`, mem 512m / cpu 1.0, 10m
  rotated logs. VPS-local probe: 200.
- Caddy: config backed up to `/opt/inquest/backups/Caddyfile-20261201-*`
  (inside Inquest's own tree), one site block appended
  (`inquest.usestyx.xyz -> inquest-app:3417`), `caddy validate` → "Valid
  configuration", graceful `caddy reload` (no restart). Host routing verified:
  HTTP with `Host: inquest.usestyx.xyz` → 308 auto-HTTPS redirect.
- Neighbor evidence, before vs after: usestyx.xyz 200/200, useforma.site
  200/200, www.useforma.site 301/301, preview.useforma.site 404/404;
  `ikenga-worker.service` inactive before and after (its normal
  single-scheduled-run state); forma-operator-1's `unhealthy` badge is
  pre-existing — `FailingStreak: 2223` at ~20s/probe ≈ 12h of failures vs a
  20-minute Inquest activity window, and Inquest touched no forma resource.
  deploy-proxy-1 was connected to `inquest_private` via
  `docker network connect` (its other networks untouched).
- Known cosmetic: compose warns that `inquest_private` pre-existed compose
  (created via CLI first); future compose edits can declare it
  `external: true`.
- Pending: DNS record `inquest.usestyx.xyz A 130.162.238.221` (owner's
  Vercel-managed zone) — Caddy then auto-obtains the TLS cert on first
  request; public HTTPS 200 verification follows.
