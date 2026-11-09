# Evon

B2B service for building (consorcio) administrators in Argentina. It automates billing the
electricity used to charge electric cars in individual parking spots, injecting it as one more
line item in the monthly expensas statement.

See [`CLAUDE.md`](./CLAUDE.md) for the full product/architecture guide, [`CONTEXT.md`](./CONTEXT.md)
for the domain glossary, and [`docs/adr/`](./docs/adr) for recorded decisions.

Every meter device belongs to one project-wide Tuya account. Its server-only credentials come
from `TUYA_ACCESS_KEY` and `TUYA_SECRET_KEY`; device records store only the globally unique Tuya
device ID.

## Stack

Next.js (App Router) + TypeScript (strict) · Prisma + Neon (Postgres) · Auth.js v5 · Tailwind ·
Biome · Vitest · Zod · Resend · Cloudflare R2 · pdf-lib · cheerio · Vercel (+ Cron). Package
manager: pnpm.

## Running locally

```bash
pnpm install                 # installs deps + generates the Prisma client (postinstall)
cp .env.example .env         # then fill in Tuya credentials, AUTH_SECRET and CRON_SECRET
docker compose up -d         # local Postgres on :5432 (matches the default DATABASE_URL)
pnpm prisma:migrate          # apply the migrations
pnpm db:seed                 # optional demo data; wipes business tables
pnpm dev                     # Next.js dev server
```

Generate the required secrets:

```bash
openssl rand -base64 32      # use for AUTH_SECRET
openssl rand -base64 32      # use for CRON_SECRET
```

## Logging in

There is no signup screen, and seeded admins have no password. The Evon team provisions admins
from the command line, against the database in `DATABASE_URL` (the script prints its host first):

```bash
pnpm admin:create --email admin@example.com --name "Nombre Apellido"   # asks for the password
pnpm admin:register-device --email admin@example.com --device <tuyaDeviceId>
```

`admin:create` also resets the password of an existing admin, which signs out their sessions.
A device must be registered to an admin before that admin can attach it in the panel.

## Scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Next.js dev server |
| `pnpm build` | Production build |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | Biome check (lint + format verify) |
| `pnpm format` | Biome write (auto-fix) |
| `pnpm test` | Vitest (run once); integration tests are skipped without `TEST_DATABASE_URL` |
| `pnpm test:watch` | Vitest in watch mode |
| `pnpm prisma:generate` | Regenerate the Prisma client |
| `pnpm prisma:migrate` | Create/apply a dev migration |
| `pnpm prisma:studio` | Prisma Studio |
| `pnpm db:push` | Push the schema without a migration |
| `pnpm db:seed` | Replace business data with demo data |
| `pnpm admin:create` | Create an admin or reset their password |
| `pnpm admin:register-device` | Allow a Tuya device for an admin |
| `pnpm pilot:check` | Pre-pilot checklist of services, data, tariffs and breakers |

## Daily crons

`vercel.json` schedules three routes, all requiring `Authorization: Bearer $CRON_SECRET`:

| UTC | Route | What it does |
| --- | --- | --- |
| 05:00 | `GET /api/cron/sync-tariffs` | Imports ENRE tariffs from October 2026 through the current month |
| 06:00 | `GET /api/cron/poll-samples` | Stores each Tuya device's cumulative counter |
| 07:00 | `GET /api/cron/monthly-close` | Closes every due building of the previous month |

The close route runs five buildings at a time and stops starting new ones after 240 seconds. A
failed building does not stop the others. Later daily runs pick up what failed or did not fit, and
reclaim `processing` periods older than 15 minutes. The response lists `closed`, `failed` and
`deferred`, with status 500 if any building failed. See
`src/server/orchestration/monthly-close-queue.ts` and `src/server/orchestration/billing-cycle.ts`.

When a job needs attention (a failed import or close, a breaker that could not be read or is
offline), the team gets one email per job and day at `OPS_ALERT_EMAIL`. Without it, alerts are
only logged.

## Deployment

Production builds run `prisma migrate deploy` before `next build`; preview builds do not. CI runs
lint, typecheck, tests and the build, then applies the migrations to a fresh Postgres, checks for
schema drift and runs the integration tests.
