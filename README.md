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
Biome · Vitest · Zod · Resend · Cloudflare R2 · Vercel (+ Cron). Package manager: pnpm.

## Running locally

```bash
pnpm install                 # installs deps + generates the Prisma client (postinstall)
cp .env.example .env         # then fill in Tuya credentials, AUTH_SECRET and CRON_SECRET
docker compose up -d         # local Postgres on :5432 (matches the default DATABASE_URL)
pnpm prisma:migrate          # apply the initial migration
pnpm dev                     # Next.js dev server
```

Generate the required secrets:

```bash
openssl rand -base64 32      # use for AUTH_SECRET
openssl rand -base64 32      # use for CRON_SECRET
```

## Scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Next.js dev server |
| `pnpm build` | Production build |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | Biome check (lint + format verify) |
| `pnpm format` | Biome write (auto-fix) |
| `pnpm test` | Vitest (run once) |
| `pnpm prisma:generate` | Regenerate the Prisma client |
| `pnpm prisma:migrate` | Create/apply a dev migration |
| `pnpm prisma:studio` | Prisma Studio |

## Monthly close (cron)

Vercel Cron polls Tuya daily at 06:00 UTC and calls `GET /api/cron/monthly-close` daily at 07:00
UTC (`vercel.json`). Cron routes require `Authorization: Bearer $CRON_SECRET`. The close route closes
every due building of the previous month, five at a time, and stops starting new ones after 240
seconds. A failed building does not stop the others. Later daily runs pick up what failed or did not
fit, and reclaim `processing` periods older than 15 minutes. The response lists `closed`, `failed`
and `deferred`, with status 500 if any building failed. See
`src/server/orchestration/monthly-close-queue.ts` and `src/server/orchestration/billing-cycle.ts`.
