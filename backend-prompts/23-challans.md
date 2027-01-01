# Prompt 23 — Pickup Challans (Admin + Transporter)

Read conventions, `src/db/schema/operations.ts` (`pickup_challans`), `core.ts`, `fleet.ts`, `shipments.ts`, `src/services/sequence.service.ts`, `src/services/notification.service.ts`, `src/modules/documents/document.service.ts` (`renderChallanHtml`), `src/services/org.service.ts`, `src/lib/http.ts` (`sendHtml`). Admin manages all; transporter manages only own `transporter_id = req.auth.userId`.

## Shared helper `src/modules/challans/challans.service.ts`
Export:
```ts
export function computeChallanUpdate? not needed
export async function renderChallanPrint(challanId: string, organizationId: string, actor: { role: 'admin'|'transporter'; userId: string }): Promise<string>
```
`renderChallanPrint`: load challan org+id; if actor.role transporter require `transporter_id === actor.userId` else 404; load org via getOrganization; if challan.shipment_id load shipment lr/tracking; if challan.transporter_id load user name/company; if challan.truck_id load registration; if challan.driver_id load driver name; call `renderChallanHtml` with fields; return HTML.
Also `loadChallanDetail(executor, orgId, id)` returning challan + `shipment` summary + transporter `{ id, name, company_name }` + truck `{ id, registration_number }` + driver `{ id, name }`; 404 `CHALLAN_NOT_FOUND`.

## Schemas `src/modules/challans/challans.schema.ts`
- `challanListQuerySchema`: pagination + `status?` enum `DRAFT|DISPATCHED|PICKED_UP|CANCELLED`, `date_from?`/`date_to?` YYYY-MM-DD (pickup_date), `search?` (challan_number, pickup_location, contact_name, goods_description), admin-only extra `transporter_id?` uuid (ignore/reject for transporter). Make separate `adminChallanListQuerySchema` extending with transporter_id; `transporterChallanListQuerySchema` without.
- `challanBodySchema` base: `{ transporter_id?: uuid, truck_id?: uuid, driver_id?: uuid, shipment_id?: uuid, pickup_date: YYYY-MM-DD, pickup_location: string 2..500, contact_name?: string max150, contact_phone?: string, goods_description: string min2, package_count?: int>0, weight_kg?: decimal>0, notes?: string max1000 }`. Admin create requires `transporter_id`; transporter create schema omits transporter_id and forbids? `z.object` without transporter_id (strip? default zod strips unknown). Update schemas optional fields (no transporter_id change? Admin update can change transporter_id? disallow to preserve ownership; omit). Status body: `{ status: z.enum(['DISPATCHED','PICKED_UP','CANCELLED']), remarks?: string max500 }`. Params uuid schemas.

## Admin routes `adminChallansRouter` mounted `/admin/pickup-challans` (`src/modules/challans/admin-challans.routes.ts`)
Guard `requireAuth`, `requireRole('admin')`:
- `GET /` validate admin list query: org filters; search via `or(ilike(...))` on challan_number, pickup_location, contact_name, goods_description; date range on pickup_date (`>= date_from`, `<= date_to`); order created_at desc; paginate. Return rows + meta.
- `POST /`: validate body. Transaction: verify `transporter_id` user exists org role `transporter` status ACTIVE else `Unprocessable('Transporter not found or inactive', 'TRANSPORTER_NOT_FOUND')` (or 404). If truck_id: load truck org; must exist and `ownership_type = 'TRANSPORTER_OWNED' AND transporter_id = body.transporter_id` else `Unprocessable('Truck does not belong to selected transporter', 'TRUCK_TRANSPORTER_MISMATCH')`. If driver_id: load driver org active; if driver.transporter_id is not null and != body.transporter_id -> mismatch error `DRIVER_TRANSPORTER_MISMATCH`? Allow company drivers (`transporter_id null`) for admin. If shipment_id: verify shipment org and not CANCELLED. Normalize contact_phone via normalizeIndianMobile if present else null. Generate `challan_number = nextSequence(tx, orgId, 'PICKUP_CHALLAN', { prefix: 'PC-', padLength: 6 })`. Insert status DRAFT, created_by actor. Audit `pickup_challan.created`. Return `sendCreated(loadChallanDetail(...))`.
- `GET /:id`: detail.
- `PUT /:id`: tx lock challan org+id; only status `DRAFT` else `Conflict('Only draft challans can be edited', 'CHALLAN_NOT_EDITABLE')`; validate truck/driver/shipment references same rules using existing transporter_id (if truck_id/driver_id/shipment_id supplied); update fields; audit `pickup_challan.updated`; return detail.
- `POST /:id/status`: tx lock; validate transition:
  - `DRAFT -> DISPATCHED`
  - `DISPATCHED -> PICKED_UP`
  - `DRAFT|DISPATCHED -> CANCELLED`
  Any other (same status or from PICKED_UP/CANCELLED) -> `Conflict('Invalid challan status transition', 'INVALID_CHALLAN_TRANSITION')`.
  Update status. If `DISPATCHED`: createNotification to transporter user `{ organizationId, userId: transporter_id, type: 'CHALLAN_DISPATCHED', title: 'Pickup challan dispatched', body: 'Challan <number> for pickup on <date>', data: { challan_id, challan_number, shipment_id } }`. If `PICKED_UP`: createAdminNotifications type `CHALLAN_PICKED_UP` title/body with challan number data. Audit `pickup_challan.status_changed` metadata `{ from, to, remarks? }`. After tx return updated detail.
- `DELETE /:id`: tx lock; only DRAFT else Conflict `CHALLAN_NOT_EDITABLE`; delete; audit `pickup_challan.deleted`; `sendNoContent`.
- `GET /:id/print`: call `renderChallanPrint(id, orgId, { role: 'admin', userId })`; `sendHtml`.

## Transporter routes `transporterChallansRouter` mounted `/transporter/pickup-challans` (`src/modules/challans/transporter-challans.routes.ts`)
Guard `requireAuth`, `requireRole('transporter')`; all queries filter `transporter_id = req.auth.userId AND organization_id = org`.
- `GET /`: same list without transporter filter; search/status/date; pagination; return rows + meta.
- `POST /`: validate transporter schema. Transaction: if truck_id -> must be own truck (`transporter_id = userId`, org) else `Unprocessable('Truck does not belong to you', 'TRUCK_NOT_OWNED')`; if driver_id -> must be own driver (`drivers.transporter_id = userId`) else `DRIVER_NOT_OWNED`; if shipment_id -> must have an assignment for this shipment to a truck owned by this transporter (`shipment_assignments` join trucks where shipment_id, trucks.transporter_id=userId, assignment status <> REJECTED/CANCELLED) else `Forbidden('Shipment is not assigned to your fleet', 'SHIPMENT_NOT_ASSIGNED')`. Generate `PICKUP_CHALLAN` sequence prefix `PC-`; insert `transporter_id: req.auth.userId`, status DRAFT; audit `pickup_challan.created` (actor transporter); return detail.
- `GET /:id`: load detail; if `challan.transporter_id !== userId` -> 404 (do not reveal).
- `PUT /:id`: own + DRAFT only; validate own truck/driver/shipment rule if fields supplied; update; audit.
- `POST /:id/status`: own; transitions same (`DRAFT->DISPATCHED->PICKED_UP`, `DRAFT|DISPATCHED->CANCELLED`); if DISPATCHED or PICKED_UP notify admins via `createAdminNotifications` type `CHALLAN_DISPATCHED`/`CHALLAN_PICKED_UP` with challan details; audit; return detail.
- `GET /:id/print`: own check; `renderChallanPrint`; `sendHtml`.
- `DELETE /:id` optional DRAFT own delete -> 204; audit.

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
