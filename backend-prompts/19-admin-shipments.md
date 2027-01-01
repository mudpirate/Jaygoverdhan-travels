# Prompt 19 — Admin Shipments (LR/Bilty) CRUD, GST, TBB Invoice, EDD, Cancel

Read conventions, `src/db/schema/core.ts`, `parties-master.ts`, `shipments.ts`, `fleet.ts`, `billing-config.ts`, `operations.ts` (`pods`), `src/services/sequence.service.ts`, `billing.service.ts` (`computeGstBreakdown`, `createTbbInvoiceForShipment`, `cancelInvoicesForShipment`), `src/services/notification.service.ts`, `src/services/audit.service.ts`, `src/lib/money.ts`, `src/lib/strings.ts`, `src/realtime/emitter.ts`. Admin role only.

## Shared module `src/modules/shipments/shipments.service.ts`
Exports reused by later prompts:
```ts
export function generateTrackingNumber(): string // 'JGR' + 10 uppercase hex chars from crypto.randomBytes(5).toString('hex').toUpperCase()
export interface AppendTrackingInput { organizationId: string; shipmentId: string; eventType: TrackingEventType; status?: ShipmentStatus | null; source: 'DRIVER'|'ADMIN'|'SYSTEM'|'GPS'; actorUserId?: string | null; lat?: string | number | null; lng?: string | number | null; speedKmph?: string | number | null; heading?: string | number | null; accuracyM?: string | number | null; locationText?: string | null; remarks?: string | null; metadata?: Record<string, unknown>; occurredAt?: Date; }
export async function appendTrackingEvent(tx: DbClient, input: AppendTrackingInput): Promise<ShipmentTrackingRow>
export function emitShipmentTracking(row: ShipmentTrackingRow, organizationId: string, opts?: { transporterId?: string | null; driverUserId?: string | null; shipmentRoom?: string | null }): void
```
`appendTrackingEvent`: insert `shipment_tracking` with snake_case fields, numeric lat/lng etc stringified via `roundMoney`? For coordinates use `String(value)`; `metadata ?? {}`; `occurred_at ?? new Date()`; return row. `emitShipmentTracking`: `emitToAdmins(org, socketEvents.shipmentMilestone, payload)`, if `shipmentRoom` emit `emitToShipment(shipmentRoom, socketEvents.shipmentMilestone, payload)`, if opts.transporterId emit fleet, if opts.driverUserId emit to user; payload `{ shipment_id, tracking_number? no, event_type, status, source, lat, lng, speed_kmph, location_text, remarks, metadata, occurred_at, created_at }`. Never throw (wrap in try/catch).
Also export `loadShipmentDetail(executor, organizationId, shipmentId)` returning `{ shipment, consignor, consignee, items, charges, tracking (asc occurred_at), assignment (latest non-cancelled/non-rejected or latest active), vehicle, driver, invoices (non-cancelled summary), pod }`; throw `NotFound('Shipment not found', 'SHIPMENT_NOT_FOUND')`.

## Schemas `src/modules/shipments/admin-shipments.schema.ts`
Party object `partyBodySchema = { saved_party_id?: uuid, name: string 2..200, phone?: string, gstin?: string, address: string, city: string, state: string, state_code: string length 2, pincode?: string regex PINCODE_REGEX }`.
`createShipmentBodySchema`:
- `bill_to`: enum `CONSIGNOR|CONSIGNEE` default `CONSIGNOR`
- `consignor`, `consignee`: partyBodySchema
- `origin_city`, `origin_state` (required), `origin_state_code` (2), `origin_pincode?`, `origin_lat?`, `origin_lng?` numeric-ish; same `destination_*` required city/state/state_code
- `route_total_km?` positive number/string decimal, `pickup_date?` date, `expected_delivery_date` ISO datetime string (required, must be future? allow any valid date; if invalid 422)
- `goods_description` min 2, `package_type?`, `package_count?` int>0, `gross_weight_kg?` >0, `charged_weight_kg?` >0, `declared_value?` >=0
- `ewb_number?`, `ewb_date?`, `ewb_expiry_date?`
- `freight_amount` >=0 decimal string/number required, `loading_charge?`, `unloading_charge?`, `other_charges?` default 0
- `gst_type` enum default `EXEMPT`, `gst_rate?` number 0..100
- `payment_mode` enum default `TO_PAY`, `advance_amount?` >=0 default 0, `notes?`
- `items?`: array max 50 of `{ description, package_type?, quantity int>0 default 1, weight_kg? >0, declared_value? >=0 }`
Update schema: same fields optional; no status/sequence/tracking. Use decimal validation helper regex `/^\d+(\.\d{1,2})?$/` or z.coerce.number min 0 then `roundMoney`; reject negative.
List query: `page,limit,search?,status? shipment_status enum,payment_mode?,gst_type?,bill_to?,date_from?,date_to?` (`created_at` date filters; add day end).
Reschedule body `{ expected_delivery_date: ISO datetime, remarks?: max 500 }`. Cancel body `{ reason: string min 3 max 500 }`.

## Routes `/api/v1/admin/shipments` (`src/modules/shipments/admin-shipments.routes.ts`)
Guard all: `requireAuth`, `requireRole('admin')`.

### `POST /` create
Inside `db.transaction`:
1. Load org (`getOrganization`). Normalize party phones (`normalizeIndianMobile` if provided else keep raw? store normalized 10-digit if valid else 422), GSTIN uppercase, state_code uppercase.
2. Compute amounts with money helpers: `subtotal = addMoney(freight_amount, loading_charge, unloading_charge, other_charges)`. Rate = body.gst_rate ?? Number(org.default_gst_rate). `computeGstBreakdown({ subtotal, gstType, gstRate })` returns cgst/sgst/igst/total (EXEMPT => zero tax). `total_amount`; validate `advance_amount <= total_amount` else `Unprocessable('Advance cannot exceed total amount', 'ADVANCE_EXCEEDS_TOTAL')`; `balance_amount = subMoney(total_amount, advance_amount)`.
3. LR number: `nextSequence(tx, org.id, 'LR', { prefix: org.lr_prefix + '-', padLength: 6 })`. Tracking number: loop up to 5 generating `generateTrackingNumber()` until not existing in shipments; if still collision throw `ServiceUnavailable('Could not generate tracking number', 'TRACKING_GENERATION_FAILED')`.
4. Insert `shipments` with all fields, `status: 'BOOKED'`, `created_by/updated_by: req.auth.userId`, totals strings, `route_progress_pct: '0.00'`, `expected_delivery_date: new Date(...)`.
5. Insert `shipment_parties` two rows (CONSIGNOR/CONSIGNEE) from body snapshots. Insert `shipment_charges` rows for each nonzero among FREIGHT (`Freight`), LOADING (`Loading Charge`), UNLOADING (`Unloading Charge`), OTHER (`Other Charges`), sort_order 0..3. Insert `shipment_items` if provided (else none).
6. Append tracking `BOOKED` source `ADMIN`, status `BOOKED`, actor req.auth.userId, remarks `'Shipment booked'`, metadata `{ lr_number, payment_mode }`.
7. If `payment_mode === 'TBB'`: `const invoice = await createTbbInvoiceForShipment(tx, { organizationId, shipmentId: shipment.id, actorUserId: req.auth.userId })` in the SAME transaction. If invoice creation fails roll back everything.
8. Audit `shipment.created` metadata `{ lr_number, tracking_number, payment_mode, invoice_id?: invoice.id }`.
After commit: emit `shipmentUpdated` to admins (`{ shipment_id, status: 'BOOKED', lr_number }`); result `{ shipment, consignor, consignee, items, charges, invoice: invoice ?? null }` via `sendCreated`. (Re-query detail inside/after tx.)

### `GET /` list
Filter org; apply search using `or(ilike(shipments.lr_number, pattern), ilike(shipments.tracking_number, pattern), ilike(shipments.goods_description, pattern), sql\`EXISTS (SELECT 1 FROM shipment_parties sp WHERE sp.shipment_id = ${shipments.id} AND sp.name ILIKE ${pattern})\`)`. Status/payment_mode/gst_type/bill_to filters; date_from/date_to on created_at. Count matching with same where. Fetch page ordered created_at desc. For each row attach `consignor_name`, `consignee_name` (query parties for ids in one query) and `invoice_status`? optional latest invoice number/status. Return `sendOk(res, rows, buildMeta(total,page,limit))`.

### `GET /:id`
`loadShipmentDetail`; also include formatted `documents` URL object? Optional add `document_urls: { lr, label, challan, invoice }` as relative admin paths. Return `sendOk`.

### `PUT /:id`
Validate update body (at least one field — schema refine non-empty). Transaction: lock shipment org+id `FOR UPDATE`. Allowed only if status in `BOOKED, ASSIGNED, LOADING`; otherwise `Conflict('Shipment can no longer be edited', 'SHIPMENT_NOT_EDITABLE')`. If any charge/financial field or party/goods change? Determine whether charges changed: if body has freight/loading/unloading/other/gst/advance/payment_mode/items/party and an active non-cancelled invoice exists for shipment -> `Conflict('Shipment has an active invoice; cancel it before changing billing fields', 'INVOICE_EXISTS')`. Simpler: if active invoice exists and any of `charges/payment_mode/bill_to/consignor/consignee/items` change -> conflict. Recompute totals if financial fields present; party updates upsert `shipment_parties` on `(shipment_id, party_type)` (use existing saved snapshot; update fields); replace charges rows (delete where shipment_id then insert computed rows); replace items if supplied. Update shipment (never directly change status/sequence/tracking). Audit `shipment.updated` metadata changed keys. After commit emit `shipmentUpdated` admins + shipment room; return updated detail. EDD changes here are allowed but use `/reschedule` for tracking event.

### `POST /:id/reschedule`
Body validated. Tx lock shipment; reject if status in `CANCELLED, DELIVERED, COMPLETED` -> `Conflict('Cannot reschedule a completed or cancelled shipment', 'INVALID_SHIPMENT_STATUS')`; update `expected_delivery_date`, `updated_by`, `updated_at`; append tracking `RESCHEDULED` source ADMIN status current, remarks body.remarks ?? `'Expected delivery date updated'`, metadata `{ previous_expected_delivery_date, new_expected_delivery_date }`; audit `shipment.rescheduled`. After commit emit track + shipmentUpdated; return updated detail. Notify assigned driver/transporter? optional: if active assignment driver user linked notify type `EDD_UPDATED` via createNotification after tx. Skip if complex; include.

### `POST /:id/cancel`
Body validated. Tx:
- lock shipment; if status `CANCELLED` -> Conflict `SHIPMENT_ALREADY_CANCELLED`; if `DELIVERED|COMPLETED` -> Conflict `SHIPMENT_ALREADY_DELIVERED`.
- select active assignments (`ASSIGNED, ACCEPTED, IN_PROGRESS`) with join truck/driver `FOR UPDATE`; for each: set assignment status `CANCELLED`, `updated_at`; collect driver/user/transporter info. If truck_id: lock truck; if status in `BOOKED, ON_TRIP` set `AVAILABLE`; if hired_vehicle_id: lock; if status `ON_TRIP` set `AVAILABLE`.
- `cancelInvoicesForShipment(tx, { organizationId, shipmentId, actorUserId })` (throws `SHIPMENT_HAS_PAID_INVOICE` if paid).
- update shipment `status: 'CANCELLED'`, `cancelled_at: now`, `cancellation_reason: reason`, `updated_by`.
- append tracking `CANCELLED` source ADMIN status CANCELLED remarks reason; audit `shipment.cancelled` metadata `{ lr_number, reason, cancelled_assignments: count }`.
- Collect notifications: for each active assignment with driver user id -> createNotification type `SHIPMENT_CANCELLED` (title/body/data shipment_id/lr_number); if truck transporter_id -> createNotification to transporter owner type `SHIPMENT_CANCELLED`. Use `dispatchExternal: false` optional; notification service handles.
After commit: `clearGpsState(shipmentId)` from `src/services/gps.service.ts` if exported later? Prompt 22 creates it; to avoid import failure now, delete redis keys directly: `redis.del('gps:latest:'+id)`, `redis.srem('gps:active:'+orgId,id)`. Emit shipmentUpdated + tracking event; return updated detail via `sendOk`.

## Tests `backend/tests/shipments.test.ts`
Integration (requires DB): create temp org (state `09`, lr_prefix `TST`, invoice_prefix `TINV`, default_gst 5) + admin user + saved consignor; call service or HTTP POST login -> POST `/api/v1/admin/shipments` with TBB, consignor/consignee, freight 1000, gst `CGST_SGST`, rate 5; assert 201, lr_number `TST-000001`, tracking `/^JGR[A-F0-9]{10}$/`, subtotal `1000.00`, cgst/sgst `25.00`, total `1050.00`, `invoice.invoice_number` `TINV-000001`; GET list includes it; reschedule adds tracking event; cancel -> status CANCELLED and invoice CANCELLED. Clean up in FK-safe order (tracking, parties, charges, items, invoice_items, invoices, shipment, user_sessions, user, saved party, sequences, org). If creating via HTTP, login sets cookies; simpler call routes through supertest agent.

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
