# Evon

Evon bills the electricity used to charge electric cars in building parking spots, injecting it
as a line item in the monthly building-fee statement. This glossary fixes the language. The
schema is all English; untranslatable Argentine domain terms live here only.

## Language

**Building** (es: consorcio):
A horizontal-property building under Argentine "propiedad horizontal" law.
_Avoid_: consorcio (identifiers), property, complex.

**Unit** (es: unidad funcional):
An individually-owned space (apartment or parking spot) — the thing that gets billed.
_Avoid_: UF, apartment, lot.

**Building admin** (es: administrador):
Evon's paying customer; manages several Buildings (~13). The tenant root. NOT an Evon employee.
_Avoid_: admin, administrator (ambiguous with Evon staff), customer, company.

**Distribuidora**:
The electricity utility (EDESUR / EDENOR). Stored on each Building. Billing currently uses the
EDENOR G1 Tariff for every Building.
_Avoid_: provider, utility company.

**ENRE**:
The regulator whose monthly publications are the source of every Tariff.

**Smart breaker**:
A Tuya WiFi meter in a parking spot's panel; the source of consumption data.
_Avoid_: disyuntor, meter (the device is the breaker; its data is a Meter sample).

**Meter device registration**:
Permission for a Building admin to attach a specific Tuya device ID to one of their Units.
_Avoid_: device ownership, license.

**Meter sample** (es, in the panel: lectura):
One stored snapshot of a Smart breaker's cumulative kWh counter, plus the cloud's raw payload kept
for traceability. Consumption is the difference between Meter samples.
_Avoid_: reading (identifiers), measurement.

**Tariff**:
A per-kWh price for one Distribuidora, classification (G1 / G2 / G3) and month, imported from ENRE.
Not owned by a Building.
_Avoid_: rate, price (price is one field of a Tariff).

**Expensas**:
The monthly common building fee each Unit pays. The statement Evon's line item joins.
_Avoid_: fees, dues (keep the Spanish term — it is the customer's word).

**Export profile**:
The layout of the downloadable consumption CSV. MVP ships only the generic profile.
_Avoid_: format, template.

**Billing period**:
One billed window for one Building: normally a full month, or part of a month when calculated on
demand from the panel. Moves through a state machine (see ADR).
_Avoid_: month, cycle.

**Billing line**:
The per-Unit charge produced for a Billing period (including Units at $0).
_Avoid_: charge, item, row.

## Relationships

- A **Building admin** owns many **Buildings** (tenant root).
- A **Building admin** has many **Meter device registrations**.
- A **Building** has many **Units**.
- A **Smart breaker** belongs to one **Unit** and is addressed by its globally unique device ID in
  Evon's single project-wide Tuya account.
- A **Smart breaker** has many **Meter samples**.
- A **Tariff** is global, looked up by **Distribuidora** + classification + month — not owned by a
  Building.
- A **Billing period** belongs to one **Building** and has many **Billing lines**.
- A **Billing line** belongs to one Billing period + one Unit.

## Example dialogue

> **Dev:** "When the monthly close runs, does it create a **Billing line** for every **Unit**?"
> **Domain expert:** "Yes — every Unit in the Building, even ones at $0, so the **Building admin**
> has the complete list to enter into the **Expensas** statement. The line's amount comes from the
> differences between that Unit's **Smart breaker** **Meter samples**, times the month's **Tariff**."

## Flagged ambiguities

- "administrator" was ambiguous between Evon's customer and Evon staff — resolved: **Building
  admin** is always the customer. Evon staff are out of the domain model entirely for MVP.
- "meter" conflated the device and its data — resolved: the device is a **Smart breaker**, the
  data is a **Meter sample**. The panel still says "lectura" to users.
