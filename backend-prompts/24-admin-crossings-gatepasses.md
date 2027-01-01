# Prompt 24 — Admin Crossings (Katt Modes) and Gate Passes (Branch Snapshot, TDS)

Read conventions, `src/db/schema/operations.ts` (`crossings`, `gate_passes`), `core.ts`, `fleet.ts`, `shipments.ts`, `src/services/sequence.service.ts`, `src/services/org.service.ts`, `src/services/audit.service.ts`, `src/lib/money.ts` (`toPaise`, `fromPaise`, `mulRate`, `addMoney`, `subMoney`, `roundMoney`). Admin role only.

## Shared calculation `src/modules/crossings/crossings.service.ts`
Export pure helper:
```ts
export function calculateCrossingAmounts(input: {
  katt_rate_mode: 'PERCENT'|'PER_NAG'|'PER_KG'|'CUSTOM';
  katt_rate_value: string | number;
  base_amount?: string | number | null;
  nag_count?: number | null;
  weight_kg?: string | number | null;
  other_charges?: string | number | null;
}): { katt_amount: string; other_charges: string; total_amount: string }
```
Rules (use integer paise arithmetic; rates stored as strings):
- `other = roundMoney(other_charges ?? 0)`; nonnegative else Unprocessable.
- `PERCENT`: require base_amount > 0 else `Unprocessable('Base amount is required for PERCENT katt', 'BASE_AMOUNT_REQUIRED')`; `katt = mulRate(base_amount, katt_rate_value)`.
- `PER_NAG`: require nag_count integer > 0 else `Unprocessable('Nag count is required for PER_NAG katt', 'NAG_COUNT_REQUIRED')`; `kattPaise = toPaise(katt_rate_value) * nag_count`; `katt = fromPaise(kattPaise)` (katt_rate_value is per-nag amount).
- `PER_KG`: require weight_kg > 0 else `Unprocessable('Weight is required for PER_KG katt', 'WEIGHT_REQUIRED')`; `kattPaise = Math.round((toPaise(katt_rate_value) * toPaise(weight_kg)) / 100)`; `katt = fromPaise(kattPaise)` (both amounts 2dp; weight stored 2dp).
- `CUSTOM`: `katt = roundMoney(katt_rate_value)`.
- All nonnegative; `total_amount = addMoney(katt, other)`.

## Crossings routes `/api/v1/admin/crossings` (`src/modules/crossings/crossings.routes.ts`)
Schemas:
- `crossingListQuerySchema`: pagination + `direction?` enum, `date_from?`/`date_to?` YYYY-MM-DD (crossing_date), `shipment_id?` uuid, `search?` (crossing_number, crossing_point).
- `crossingBodySchema`: `{ direction: z.enum(['OUTWARD','INWARD']), crossing_date: YYYY-MM-DD, crossing_point: string min2 max200, truck_id?: uuid, hired_vehicle_id?: uuid, driver_id?: uuid, shipment_id?: uuid, goods_description?: string, package_count?: int>0, nag_count?: int>0, weight_kg?: decimal>0, base_amount?: decimal>=0, katt_rate_mode: z.enum(['PERCENT','PER_NAG','PER_KG','CUSTOM']), katt_rate_value: decimal>=0, other_charges?: decimal>=0 default 0, notes?: string max1000 }` with refine not both truck_id and hired_vehicle_id. Update schema all optional with refine if both present? use partial then service checks.
Route handlers guard `requireAuth`, `requireRole('admin')`:
- `GET /` list org; filters; search `or(ilike(crossings.crossing_number, pattern), ilike(crossings.crossing_point, pattern))`; order crossing_date desc, created_at desc; paginate.
- `POST /`: validate; verify referenced IDs belong org and not null (`truck_id`, `hired_vehicle_id`, `driver_id`, `shipment_id`); reject both vehicle ids; compute amounts via helper (pass current fields); generate `crossing_number = nextSequence(tx, orgId, 'CROSSING', { prefix: 'CR-', padLength: 6 })`; insert with computed amounts, created_by; audit `crossing.created` metadata `{ crossing_number, total_amount }`; return `sendCreated` row.
- `GET /:id`: org row or 404 `CROSSING_NOT_FOUND`.
- `PUT /:id`: tx? lock row; verify refs; merge existing values with body (undefined keeps existing) and recompute amounts; update; audit `crossing.updated`; return updated.
- `DELETE /:id`: lock; delete; audit `crossing.deleted`; `sendNoContent`.

## Gate pass routes `/api/v1/admin/gate-passes` (`src/modules/gate-passes/gate-passes.routes.ts`)
Schemas:
- `gatePassListQuerySchema`: pagination + `status?` `DRAFT|ISSUED|CANCELLED`, `date_from?`/`date_to?` (created_at or issued_at? use created_at), `shipment_id?` uuid, `search?` (gate_pass_number, party_name).
- `gatePassBodySchema`: `{ shipment_id?: uuid, truck_id?: uuid, hired_vehicle_id?: uuid, party_name: string min2 max200, goods_description: string min2, package_count?: int>0, weight_kg?: decimal>0, freight_amount?: decimal>=0 default 0, other_charges?: decimal>=0 default 0, tds_rate?: decimal>=0 <=10 default 2, notes?: string max1000 }` with at most one of truck_id/hired_vehicle_id. Update schema all optional (same rule).
Helper `buildBranchSnapshot(org)` -> `{ name: org.name, address: [org.address, org.city, org.state, org.pincode].filter(Boolean).join(', ') || org.name, gstin: org.gstin ?? null, state_code: org.state_code, phone: org.phone ?? null }`.
Computation: `gross = addMoney(freight_amount ?? 0, other_charges ?? 0)`; `tds_amount = mulRate(gross, tds_rate)`; `net_total = subMoney(gross, tds_amount)`.
Route handlers guard admin:
- `GET /` list org filters/search; order created_at desc; paginate.
- `POST /`: validate; verify refs org; load org via getOrganization; compute; generate `gate_pass_number = nextSequence(tx, orgId, 'GATE_PASS', { prefix: 'GP-', padLength: 6 })`; insert `branch_snapshot: buildBranchSnapshot(org)`, status DRAFT, amounts, created_by; audit `gate_pass.created`; return `sendCreated`.
- `GET /:id`: org row or 404 `GATE_PASS_NOT_FOUND`.
- `PUT /:id`: lock; only DRAFT else `Conflict('Only draft gate passes can be edited', 'GATE_PASS_NOT_EDITABLE')`; verify refs; merge fields; recompute gross/tds/net; branch_snapshot remains original; update; audit `gate_pass.updated`; return updated.
- `POST /:id/issue`: tx lock; require DRAFT else `Conflict('Gate pass cannot be issued from current status', 'GATE_PASS_NOT_ISSUABLE')`; update `status: 'ISSUED'`, `issued_at: now`, `issued_by: req.auth.userId`; audit `gate_pass.issued`; return updated.
- `POST /:id/cancel`: tx lock; allow DRAFT/ISSUED -> CANCELLED; if already CANCELLED -> Conflict `GATE_PASS_ALREADY_CANCELLED`; update status CANCELLED; audit `gate_pass.cancelled`; return updated. Body optional none.
- `DELETE /:id` optional DRAFT only -> delete + audit `gate_pass.deleted`; 204.

## Tests `backend/tests/crossings.test.ts`
Pure unit tests for `calculateCrossingAmounts`: PERCENT 1000 @ 2% -> `20.00` + other `5.00` -> total `25.00`; PER_NAG rate `50.00` × nag 3 -> `150.00`; PER_KG rate `1.50` × weight 100.00 -> `150.00`; CUSTOM `125.50`; missing base/nag/weight throws `Unprocessable`. No DB required.

## Finish
Run `npm run typecheck` and `npm test`. Report results.
