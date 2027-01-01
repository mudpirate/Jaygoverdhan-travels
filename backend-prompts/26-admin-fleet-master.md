# Prompt 26 — Admin Fleet Master (Company Vehicles, Media/Docs, Maintenance, Fuel Review, Expiry, Vehicle P&L)

Read conventions, `src/db/schema/core.ts`, `fleet.ts`, `shipments.ts`, `trips-payroll.ts`, Prompt 16A `src/modules/aadhaar/*` (`aadhaarSendOtpBodySchema`, `aadhaarVerifyOtpBodySchema`, `aadhaarTargetParamSchema`, `aadhaarSendOtpLimiter`, `aadhaarVerifyOtpLimiter`, `sendAadhaarOtp`, `verifyAadhaarOtp`, `sanitizeVehicleRow`), `src/services/vehicle-gps.service.ts` (`normalizeTrackerIdentifiers`, `assertTrackerIdentifiersAvailable`), `src/lib/files.ts`, `src/lib/strings.ts`, `src/lib/money.ts`, `src/services/audit.service.ts`, `src/services/notification.service.ts`, `src/storage/index.ts`, `src/middleware/upload.ts`, `src/modules/transporter-fleet` truck patterns. **Admin `/fleet/vehicles` manages `COMPANY_OWNED` trucks; `TRANSPORTER_OWNED` trucks are read-only for admin.** Admin may view media/docs of any org truck. Never accept Aadhaar fields in vehicle create/update bodies and never return `owner_aadhaar_hash`/`owner_aadhaar_reference`.

## Schemas `src/modules/fleet/fleet.schema.ts`
- `vehicleListQuerySchema`: pagination + `ownership_type?: COMPANY_OWNED|TRANSPORTER_OWNED`, `status?`, `search?`, `transporter_id?` uuid.
- `companyVehicleBodySchema` like Prompt 18 truck body (required `registration_number`, `truck_type`; optional fields including `gps_imei?: string | null`, `gps_sim_number?: string | null`, `gps_sim_iccid?: string | null`, `gps_provider?: string | null`; `transporter_id` must NOT be accepted; no Aadhaar fields). Update partial.
- `maintenanceBodySchema`: `{ maintenance_type: string min2 max80, description?: string, vendor_name?: string max200, odometer_km?: int>=0, cost?: decimal>=0 default '0.00', performed_at: YYYY-MM-DD, next_due_date?: YYYY-MM-DD }`.
- `fuelLogListQuerySchema`: pagination + `status?: PENDING|APPROVED|REJECTED`, `truck_id?`, `driver_id?`, `date_from?`, `date_to?`.
- `fuelReviewBodySchema = { decision: z.enum(['APPROVED','REJECTED']), rejection_reason?: string max500 }` with refine rejection requires reason.
- `pnlQuerySchema = { from?: YYYY-MM-DD, to?: YYYY-MM-DD }`.
- `uuidParamSchema`.

## Service `src/modules/fleet/fleet.service.ts`
Exports:
- `loadVehicleDetail(executor, orgId, truckId)`: returns `{ ...sanitizeVehicleRow(truckRow), images: [...], documents: [...] }` (truck fields including `id` at top level plus `owner_aadhaar_verified`/`owner_aadhaar_masked`/`owner_aadhaar_verified_at`/`owner_aadhaar_provider` and all tracker fields; `owner_aadhaar_hash`/`owner_aadhaar_reference` stripped; images metadata with `file_url` admin paths `/api/v1/admin/fleet/vehicles/<id>/images/<imageId>/file`, documents metadata with `file_url` and expiry flags); truck org or 404 `VEHICLE_NOT_FOUND`; never include `storage_key`.
- `getExpiringVehicleDocuments(organizationId: string, days: number): Promise<Array<{ truck_id: string; registration_number: string; ownership_type: string; items: Array<{ kind: 'document' | 'field'; document_type: string; expires_at: string; days_to_expiry: number; expired: boolean; document_id?: string }> }>>`: gather all org trucks; check date fields (rc_expiry_date=RC, puc_expiry_date=PUC, insurance_expiry_date=INSURANCE, permit_expiry_date=PERMIT, fitness_expiry_date=FITNESS) and `truck_documents.expires_at`; include items with `days_to_expiry <= days` (negative = expired); compute `days_to_expiry` = floor((dateUTC - todayUTC)/86400000); sort by expires_at asc. Used by expiry endpoint and Prompt 42 scheduler.
- `getVehiclePnl(organizationId, truckId, from, to)`: verify truck org; defaults from=first day current UTC month, to=today; validate from<=to. Define range `[from 00:00Z, to+1d 00:00Z)`.
  - `revenue`: sum `shipments.freight_amount` for non-cancelled shipments in `DELIVERED, COMPLETED` with active/completed assignment on this truck (`shipment_assignments.truck_id = truckId`, status in `ASSIGNED,ACCEPTED,IN_PROGRESS,COMPLETED` to include completed history; avoid duplicates by distinct shipment ids) and `COALESCE(actual_delivery_at, updated_at)` in range.
  - `fuel_cost`: sum approved `fuel_logs.amount` for truck in range on `filled_at`.
  - `maintenance_cost`: sum `maintenance_logs.cost` for truck in range on `performed_at::date` between from and to.
  - `trip_expense_cost`: sum approved `trip_expenses.amount` where `trip_sheet_id` belongs to trip_sheets with `truck_id = truckId` in range on `expense_date`; exclude if also counted? P&L includes all three cost buckets.
  - `total_cost = addMoney(fuel_cost, maintenance_cost, trip_expense_cost)`; `net_profit = subMoney(revenue, total_cost)`.
  - `trips_count`: count trip_sheets truck_id with start_date in range; `total_km`: sum trip_sheets.total_km for same (string 2dp via addMoney).
  Return `{ vehicle_id, registration_number, period: { from, to }, revenue, fuel_cost, maintenance_cost, trip_expense_cost, total_cost, net_profit, trips_count, total_km }`. Use SQL sums + `roundMoney`.

## Routes `/api/v1/admin/fleet` (`src/modules/fleet/fleet.routes.ts`)
All `requireAuth`, `requireRole('admin')`.

### Vehicles
- `GET /vehicles`: list org trucks filters `ownership_type` (optional; default all so admin can view transporter fleet), status, transporter_id, search registration/make/model; join transporter user name/company_name; map every truck row through `sanitizeVehicleRow` (or select explicit columns including `owner_aadhaar_verified`/`owner_aadhaar_masked`/tracker fields and never `owner_aadhaar_hash`/`owner_aadhaar_reference`); paginate; return rows + meta. Never return storage_key; do not include images unless detail.
- `POST /vehicles`: validate; normalize registration, uppercase, regex, duplicate org -> 409 `TRUCK_ALREADY_EXISTS`; normalize tracker identifiers via `normalizeTrackerIdentifiers({ gps_imei: body.gps_imei, gps_sim_number: body.gps_sim_number, gps_sim_iccid: body.gps_sim_iccid })` and call `assertTrackerIdentifiersAvailable(db, { organizationId, identifiers })` (duplicate -> 409 `GPS_TRACKER_ALREADY_MAPPED`); insert `ownership_type: 'COMPANY_OWNED'`, `transporter_id: null`, status AVAILABLE default, created_by, tracker fields from normalized result; audit `vehicle.created`; return `sendCreated(res, await loadVehicleDetail(db, organizationId, truck.id))`.
- `GET /vehicles/:id`: `loadVehicleDetail` (any ownership); return `sendOk(res, detail)`.
- `PUT /vehicles/:id`: tx lock; if `ownership_type !== 'COMPANY_OWNED'` -> `Forbidden('Transporter-owned vehicles are managed by the transporter', 'VEHICLE_MANAGED_BY_TRANSPORTER')`; unique registration excluding self; update editable fields (never Aadhaar columns); if any tracker field present, call `assertTrackerIdentifiersAvailable(tx, { organizationId, exclude: { truckId: id }, identifiers: { gps_imei: body.gps_imei, gps_sim_number: body.gps_sim_number, gps_sim_iccid: body.gps_sim_iccid } })` and merge normalized values (null clears, omitted leaves unchanged; duplicate -> 409 `GPS_TRACKER_ALREADY_MAPPED`); status change same rule as Prompt 18 (if BOOKED/ON_TRIP or active assignment, cannot change status; allow AVAILABLE/MAINTENANCE/INACTIVE); audit `vehicle.updated`; return detail.
- `POST /vehicles/:id/aadhaar/send-otp`: `requireAuth`, `requireRole('admin')`, `aadhaarSendOtpLimiter`, `validate({ params: aadhaarTargetParamSchema, body: aadhaarSendOtpBodySchema })`; verify truck org+id (404 `VEHICLE_NOT_FOUND`) and `ownership_type === 'COMPANY_OWNED'` else `Forbidden('Transporter-owned vehicles are managed by the transporter', 'VEHICLE_MANAGED_BY_TRANSPORTER')`; call `sendAadhaarOtp({ organizationId, targetType: 'TRUCK', targetId: id, aadhaarNumber: body.aadhaar_number, consent: body.consent, actorUserId: req.auth.userId })`; return `sendOk(res, result)`. (Owner Aadhaar is optional for company-owned trucks but can be recorded for compliance.)
- `POST /vehicles/:id/aadhaar/verify-otp`: same guards/ownership check; `aadhaarVerifyOtpLimiter`; validate params/body; call `verifyAadhaarOtp({ organizationId, targetType: 'TRUCK', targetId: id, referenceId: body.reference_id, otp: body.otp, actorUserId: req.auth.userId })`; return `sendOk(res, result)`.
- `DELETE /vehicles/:id`: tx lock; company-owned only; active assignment -> `Conflict('Truck is currently on an active trip', 'TRUCK_IN_USE')`; collect image/doc keys; delete; 23503 -> `Conflict('Vehicle has history; set status INACTIVE instead', 'TRUCK_HAS_HISTORY')`; after commit delete storage objects; audit; 204.

### Media & Documents (admin can read any org truck; mutate company-owned only)
- `POST /vehicles/:id/images`: company-owned check; `imageUpload.array('photos', 8)`; min 1 file; total <= 12; keys `trucks/<orgId>/<truckId>/images/<uuid>.<ext>`; insert `truck_images`; return metadata with file_url; cleanup stored on failure; audit optional.
- `GET /vehicles/:id/images/:imageId/file`: verify truck org + image belongs; stream with `image.content_type ?? contentTypeForKey(key)`.
- `DELETE /vehicles/:id/images/:imageId`: company-owned only; delete row + storage; 204.
- `POST /vehicles/:id/documents`: company-owned only; `documentUpload.single('file')`; body `{ document_type: RC|PUC|INSURANCE|PERMIT|FITNESS|OTHER, expires_at?: YYYY-MM-DD }`; key `trucks/<orgId>/<truckId>/documents/<uuid>.<ext>`; insert with uploaded_by; return metadata without storage_key; audit `vehicle.document_uploaded`.
- `GET /vehicles/:id/documents`: list metadata with file_url + expiry fields (any truck org).
- `GET /vehicles/:id/documents/:docId/file`: stream.
- `DELETE /vehicles/:id/documents/:docId`: company-owned only; delete row + storage; 204.
- `GET /vehicles/document-expiry?days=30`: query `days = coerce number int 1..365 default 30`; `validate({query})`; return `sendOk(res, await getExpiringVehicleDocuments(orgId, days))`. **Define this route before `/:id` style routes? Path `/vehicles/document-expiry` is distinct from `/vehicles/:id` GET; Express matches in order, put it before `/vehicles/:id`.**

### Maintenance
- `GET /vehicles/:id/maintenance`: verify truck org; list logs ordered performed_at desc; each add `receipt_url: receipt_key ? '/api/v1/admin/fleet/vehicles/<truckId>/maintenance/<logId>/receipt' : null`; never key.
- `POST /vehicles/:id/maintenance`: company-owned only; `documentUpload.single('receipt')` optional; validate body; insert maintenance_logs (receipt key `maintenance/<orgId>/<truckId>/<uuid>.<ext>` if file); audit `maintenance.created`; return 201 row + receipt_url.
- `GET /vehicles/:id/maintenance/:logId/receipt`: verify truck org + log belongs + key; stream with contentTypeForKey.
- `DELETE /vehicles/:id/maintenance/:logId`: company-owned only; delete row + best-effort storage delete receipt; audit; 204.

### Fuel Log Review
- `GET /fuel-logs`: filters; org scope; join truck registration, driver name, users? return rows with `receipt_url: receipt_key ? '/api/v1/admin/fleet/fuel-logs/<id>/receipt' : null`; paginate ordered filled_at desc.
- `GET /fuel-logs/:id`: detail row with joins + receipt_url; 404 `FUEL_LOG_NOT_FOUND`.
- `GET /fuel-logs/:id/receipt`: org row; if no key -> 404 `RECEIPT_NOT_FOUND`; stream.
- `POST /fuel-logs/:id/review`: validate body; tx lock fuel log org+id; if status !== 'PENDING' -> `Conflict('Fuel log already reviewed', 'FUEL_LOG_ALREADY_REVIEWED')`; if decision REJECTED require rejection_reason (schema refine; if missing 422); update status, reviewed_by actor, reviewed_at now, rejection_reason (null for approved); audit `fuel_log.reviewed` metadata `{ decision, fuel_log_id }`. If driver exists with `user_id` linked: `createNotification({ organizationId, userId: driver.user_id, type: 'FUEL_LOG_REVIEWED', title: decision === 'APPROVED' ? 'Fuel log approved' : 'Fuel log rejected', body: decision === 'APPROVED' ? 'Your fuel log has been approved.' : 'Your fuel log was rejected: ' + rejection_reason, data: { fuel_log_id } }, { executor: tx })`. Return updated row.

### Vehicle P&L
- `GET /vehicles/:id/pnl`: validate query; call `getVehiclePnl(orgId, id, query.from, query.to)`; return `sendOk`. (Define route before? `/vehicles/:id/pnl` won't conflict with `/vehicles/:id`.)

## Tests
Optional pure test for expiry day calculation if helper exported; ensure existing tests pass. No storage network needed. Add assertions (either here or in Prompt 16A tests) that `sanitizeVehicleRow` output omits `owner_aadhaar_hash`/`owner_aadhaar_reference` and that tracker fields round-trip through create/update. Report typecheck.

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
