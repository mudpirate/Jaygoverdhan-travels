# Prompt 27 — Admin Trip Sheets, Advances, Expense Review, Settlement, Trip P&L

Read conventions, `src/db/schema/trips-payroll.ts`, `shipments.ts`, `fleet.ts`, `core.ts`, `finance-enums.ts` (`payment_method`), `src/services/sequence.service.ts`, `src/services/audit.service.ts`, `src/services/notification.service.ts`, `src/lib/money.ts`, `src/lib/dates.ts`, `src/lib/files.ts`, `src/storage/index.ts`. Admin role only.

## Schemas `src/modules/trips/trips.schema.ts`
- `tripListQuerySchema`: pagination + `status? OPEN|CLOSED|SETTLED`, `trip_type? OWN_FLEET|HIRED|TRANSPORTER`, `truck_id?`, `hired_vehicle_id?`, `driver_id?`, `shipment_id?`, `date_from?`, `date_to?` (start_date).
- `createTripBodySchema`: `{ trip_type?: enum default OWN_FLEET, shipment_id?: uuid, truck_id?: uuid, hired_vehicle_id?: uuid, driver_id?: uuid, vendor_id?: uuid, origin_city?: string max100, destination_city?: string max100, start_date?: YYYY-MM-DD, end_date?: YYYY-MM-DD, start_odometer_km?: int>=0, end_odometer_km?: int>=0, freight_amount?: decimal>=0 default '0.00', notes?: string max1000 }` refine: not both truck_id and hired_vehicle_id; if both odometer provided end>=start. Update partial same rules.
- `advanceBodySchema = { amount: decimal>0, method: enum payment_method, reference_number?: string max100, paid_at?: ISO datetime, notes?: string max500 }`.
- `tripExpenseListQuerySchema`: pagination + `status? PENDING|APPROVED|REJECTED`, `driver_id?`, `trip_sheet_id?`, `shipment_id?`, `expense_type? string`, `date_from?`, `date_to?` (expense_date).
- `expenseReviewBodySchema = { decision: z.enum(['APPROVED','REJECTED']), rejection_reason?: string max500 }` refine rejection requires reason.
- `closeTripBodySchema = { end_date?: YYYY-MM-DD, end_odometer_km?: int>=0, notes?: string max500 }`.
- `settleTripBodySchema = { notes?: string max1000 }`.

## Service helpers `src/modules/trips/trips.service.ts`
Export:
- `loadTripDetail(executor, orgId, tripId)`: trip org or 404 `TRIP_NOT_FOUND`; join truck/hired vehicle reg, driver name/phone/user_id, vendor name, shipment lr/tracking; advances ordered paid_at asc; expenses ordered expense_date desc; summary `{ total_advances, approved_expenses, pending_expenses, settlement_preview }` where settlement_preview = `addMoney(total_advances, approved_expenses)`. Never return receipt storage keys; expense rows include `receipt_url: receipt_key ? '/api/v1/admin/trip-expenses/<id>/receipt' : null`.
- `calculateTripSettlement(tx, orgId, tripId)`: sum `trip_advances.amount` and APPROVED `trip_expenses.amount` for trip via money helpers; return `{ total_advances, approved_expenses, pending_expenses, settlement_amount: addMoney(total_advances, approved_expenses) }`.
- `getTripPnl(organizationId, tripId, executor = db)`:
  Load trip+d river/truck plus:
  - `revenue = roundMoney(trip.freight_amount)`;
  - `driver_advances = SUM(trip_advances.amount)`;
  - `approved_expenses = SUM(trip_expenses.amount WHERE trip_sheet_id = tripId AND status='APPROVED')`;
  - `pending_expenses = SUM(... PENDING)`;
  - `fuel_cost`: sum `fuel_logs.amount` where org, status APPROVED, `driver_id = trip.driver_id` (if driver exists) AND (trip.truck_id IS NULL OR truck_id = trip.truck_id) AND filled_at within `[trip.start_date 00:00Z, (trip.end_date ?? today)+1d 00:00Z)`; if no start_date use trip.created_at as start. Use SQL `COALESCE(SUM(...),0)`.
  - `total_cost = addMoney(approved_expenses, fuel_cost)`; `net_profit = subMoney(revenue, total_cost)`.
  Return `{ trip_id, trip_number, revenue, driver_advances, approved_expenses, pending_expenses, fuel_cost, total_cost, net_profit, settlement_preview: addMoney(driver_advances, approved_expenses) }`.

## Admin Trips routes `/api/v1/admin/trips` (`src/modules/trips/trips.routes.ts`)
All guard `requireAuth`, `requireRole('admin')`.
- `GET /`: filters; org; search `trip_number` via ilike; paginate ordered created_at desc; attach vehicle registration/driver name? Keep row + `driver_name`, `truck_registration` optional via joins; include summary fields if convenient (not required).
- `POST /`: validate. Verify referenced org rows: shipment, truck, hired_vehicle, driver, vendor; if shipment_id provided and optional route/freight missing: default `origin_city = shipment.origin_city`, `destination_city = shipment.destination_city`, `freight_amount = shipment.freight_amount` when body fields undefined (explicit values win). Validate odometer `end >= start`. Compute `total_km = end && start ? String(end - start) : '0.00'` via `roundMoney`. Generate `trip_number = nextSequence(tx, orgId, 'TRIP', { prefix: 'TR-', padLength: 6 })`; insert status `OPEN`; audit `trip.created`; return 201 detail.
- `GET /:id`: detail.
- `PUT /:id`: tx lock trip; only OPEN else `Conflict('Only open trips can be edited', 'TRIP_NOT_EDITABLE')`; verify refs; update fields; recompute total_km if odometers/end date etc; audit; return detail.
- `POST /:id/close`: validate body; tx lock; OPEN -> CLOSED; require body.end_odometer_km if supplied >= start_odometer; if body.end_date set; recompute total_km when both odometers; if end_date before start_date -> 422 `VALIDATION_ERROR`; audit `trip.closed`; return detail.
- `POST /:id/settle`: validate body; tx lock; allow status OPEN or CLOSED -> SETTLED; if already SETTLED -> Conflict `TRIP_ALREADY_SETTLED`; check pending expenses count -> if > 0 -> `Conflict('Review pending trip expenses before settlement', 'PENDING_EXPENSES')`; compute settlement via helper; set `settlement_amount`, `status: 'SETTLED'`, `settled_at: now`, `settled_by`, `settlement_notes: body.notes ?? null`; audit `trip.settled` metadata `{ trip_number, settlement_amount }`. After tx notify driver's linked user if any: `createNotification({ organizationId, userId: driver.user_id, type: 'TRIP_SETTLED', title: 'Trip settled', body: 'Trip <trip_number> settled for <amount>', data: { trip_sheet_id, trip_number, settlement_amount } })`. Return detail.
- `DELETE /:id`: only OPEN with zero advances and expenses -> delete; audit; 204; otherwise `Conflict('Trip has recorded advances or expenses', 'TRIP_HAS_RECORDS')`.

### Advances
- `GET /:id/advances`: verify trip org; list advances ordered paid_at desc.
- `POST /:id/advances`: validate; tx lock trip; if status SETTLED -> Conflict `TRIP_ALREADY_SETTLED`; if !trip.driver_id -> `Unprocessable('Trip has no driver assigned', 'TRIP_DRIVER_REQUIRED')`; insert trip_advances `{ organization_id, trip_sheet_id, driver_id: trip.driver_id, amount: roundMoney, method, reference_number, paid_at: body.paid_at ? new Date : new Date(), paid_by: actor, notes }`; audit `trip.advance_added`; return 201 row.
- `DELETE /:id/advances/:advanceId`: tx lock trip; if SETTLED -> conflict; delete advance org+trip+id; if none -> 404 `ADVANCE_NOT_FOUND`; audit; 204.

### Trip P&L
- `GET /:id/pnl`: call `getTripPnl(orgId, id)`; return `sendOk`.

## Admin Trip Expenses routes `/api/v1/admin/trip-expenses` (`src/modules/trips/trip-expenses.routes.ts`)
Guard admin.
- `GET /`: filters; org; join trip_number, driver name; order created_at desc; paginate; each row add `receipt_url` (route path) if receipt_key.
- `GET /:id`: detail incl. driver/trip info; 404 `TRIP_EXPENSE_NOT_FOUND`.
- `GET /:id/receipt`: org row; if no receipt_key -> 404 `RECEIPT_NOT_FOUND`; stream `storage.getStream(key)` with `sendFileStream(res, stream, contentTypeForKey(key))`.
- `POST /:id/review`: validate; tx lock expense; if status !== `PENDING` -> `Conflict('Expense already reviewed', 'EXPENSE_ALREADY_REVIEWED')`; require rejection_reason if REJECTED (schema refine ensures); update status, reviewed_by, reviewed_at now, rejection_reason (null approved); audit `trip_expense.reviewed`. If driver.user_id linked: createNotification type `EXPENSE_REVIEWED` title `Expense approved`/`Expense rejected` body with amount and reason data `{ expense_id, trip_sheet_id, status }` executor tx. Return updated expense with receipt_url.

## Tests
Optional pure tests for settlement math if exported; not required. Ensure existing tests pass.

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
