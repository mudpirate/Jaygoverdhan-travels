# Prompt 25 — Admin Manifests, DRS, Transit Unloadings, Realtime Entries

Read conventions, `src/db/schema/operations.ts`, `shipments.ts`, `core.ts`, `fleet.ts`, `src/services/sequence.service.ts`, `src/services/audit.service.ts`, `src/lib/money.ts`, `src/lib/files.ts`, `src/storage/index.ts`, `src/middleware/upload.ts` (`imageUpload`), `src/modules/shipments/shipments.service.ts` (`appendTrackingEvent`). Admin role only. All routers mounted in `src/routes/v1.ts`.

## 1. Manifests — `/api/v1/admin/manifests` (`src/modules/manifests/*`)
Schemas: list query `{ page,limit,status? enum,date_from?,date_to?,from_station?,to_station?,search? }`; `manifestBodySchema = { from_station: string min2 max150, to_station: string min2 max150, truck_id?: uuid, hired_vehicle_id?: uuid, driver_id?: uuid, shipment_ids?: uuid[] max 100, notes? }` refine not both vehicles; update schema partial; `addShipmentsBodySchema = { shipment_ids: uuid[] min1 max 100 }`.
Helpers in `src/modules/manifests/manifests.service.ts`:
- `verifyVehicleDriverOrg(tx, orgId, { truck_id?, hired_vehicle_id?, driver_id? })`: verify rows exist org; reject both vehicles; driver active? any org driver allowed.
- `assertShipmentCanJoinManifest(tx, orgId, shipmentId, manifestId?)`: shipment exists org; status not `CANCELLED`; not present in another manifest with status `DRAFT`/`DISPATCHED` (query manifest_shipments join manifests) else `Conflict('Shipment is already on an active manifest', 'SHIPMENT_ALREADY_ON_MANIFEST')`.
- `recalculateManifestTotals(tx, manifestId)`: select pairs join shipments; sum `package_count ?? 0`, sum `gross_weight_kg ?? 0` via integer paise? weight `numeric(12,2)` use `addMoney(String(weight ?? 0))` then `roundMoney`; update manifest `total_packages`, `total_weight_kg`, `updated_at`.
- `loadManifestDetail(executor, orgId, id)`: manifest + shipments rows (`manifest_shipments` join shipments with `id, lr_number, tracking_number, status, origin_city, destination_city, package_count, gross_weight_kg, goods_description`); 404 `MANIFEST_NOT_FOUND`.
Routes guard admin:
- `GET /` list filters (search lr? `manifest_number`, `from_station`, `to_station`); include `shipment_count` subquery; paginate.
- `POST /`: tx: verify vehicle/driver; if shipment_ids provided validate each shipment can join, insert manifest with `manifest_number = nextSequence(tx, orgId, 'MANIFEST', { prefix: 'MF-', padLength: 6 })`, status DRAFT, created_by; insert `manifest_shipments` (dedupe ids); recalc totals; audit `manifest.created`; return detail (201).
- `GET /:id`: detail.
- `PUT /:id`: tx lock manifest; only DRAFT else `Conflict('Only draft manifests can be edited', 'MANIFEST_NOT_EDITABLE')`; verify vehicle/driver; update fields; audit; return detail.
- `POST /:id/shipments`: tx lock manifest DRAFT only; for each shipment id verify & assert can join; insert pairs `onConflictDoNothing`; recalc; audit `manifest.shipments_added` metadata `{ shipment_ids }`; return detail.
- `DELETE /:id/shipments/:shipmentId`: tx lock manifest DRAFT only; delete pair org+manifest+shipment; if none deleted -> 404 `MANIFEST_SHIPMENT_NOT_FOUND`; recalc; audit; return detail.
- `POST /:id/dispatch`: tx lock; DRAFT only else `Conflict('Manifest cannot be dispatched', 'INVALID_MANIFEST_STATUS')`; count pairs; if 0 -> `Conflict('Manifest has no shipments', 'MANIFEST_EMPTY')`; set status DISPATCHED, dispatch_at now; audit `manifest.dispatched`; return detail/row.
- `POST /:id/receive`: tx lock; DISPATCHED only -> RECEIVED, received_at now; else Conflict `INVALID_MANIFEST_STATUS`; audit; return.
- `POST /:id/cancel`: tx lock; DRAFT or DISPATCHED -> CANCELLED; if RECEIVED/CANCELLED -> Conflict `INVALID_MANIFEST_STATUS`; update; audit; return.
- `DELETE /:id`: DRAFT only -> delete cascade pairs; audit; 204.

## 2. DRS — `/api/v1/admin/drs` (`src/modules/drs/*`)
Schemas: list `{ page,limit,status? OPEN|CLOSED,shipment_id?,driver_id?,date_from?,date_to?,search? }`; create `{ shipment_id: uuid, driver_id?: uuid, truck_id?: uuid, dispatch_date: YYYY-MM-DD, remarks? }`; close `{ remarks? }`.
- `GET /`: org list filters; search drs_number via ilike; join shipment lr/tracking; paginate.
- `POST /`: tx: verify shipment org and status not `CANCELLED`; verify driver/truck org; check existing OPEN drs for shipment -> `Conflict('An open DRS already exists for this shipment', 'DRS_ALREADY_OPEN')`; `has_pending_pod = true` unless an APPROVED pod exists for shipment; `drs_number = nextSequence(tx, orgId, 'DRS', { prefix: 'DRS-', padLength: 6 })`; insert OPEN; audit `drs.created`; return 201 detail.
- `GET /:id`: detail with shipment lr/tracking/status and latest pod status; 404 `DRS_NOT_FOUND`.
- `POST /:id/close`: tx lock; must OPEN else Conflict `DRS_ALREADY_CLOSED`; recompute pending: exists pod APPROVED for shipment? If not -> `Conflict('POD is pending for this shipment', 'POD_PENDING')`; if body.remarks append/replace remarks? set remarks = body.remarks ?? existing; update status CLOSED, has_pending_pod false, closed_at now, closed_by actor; audit `drs.closed`; return updated.
- `PUT /:id` optional update OPEN only fields driver/truck/dispatch_date/remarks, verify refs; audit; return. (Add `drsUpdateSchema` all optional.)

## 3. Transit Unloadings — `/api/v1/admin/transit-unloadings` (`src/modules/transit-unloadings/*`)
Schemas: list `{ page,limit,status? DRAFT|SETTLED,date_from?,date_to? (inward_date),search? }`; body `{ manifest_id?: uuid, from_station, to_station, truck_id?: uuid, hired_vehicle_id?: uuid, driver_id?: uuid, vendor_id?: uuid, inward_date: YYYY-MM-DD, total_packages?: int>=0 default 0, total_weight_kg?: decimal>=0 default '0.00', freight_amount?: decimal>=0 default 0, advance_amount?: decimal>=0 default 0, other_charges?: decimal>=0 default 0, detention_amount?: decimal>=0 default 0, tds_amount?: decimal>=0 default 0, deductions?: decimal>=0 default 0, notes? }` refine not both vehicles. Update partial.
Net calculation helper `calculateNetPayable({ freight_amount, other_charges, detention_amount, tds_amount, deductions, advance_amount })`: `net = freight + other + detention - tds - deductions - advance`; if negative -> `Unprocessable('Net payable cannot be negative', 'NEGATIVE_NET_PAYABLE')`; return 2dp using addMoney/subMoney.
- `GET /` filters; paginate; search unloading_number/from_station/to_station.
- `POST /`: tx verify refs org (`manifest_id`, truck/hired/driver/vendor); compute net; `unloading_number = nextSequence(tx, orgId, 'TRANSIT_UNLOADING', { prefix: 'TU-', padLength: 6 })`; insert DRAFT; audit; 201 detail.
- `GET /:id` detail; 404 `TRANSIT_UNLOADING_NOT_FOUND`.
- `PUT /:id`: tx lock; only DRAFT else `Conflict('Only draft transit unloadings can be edited', 'TRANSIT_UNLOADING_NOT_EDITABLE')`; verify refs; merge & recompute net; update; audit; return.
- `POST /:id/settle`: tx lock; DRAFT only -> SETTLED, settled_at now, settled_by actor; else Conflict `TRANSIT_UNLOADING_NOT_SETTLEABLE`; audit `transit_unloading.settled`; return updated.
- `DELETE /:id`: DRAFT only -> delete; audit; 204.

## 4. Realtime Entries — `/api/v1/admin/realtime-entries` (`src/modules/realtime-entries/*`)
Schemas: list `{ page,limit,shipment_id?,truck_id?,entry_type? CHECKPOST|SEAL|OTHER,date_from?,date_to? (recorded_at dates),page} `; create body `{ shipment_id?: uuid, truck_id?: uuid, entry_type: CHECKPOST|SEAL|OTHER, location_text: string min2 max200, lat?: number -90..90, lng?: number -180..180, remarks?: string max1000, recorded_at?: ISO datetime }`. Because multipart fields arrive strings, use `z.coerce.number()` for lat/lng and handle optional empty strings `z.preprocess(v => v === '' ? undefined : v, ...)`.
Route create: `requireAuth`, `requireRole('admin')`, `imageUpload.single('photo')`, `validate({ body: realtimeCreateBodySchema })`. Verify shipment/truck org if provided. If shipment_id provided and truck_id absent: derive latest active assignment truck_id? optional; leave null if none. If file present: key `realtime/<orgId>/<randomUUID()>.<ext>`, `storage.put`; `photo_key = key`. Insert `realtime_entries` with `recorded_by: req.auth.userId`, `recorded_at: body.recorded_at ? new Date(...) : new Date()`; if shipment_id: append tracking event `REALTIME_ENTRY` source ADMIN status current shipment.status, lat/lng, location_text, remarks, metadata `{ realtime_entry_id, entry_type, photo_attached: Boolean(photo_key) }`, occurred_at recorded_at; emit tracking event? call `emitShipmentTracking` after tx (helper accepts row). Audit `realtime_entry.created`. Return 201 entry with `photo_url: photo_key ? '/api/v1/admin/realtime-entries/'+id+'/photo' : null` (never storage key).
- `GET /`: org list filters; join shipment lr/tracking optional; date filters on recorded_at (`>= date_from 00:00Z`, `< date_to+1d`); order recorded_at desc; paginate; each row add `has_photo`.
- `GET /:id`: detail + `photo_url`.
- `GET /:id/photo`: load org row; if no photo_key -> 404 `PHOTO_NOT_FOUND`; stream storage with `contentTypeForKey(key)`.
No update/delete (append-only). 

## Tests
Optional DB test not required; ensure existing tests pass. Add pure unit test for `calculateNetPayable` only if helper exported from service (export it); test positive and negative throws.

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
