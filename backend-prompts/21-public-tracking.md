# Prompt 21 — Public Tracking (No Auth, Sanitized Non-PII)

Read conventions, `src/db/schema/shipments.ts`, `fleet.ts`, `operations.ts`, `src/db/redis.ts`, `src/lib/strings.ts` (`maskRegistrationNumber`), `src/middleware/rate-limit.ts`, `src/modules/shipments/shipments.service.ts`. **No authentication and no customer accounts.** Return only sanitized, non-PII data.

## Files
- `backend/src/modules/public-tracking/public-tracking.schema.ts`
- `backend/src/modules/public-tracking/public-tracking.service.ts`
- `backend/src/modules/public-tracking/public-tracking.routes.ts`
- Mount `publicTrackingRouter` at `/public` in `src/routes/v1.ts`.

## Schemas
`trackingParamSchema = z.object({ trackingNumber: z.string().trim().min(4).max(32) })`.
Normalize tracking number uppercase trim. If not matching `/^JGR[A-F0-9]{10}$/` or not found -> `NotFound('Tracking number not found', 'TRACKING_NOT_FOUND')` (do not reveal format specifics).

## Service `getPublicTracking(trackingNumber)`
Cache key `public:track:<TRACKING_NUMBER>` JSON TTL 30s; if Redis fails log and compute. Lookup shipment by normalized `tracking_number` joined:
- latest active/current assignment? Any assignment with status not in `CANCELLED, REJECTED` (latest assigned_at); join `trucks` (`registration_number`, `truck_type`, `ownership_type`) OR `hired_vehicles` (`registration_number`, `vehicle_type`) via `vehicle_source`. Do not expose driver id/name/phone, transporter id/company, owner.
- tracking events: only event types present; map to public timeline. Query `shipment_tracking` ordered occurred_at asc. Use for timestamps and latest sanitized location.
Return exact shape:
```ts
{
  tracking_number: string;
  lr_number: string;
  status: ShipmentStatus;
  is_cancelled: boolean;
  origin_city: string;
  destination_city: string;
  expected_delivery_date: Date;
  actual_delivery_at: Date | null;
  route_progress_pct: string;
  last_update_at: Date | null;
  current_location: { location_text: string; recorded_at: Date } | null;
  vehicle: { registration_number_masked: string; vehicle_type: string | null } | null;
  steps: Array<{
    key: 'BOOKED' | 'IN_TRANSIT' | 'OUT_FOR_DELIVERY' | 'DELIVERED';
    label: string; // Booked, In Transit, Out for Delivery, Delivered
    completed: boolean;
    completed_at: Date | null;
  }>;
}
```
Rules:
- 4 steps only. Step completion:
  - BOOKED: always completed when shipment exists; completed_at = earliest tracking `BOOKED` occurred_at ?? created_at.
  - IN_TRANSIT: completed if status in `IN_TRANSIT, OUT_FOR_DELIVERY, UNLOADING, DELIVERED, COMPLETED` or any event `IN_TRANSIT`; timestamp earliest event `IN_TRANSIT` ?? null.
  - OUT_FOR_DELIVERY: completed if status in `OUT_FOR_DELIVERY, UNLOADING, DELIVERED, COMPLETED` or any event `OUT_FOR_DELIVERY` or `START_UNLOADING`/`UNLOADING_COMPLETE`; timestamp earliest OUT_FOR_DELIVERY event ?? null.
  - DELIVERED: completed if status in `DELIVERED, COMPLETED` or event `DELIVERED`/`POD_APPROVED`/`COMPLETED`; timestamp earliest DELIVERED event ?? actual_delivery_at ?? (for COMPLETED, earliest POD_APPROVED/COMPLETED) ?? null.
- Cancelled shipments: status `CANCELLED`, `is_cancelled: true`, steps keep completed progress before cancellation; do NOT expose `cancellation_reason`.
- `current_location`: latest tracking row where `location_text IS NOT NULL` and not empty (prefer realtime/GPS/tracking with location text); only `location_text` + `occurred_at`; never include remarks, metadata, lat/lng, actor, vehicle/driver details. If none -> null.
- `last_update_at`: latest tracking `occurred_at` ?? shipment.updated_at.
- `vehicle`: if assignment exists: masked registration via `maskRegistrationNumber(reg)`; `vehicle_type` = truck_type for TRUCK, vehicle_type for HIRED_VEHICLE. Never expose full reg, owner, driver.
- **Never include:** consignor/consignee party rows or names/phones/GSTIN/address, charges/financial fields, EWB number, POD, assignment ids, driver/transporter/user ids, storage keys, raw GPS coords, cancellation reason, remarks, metadata, any Aadhaar fields (`aadhaar_*`, `owner_aadhaar_*`, masked or last-4), or GPS tracker identifiers (`gps_imei`, `gps_sim_number`, `gps_sim_iccid`, `gps_provider`). Select only the truck/hired-vehicle registration and vehicle type columns needed for `vehicle`.
- `route_progress_pct` string 2dp from shipment.
- `expected_delivery_date`/`actual_delivery_at` as ISO by Express JSON serialization of Date.

## Route
`GET /track/:trackingNumber`:
- `publicTrackingLimiter = createRateLimiter({ prefix: 'rl:publictrack:', windowMs: 15*60*1000, limit: 120, message: 'Too many tracking requests' })` applied to route.
- `validate({ params: trackingParamSchema })`; read `req.validated.params.trackingNumber`; call service; `sendOk(res, data)`.
- No auth middleware; originCheck already skips GET.
- Ensure `notFoundHandler` etc still work.

## Tests `backend/tests/public-tracking.test.ts`
DB integration if `DATABASE_URL` set: create temp org + shipment with tracking `JGR` + 10 hex uppercase, consignor/consignee parties with unique PII names/phones, truck (with `gps_imei`/`gps_sim_number`/`gps_sim_iccid` set) + driver + assignment + tracking events; GET `/api/v1/public/track/<tracking>` without cookies -> 200; assert response JSON string does NOT contain consignor name, consignee name, phone numbers, driver name, raw registration, `storage_key`, the tracker identifiers (`gps_imei`, `gps_sim_number`, `gps_sim_iccid` values) or `aadhaar`; assert 4 steps keys and masked registration `UP****34` pattern (verify with actual normalized reg). Clean up FK-safe order. Unknown tracking returns 404 `TRACKING_NOT_FOUND`.

## Finish
Run `npm run typecheck` and `npm test`. Report results.
