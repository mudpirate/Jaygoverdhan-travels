# Prompt 39 — Live GPS Tracking, Driver Mobile GPS Fallback, Stale GPS Sweep, Overspeed Alert Helper

Read conventions, `src/services/gps.service.ts` (`ingestGpsPosition`, `getLatestGpsPositions`, `clearGpsState`, `haversineKm`), `src/db/schema/core.ts`, `fleet.ts` (`trucks`, `hired_vehicles`, `drivers`), `shipments.ts` (`shipments`, `shipment_assignments`, `shipment_tracking`), `billing-config.ts` (`gps_integrations`), `src/services/org.service.ts` (`getGpsIntegration`), `src/realtime/events.ts`, `src/realtime/emitter.ts`, `src/services/notification.service.ts`, `src/services/audit.service.ts`, `src/config/env.ts` (`GPS_OVERSPEED_ALERT_COOLDOWN_SECONDS`, `GPS_DEFAULT_SPEED_LIMIT_KMPH`), `src/lib/http.ts`, `src/db/redis.ts`. Three roles only; no customer tracking sockets (public tracking is Prompt 21). Never return `aadhaar_hash`/`aadhaar_reference`/`owner_aadhaar_hash`/`owner_aadhaar_reference` from tracking views; expose tracker details only as booleans/derived data (admin/transporter views may show `gps.source` `HARDWARE` vs `DRIVER_MOBILE`).

## 1. Tracking Service `src/modules/tracking/tracking.service.ts`
Exports:
```ts
export interface LiveTrackingRow {
  shipment_id: string; lr_number: string; tracking_number: string; shipment_status: string;
  origin_city: string; destination_city: string; expected_delivery_date: Date; route_progress_pct: string;
  assignment_id: string; vehicle_source: 'TRUCK'|'HIRED_VEHICLE'; truck_id: string | null; hired_vehicle_id: string | null;
  transporter_id: string | null; driver_id: string; driver_name: string; driver_user_id: string | null;
  vehicle_registration: string; vehicle_type: string | null;
  gps: LatestGpsPosition | null; is_gps_stale: boolean; last_gps_at: string | null; gps_age_seconds: number | null;
  mobile_gps_allowed: boolean; tracking_mode: string; tracker_mapped: boolean; fallback_requested_at: string | null;
}
export async function getLiveTrackingRows(organizationId: string, filters: { transporterId?: string | null; shipmentId?: string | null; staleOnly?: boolean }): Promise<LiveTrackingRow[]>
export async function getShipmentTrackingDetail(organizationId: string, shipmentId: string, opts?: { transporterId?: string | null }): Promise<...>
export async function handleOverspeedCheck(input: { organizationId: string; shipmentId: string; truckId?: string | null; driverId?: string | null; transporterId?: string | null; speedKmph: number | null; lat?: number | null; lng?: number | null; recordedAt?: Date }): Promise<{ alerted: boolean; speed_limit_kmph: number | null }>
export async function sweepStaleGpsForOrganization(organizationId: string): Promise<{ checked: number; stale: number; fallback_requested: number }>
export async function runGpsFallbackSweep(): Promise<{ organizations: number; checked: number; stale: number; fallback_requested: number }>
```
### `getLiveTrackingRows`
- Select active assignments (`shipment_assignments.status IN ('ASSIGNED','ACCEPTED','IN_PROGRESS')`) joined shipments (shipment status in `ASSIGNED, LOADING, IN_TRANSIT, OUT_FOR_DELIVERY, UNLOADING`), drivers, left trucks (when TRUCK) / hired_vehicles (when HIRED_VEHICLE). Scope org; if `filters.transporterId` provided add `trucks.transporter_id = filters.transporterId` (hired vehicles have no transporter; exclude) AND assignment vehicle_source TRUCK; if `filters.shipmentId` exact. Load only the vehicle columns needed (registration, type, `transporter_id`, `speed_limit_kmph`, `tracking_mode`, tracker columns to derive `tracker_mapped: Boolean(gps_imei || gps_sim_number || gps_sim_iccid)`); never select/return Aadhaar hash/reference fields or raw tracker identifiers. For hired vehicles, `tracking_mode` is `'AUTO'` and `tracker_mapped` derives from the hired vehicle's tracker columns. Hardware pings resolved via tracker SIM/ICCID/IMEI (Prompt 40) already store `driver_id`/`hired_vehicle_id`/`truck_id` in `gps:latest` and link to the active assignment.
- Fetch latest positions via `getLatestGpsPositions(orgId, shipmentIds)`; also pipeline `GET gps:fallback:<shipmentId>` for requested timestamps (best-effort).
- Load `gps_integrations` org to get `fallback_timeout_seconds` (default 90; if missing use 90). Stale calculation: if no gps -> true, `last_gps_at: null`, `gps_age_seconds: null`; else `ageSec = Math.max(0, Math.floor((Date.now() - Date.parse(gps.recorded_at)) / 1000))`; stale = ageSec > timeout; `last_gps_at = gps.recorded_at`.
- `tracking_mode` from truck; for HIRED_VEHICLE use `'AUTO'` and `mobile_gps_allowed` from driver row. Filter `staleOnly` after computing.
- Sort stale first then EDD asc. Return rows.
### `getShipmentTrackingDetail`
- Load shipment org+id; if missing NotFound `SHIPMENT_NOT_FOUND`. If `opts.transporterId` provided verify EXISTS assignment for shipment joined trucks where `trucks.transporter_id = transporterId` and assignment status not REJECTED/CANCELLED (if not -> 404 `SHIPMENT_NOT_FOUND`). Return `{ shipment: { id, lr_number, tracking_number, status, origin_city, destination_city, route_progress_pct, expected_delivery_date, actual_delivery_at }, assignment: active or latest assignment summary + explicit vehicle summary (id/source/registration/type/transporter_id/tracker_mapped) + driver summary (id/name/phone, no Aadhaar fields), latest_gps: position | null, is_gps_stale, recent_tracking: last 100 tracking rows ordered occurred_at desc limited fields (no metadata secrets? include event_type, status, source, lat, lng, speed_kmph, heading, accuracy_m, location_text, remarks, occurred_at), fallback_requested_at }`.
### `handleOverspeedCheck`
- If `input.speedKmph == null || input.speedKmph <= 0` return `{ alerted: false, speed_limit_kmph: null }`.
- Speed limit: if truckId load truck speed_limit_kmph; else load gps_integrations org default_speed_limit_kmph; fallback env `GPS_DEFAULT_SPEED_LIMIT_KMPH` or 60. If `speedKmph <= limit` return `{ alerted: false, speed_limit_kmph: limit }`.
- Throttle with Redis `SET overspeed:alert:<shipmentId> '1' NX EX <env.GPS_OVERSPEED_ALERT_COOLDOWN_SECONDS>` (positive integer env value); if not acquired return `{ alerted: false, speed_limit_kmph: limit }` (already alerted recently). Catch Redis errors log and return `{ alerted: false, speed_limit_kmph: limit }` without throwing.
- Emit `socketEvents.alertOverspeed` via `emitToAdmins(orgId, ...)`, `emitToFleetOwner(orgId, transporterId, ...)`, `emitToShipment(shipmentId, ...)` payload `{ shipment_id, truck_id, driver_id, transporter_id, speed_kmph: speedKmph, speed_limit_kmph: limit, lat, lng, recorded_at: (recordedAt ?? new Date()).toISOString() }`. Never throw from emits.
- `createAdminNotifications({ organizationId, type: 'OVERSPEED_ALERT', title: 'Overspeed alert', body: 'Vehicle speed <speed> km/h exceeded limit <limit> km/h', data: { shipment_id, speed_kmph, speed_limit_kmph, truck_id, driver_id } })` catch errors. If transporterId also `createNotification` same type/title to transporter user. Return alerted true. Never throws (wrap all in try/catch after validation).
### Stale sweep
`getActiveAssignments` same as live rows but need all fields including driver `mobile_gps_allowed`, truck `tracking_mode`, `gps` hash existence and recorded_at. For each row compute stale. If stale:
  - Determine if mobile fallback applicable: `driver.mobile_gps_allowed === true` AND (for truck: `tracking_mode` in `AUTO`,`MOBILE_ONLY`; for hired vehicle allow true). If not applicable skip request.
  - If driver.user_id exists: try `redis.set('gps:fallback:' + shipmentId, new Date().toISOString(), 'EX', Math.max(60, timeout), 'NX')`; if acquired:
    - emit `socketEvents.gpsFallback` to driver user `emitToUser(driver.user_id, ...)` payload `{ shipment_id, lr_number, reason: 'GPS_STALE', requested_at }`;
    - emit `socketEvents.gpsSharing` to admins and fleet owner payload `{ shipment_id, truck_id, driver_user_id, requested_at: nowIso }`;
    - if transporterId present createNotification type `GPS_FALLBACK_REQUESTED` (not external) to transporter? optional skip to reduce noise; include admin notification? optional skip; the realtime event is primary.
    - increment fallback_requested.
  If Redis fails log and continue.
`runGpsFallbackSweep`: select orgs with active `gps_integrations` (or all organizations with active assignments); loop `sweepStaleGpsForOrganization`; aggregate counts. Never throw per org (catch/log). This is invoked by maintenance worker in Prompt 42.

## 2. Driver Mobile GPS — `/api/v1/driver/gps-ping` (`src/modules/tracking/driver-gps.routes.ts`)
Guard `requireAuth`, `requireRole('driver')`, `requireDriver`.
Schema `gpsPingBodySchema`: `{ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), speed_kmph?: z.coerce.number().min(0).max(300), heading?: z.coerce.number().min(0).max(360), accuracy_m?: z.coerce.number().min(0).max(100000), recorded_at?: z.string().datetime().optional() }`.
Route `POST /gps-ping`:
1. If `!req.driver.mobileGpsAllowed` -> `Forbidden('Mobile GPS is not allowed for this driver', 'MOBILE_GPS_NOT_ALLOWED')`.
2. Throttle: `redis.set('gps:mobile_throttle:' + req.driver.id, '1', 'EX', 10, 'NX')`; if not `'OK'` -> `TooManyRequests('GPS ping throttled: minimum 10 seconds between pings', 'GPS_PING_THROTTLED')` (set `Retry-After: 10`). If Redis unavailable log and continue? Better fail closed? Continue without throttle only if Redis error? Use try/catch log and proceed.
3. Load active assignment for driver org (`status IN ('ACCEPTED','IN_PROGRESS')`) joined shipment; require shipment status in active statuses `ASSIGNED, LOADING, IN_TRANSIT, OUT_FOR_DELIVERY, UNLOADING`; none -> `Conflict('No active trip for GPS ping', 'NO_ACTIVE_TRIP')`.
4. Determine `assignmentId = activeAssignment.id`, `truckId = activeAssignment.vehicle_source === 'TRUCK' ? activeAssignment.truck_id : null`, `hiredVehicleId = activeAssignment.vehicle_source === 'HIRED_VEHICLE' ? activeAssignment.hired_vehicle_id : null`, `transporterId` (if TRUCK load truck for `transporter_id` & speed limit; else null). Call `ingestGpsPosition({ organizationId, shipmentId, assignmentId, truckId, hiredVehicleId, driverId: req.driver.id, transporterId, source: 'DRIVER_MOBILE', lat, lng, speed_kmph, heading, accuracy_m, recorded_at: body.recorded_at ? new Date(body.recorded_at) : new Date() })`.
5. If speed provided call `handleOverspeedCheck(...)` best-effort (do not fail ping).
6. Return `sendOk(res, result)` (`GpsIngestResult`).
Route `GET /gps/status`: return `{ mobile_gps_allowed: req.driver.mobileGpsAllowed, throttled: (await redis.ttl(throttleKey)) > 0, active_trip: activeAssignment ? { shipment_id, lr_number, status } : null }`.

## 3. Admin Live Tracking — `/api/v1/admin/tracking` (`src/modules/tracking/admin-tracking.routes.ts`)
Guard `requireAuth`, `requireRole('admin')`.
Schemas: `liveQuerySchema = { transporter_id?: uuid, shipment_id?: uuid, stale_only?: z.coerce.boolean() }`; params shipmentId uuid.
- `GET /live`: validate query; `sendOk(res, await getLiveTrackingRows(orgId, { transporterId: query.transporter_id, shipmentId: query.shipment_id, staleOnly: query.stale_only }))`.
- `GET /:shipmentId`: validate param; `sendOk(res, await getShipmentTrackingDetail(orgId, shipmentId))`.
- `POST /sweep`: optional admin trigger to run `sweepStaleGpsForOrganization(orgId)`; return result (`sendOk`). (No body.)
Mount at `/admin/tracking`.

## 4. Transporter Live Tracking — `/api/v1/transporter/tracking` (`src/modules/tracking/transporter-tracking.routes.ts`)
Guard `requireAuth`, `requireRole('transporter')`.
Schemas: `liveQuerySchema = { shipment_id?: uuid, stale_only?: z.coerce.boolean() }`; params shipmentId uuid.
- `GET /live`: `getLiveTrackingRows(orgId, { transporterId: req.auth.userId, shipmentId: query.shipment_id, staleOnly: query.stale_only })`; **only rows for trucks owned by this transporter** (enforced by service). Note: hired vehicles are not owned by transporter, excluded.
- `GET /:shipmentId`: `getShipmentTrackingDetail(orgId, shipmentId, { transporterId: req.auth.userId })`; non-owned -> 404.
Mount at `/transporter/tracking`.

## 5. Driver GPS Socket note
No new socket rooms; client driver listens `gps:fallback` on existing `user:<userId>` room (Prompt 15 auto-joins). Admin/transporter clients listen `gps:update`, `gps:sharing`, `alert:overspeed`. Ensure Prompt 22 `ingestGpsPosition` emits `emitGpsUpdate` after successful ingest; if not yet added, add that call now (allowed edit to `src/services/gps.service.ts`).

## Tests
Optional DB/Redis integration: create temp org/admin/driver/truck/shipment/assignment with driver `mobile_gps_allowed = true`, active trip; call `POST /api/v1/driver/gps-ping` as driver: first -> 200, immediate second -> 429; verify Redis hash `gps:latest:<shipmentId>` includes `driver_id` and assignment link, `gps:active:<orgId>` membership; test `sweepStaleGpsForOrganization` with no GPS -> requests fallback once and returns fallback_requested 1, second call 0 while throttle key alive; assert `getLiveTrackingRows` returns `tracker_mapped` boolean and no Aadhaar hash/reference/tracker identifier strings in serialized output. Skip cleanly if no DB/Redis. Existing tests must pass.

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
