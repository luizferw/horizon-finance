# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo is

Horizon Finance is a self-hosted personal-finance app with a deterministic forecast/planning
engine. It started as a fork of [Kosh](https://github.com/kzekiue/kosh) (AGPL-3.0, kept), but
**upstream is no longer tracked** and the code is no longer kept additive: inherited tables and code
are changed or removed like any other (see `docs/UPSTREAM.md`). Everything is named Horizon —
packages `@horizon/*`, env vars `HORIZON_*` — except the PostgreSQL internals.

**The database is still named `kosh` on purpose.** The database, its user (`POSTGRES_DB`/`POSTGRES_USER`),
the `postgres-data` volume and the `DATABASE_URL` defaults keep the old name: renaming them means
migrating the production instance, which nothing gains from. Migration SQL history is never edited.

`docs/PRD.md` is the spec. Its numbered principles (R1–R10) and sections are load-bearing, and
commits cite them (`feat: ... (PRD §29, §9.10)`). Read the relevant section before implementing a
finance behavior — several non-obvious rules (a card purchase and its statement payment are
different events; a projection and a fact are never the same entity) come from there, not from the
code.

Docs are written in Portuguese; **code, comments, and commit messages are in English.** Commits are
conventional-commit subjects with a body explaining *why*, not a changelog of files.

## Commands

Node 22.13+, pnpm 11. Postgres 16 via `docker compose up -d db`.

```bash
pnpm dev                 # turbo dev
pnpm build               # turbo build (apps/web emits a standalone server)
pnpm lint                # eslint across the workspace
pnpm typecheck           # tsc --noEmit across the workspace
pnpm test                # vitest across all packages
pnpm test:operations     # backup-retention checks, no database
```

Two surprises in that list. `turbo.json` gives `typecheck` a `dependsOn: ["^build"]`, so
`pnpm typecheck` builds dependency packages first — it is not a cheap isolated check. And
`@horizon/db`'s `test` script is a stub (`echo 'no tests in @horizon/db' && exit 0`), so `pnpm test`
reports success for that package without running anything.

### Running one test

```bash
pnpm --filter web test modules/rules/pushdown-db.test.ts
pnpm --filter web test modules/rules/pushdown-db.test.ts -t "keyset"
pnpm --filter @horizon/domain test src/rules
```

`apps/web` has the only `vitest.config.ts`; the pure packages use vitest defaults.

**Do not invoke `vitest` or `next` directly from `apps/web`.** Both are wrapped by
`apps/web/scripts/with-root-env.mjs`, which loads the **root** `.env` (`../../.env`) before handing
off. Bypassing it fails with `DATABASE_URL is not set`, which reads like a missing config rather
than a wrong invocation.

Most `apps/web` tests need a live database and the seeded `demo@horizon.local` user — they resolve it
by email and throw `seed demo user missing` otherwise. Only `modules/agent/agent-unit.test.ts` and
`modules/system/env.test.ts` are pure. Everything under `packages/*` is pure.

### Database

```bash
pnpm db:generate         # drizzle-kit generate (after editing schema)
pnpm db:migrate          # apply migrations
pnpm db:migrate:safe     # backup, migrate, verify — use this on anything with real data
pnpm db:seed             # recreate demo data; DESTROYS the demo user's records
pnpm db:verify           # schema guardrails
pnpm db:studio
```

`pnpm --filter @horizon/db seed:prd-scenario` loads the PRD's worked scenario, which the finance tests
assert against. It has no root-level alias — the `--filter` form is the only way to invoke it.

All of these read `DATABASE_URL` from the root `.env`, which names the **in-container** host. Run
from the host they fail with `ENOTFOUND db` — see "Local deploy" for the override.

### CI

`.github/workflows/ci.yml` gates on: migrate + seed + prd-scenario seed, then `typecheck`, `lint`,
`test`, `test:operations`, `build`, a fresh-and-upgrade migration rehearsal (`scripts/ci-migrations.sh`),
and a production-container check (`scripts/ci-container.sh`).

The HTTP smoke script `scripts/verify-security.mjs` creates real users and data against a running
server; it is deliberately outside `pnpm test`.

### Production

Production is a **Coolify** instance on a Hetzner VPS, deploying this repo's `docker-compose.yml`
(build pack `dockercompose`, branch `main`; the Coolify application itself may still carry the old
`hermes-finance` name).

- **A push to `origin/main` is a production deploy.** A GitHub webhook triggers Coolify on every
  push, so push only when explicitly asked, and treat `main` as what is live.
- **The database is the compose `db` service, not a managed database.** It is `postgres:16-alpine`
  in its own container on the VPS, with data in a Docker named volume prefixed by the Coolify app
  id (`<app-uuid>_postgres-data`). `DATABASE_URL` in production is `db:5432/kosh` over the compose
  network. Coolify has no managed databases on this server.
- The same `migrate` → `web` gating below applies there: each deploy runs `db:migrate:safe` against
  the production data, with its backups bind-mounted to
  `/data/coolify/applications/<app-uuid>/backups` on the VPS. **A migration that ships to `main`
  runs on real data on the next deploy** — rehearse it locally first.
- Coolify edits the compose at deploy time (container names, labels, Caddy routing for `web`'s
  domain) and injects `restart: unless-stopped` into services that leave it unset — which is why
  `migrate` declares `restart: "no"`.
- Production env vars live in Coolify, not in the repo `.env`. There, `TZ=America/Sao_Paulo`,
  `PLUGGY_ENABLED=true`, `HORIZON_MCP_ENABLED=true` and `HORIZON_MCP_ALLOW_ANONYMOUS=false` (the MCP
  endpoint requires a bearer token in production).
- The app reads only `HORIZON_*` names (no fallback to the old `KOSH_*`); a `KOSH_*` variable left in
  Coolify is ignored, so a renamed variable missing there silently takes its default.
- To inspect it, use the Coolify API (`/api/v1/applications`, `/applications/<uuid>/envs`,
  `/deployments/applications/<uuid>`) with the Coolify API token (`COOLIFY_TOKEN`).
  Env values include secrets: list keys, never print values.

### Local deploy

Locally, **Docker Compose owns the running app** — the `web` service, built from the Dockerfile's
`runner` target, on `127.0.0.1:3000` (`HORIZON_BIND_ADDRESS` × `PORT`). Deploying a change is a rebuild:

```bash
docker compose up -d --build web
```

`pnpm build` does **not** affect what is running. It builds on the host; the container serves what
was baked into its image. A change that works under `pnpm dev` and does not show up in the browser
is usually this.

`web` starts behind two gates in `depends_on`: `db` must pass its healthcheck, and the one-shot
`migrate` service must exit 0. That service runs `pnpm db:migrate:safe` (backup, migrate, verify)
with `./backups` bind-mounted, so bringing the stack up is what migrates it — there is no separate
deploy step, and a failing migration leaves `web` never starting rather than serving against a
half-migrated schema. Both long-lived services are `restart: unless-stopped`.

`docs/operations.md` also documents a systemd user unit running the standalone build outside Docker.
It is an alternative for a machine that would rather not containerize the app, not what runs here —
check `ss -ltnp` before assuming either.

**Host tooling needs `DATABASE_URL` overridden.** The root `.env` points at `db:5432`, which only
resolves inside the compose network; from the host that is `ENOTFOUND db`. The `db` container does
publish `127.0.0.1:${POSTGRES_HOST_PORT:-5432}`, so anything run from the host — `pnpm test`,
`db:migrate`, `db:studio`, drizzle-kit — needs the host spelling:

```bash
DATABASE_URL="postgres://kosh:$POSTGRES_PASSWORD@127.0.0.1:${POSTGRES_HOST_PORT:-5432}/kosh" pnpm test
```

`pg_dump` and `psql` are not necessarily installed on the host, while the `db` container has both.
`pnpm db:backup` shells out to them and fails with "not found" if they are missing; `docker compose exec -T db pg_dump -U kosh --format=custom kosh > backups/<name>.dump` is
the way around that.

**The local `kosh` database holds real data, not the demo seed.** Running `pnpm db:seed` there adds
a second user, and `HORIZON_MCP_ALLOW_ANONYMOUS` stops resolving (it needs exactly one user). Run the
database tests against a throwaway `horizon_vitest` database in the same container instead: create it
(`docker compose exec -T db psql -U kosh -d kosh -c "create database horizon_vitest;"`), then with
`DATABASE_URL` pointing at `127.0.0.1/horizon_vitest` run `db:migrate`, `db:seed`,
`--filter @horizon/db seed:prd-scenario`, and the tests.

## Architecture

### Package boundaries

```
apps/web ──► @horizon/db · @horizon/domain · @horizon/forecast · @horizon/planning
                     ·  @horizon/open-finance  ▲
                             planning ────────────────┘
```

- `@horizon/db` — the **only** package that touches IO: Drizzle schema, client, migrations, seeds, crypto.
- `@horizon/domain` — pure: ledger, budgets, bill schedules, dedupe, rule matching, money helpers.
- `@horizon/forecast` — pure: daily projection, recurrences, statements, installments.
- `@horizon/planning` — safe-to-spend and payment-option comparison; depends on `forecast` only.
- `@horizon/open-finance` — Pluggy: pure normalization (money, dates, signs, account matching)
  plus the only file in the workspace that talks to a third-party API. Read-only by construction.
  See `docs/OPEN-FINANCE.md`.

`apps/mobile` is the Android APK: an Expo shell that shows the web app in a WebView and adds only
the phone lock and navigation policy (read `apps/mobile/AGENTS.md` and `apps/mobile/docs/CONTEXT.md`).
It is **outside the pnpm workspace** (`!apps/mobile` in `pnpm-workspace.yaml`) and uses npm with its
own lockfile, so turbo, `pnpm test` and the Docker image never see it; CI checks it in the `mobile`
job. Run its commands from `apps/mobile` with npm.

The pure packages know nothing of React, Next.js, Postgres, or MCP. They take normalized
integer-minor-unit facts and return deterministic results.

**This split has no mechanical enforcement** — no ESLint boundaries rule, no tsconfig path
restriction. Importing `@horizon/db` into `domain` or `forecast` compiles fine and silently destroys
the property the architecture exists for. Web/MCP/agent are adapters: they must not compute
financial results themselves, only pass them through.

### apps/web module layering

Each `apps/web/modules/<domain>/` follows the same file convention. There are no barrel files;
import the concrete file.

| File | Directive | Contract |
| --- | --- | --- |
| `queries.ts` | `import "server-only"` | Reads. Takes `userId` as an explicit parameter. Never calls `requireUser`. |
| `mutations.ts` | `"use server"` | The session-bound server action, plus a session-free `xCore(userId, input)` sibling. |
| `validators.ts` | none | Zod schemas mirroring the schema's CHECK constraints. No IO. |
| `engine.ts` / `core.ts` | `import "server-only"` | Heavy reusable logic (`rules/` only), session-free. |

The `xCore` split is the load-bearing part: **one implementation serves both the session-bound
server action and the agent/MCP path**, which has no session and passes `userId` explicitly. So a
`Core`/`engine.ts` function must never read the HTTP session or call `revalidatePath` — doing so
compiles, then breaks the agent path at runtime. `rules/core.ts` is a separate file only because
its `engine.ts` is large; other modules keep `xCore` inside `mutations.ts`.

### Auth and tenancy

Better Auth. `apps/web/lib/session.ts` exposes `requireUser()` (**redirects** to `/login`, so it is
valid only in Server Components and Server Actions) and `getApiUser()` (returns `null`, for route
handlers that need JSON). External MCP callers use neither — a bearer token is verified in
`app/api/mcp/route.ts` and `userId` comes from the token.

**There is no RLS and no scoped database client.** Every query composes its own `userId` filter
(see `baseWhere` in `modules/transactions/queries.ts`). A new query that forgets it leaks across
users and nothing catches it — not the types, not the database.

`modules/shared/ownership.ts` (`assertAccountsOwned`, `assertCategoriesOwned`, …) guards against
IDOR on any foreign id arriving from input. **Call it in every mutation that accepts one, before
writing.** It throws 404, not 403, deliberately — a 403 would confirm another tenant's record
exists. The agent tool layer does not re-check ownership; it relies on these asserts already living
inside the `xCore` functions.

### Agent / MCP surface

`modules/agent/registry.ts` joins every tool into `TOOLS`: its own `readTools`/`writeTools` plus one
array per domain in `modules/agent/tools/<domain>.ts` (helpers in `tools/shared.ts`). Each tool is
Zod-typed with a `kind` and a `risk`. A tool defined in a domain file but not spread into `TOOLS` is
dead. **The MCP surface must match the screens:** anything a page shows or lets the user do needs a
tool returning the same figures (call the very query the page calls), and its description must say how
each number is computed; `get_methodology` holds the cross-cutting explanation. `MCP_TOOLS = TOOLS` —
**the external MCP endpoint exposes both**, and what actually stops a
write is the caller's scopes, checked per call in `app/api/mcp/route.ts` against the token's scopes.
A token minted with only `finance:read` is read-only; one minted with `transactions:write` writes for
real. MCP is the only AI surface: there is no in-app chat and no proposal/confirm flow.

Tokens are minted with the `horizon_mcp_` prefix and stored as the SHA-256 of the whole token.
`verifyMcpToken` also accepts the pre-rename `kosh_mcp_` prefix, because production MCP clients
still hold such a token; do not drop that without re-issuing them.

`HORIZON_MCP_ALLOW_ANONYMOUS=true` serves `/api/mcp` with no bearer at all, resolving to the single
account on the instance and granting every scope. It is for a personal deployment whose port is not
published beyond the machine; check what the reverse proxy listens on before trusting that.

Per PRD R6, the model may query, interpret, explain, and suggest. It never sums a balance, produces
a forecast, determines installments, or computes safe-to-spend. Tools pass input to the engine and
return its deterministic output, including `reasons`, `rejections`, and `blockers`. When there is no
recommendation, say so — inventing one is worse than reporting `NO_FEASIBLE_OPTION`.

## Invariants that nothing enforces for you

- **Money is integer minor units** plus an ISO 4217 code, never floats
  (`packages/domain/src/shared/money.ts`). The exponent is per currency (JPY 0, KWD 3, default 2).
  `formatMoney` takes an explicit locale on purpose — a hardcoded default caused a real bug
  (commit `3d1493f`). The UI never does arithmetic; it formats what the engine decided.
- **Never filter, sort, or join on an `encryptedText` column.** AES-GCM uses a random IV per write,
  so ciphertext is non-deterministic and a `WHERE` on it silently returns nothing. Affects
  `transactions.narration`/`notes`, several `accounts` columns, and `bills.notes`. See `packages/db/src/schema/helpers.ts`.
- **The rule engine's SQL pushdown must never be narrower than the real predicate.**
  `apps/web/modules/rules/engine.ts` translates conditions into a `where` to bound the scan, but
  `matchesRule` still judges every row in memory. A condition with no SQL form (`raw_text_contains`,
  because narration is encrypted) is dropped from an `AND` and forces a full scan in an `OR`.
  `modules/rules/pushdown-db.test.ts` pins this; keep it passing when adding a condition type.
- **Only the Open Finance sync creates transactions (PRD R10).** `modules/open-finance/sync.ts` is
  the one writer of `transactions`: there is no create path anywhere else (manual entry, quick add
  and CSV/OFX import were removed, along with their routes and MCP tools); existing rows stay
  editable. Manual card purchase registration was removed outright — tests that need such a legacy row
  use `apps/web/test-support/manual-card-purchase.ts`. Recurring rules no longer draft rows. Anything expected — bills,
  recurring rules, purchase plans — is a projection; "Mark paid" on a bill links one or more
  existing rows via `bill_payments` and never inserts one. A new feature that seems to need a
  hand-made transaction needs a projection entity instead.
- **A transaction is a fact; a projected event is not.** They are separate entities, reconciled when
  the fact arrives (PRD R2). A card purchase is an economic expense dated at purchase; the statement
  settlement is a cash-flow event and must not create a second categorized expense (R4). A transfer
  between your own accounts has two legs and nets to zero (R5).
