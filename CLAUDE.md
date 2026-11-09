# Evon — Project Guide (CLAUDE.md)

This file orients Claude Code. It summarizes what Evon is, the decisions already made, the
architecture, and the conventions. Unknowns are marked as TODO and resolved as we go. Keep
this file at the repo root.

## What Evon is

A B2B service for building administrators in Argentina. It automates billing the electricity
used to charge electric cars in individual parking spots, injecting it as one more line item
in the monthly expensas (building-fee) statement.

Flow: one smart breaker per parking spot measures kWh -> Evon reads them from one project-wide
Tuya cloud account -> applies the month's electricity tariff imported from ENRE -> generates a CSV
the administrator downloads or reads in the panel and enters by hand into the expensas statement.
Collection stays with the administrator, out of Evon's scope. The resident never uses Evon: they
see the charge on their statement and pay as usual.

## Naming convention

The schema is **all English**. Argentine domain concepts that have no clean English
equivalent are kept as named terms only in this glossary (expensas, EDESUR/EDENOR),
never as table or column names.

## Domain glossary

- **Building** (consorcio): a horizontal-property building under Argentine "propiedad
  horizontal" law. Table: `buildings`.
- **Unit** (unidad funcional): an individual unit (apartment / parking spot) with an owner.
  The unit that gets billed. Table: `units`.
- **Building admin** (administrador): Evon's paying customer. The tenant root. Manages several
  buildings (~13 on average). Table: `building_admins`. NOT an Evon staff member.
- **Expensas**: the monthly common building fee each unit pays.
- **Distribuidora**: the electricity utility (EDESUR / EDENOR).
- **ENRE**: the regulator whose monthly publications are Evon's tariff source.
- **Smart breaker**: a WiFi meter installed in each parking spot's panel (Tuya in the pilot). The
  source of consumption data. Table: `meter_devices`.
- **Meter sample**: one stored snapshot of a breaker's cumulative counter. Table: `meter_samples`.
- **Export profile**: the layout of the downloadable consumption CSV. MVP ships only the
  generic profile.

## MVP scope

In scope:

- Connector to the Tuya cloud. It reads each device's cumulative `total_forward_energy` counter.
- Monthly tariff import from ENRE.
- Pricing engine (kWh x price; no margin for now).
- CSV generation (generic profile) and per-unit detail PDF.
- Building-admin web panel (login, configure buildings/units/devices, view tariffs, review the
  month, download CSV).
- Automated monthly closing cycle.

Out of scope (roadmap):

- Resident app, remote charge control, reservations, CSMS (V2).
- Collection-platform integration and payment reconciliation (V3).

## Stack

- **Framework**: Next.js (App Router) + TypeScript (strict). Panel and API in the same project.
  Panel mutations are server actions; `app/api/` only holds auth, cron and file-download routes.
- **Hosting**: Vercel. Daily tariff, sampling and close crons via Vercel Cron.
- **Database**: Neon (Postgres). Two URLs: pooled (queries) and direct (migrations).
- **ORM / migrations**: Prisma. Production builds run `prisma migrate deploy` (`vercel.json`).
- **File storage**: Cloudflare R2.
- **Email**: Resend. Period-ready emails to the admin, and team alerts to `OPS_ALERT_EMAIL`
  (`src/infra/notifications/alerts.ts`; only logged when it is not set).
- **Package manager**: pnpm.
- **Lint/format**: Biome. **Tests**: Vitest. **Validation**: Zod. **UI**: Tailwind plus the design
  tokens in `src/styles/`. **PDF**: pdf-lib. **ENRE HTML parsing**: cheerio.
- **Auth**: Auth.js v5 Credentials provider with 30-day JWT sessions, renewed while the panel is
  visible. Passwords are hashed with scrypt. Login attempts are limited to 10 per email per 15
  minutes (`login_attempts`). Changing a password invalidates that admin's sessions. There is no
  auth middleware: pages and server modules call `requireBuildingAdmin()` and file routes call
  `getBuildingAdmin()`. Cron routes are machine-auth: guarded by an
  `Authorization: Bearer CRON_SECRET` check — non-optional because they are public HTTP.
- **Money**: NUMERIC columns in Postgres + `Prisma.Decimal` in code (a bundled decimal.js; no
  standalone decimal.js dep — see ADR 0002). **Never float.**

## Folder structure

```
evon/
|- prisma/
|  |- schema.prisma
|  |- migrations/
|  |- seed.ts                       # demo data; wipes business tables
|- src/
|  |- app/                          # Next.js App Router (UI + API)
|  |  |- page.tsx                   # public landing page
|  |  |- login/
|  |  |- (panel)/                   # authenticated pages + server actions
|  |  |  |- buildings/  devices/  periods/  settings/  tariffs/
|  |  |- api/
|  |  |  |- auth/[...nextauth]/
|  |  |  |- cron/monthly-close/  cron/poll-samples/  cron/sync-tariffs/
|  |  |  |- periods/[id]/csv/  periods/[id]/units/[unitId]/pdf/
|  |- components/ds/                # design-system primitives
|  |- components/panel/             # panel components
|  |- styles/                       # tokens + stylesheets
|  |- server/                       # business logic (server-only)
|  |  |- catalog/  metering/  tariffs/  pricing/  billing/  output/  demo/  provisioning/
|  |  |- orchestration/billing-cycle.ts  orchestration/monthly-close-queue.ts
|  |  |- security/                  # tenant-isolation integration test
|  |- connectors/tuya/              # project-wide Tuya integration
|  |- connectors/enre/              # ENRE publication scraper and parser
|  |- infra/                        # support
|  |  |- auth/  config/  db/  notifications/  storage/  observability/
|  |- lib/                          # shared types, Money/Decimal, billing-period helpers, utils
|- scripts/                        # Evon team CLIs: admin.ts (provisioning), pilot-check.ts
|- vercel.json                      # build command + the three daily Cron Jobs
|- .env.example
|- docker-compose.yml               # local Postgres for development
|- package.json
```

Dependency rule: `app/` -> `server/` -> (`connectors/` | `infra/` | `lib/`). `app/` may also use
`infra/` directly (auth, logging, Prisma). Never the reverse. Everything under `server/`,
`connectors/`, and `infra/` is server-only (never bundled to the client).

## Data model

Configuration tables: `buildings`, `units`, `meter_devices`, `tariffs`.

Metering table: `meter_samples`. Monthly-cycle tables: `billing_periods`, `billing_lines`.

Peripheral: `building_admins`, `output_files`, `login_attempts`, `meter_device_registrations`.

Key relations and notes:

- `building_admins` is the tenant root. One row = one customer = one login (MVP).
- `buildings.building_admin_id` -> `building_admins`. One admin manages many buildings.
- `units.building_id` -> `buildings`.
- `meter_devices.unit_id` -> `units`. `meter_devices.provider_device_id` is globally unique because
  every device belongs to the same Tuya project.
- `meter_device_registrations` is the allowlist of Tuya device IDs an admin may attach. A device ID
  must be registered to that admin before it can be added in the panel. The panel cannot create
  registrations; `pnpm admin:register-device` does.
- `tariffs` does not belong to a building. One row per distribuidora + classification (G1/G2/G3) +
  month, so each ENRE publication produces 6 rows. `source_url` records the publication.
- `meter_samples.device_id` -> `meter_devices`. Each row stores a cumulative kWh counter and the
  raw Tuya response, including `device.online`. Period consumption is derived from the daily
  sample deltas.
- `billing_periods` is unique per building + `period_start` + `period_end`, so a month can have
  partial periods besides the full one. A partial unique index allows only one `pending_review`
  period per building + month.
- `billing_lines.period_id` -> `billing_periods`, `billing_lines.unit_id` -> `units`.
- `output_files.period_id` -> `billing_periods` (R2 storage key + profile + type). Nothing reads
  these files back yet: panel downloads regenerate the CSV and PDF from `billing_lines`.
- `login_attempts` holds the login rate-limit counters, keyed by a hash of the email.

## Conventions

- **Rounding**: round only the final per-unit total, to 2 decimals, half-up. kWh to 3 decimals.
- **Time zone**: store timestamps in UTC (`timestamptz`); display in Argentina time. Billing days
  and months use fixed UTC-3 (`src/lib/billing-period.ts`); `buildings.timezone` is stored but does
  not affect billing. The tariff cron runs at 05:00 UTC, the sample cron at 06:00 UTC and the
  monthly-close cron at 07:00 UTC.
- **Validation**: Zod at every API boundary.
- **Tuya**: `TuyaConnector` authenticates with the single project-level `TUYA_ACCESS_KEY` and
  `TUYA_SECRET_KEY` environment variable set, then reads each device by its Tuya device ID. It
  converts the counter with the scale from the device specification, never an assumed one.
- **Cloud credentials**: server-only environment variables. Never database data, client data,
  logs, forms, seed data, documentation values, or responses.
- **Tenant scoping**: every admin-facing read and write filters by the session's
  `building_admin_id`. Cron jobs run across all tenants.
- **Traceability**: every billed amount must be reconstructible from
  `meter_samples.raw_payload` + `billing_lines.pricing_breakdown`.

## Monthly billing cycle

1. Vercel Cron calls `/api/cron/sync-tariffs` daily at 05:00 UTC. It imports ENRE publications from
   October 2026 through the current month. A month with neither 0 nor 6 stored rows fails the sync.
2. Vercel Cron calls `/api/cron/poll-samples` daily at 06:00 UTC and stores each device's
   cumulative counter. One failed device is logged and does not stop the others. A device Tuya
   reports offline is still stored (its last counter) and flagged; the panel shows it as
   "Desconectado". Failed and offline devices raise a team alert.
3. Vercel Cron calls `/api/cron/monthly-close` daily at 07:00 UTC. It closes every building whose
   prior month is due, up to five at a time, and stops starting new ones after 240 seconds. A
   building that fails stays `failed` without stopping the others. Untried buildings run first,
   then the oldest retries. Later daily runs pick up what failed or did not fit, and a `processing`
   period older than 15 minutes counts as abandoned and is reclaimed. Failed and deferred
   buildings raise a team alert with the real cause; the admin only sees a generic message.
4. Each close snapshots the building's counters best effort (an unreadable breaker is alerted, not
   fatal: the 06:00 poll already stored the closing reading), derives daily consumption from
   `meter_samples`, prices it with the G1 tariff of the building's distribuidora for the billed
   month, and generates `billing_lines` (including units at $0). A missing tariff fails the close.
5. Generate CSV (generic profile) + per-unit PDFs and upload them to R2. Email the admin with the
   CSV attached. State: `pending_review`.
6. The admin reviews, approves, and enters the amounts into the expensas statement by hand,
   from the panel or the CSV. From there on Evon is not involved. An approved full month can be
   reverted to `pending_review`.

Consumption edge cases:

- A device is billed when it has the closing-day sample and at least one earlier sample in the
  window. A day without a sample stays at 0 kWh: its consumption shows up in the next sample
  (the counter is cumulative) and `billing_lines.detail` lists it under "Días sin lectura". A
  device installed mid-month starts at its first sample.
- A device without the closing-day sample, or without any earlier sample, is left out of the
  charge. The unit's line stays, possibly at $0, under "Lecturas incompletas".
- A decreasing counter fails the close (`El contador retrocedió`). Only the usage graph treats a
  drop as a device reset.

On-demand calculation: the review page can calculate a month through yesterday, including a partial
month. It uses the stored samples and goes straight to `approved`, without a new counter read, R2
upload or email. Approved partial periods cannot be reverted. Exception: retrying a `failed` full
month from the panel follows the automatic close (fresh counters, R2, email, `pending_review`).

See ADR 0001 for the state machine. No code sets the `exported` state yet.

## TODO / open questions

- [ ] **Tuya pilot validation**: confirm physical devices, counter scale and daily sample
      reliability over a full month with a real account. The implemented connector expects a
      cumulative `total_forward_energy` counter.
- [ ] **CSV layout** the pilot administrator prefers. For now: a generic profile
      (`unidad, monto, kwh, fecha_inicio, fecha_fin`). Other layouts are added as new profiles.
- [ ] **Detailed tariff rules** (VAT, surcharges, fixed charge). For now:
      `amount = kWh x price_per_kwh` with ENRE's variable charge and no margin.
- [ ] **Tariff category**: each building is billed at the G1 tariff of its distribuidora
      (EDENOR or EDESUR). Confirm that G1 is the right category for the pilot.
- [ ] **Admin provisioning**: admins, passwords and device registrations are created with
      `pnpm admin:create` and `pnpm admin:register-device`. There is no signup, password reset or
      registration screen.
- [ ] **`exported` state**: define what sets it, or remove it.
- [ ] **Pilot building**: not yet identified. It unblocks the CSV layout and the tariff
      numbers.

## Current implementation status

- Tuya authentication, counter reads, daily samples, ENRE tariff import, pricing, billing lines and
  the automated close flow are implemented and tested locally and in CI.
- Login and per-admin data isolation are implemented, with integration tests in CI.
- The panel manages buildings, units and devices, shows ENRE tariffs (read-only), and handles
  monthly review, approval and downloads.
- CSV/PDF generation, Cloudflare R2 upload and Resend email delivery are implemented but require
  real service credentials and an end-to-end pilot execution.
- Team alerts by email, offline-breaker detection and `pnpm pilot:check` are implemented. See
  `docs/pilot-runbook.md` for the pilot checklist.

## Running locally

```
pnpm install
docker-compose up -d            # local Postgres
pnpm prisma migrate dev
pnpm db:seed                    # optional demo data; wipes business tables
pnpm dev                        # Next.js
pnpm test                       # Vitest; integration tests need TEST_DATABASE_URL
pnpm admin:create --email <email> --name <name>          # create an admin or reset a password
pnpm admin:register-device --email <email> --device <id> # allow a Tuya device for that admin
pnpm pilot:check                # readiness checklist against the configured services
```

Seeded admins have no password: set one with `pnpm admin:create --email <email>`.
