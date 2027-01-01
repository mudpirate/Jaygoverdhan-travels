# Prompt 40 — GPS Hardware Webhook (`X-GPS-Token` + `X-Idempotency-Key`) and `gps-ingest` Worker

Read conventions, `src/db/schema/fleet.ts` (`trucks`, `hired_vehicles`, `drivers`), `shipments.ts` (`shipments`, `shipment_assignments`), `billing-config.ts` (`gps_integrations`), `src/lib/crypto.ts` (`sha256Hex`, `safeCompareHex`), `src/services/gps.service.ts` (`ingestGpsPosition`), `src/modules/tracking/tracking.service.ts` (`handleOverspeedCheck`), `src/jobs/queues.ts` (`gpsIngestQueue`, `QUEUE_NAMES`), `src/db/redis.ts`, `src/middleware/validate.ts` (`validate`), `src/middleware/rate-limit.ts` (`createRateLimiter`), `src/lib/http.ts` (`sendAccepted`), `src/lib/errors.ts`, `src/lib/strings.ts` (`normalizeRegistrationNumber`, `normalizeGpsImei`, `normalizeGpsSimNumber`, `normalizeGpsIccid`). **Webhook is unauthenticated by cookies, skips CSRF/origin check (already excluded `/api/v1/webhooks/*`), verified only by `X-GPS-Token` using `crypto.timingSafeEqual`.** No customer roles. Hardware pings may identify a lorry by its mapped tracker SIM number, SIM ICCID or IMEI (stored on `trucks`/`hired_vehicles`), and the ping attaches to the active assignment and its `driver_id`. Never log raw tracker identifiers, tokens, or full request bodies.

## 1. Webhook route `POST /api/v1/webhooks/gps` (`src/modules/webhooks/gps-webhook.routes.ts`, schema `gps-webhook.schema.ts`)
Export `gpsWebhookRouter` mounted at `/webhooks` in `src/routes/v1.ts` (final path `/api/v1/webhooks/gps`). No `requireAuth`/`requireRole`.

### Route middleware order
`router.post('/gps', createRateLimiter({ prefix: 'rl:gpswebhook:', windowMs: 60000, limit: 3000, message: 'Too many GPS webhook requests' }), verifyGpsTokenMiddleware, requireGpsIdempotencyKeyMiddleware, validate({ body: gpsWebhookBodySchema }), gpsWebhookHandler)`.
- **`verifyGpsTokenMiddleware`** (Step A): read raw `req.header('x-gps-token')`; missing/empty -> `Unauthorized('Missing GPS webhook token', 'INVALID_GPS_TOKEN')`. Compute `incomingHash = sha256Hex(rawToken)`. Select active `gps_integrations` rows (`is_active = true`) from DB; iterate ALL rows with no early break/short-circuit while accumulating first match:
  ```ts
  let matched: GpsIntegrationRow | null = null;
  const incomingBuf = Buffer.from(incomingHash, 'utf8');
  for (const row of rows) {
    const rowBuf = Buffer.from(row.token_hash, 'utf8');
    if (rowBuf.length === incomingBuf.length && crypto.timingSafeEqual(incomingBuf, rowBuf) && !matched) {
      matched = row;
    }
  }
  ```
  If no `matched` -> `Unauthorized('Invalid GPS webhook token', 'INVALID_GPS_TOKEN')`. Store `res.locals.gpsIntegration = matched` and `next()`. Never log raw token or hash. On DB error let it propagate (500). (Same file also exports `verifyGpsTokenMiddleware`.)
- **`requireGpsIdempotencyKeyMiddleware`** (Step B): read `req.header('x-idempotency-key')`; require trim length 3..128 matching `/^[A-Za-z0-9._:-]+$/`; invalid/missing -> `BadRequest('X-Idempotency-Key header is required', 'MISSING_IDEMPOTENCY_KEY')`. Store trimmed key in `res.locals.gpsIdempotencyKey` and `next()`.
- **Body validation** (Step C): `validate({ body: gpsWebhookBodySchema })`; invalid -> 422 `VALIDATION_ERROR` handled by error middleware. `gpsWebhookBodySchema`:
```ts
z.object({
  imei: z.string().trim().min(4).max(32).optional(),
  sim_number: z.string().trim().min(4).max(32).optional(),
  sim_iccid: z.string().trim().min(8).max(32).optional(),
  truck_id: z.string().uuid().optional(),
  registration_number: z.string().trim().min(3).max(20).optional(),
  shipment_id: z.string().uuid().optional(),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  speed_kmph: z.coerce.number().min(0).max(300).optional(),
  heading: z.coerce.number().min(0).max(360).optional(),
  accuracy_m: z.coerce.number().min(0).max(100000).optional(),
  recorded_at: z.string().datetime({ offset: true }).optional(),
}).refine(v => Boolean(v.imei || v.sim_number || v.sim_iccid || v.truck_id || v.registration_number || v.shipment_id), { message: 'Provide imei, sim_number, sim_iccid, truck_id, registration_number or shipment_id', path: ['imei'] })
```

### Handler flow (`gpsWebhookHandler`)
Read `const body = req.validated.body;`, `const integration = res.locals.gpsIntegration as GpsIntegrationRow;`, `const idempotencyKey = res.locals.gpsIdempotencyKey as string;`, `const orgId = integration.organization_id;`.

**Step D — Redis idempotency FIRST (before resolution):**
```ts
const idemKey = 'gps:idem:' + orgId + ':' + idempotencyKey;
let ok: string | null;
try {
  ok = await redis.set(idemKey, JSON.stringify({ claimed_at: new Date().toISOString(), idempotency_key: idempotencyKey }), 'EX', 86400, 'NX');
} catch (err) {
  logger.error({ err }, 'gps idempotency redis error');
  throw new ServiceUnavailable('GPS deduplication unavailable', 'QUEUE_UNAVAILABLE');
}
if (ok !== 'OK') return sendAccepted(res, { accepted: false, duplicate: true, queued: false, reason: 'DUPLICATE' });
```
Unexpected-error rollback helper: `async function releaseIdemKey() { try { await redis.del(idemKey); } catch (err) { logger.warn({ err }, 'gps idempotency release failed'); } }`.

**Step E — Resolve vehicle (truck OR hired vehicle), active assignment, shipment** (inside `try` that on unexpected error calls `await releaseIdemKey()` then rethrows):
Normalize supplied identifiers first: `normImei = body.imei ? normalizeGpsImei(body.imei) : ''`, `normSim = body.sim_number ? normalizeGpsSimNumber(body.sim_number) : ''`, `normIccid = body.sim_iccid ? normalizeGpsIccid(body.sim_iccid) : ''`, `normReg = body.registration_number ? normalizeRegistrationNumber(body.registration_number) : ''`. Empty normalized values never match any row.
- Resolve `resolvedVehicle` `{ source: 'TRUCK' | 'HIRED_VEHICLE'; id: string; registration_number: string; transporter_id: string | null } | null` by this precedence:
  1. `body.truck_id` -> org `trucks` by id only (source `TRUCK`; `transporter_id = truck.transporter_id`).
  2. `body.imei` (if `normImei`): org `trucks` where `gps_imei = normImei`; if none, org `hired_vehicles` where `gps_imei = normImei` (source `HIRED_VEHICLE`, `transporter_id: null`).
  3. `body.sim_number` (if `normSim`): same lookup on `gps_sim_number` (trucks first, then hired_vehicles).
  4. `body.sim_iccid` (if `normIccid`): same lookup on `gps_sim_iccid` (trucks first, then hired_vehicles).
  5. `body.registration_number` (if `normReg`): same lookup on `registration_number` (trucks first, then hired_vehicles).
  `identifierSupplied = Boolean(body.truck_id || body.imei || body.sim_number || body.sim_iccid || body.registration_number)`. API-level tracker mapping prevents the same IMEI/SIM/ICCID being mapped to two vehicles across `trucks` and `hired_vehicles`; DB partial unique indexes guard per table.
- If `identifierSupplied` and no `resolvedVehicle` found -> business outcome `{ ok: false, reason: 'UNKNOWN_VEHICLE' }` (even if `shipment_id` also supplied; never attach an unknown vehicle's ping to a shipment).
- Helper `matchesAssignment(assignment, vehicle)`: for source `TRUCK` -> `assignment.vehicle_source === 'TRUCK' && assignment.truck_id === vehicle.id`; for source `HIRED_VEHICLE` -> `assignment.vehicle_source === 'HIRED_VEHICLE' && assignment.hired_vehicle_id === vehicle.id`.
- Case A — `resolvedVehicle` found and `body.shipment_id` supplied:
  1. Load shipment by org+id; missing -> `UNKNOWN_SHIPMENT`.
  2. If shipment status is `COMPLETED` or `CANCELLED` -> `SHIPMENT_TERMINAL`.
  3. Load active assignment for shipment (`organization_id`, `shipment_id`, `status IN ('ASSIGNED','ACCEPTED','IN_PROGRESS')`); none -> `NO_ACTIVE_TRIP`.
  4. If `!matchesAssignment(assignment, resolvedVehicle)` -> `VEHICLE_ASSIGNMENT_MISMATCH`.
  5. Use this shipment/assignment and resolved vehicle.
- Case B — `resolvedVehicle` found and no `body.shipment_id`:
  1. Load active assignment joined shipment where assignment org + active status + matching vehicle column (`resolvedVehicle.source === 'TRUCK' ? assignment.truck_id = resolvedVehicle.id : assignment.hired_vehicle_id = resolvedVehicle.id`); if none -> `NO_ACTIVE_TRIP`. (Since only active assignments are queried, terminal shipments normally have none; if a joined shipment has `status IN ('COMPLETED','CANCELLED')` -> `SHIPMENT_TERMINAL`.)
- Case C — no vehicle identifier, `body.shipment_id` supplied:
  1. Load shipment by org+id; missing -> `UNKNOWN_SHIPMENT`.
  2. If shipment status is `COMPLETED` or `CANCELLED` -> `SHIPMENT_TERMINAL`.
  3. Load active assignment for shipment (`status IN ('ASSIGNED','ACCEPTED','IN_PROGRESS')`); none -> `NO_ACTIVE_TRIP`.
  4. Load the assigned vehicle from `assignment.vehicle_source`: TRUCK -> org truck by `assignment.truck_id`; HIRED_VEHICLE -> org hired vehicle by `assignment.hired_vehicle_id`; missing -> `UNKNOWN_VEHICLE`; set `resolvedVehicle` accordingly (`transporter_id` only for truck).
- On any successful branch derive:
  `assignmentId = assignment.id`, `shipmentId = assignment.shipment_id`, `truckId = assignment.vehicle_source === 'TRUCK' ? assignment.truck_id : null`, `hiredVehicleId = assignment.vehicle_source === 'HIRED_VEHICLE' ? assignment.hired_vehicle_id : null`, `driverId = assignment.driver_id`, `transporterId = resolvedVehicle && resolvedVehicle.source === 'TRUCK' ? resolvedVehicle.transporter_id : null`. If shipment status `COMPLETED`/`CANCELLED` -> `SHIPMENT_TERMINAL`.
- Business outcome `{ ok: false, reason }`: keep `idemKey` (do NOT delete), return `sendAccepted(res, { accepted: false, duplicate: false, queued: false, reason })` (HTTP 202). Subsequent retries with same key hit Step D and get `duplicate: true`.
- Any unexpected error (DB failure, etc.) in resolution: `await releaseIdemKey(); throw err;`.

**Step F — Enqueue** (on failure release key and throw `ServiceUnavailable('Could not queue GPS position', 'QUEUE_UNAVAILABLE')`):
`recordedAt = body.recorded_at ? new Date(body.recorded_at) : new Date()`; job data:
```ts
{
  organization_id: orgId, shipment_id: shipmentId, assignment_id: assignmentId, truck_id: truckId,
  hired_vehicle_id: hiredVehicleId, driver_id: driverId, transporter_id: transporterId,
  lat: body.lat, lng: body.lng, speed_kmph: body.speed_kmph ?? null,
  heading: body.heading ?? null, accuracy_m: body.accuracy_m ?? null, recorded_at: recordedAt.toISOString(),
  idempotency_key: idempotencyKey
}
```
`await gpsIngestQueue.add('ingest-position', jobData, { jobId: 'gps_' + orgId + '_' + idempotencyKey, attempts: 5, backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: { count: 1000 }, removeOnFail: { count: 5000 } })`.
On success return `sendAccepted(res, { accepted: true, duplicate: false, queued: true, shipment_id: shipmentId })` (HTTP 202). If `gpsIngestQueue.add` throws: `await releaseIdemKey()`, log error, throw `ServiceUnavailable('Could not queue GPS position', 'QUEUE_UNAVAILABLE')`. On success keep `idemKey` for 24h.

## 2. Worker `src/jobs/workers/gps-ingest.worker.ts`
Export `interface GpsIngestJobData` matching job data above; `export function startGpsIngestWorker(): Worker`.
`new Worker(QUEUE_NAMES.gpsIngest, async (job) => { ... }, { connection: createRedisConnection() /* dedicated blocking connection, not shared queueConnection */, concurrency: 10 })`.
Processor:
1. Parse `job.data` via Zod schema matching `GpsIngestJobData`: `organization_id: z.string().uuid()`, `shipment_id: z.string().uuid()`, `assignment_id: z.string().uuid()`, `truck_id: z.string().uuid().nullable()`, `hired_vehicle_id: z.string().uuid().nullable()`, `driver_id: z.string().uuid()`, `transporter_id: z.string().uuid().nullable()`, `lat: z.number().min(-90).max(90)`, `lng: z.number().min(-180).max(180)`, `speed_kmph: z.number().nullable()`, `heading: z.number().nullable()`, `accuracy_m: z.number().nullable()`, `recorded_at: z.string().datetime()`, `idempotency_key: z.string()`.
2. Call `ingestGpsPosition({ organizationId, shipmentId, assignmentId, truckId, hiredVehicleId, driverId, transporterId, source: 'HARDWARE', lat, lng, speed_kmph, heading, accuracy_m, recorded_at: new Date(recorded_at) })` from Prompt 22 (snake_case job fields `speed_kmph`, `accuracy_m`, `recorded_at` map to camelCase function args). This writes Redis live state (including `assignment_id`, `driver_id`, `hired_vehicle_id`), updates progress, auto-marks OUT_FOR_DELIVERY by geofence, optionally logs throttled `GPS_PING`, and emits `gps:update`.
3. If `speed_kmph != null`, call `handleOverspeedCheck({ organizationId, shipmentId, truckId, driverId, transporterId, speedKmph: speed_kmph, lat, lng, recordedAt: new Date(recorded_at) })` (Prompt 39); catch/log errors so overspeed failure never fails ingest job.
4. Return `{ shipment_id: shipmentId, accepted: result.accepted, auto_ofd: result.auto_ofd, ping_logged: result.ping_logged, route_progress_pct: result.route_progress_pct, stored_in_redis: result.stored_in_redis }`. Log debug with job id and shipment id (never tokens/secrets).
Worker events: `worker.on('failed', (job, err) => logger.error({ jobId: job?.id, err: err.message }, 'gps-ingest job failed'))`; `worker.on('error', err => logger.error({ err }, 'gps-ingest worker error'))`.
**Connection note:** BullMQ Worker needs its own ioredis connection with `maxRetriesPerRequest: null`; use `createRedisConnection()` (Prompt 03 helper already sets it). Close worker on shutdown.

## 3. Worker entrypoint `src/worker.ts`
If not already created, create `backend/src/worker.ts`:
- Load env/logger; create `const gpsWorker = startGpsIngestWorker();`; log `logger.info('JGRL worker started (gps-ingest)')`.
- Trap `SIGTERM`/`SIGINT`: log, `await gpsWorker.close()`, then close queues/redis/db (`closeQueues()`, `closeRedis()`, `closeDb()`), exit 0; 10s force exit timer. Prompt 42 replaces this file to register all workers/schedules; keep graceful shutdown logic clean.
- Handle `unhandledRejection`/`uncaughtException` with logger then exit(1).

## 4. Tests `backend/tests/gps-webhook.test.ts`
- Unit: `gpsWebhookBodySchema` accepts valid payload `{ imei: '123456789012345', lat: 26.9, lng: 75.8, speed_kmph: 55, recorded_at: new Date().toISOString() }`, accepts `{ sim_number: '9876543210123456789', lat, lng }`, accepts `{ sim_iccid: '89910012345678901234', lat, lng }`, rejects missing identifiers, rejects lat > 90.
- Integration (if DB/Redis available; skip cleanly otherwise): create temp org + gps_integrations row with `token_hash = sha256Hex('test-gps-token-123456')`, active; POST `/api/v1/webhooks/gps` with wrong token -> 401; with valid token + `X-Idempotency-Key: k1` and unknown imei -> 202 `accepted: false`, `reason: 'UNKNOWN_VEHICLE'`, `duplicate: false`; second identical request -> 202 `duplicate: true` (and not queued); clean Redis key `gps:idem:<orgId>:k1` and DB row.
- Tracker-SIM truck test (new org or reused): create truck with `gps_sim_number = '9876543210123456789'`, driver, shipment, active assignment `TRUCK`; POST with valid token + `X-Idempotency-Key: k2` and body `{ sim_number: '9876543210123456789', lat: 26.9, lng: 75.8, speed_kmph: 45 }` -> 202 `accepted: true`, `queued: true`, `shipment_id`; assert queued job `gps_<orgId>_k2` exists and its `data.driver_id === driver.id`, `data.truck_id === truckId`, `data.hired_vehicle_id === null`, `data.assignment_id === assignmentId`; assert mismatch case (truck mapped to another active assignment with explicit `shipment_id` of another shipment) returns 202 `reason: 'VEHICLE_ASSIGNMENT_MISMATCH'` (optional). Clean queued job via `await gpsIngestQueue.getJob(...).then(j => j?.remove())`, Redis key `gps:idem:<orgId>:k2`, DB rows in FK-safe order.
- Hired-vehicle tracker-ICCID test: create vendor + hired_vehicle with `gps_sim_iccid = '89910012345678901234'`, driver, shipment, active assignment `HIRED_VEHICLE`; POST with `{ sim_iccid: '89910012345678901234', lat: 26.9, lng: 75.8 }` + `X-Idempotency-Key: k3` -> 202 `accepted: true`, `queued: true`, `shipment_id`; queued job `gps_<orgId>_k3` has `data.hired_vehicle_id === hiredVehicleId`, `data.truck_id === null`, `data.driver_id === driver.id`; clean job/Redis key/DB rows. Also assert a payload with `registration_number` (normalized) resolves to the mapped truck when no explicit ids are supplied.

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
