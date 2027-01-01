# Prompt 18 — Transporter Dashboard, Own Fleet Trucks, Own Drivers

Read conventions, Prompt 12 auth service (`revokeAllUserSessions`, `deleteSessionCache`, `toPublicUser`), Prompt 16A `src/modules/aadhaar/*` (`aadhaarSendOtpBodySchema`, `aadhaarVerifyOtpBodySchema`, `aadhaarTargetParamSchema`, `aadhaarSendOtpLimiter`, `aadhaarVerifyOtpLimiter`, `sendAadhaarOtp`, `verifyAadhaarOtp`, `sanitizeDriverRow`, `sanitizeVehicleRow`), `src/services/vehicle-gps.service.ts` (`normalizeTrackerIdentifiers`, `assertTrackerIdentifiersAvailable`), `src/db/schema/core.ts`, `fleet.ts`, `shipments.ts`, `billing-config.ts`, `src/lib/strings.ts`, `src/lib/password.ts`, `src/lib/crypto.ts`, `src/lib/money.ts`, `src/storage/index.ts`, `src/middleware/upload.ts`. **Transporter ownership: `trucks.transporter_id = req.auth.userId`, `drivers.transporter_id = req.auth.userId`.** No customer routes. **Never accept Aadhaar fields in truck/driver create/update bodies and never return `aadhaar_hash`, `aadhaar_reference`, `owner_aadhaar_hash`, `owner_aadhaar_reference`.**

## Shared helpers

### `src/lib/files.ts`
- `extensionForMime(mime: string): string` (`image/jpeg`->`jpg`, `image/png`->`png`, `image/webp`->`webp`, `application/pdf`->`pdf`, else `bin`).
- `contentTypeForKey(key: string, fallback = 'application/octet-stream'): string` map jpg/jpeg/png/webp/pdf extensions.
- `buildFileKey(prefix: string, fileName?: string, mime?: string): string` -> `${prefix}/${randomUUID()}.${extensionForMime(mime ?? '')}` (prefix already includes org/id segments).

### `src/services/driver-account.service.ts`
Use `db`, `DbClient`, `users`, `drivers`, `hashPassword`, `normalizeEmail`, `normalizeIndianMobile`, `randomToken`, `writeAuditLog`.
```ts
export interface DriverInput {
  name: string; phone: string; email?: string | null; password?: string | null;
  license_number: string; license_expiry_date?: string | null; address?: string | null;
  city?: string | null; state?: string | null; joining_date?: string | null;
  salary_type?: 'MONTHLY' | 'DAILY' | 'PER_TRIP'; base_salary?: string | number;
  mobile_gps_allowed?: boolean; status?: 'ACTIVE' | 'INACTIVE';
}
export interface DriverLoginResult { created: boolean; user_id?: string; email?: string; temporary_password?: string; }
export async function createDriverWithLogin(tx: DbClient, params: { organizationId: string; transporterId: string | null; actorUserId: string; input: DriverInput }): Promise<{ driver: DriverRow; login: DriverLoginResult }>
export async function linkDriverLogin(tx: DbClient, params: { organizationId: string; driverId: string; email: string; password?: string | null; actorUserId: string }): Promise<{ driver: DriverRow; login: DriverLoginResult }>
```
Rules:
- Normalize phone via `normalizeIndianMobile`; invalid -> `Unprocessable('Enter a valid 10-digit Indian mobile number', 'VALIDATION_ERROR')`. Normalize license uppercase trim; registration/email etc.
- Duplicate driver phone/license in org -> `Conflict('Driver with this phone or license already exists', 'DRIVER_ALREADY_EXISTS')`.
- If `input.email` is present (link/create login): normalize email; ensure no `users` row has that email globally -> `Conflict('Email is already registered', 'EMAIL_TAKEN')`; ensure no `users` row has that phone globally (any role) -> `Conflict('Phone number is already used by another account', 'PHONE_TAKEN')`. Generate temp password when `input.password` absent: `randomToken(9)`; hash Argon2id. Insert `users` `{ organization_id, role: 'driver', name, email, phone, password_hash, status: 'ACTIVE', created_by: actorUserId }`. Insert `drivers` with `user_id = user.id`, `transporter_id`, `email = normalizedEmail`, fields, `base_salary = roundMoney(input.base_salary ?? 0)`. Login result `{ created: true, user_id, email, temporary_password: generated ? plain : undefined }`.
- If no `input.email`: insert drivers with `user_id: null`, `transporter_id`, `email: null`; login `{ created: false }`. Driver email without login is not stored.
- `linkDriverLogin`: lock driver by org+id; if missing NotFound; if `user_id` not null -> `Conflict('Driver already has a login', 'DRIVER_LOGIN_EXISTS')`; same email/phone checks; create driver-role user with `driver.name`, `driver.phone`, hash password (explicit or generated `randomToken(9)`); update driver `user_id`, `email`, `updated_at`; return.
- Never return password_hash.

## Transporter dashboard
`GET /api/v1/transporter/dashboard` — `requireAuth`, `requireRole('transporter')`.
`src/modules/transporter-dashboard/transporter-dashboard.service.ts` + routes mounted at `/transporter/dashboard`. Return:
```ts
{
  fleet: { total: number; available: number; booked: number; on_trip: number; maintenance: number; inactive: number };
  drivers: { total: number; active: number; mobile_gps_enabled: number };
  shipments: { active: number; completed_this_month: number; total_completed: number };
  freight: { total_earned: string; this_month_earned: string; total_advances_received: string; total_payouts_received: string };
  recent_notifications: Array<{ id: string; type: string; title: string; body: string; created_at: Date; read_at: Date | null }>;
}
```
Scope: own trucks (`transporter_id = userId`). Drivers `transporter_id = userId`. Active shipments = shipments having non-rejected/non-cancelled assignment whose truck belongs to user and shipment status in active statuses; completed = such shipments status in `DELIVERED, COMPLETED`; this month filter `COALESCE(actual_delivery_at, updated_at)` in current UTC month. Freight earned = `freight_amount` sum of own completed shipments; advances/payouts = successful `payments` where org, `party_type = 'TRANSPORTER'`, `party_id = userId`, `entry_type IN ('ADVANCE','PAYOUT')`. Recent notifications = latest 5 by created_at for user.

## Transporter fleet trucks
Base path `/api/v1/transporter/fleet/trucks` (`src/modules/transporter-fleet/*`). All guarded `requireAuth`, `requireRole('transporter')`. Always verify truck `organization_id = req.auth.organizationId AND transporter_id = req.auth.userId` (foreign/unknown -> 404).

Schemas: `truckListQuerySchema` extends pagination with `status?` enum, `search?` string; `truckBodySchema` = `{ registration_number: string, truck_type: string, make?, model?, manufacture_year?: int 1980..2100, capacity_tons?: decimal-string >0, capacity_kg?: int >0, current_city?, current_state?, current_state_code?, rc_expiry_date?, puc_expiry_date?, insurance_expiry_date?, permit_expiry_date?, fitness_expiry_date?, gps_imei?: string | null, gps_sim_number?: string | null, gps_sim_iccid?: string | null, gps_provider?: string | null, speed_limit_kmph?: int 20..120, tracking_mode?: AUTO|VEHICLE_ONLY|MOBILE_ONLY, notes? }` with dates as `YYYY-MM-DD`. Update schema optional all. No Aadhaar fields accepted. `images`/`docs` metadata schemas.
- `GET /` list own trucks (`page,limit,status,search` on registration/make/model; default created_at desc), map each row through `sanitizeVehicleRow(row)` (returns tracker fields + `owner_aadhaar_verified`/`owner_aadhaar_masked`/`owner_aadhaar_verified_at`/`owner_aadhaar_provider`, strips `owner_aadhaar_hash`/`owner_aadhaar_reference`), return rows + meta.
- `POST /`: normalize registration uppercase strip spaces/hyphens; validate `TRUCK_REGISTRATION_REGEX` from constants else 422; unique org registration -> 409 `TRUCK_ALREADY_EXISTS`; call `normalizeTrackerIdentifiers({ gps_imei: body.gps_imei, gps_sim_number: body.gps_sim_number, gps_sim_iccid: body.gps_sim_iccid })` and `assertTrackerIdentifiersAvailable(db, { organizationId, identifiers })` (duplicate tracker -> 409 `GPS_TRACKER_ALREADY_MAPPED`); insert `{ organization_id, ownership_type: 'TRANSPORTER_OWNED', transporter_id: req.auth.userId, created_by: req.auth.userId, status: 'AVAILABLE', speed_limit_kmph: 60, tracking_mode: 'AUTO', ...normalizedTrackerFields, ... }`; audit `truck.created`; return `sendCreated(res, sanitizeVehicleRow(truck))`.
- `GET /:id`: truck sanitized via `sanitizeVehicleRow(truck)` + images metadata (`file_url: '/api/v1/transporter/fleet/trucks/<truckId>/images/<imageId>/file'`) + documents metadata (`file_url: .../documents/<docId>/file`, `is_expired`, `days_to_expiry` computed from `expires_at` and today) + derived `documents_expiring` list. Never return `storage_key`, `owner_aadhaar_hash` or `owner_aadhaar_reference`.
- `PUT /:id`: transaction lock own truck; validate normalized registration unique excluding self. Update editable fields (not `ownership_type`/`transporter_id`/owner Aadhaar columns); if any tracker field is present in body, run `assertTrackerIdentifiersAvailable(tx, { organizationId, exclude: { truckId: id }, identifiers: { gps_imei: body.gps_imei, gps_sim_number: body.gps_sim_number, gps_sim_iccid: body.gps_sim_iccid } })` and merge returned normalized values (null clears; omitted leaves unchanged); duplicate -> 409 `GPS_TRACKER_ALREADY_MAPPED`. If `status` supplied: allow `AVAILABLE`, `MAINTENANCE`, `INACTIVE` only; if truck currently `BOOKED`/`ON_TRIP` or has active assignment, reject status change with `Conflict('Truck is currently on an active trip', 'TRUCK_IN_USE')`. Audit `truck.updated`. Return `sanitizeVehicleRow(updated)`.
- `POST /:id/aadhaar/send-otp`: guards transporter; `aadhaarSendOtpLimiter`; `validate({ params: aadhaarTargetParamSchema, body: aadhaarSendOtpBodySchema })`; verify own truck (`org + transporter_id = req.auth.userId`, else 404 `TRUCK_NOT_FOUND`); call `sendAadhaarOtp({ organizationId, targetType: 'TRUCK', targetId: id, aadhaarNumber: body.aadhaar_number, consent: body.consent, actorUserId: req.auth.userId })`; return `sendOk(res, result)`.
- `POST /:id/aadhaar/verify-otp`: guards transporter; `aadhaarVerifyOtpLimiter`; validate params/body; verify own truck; call `verifyAadhaarOtp({ organizationId, targetType: 'TRUCK', targetId: id, referenceId: body.reference_id, otp: body.otp, actorUserId: req.auth.userId })`; return `sendOk(res, result)`. Owner Aadhaar verification is required before this transporter-owned truck can be assigned.
- `DELETE /:id`: transaction lock; if active assignment exists (`status IN ('ASSIGNED','ACCEPTED','IN_PROGRESS')`) -> `Conflict('Truck is currently on an active trip', 'TRUCK_IN_USE')`; collect storage keys from images/docs; delete truck (cascade images/docs). On Postgres 23503 -> `Conflict('Truck has trip history; set status INACTIVE instead', 'TRUCK_HAS_HISTORY')`. After commit delete storage files best-effort, audit `truck.deleted`, `sendNoContent`.
- `POST /:id/images` middleware `imageUpload.array('photos', 8)`: require at least one file; total existing + new <= 12 else conflict `IMAGE_LIMIT_REACHED`; store each `storage.put(key, file.buffer, file.mimetype)` with key `trucks/<orgId>/<truckId>/images/<uuid>.<ext>`, insert `truck_images` (`sort_order` next), return created metadata with `file_url`. On DB error delete uploaded objects.
- `GET /:id/images/:imageId/file`: check truck ownership + image belongs truck; `storage.getStream(image.storage_key)` -> `sendFileStream(res, stream, image.content_type ?? contentTypeForKey(key))`.
- `DELETE /:id/images/:imageId`: delete row, storage delete after; return 204.
- `POST /:id/documents` middleware `documentUpload.single('file')`: body validated `{ document_type: RC|PUC|INSURANCE|PERMIT|FITNESS|OTHER, expires_at?: YYYY-MM-DD }`; require file; key `trucks/<orgId>/<truckId>/documents/<uuid>.<ext>`; insert `truck_documents` with uploaded_by; return metadata + file_url. Audit optional.
- `GET /:id/documents` list metadata (no storage_key); `GET /:id/documents/:docId/file` stream; `DELETE /:id/documents/:docId` delete row+object, 204.

## Transporter own drivers
Base path `/api/v1/transporter/drivers` (`src/modules/transporter-drivers/*`). Guard `requireAuth`, `requireRole('transporter')`. Ownership `drivers.transporter_id = req.auth.userId` for all reads/writes.
Schemas: list query `{ page, limit, status?: ACTIVE|INACTIVE, search? }`; create body same as `DriverInput` with `name min2`, `phone string`, `email z.string().trim().email().optional()`, `password z.string().min(8).max(128).optional()`, `license_number min3`, dates optional, `salary_type` enum default MONTHLY, `base_salary` decimal-string default `'0.00'`, `mobile_gps_allowed` boolean default false. Update body all optional except cannot change `transporter_id`/`user_id`.
- `GET /`: list own drivers with columns (map rows through `sanitizeDriverRow(row)` so `aadhaar_verified`/`aadhaar_masked`/`aadhaar_verified_at`/`aadhaar_provider` are present and `aadhaar_hash`/`aadhaar_reference` are removed) + `has_login: Boolean(user_id)` + linked user `login_email`, `last_login_at` (join users on drivers.user_id). Filter/search name/phone/license/email. Never accept/return raw Aadhaar.
- `POST /`: run `db.transaction`: call `createDriverWithLogin(tx, { organizationId, transporterId: req.auth.userId, actorUserId: req.auth.userId, input: body })`; audit `driver.created` metadata `{ driver_id, login_created: login.created }`; after commit return `sendCreated(res, { driver: sanitizeDriverRow(driver), login })` (`login.temporary_password` only when generated; warn client it is shown once in docs/comment).
- `GET /:id`: own driver detail sanitized via `sanitizeDriverRow(driver)` + linked user summary `{ id, email, status, last_login_at } | null`.
- `PUT /:id`: transaction lock own driver; check phone/license uniqueness excluding self; update editable fields only (never Aadhaar columns; if `status` is `INACTIVE`, and driver has linked user, set user `status = 'SUSPENDED'`, call `revokeAllUserSessions(tx, user.id, 'ADMIN_REVOKED')`, collect family ids to delete cache after commit; if reactivated `ACTIVE`, set linked user `ACTIVE`). Update linked user `name`; do not change login email/password here. Audit `driver.updated`; return sanitized driver detail.
- `POST /:id/link-login`: own driver only; transaction call `linkDriverLogin`; audit `driver.login_linked`; return `{ driver: sanitizeDriverRow(driver), login }`; errors: driver already linked 409.
- `POST /:id/aadhaar/send-otp`: guards transporter; `aadhaarSendOtpLimiter`; validate params/body; verify own driver (`drivers.organization_id = org AND drivers.transporter_id = req.auth.userId AND id = id`, else 404 `DRIVER_NOT_FOUND`); call `sendAadhaarOtp({ organizationId, targetType: 'DRIVER', targetId: id, aadhaarNumber: body.aadhaar_number, consent: body.consent, actorUserId: req.auth.userId })`; return `sendOk(res, result)`.
- `POST /:id/aadhaar/verify-otp`: guards transporter; `aadhaarVerifyOtpLimiter`; validate params/body; verify own driver; call `verifyAadhaarOtp({ organizationId, targetType: 'DRIVER', targetId: id, referenceId: body.reference_id, otp: body.otp, actorUserId: req.auth.userId })`; return `sendOk(res, result)`.
- `DELETE /:id`: transaction lock own driver; set `status = 'INACTIVE'`; if linked user: status `SUSPENDED`, revoke all sessions; after commit delete caches; audit `driver.deactivated`; `sendNoContent`.

## Finish
Run `npm run typecheck` and `npm test`. Aadhaar/tracker unit and service tests are in Prompt 16A; assignment gating is tested in Prompt 22. Report files/results.
