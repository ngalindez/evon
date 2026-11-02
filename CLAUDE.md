# Evon — Project Guide (CLAUDE.md)

This file orients Claude Code. It summarizes what Evon is, the decisions already made, the
architecture, and the conventions. Unknowns are marked as TODO and resolved as we go. Keep
this file at the repo root.

## What Evon is

A B2B service for building administrators in Argentina. It automates billing the electricity
used to charge electric cars in individual parking spots, injecting it as one more line item
in the monthly expensas (building-fee) statement.

Flow: one smart breaker per parking spot measures kWh -> Evon reads them from one project-wide
Tuya cloud account -> applies the current electricity tariff -> generates a CSV the
administrator downloads or reads in the panel and enters by hand into the expensas statement.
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
- **Distribuidora**: the electricity utility (EDESUR / EDENOR). Defines the per-kWh tariff.
- **Smart breaker**: a WiFi meter installed in each parking spot's panel (Tuya in the pilot). The
  source of consumption data. Table: `meter_devices`.
- **Export profile**: the layout of the downloadable consumption CSV. MVP ships only the
  generic profile.

## MVP scope

In scope:

- Connector to the Tuya cloud. It reads each device's cumulative `total_forward_energy` counter.
- Pricing engine (kWh x price; no margin for now).
- CSV generation (generic profile) and per-unit detail PDF.
- Building-admin web panel (configure buildings/units/tariffs, review the month, download CSV).
- Automated monthly closing cycle.

Out of scope (roadmap):

- Resident app, remote charge control, reservations, CSMS (V2).
- Collection-platform integration and payment reconciliation (V3).

## Stack

- **Framework**: Next.js (App Router) + TypeScript (strict). Panel and API in the same project.
- **Hosting**: Vercel. Daily sampling and close crons via Vercel Cron.
- **Database**: Neon (Postgres). Two URLs: pooled (queries) and direct (migrations).
- **ORM / migrations**: Prisma.
- **File storage**: Cloudflare R2.
- **Email**: Resend.
- **Package manager**: pnpm.
- **Lint/format**: Biome. **Tests**: Vitest. **Validation**: Zod. **UI**: Tailwind.
  **Auth**: Auth.js v5 with JWT sessions. The wiring exists, but `authorize()` currently returns
  `null`; no real login or tenant scoping is active yet. Cron routes are machine-auth: guarded by
  an `Authorization: Bearer CRON_SECRET` check — non-optional because the close endpoint is public
  HTTP.
- **Money**: NUMERIC columns in Postgres + `Prisma.Decimal` in code (a bundled decimal.js; no
  standalone decimal.js dep — see ADR 0002). **Never float.**

## Folder structure

```
evon/
|- prisma/
|  |- schema.prisma
|  |- migrations/
|- src/
|  |- app/                          # Next.js App Router (UI + API)
|  |  |- (panel)/                   # building-admin panel pages
|  |  |  |- login/  buildings/  periods/  tariffs/
|  |  |- api/                       # route handlers = the HTTP API
|  |  |  |- buildings/  periods/  tariffs/
|  |  |  |- cron/monthly-close/     # called daily by Vercel Cron
|  |- server/                       # business logic (server-only)
|  |  |- catalog/  metering/  tariffs/  pricing/  billing/  output/
|  |  |- orchestration/billing-cycle.ts
|  |- connectors/tuya/              # project-wide Tuya integration
|  |- infra/                        # support
|  |  |- auth/  crypto/  db/  notifications/  storage/  config/  observability/
|  |- lib/                          # shared types, Money/Decimal, utils
|- vercel.json                      # defines the day-1 Cron Job
|- .env.example
|- docker-compose.yml               # local Postgres for development
|- package.json
```

Dependency rule: `app/` -> `server/` -> (`connectors/` | `infra/` | `lib/`). Never the reverse.
Everything under `server/`, `connectors/`, and `infra/` is server-only (never bundled to the client).

## Data model

Configuration tables: `buildings`, `units`, `meter_devices`, `tariffs`.

Metering table: `meter_samples`. Monthly-cycle tables: `billing_periods`, `billing_lines`.

Peripheral: `building_admins`, `output_files`.

Key relations and notes:

- `building_admins` is the tenant root. One row = one customer = one login (MVP).
- `buildings.building_admin_id` -> `building_admins`. One admin manages many buildings.
- `units.building_id` -> `buildings`.
- `meter_devices.unit_id` -> `units`. `meter_devices.provider_device_id` is globally unique because
  every device belongs to the same Tuya project.
- `tariffs` does not belong to a building: looked up by distribuidora + effective date.
- `meter_samples.device_id` -> `meter_devices`. Each row stores a cumulative kWh counter and the
  raw Tuya response. Period consumption is derived from the daily sample deltas.
- `billing_lines.period_id` -> `billing_periods`, `billing_lines.unit_id` -> `units`.
- `output_files.period_id` -> `billing_periods` (R2 storage key + profile + type).

## Conventions

- **Rounding**: round only the final per-unit total, to 2 decimals, half-up. kWh to 3 decimals.
- **Time zone**: store timestamps in UTC (`timestamptz`); display in Argentina time. The sample
  cron runs at 06:00 UTC and the monthly-close cron at 07:00 UTC.
- **Validation**: Zod at every API boundary.
- **Tuya**: `TuyaConnector` authenticates with the single project-level `TUYA_ACCESS_KEY` and
  `TUYA_SECRET_KEY` environment variable set, then reads each device by its Tuya device ID.
- **Cloud credentials**: server-only environment variables. Never database data, client data,
  logs, forms, seed data, documentation values, or responses.
- **Traceability**: every billed amount must be reconstructible from
  `meter_samples.raw_payload` + `billing_lines.pricing_breakdown`.

## Monthly billing cycle

1. Vercel Cron calls `/api/cron/poll-samples` daily at 06:00 UTC and stores each device's
   cumulative counter.
2. Vercel Cron calls `/api/cron/monthly-close` daily at 07:00 UTC. It closes every building whose
   prior month is due, up to five at a time, and stops starting new ones after 240 seconds. A
   building that fails stays `failed` without stopping the others. Untried buildings run first,
   then the oldest retries. Later daily runs pick up what failed or did not fit, and a `processing`
   period older than 15 minutes counts as abandoned and is reclaimed. Each close snapshots the
   building's counters, derives daily consumption from
   `meter_samples`, applies the tariff in effect each day, and generates `billing_lines`
   (including units at $0).
3. Generate CSV (generic profile) + per-unit PDFs. State: `pending_review`.
4. Notify the admin by email with the CSV attached.
5. The admin reviews, approves, and enters the amounts into the expensas statement by hand,
   from the panel or the CSV. From there on Evon is not involved.

## TODO / open questions

- [ ] **Tuya pilot validation**: confirm credentials, physical devices, counter scale and daily
      sample reliability with a real account. The implemented connector expects a cumulative
      `total_forward_energy` counter.
- [ ] **CSV layout** the pilot administrator prefers. For now: a generic profile
      (`unit, concept, amount, detail`). Other layouts are added as new profiles.
- [ ] **Detailed tariff rules** (VAT, surcharges, fixed charge, source of the tariff tables).
      For now: `amount = kWh x price_per_kwh`, `margin = 0`, price entered manually with an
      effective date.
- [ ] **Pilot building**: not yet identified. It unblocks the CSV layout and the tariff
      numbers.

## Current implementation status

- Tuya authentication, counter reads, daily samples, daily tariff pricing, billing lines and the
  automated close flow are implemented and tested locally.
- CSV/PDF generation, Cloudflare R2 upload and Resend email delivery are implemented but require
  real service credentials and an end-to-end pilot execution.
- The panel manages buildings, units, devices and tariffs, but its login and tenant
  isolation are not implemented.

## Running locally

```
pnpm install
docker-compose up -d            # local Postgres
pnpm prisma migrate dev
pnpm dev                        # Next.js
pnpm test                       # Vitest
```
