# Prompt 36 — Driver Portal: Dashboard, Assignments Accept/Reject, Sequential Shipment Milestones

Read conventions, `src/middleware/auth.ts` (`requireAuth`, `requireRole('driver')`, `requireDriver`), `src/types/auth.ts` (`DriverContext`), `src/db/schema/core.ts`, `fleet.ts` (`drivers`, `trucks`, `hired_vehicles`), `shipments.ts`, `operations.ts` (`pods`), `src/modules/shipments/shipments.service.ts` (`appendTrackingEvent`, `emitShipmentTracking`), `src/realtime/emitter.ts`, `src/services/notification.service.ts`, `src/services/audit.service.ts`, `src/lib/money.ts`. Driver owns only rows with `assignment.driver_id = req.driver.id` and `organization_id = req.auth.organizationId`. No customer role/routes.

## Schemas `src/modules/driver/driver.schema.ts`
- `driverListQuerySchema`: pagination + `status?: assignment_status enum`, `active?: z.coerce.boolean()` (active means status in ASSIGNED/ACCEPTED/IN_PROGRESS).
- `assignmentParamSchema = z.object({ id: z.string().uuid() })`.
- `rejectBodySchema = { reason: z.string().trim().min(3).max(500) }`.
- Milestone input: `{ event_type: z.enum(['START_LOADING','LOADING_COMPLETE','IN_TRANSIT','OUT_FOR_DELIVERY','START_UNLOADING','UNLOADING_COMPLETE','DELIVERED']), lat?: z.coerce.number().min(-90).max(90), lng?: z.coerce.number().min(-180).max(180), accuracy_m?: z.coerce.number().min(0).max(100000), location_text?: z.string().trim().max(200), remarks?: z.string().max(1000) }` refine: lat and lng either both provided or both absent.

## Service `src/modules/driver/driver.service.ts`
Helpers:
- `const MILESTONE_SEQUENCE = ['START_LOADING','LOADING_COMPLETE','IN_TRANSIT','OUT_FOR_DELIVERY','START_UNLOADING','UNLOADING_COMPLETE','DELIVERED'] as const;`
- `loadDriverAssignmentDetail(executor, orgId, driverId, assignmentId)`: select assignment org+driver+id; missing -> `NotFound('Assignment not found', 'ASSIGNMENT_NOT_FOUND')`. Join shipment (full summary: lr_number, tracking_number, status, origin/destination city/state/pincode, route_total_km, route_progress_pct, pickup_date, expected_delivery_date, actual_delivery_at, goods_description, package_type, package_count, gross_weight_kg, charged_weight_kg, declared_value, ewb_number, payment_mode, notes; include consignor/consignee snapshots? Driver needs pickup/delivery address/contact: include `consignor` and `consignee` rows `{ name, phone, address, city, state, pincode }` and `charges` not needed except maybe freight? Do not expose financial totals unnecessarily; include `advances`? skip), vehicle registration/type, latest 20 tracking events ordered occurred_at desc, latest assignment active status. Return `{ ...assignment, shipment, consignor, consignee, vehicle: { registration_number, vehicle_type, truck_id?, hired_vehicle_id? }, milestones, recent_tracking }` — **assignment fields including `id` and `status` are spread at the top level** (match `loadAssignmentDetail` shape used by the driver portal). Never return storage keys or other drivers' data.
- `getNextMilestone(tx, shipmentId)`: select tracking events of milestone types for shipment ordered occurred_at asc, created_at asc; return last completed event in canonical order (max index present) and next event. Because deliveries may contain duplicate? Use max index found, next = sequence[idx+1] (or START_LOADING if none).

## Routes `/api/v1/driver` (`src/modules/driver/driver.routes.ts`)
Guard all with `requireAuth`, `requireRole('driver')`, `requireDriver`. Mount `driverRouter` at `/driver` in `src/routes/v1.ts`.

### `GET /dashboard`
Return:
```ts
{
  driver: { id, name, phone, email, salary_type, mobile_gps_allowed, status };
  active_assignment: AssignmentDetail | null; // loadDriverAssignmentDetail result for the most recent status in ASSIGNED, ACCEPTED, IN_PROGRESS, ordered assigned_at desc (assignment fields incl. id/status at top level)
  counts: { active: number; completed_trips: number; pending_expenses: number };
  recent_notifications: Array<{ id, type, title, body, created_at, read_at }>; // latest 5 for req.auth.userId
  unread_notifications: number;
  current_trip_summary?: { trip_sheet_id, trip_number, status, total_advances: string, approved_expenses: string } | null; // latest OPEN/CLOSED trip_sheet for driver if any
}
```
`completed_trips`: assignments for driver status COMPLETED. `pending_expenses`: trip_expenses driver_id = driver.id status PENDING org. `req.driver` only contains `{ id, organizationId, transporterId, mobileGpsAllowed }` (Prompt 11/12) — query the full `drivers` row by `id = req.driver.id AND organization_id = org` for `name, phone, email, salary_type, status` and use `req.driver.mobileGpsAllowed` for `driver.mobile_gps_allowed`. No service throws if no assignment.

### `GET /assignments`
Validate query. Scope org + driver_id = req.driver.id. Filters status, active. Join shipment summary + vehicle registration/type. Order assigned_at desc. Return paginated rows + meta (`sendOk`).

### `GET /assignments/:id`
Validate params; `loadDriverAssignmentDetail(db, orgId, driver.id, id)`; return `sendOk`.

### `POST /assignments/:id/accept`
Transaction:
1. Lock assignment org+driver+id `FOR UPDATE`; missing -> 404 `ASSIGNMENT_NOT_FOUND`.
2. Must status `ASSIGNED`; else `Conflict('Assignment cannot be accepted in its current state', 'ASSIGNMENT_NOT_ACCEPTABLE')`.
3. Lock shipment org+id; must status `ASSIGNED`? (If released/cancelled -> conflict `INVALID_SHIPMENT_STATUS`).
4. Update assignment `status: 'ACCEPTED'`, `responded_at: now`, `updated_at: now`.
5. Append tracking event `ASSIGNED`? No new tracking type for accepted; do NOT append milestone. Optionally audit `assignment.accepted` metadata `{ assignment_id, shipment_id }` with actor driver's user id.
6. Create admin notifications `ASSIGNMENT_ACCEPTED` title `'Assignment accepted'` body `'<driver.name> accepted LR <lr_number>'` data `{ assignment_id, shipment_id, driver_id, lr_number }` executor tx (only if driver has user? admin always).
After commit: emit `shipmentUpdated` to admins; return `sendOk(res, await loadDriverAssignmentDetail(...))`.

### `POST /assignments/:id/reject`
Validate body reason. Transaction:
1. Lock assignment org+driver+id `FOR UPDATE`; missing 404; must status `ASSIGNED` else `Conflict('Only pending assignments can be rejected', 'ASSIGNMENT_NOT_REJECTABLE')`.
2. Lock shipment; if status not `ASSIGNED` -> conflict `INVALID_SHIPMENT_STATUS`.
3. Lock vehicle (`truck_id` or `hired_vehicle_id`); if truck and status `BOOKED` -> `AVAILABLE`; if hired and status `ON_TRIP` -> `AVAILABLE`.
4. Update assignment `status: 'REJECTED'`, `rejection_reason: reason`, `responded_at: now`, `updated_at: now`.
5. Update shipment `status: 'BOOKED'`, `updated_by: null?` leave updated_by`? set `updated_by` actorUserId optional; `updated_at: now`.
6. Append tracking event? Use `REALTIME_ENTRY`? No suitable type; do not append tracking (assignment rejection not shipment tracking). Audit `assignment.rejected` metadata `{ assignment_id, shipment_id, driver_id, reason }`.
7. `createAdminNotifications({ organizationId, type: 'ASSIGNMENT_REJECTED', title: 'Assignment rejected', body: '<driver.name> rejected LR <lr_number>: <reason>', data: { assignment_id, shipment_id, driver_id, lr_number, reason } }, { executor: tx })`.
8. If truck has transporter_id notify that transporter `ASSIGNMENT_REJECTED`? createNotification to transporter user title `'Driver rejected trip'` body includes LR, data. Use inside tx.
After commit: clear GPS state for shipment (`clearGpsState(orgId, shipmentId)` best-effort from `src/services/gps.service.ts`); emit `shipmentUpdated` admins and fleet owner; return `sendOk(res, { rejected: true, assignment_id, shipment_id, shipment_status: 'BOOKED' })`.

### `POST /assignments/:id/milestones`
Validate params + body. Transaction:
1. Lock assignment org+driver+id `FOR UPDATE`; missing 404. If status not in `ACCEPTED`, `IN_PROGRESS` -> `Conflict('Assignment is not active', 'ASSIGNMENT_NOT_ACTIVE')`. (Status `COMPLETED` -> milestone DELIVERED already done -> conflict.)
2. Lock shipment org+id `FOR UPDATE`; if `CANCELLED` -> conflict `SHIPMENT_CANCELLED`; if `COMPLETED` -> conflict `SHIPMENT_ALREADY_COMPLETED`; if `DELIVERED` and requested not DELIVERED? already delivered -> conflict `SHIPMENT_ALREADY_DELIVERED`.
2b. Lock assigned vehicle: if `assignment.vehicle_source === 'TRUCK'` -> lock truck org+`truck_id` FOR UPDATE (missing -> `NotFound('Assigned vehicle not found', 'VEHICLE_NOT_FOUND')`); if `HIRED_VEHICLE` -> lock hired_vehicle org+`hired_vehicle_id` FOR UPDATE (missing -> `NotFound('Assigned vehicle not found', 'VEHICLE_NOT_FOUND')`).
3. Determine last completed milestone index from `shipment_tracking` rows where event_type in MILESTONE_SEQUENCE for shipment (also include any event with metadata auto? Geofence creates `OUT_FOR_DELIVERY` event type, which is in sequence, so counts automatically). Use max index of distinct event types. Expected requested index must equal `lastIndex + 1`; if lastIndex = -1 expected START_LOADING (index 0). If requested already <= lastIndex -> `Conflict('Milestone already completed', 'MILESTONE_ALREADY_COMPLETED')`; if > expected -> `Conflict('Milestones must be completed in sequence', 'MILESTONE_OUT_OF_SEQUENCE', { expected: nextEvent })`.
4. Enforce status guards:
   - START_LOADING: shipment.status must `ASSIGNED`; assignment must `ACCEPTED` (then set assignment IN_PROGRESS, started_at now); new shipment status `LOADING`; if truck status `BOOKED` set truck status `ON_TRIP` (hired vehicle already `ON_TRIP`).
   - LOADING_COMPLETE: shipment.status must `LOADING`; new status `LOADING` (unchanged).
   - IN_TRANSIT: shipment.status must `LOADING`; new status `IN_TRANSIT`.
   - OUT_FOR_DELIVERY: shipment.status must `IN_TRANSIT`; new status `OUT_FOR_DELIVERY`.
   - START_UNLOADING: shipment.status must `OUT_FOR_DELIVERY`; new status `UNLOADING`.
   - UNLOADING_COMPLETE: shipment.status must `UNLOADING`; new status `UNLOADING`.
   - DELIVERED: shipment.status must `UNLOADING`; new status `DELIVERED`; set shipment `actual_delivery_at = now` (if not already set), assignment `status: 'COMPLETED'`, `completed_at: now`; ensure assignment status updates (if assignment still ACCEPTED e.g. weird, set IN_PROGRESS started_at if null then COMPLETED); release vehicle: if truck status in (`BOOKED`,`ON_TRIP`) set truck `AVAILABLE`; if hired vehicle status `ON_TRIP` set `AVAILABLE`.
   Otherwise invalid status for event -> `Conflict('Invalid shipment status for this milestone', 'INVALID_MILESTONE_STATUS', { current_status: shipment.status })`.
5. Update assignment for START_LOADING (`IN_PROGRESS`, started_at = now) and DELIVERED (`COMPLETED`, completed_at = now); update vehicle as defined in step 4 (START_LOADING truck `BOOKED` -> `ON_TRIP`; DELIVERED truck `BOOKED`/`ON_TRIP` -> `AVAILABLE`, hired vehicle `ON_TRIP` -> `AVAILABLE`); update shipment `status: newStatus`, `updated_at: now`, `actual_delivery_at` for DELIVERED.
6. Append tracking event via `appendTrackingEvent(tx, { organizationId, shipmentId, eventType: body.event_type, status: newStatus, source: 'DRIVER', actorUserId: req.auth.userId, lat: body.lat ?? null, lng: body.lng ?? null, accuracyM: body.accuracy_m ?? null, locationText: body.location_text ?? null, remarks: body.remarks ?? `Milestone ${event_type}`, metadata: { assignment_id, driver_id: driver.id, milestone_index: requestedIndex } })`; if DELIVERED remarks default `'Shipment delivered'`.
7. Audit `shipment.milestone` metadata `{ shipment_id, assignment_id, event_type, status: newStatus }`.
8. Notifications inside tx: `createAdminNotifications({ organizationId, type: 'MILESTONE_UPDATE', title: 'Shipment milestone', body: 'LR <lr_number>: <event_type label>', data: { shipment_id, assignment_id, event_type, status: newStatus } }, { executor: tx })`. Determine truck transporter_id if truck assignment: notify transporter user type `MILESTONE_UPDATE` title `'Trip milestone update'` body `'LR <lr_number>: <event_type>'` data same. (Do not notify driver themselves.)
After commit:
- `emitShipmentTracking(trackingRow, orgId, { transporterId, driverUserId: req.auth.userId, shipmentRoom: shipmentId })` (driver user id is `req.auth.userId`).
- Emit `shipmentUpdated` admins + fleet owner + shipment room payload `{ shipment_id, status: newStatus, event_type }`.
- Return `sendOk(res, { assignment: updatedAssignment, shipment: { id, lr_number, tracking_number, status: newStatus, actual_delivery_at, route_progress_pct }, tracking_event: trackingRow, next_milestone: nextEvent ?? null })`.
Note: DELIVERED should NOT auto-approve POD or mark shipment COMPLETED; admin POD approval (Prompt 37) marks POD APPROVED and moves DELIVERED -> COMPLETED; keep shipment status DELIVERED here. Vehicle is released to `AVAILABLE` on DELIVERED (not on POD approval), so it can be assigned to the next shipment while POD is pending.

## Tests `backend/tests/driver-milestones.test.ts`
Optional DB integration if `DATABASE_URL` configured: temp org/admin/transporter/truck/driver linked user/shipment/assignment status ASSIGNED; using service or HTTP with login as driver: accept assignment -> ACCEPTED; call milestones out of sequence (e.g. IN_TRANSIT first) -> 409 MILESTONE_OUT_OF_SEQUENCE; call sequential START_LOADING (assert truck status `ON_TRIP`), LOADING_COMPLETE, IN_TRANSIT, OUT_FOR_DELIVERY, START_UNLOADING, UNLOADING_COMPLETE, DELIVERED -> assert shipment DELIVERED, actual_delivery_at set, assignment COMPLETED, truck status `AVAILABLE`, tracking rows 7 types in order, duplicate START_LOADING -> 409. Also test geofence pre-existing OUT_FOR_DELIVERY event: after IN_TRANSIT + inserted OUT_FOR_DELIVERY GPS event, START_UNLOADING allowed. Clean up FK-safe order. Skip cleanly when no DB.

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
