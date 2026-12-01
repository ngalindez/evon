# Evon

B2B service for building (consorcio) administrators in Argentina. It automates billing the
electricity used to charge electric cars in individual parking spots, injecting it as one more
line item in the monthly expensas statement.

See [`CLAUDE.md`](./CLAUDE.md) for the full product/architecture guide, [`CONTEXT.md`](./CONTEXT.md)
for the domain glossary, and [`docs/adr/`](./docs/adr) for recorded decisions.

**Status:** MVP. The full flow runs locally and in CI; a pilot with a real building, administrator
and electric car has not happened yet.

Every meter device belongs to one project-wide Tuya account. Its server-only credentials come
from `TUYA_ACCESS_KEY` and `TUYA_SECRET_KEY`; device records store only the globally unique Tuya
device ID.

## Hardware

Each parking spot gets a Wi-Fi DIN-rail "automatic reclosing protector" on the Tuya platform
(adjustable 1–63 A trip threshold; measures voltage, current, leakage and cumulative energy). Evon
reads its `total_forward_energy` counter through the Tuya cloud, converting it with the scale the
device specification declares. The manufacturer publishes no accuracy class for energy metering.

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

There is no signup screen, and seeded admins have no password. Generate a hash:

```bash
read -rs PASSWORD && PASSWORD="$PASSWORD" pnpm exec tsx -e "import { hashPassword } from './src/infra/auth/password'; hashPassword(process.env.PASSWORD!).then(console.log)"
```

Store the output in `building_admins.password_hash` for that admin. To let an admin attach a device
in the panel, first insert its Tuya device ID into `meter_device_registrations`.

## Scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Next.js dev server |
| `pnpm build` | Production build |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | Biome check (lint + format verify) |
| `pnpm format` | Biome write (auto-fix) |
| `pnpm test` | Vitest (run once); integration tests run only when `TEST_DATABASE_URL` equals `DATABASE_URL` and points at `127.0.0.1` |
| `pnpm test:watch` | Vitest in watch mode |
| `pnpm prisma:generate` | Regenerate the Prisma client |
| `pnpm prisma:migrate` | Create/apply a dev migration |
| `pnpm prisma:studio` | Prisma Studio |
| `pnpm db:push` | Push the schema without a migration |
| `pnpm db:seed` | Replace business data with demo data |

## Demo video

`video/` is the Remotion source of the silent expo loop in `docs/` (landscape and vertical). It is
its own pnpm workspace, so the app's install and build never touch it.

```bash
cd video && pnpm install
pnpm studio            # live preview
pnpm render            # docs/evon-demo.mp4 (1920×1080)
pnpm render:vertical   # docs/evon-demo-vertical.mp4 (1080×1920)
pnpm check:qr          # verifies the end-card QR decodes to the contact mailto
```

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

## Billing rules

A unit's charge is the counter delta of its devices over the month, priced at the month's EDENOR G1
tariff, rounded once to two decimals. Every line keeps its daily pricing breakdown and the raw Tuya
responses stay in `meter_samples`, so each amount can be recomputed.

- A missing daily reading inside the month groups the surrounding days into one interval, billed
  from the counter delta between the readings on either side. The line notes the grouped interval.
- A device missing the month's first-day or closing reading, or whose counter decreases, is left
  out of the charge on its own; the line says why. The rest of the building still closes.
- Tuya returns the last value a device reported, so a reading taken while the device is offline
  repeats the previous counter.

## Deployment

Production builds run `prisma migrate deploy` before `next build`; preview builds do not. CI runs
lint, typecheck, tests and the build, then applies the migrations to a fresh Postgres, checks for
schema drift and runs the integration tests.
