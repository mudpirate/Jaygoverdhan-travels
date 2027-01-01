# Prompt 16A — Aadhaar Verification (API Sathi Adapter + Mock) & Vehicle GPS Tracker Mapping

Read conventions, Prompt 02 env, Prompt 03 redis/crypto, Prompt 05 `fleet.ts` (`drivers`, `trucks`, `hired_vehicles`, Aadhaar + tracker columns), Prompt 11 `src/lib/strings.ts` (`normalizeAadhaar`, `normalizeGpsImei`, `normalizeGpsSimNumber`, `normalizeGpsIccid`, `maskAadhaar`), `src/lib/crypto.ts` (`sha256Hex`, `constantTimeEqual`), `src/lib/errors.ts`, `src/services/audit.service.ts`, `src/middleware/rate-limit.ts`. **This is an operations compliance gate for existing drivers and vehicle owners only — not customer KYC, not a role/login, no customer tables/routes. Never store/log/return a full Aadhaar number; only last-4, SHA-256 hash and provider reference are persisted.**

## 1. Provider adapter `backend/src/modules/aadhaar/aadhaar.provider.ts`
```ts
export interface AadhaarSendOtpInput { aadhaarNumber: string; consent: boolean; }
export interface AadhaarSendOtpResult { reference_id: string; provider: 'mock' | 'api_sathi'; masked_phone?: string | null; expires_in_seconds?: number | null; }
export interface AadhaarVerifyOtpInput { referenceId: string; otp: string; }
export interface AadhaarVerifyOtpResult { verified: boolean; provider_reference: string | null; name?: string | null; message?: string | null; }
export interface AadhaarProvider {
  readonly name: 'mock' | 'api_sathi';
  sendOtp(input: AadhaarSendOtpInput): Promise<AadhaarSendOtpResult>;
  verifyOtp(input: AadhaarVerifyOtpInput): Promise<AadhaarVerifyOtpResult>;
}
```
- `mockAadhaarProvider` (`name: 'mock'`): fixed mock OTP **`123456`**. `sendOtp`: generate `reference_id = 'mock-ref-' + randomUUID()`, store Redis key `aadhaar:mock:<reference_id>` JSON `{ otp_hash: sha256Hex('123456'), aadhaar_hash: sha256Hex(input.aadhaarNumber), created_at: ISO }` with `EX env.AADHAAR_OTP_TTL_SECONDS`; log in non-production only `{ provider: 'mock', reference_id }` (never log Aadhaar/OTP); return `{ reference_id, provider: 'mock', masked_phone: null, expires_in_seconds: env.AADHAAR_OTP_TTL_SECONDS }`. `verifyOtp`: read key; missing -> `{ verified: false, provider_reference: null, message: 'Mock verification session expired' }`; compare stored `otp_hash` with `sha256Hex(input.otp)` using `constantTimeEqual`; mismatch -> `{ verified: false, provider_reference: null, message: 'Invalid OTP' }`; match -> `DEL` key and return `{ verified: true, provider_reference: 'mock-aadhaar-' + randomUUID(), name: null }`.
- `apiSathiAadhaarProvider` (`name: 'api_sathi'`): configurable REST adapter. If `!env.API_SATHI_BASE_URL || !env.API_SATHI_API_KEY` throw `ServiceUnavailable('Aadhaar verification provider is not configured', 'AADHAAR_PROVIDER_UNAVAILABLE')`. URL = base URL (strip trailing `/`) + configured path (Prefix `/`). Headers `{ 'Content-Type': 'application/json', Accept: 'application/json', 'x-api-key': env.API_SATHI_API_KEY }`; use global `fetch` with `signal: AbortSignal.timeout(env.API_SATHI_TIMEOUT_MS)`. Never log URL query keys/API key/request body/response body.
  - `sendOtp`: require `consent === true` else throw `Unprocessable('Consent is required for Aadhaar verification', 'AADHAAR_CONSENT_REQUIRED')`; `POST <base><API_SATHI_AADHAAR_SEND_OTP_PATH>` JSON `{ aadhaar_number: input.aadhaarNumber, consent: true }`. Response JSON contract: `{ reference_id: string, masked_phone?: string | null, expires_in_seconds?: number | null }`. Non-2xx: HTTP 429 -> `TooManyRequests('Aadhaar verification provider rate limit reached', 'AADHAAR_PROVIDER_RATE_LIMITED')`; otherwise log `{ provider: 'api_sathi', status }` and throw `ServiceUnavailable('Aadhaar verification provider unavailable', 'AADHAAR_PROVIDER_UNAVAILABLE')`. Missing/empty `reference_id` or invalid JSON -> same `ServiceUnavailable`. Return `{ reference_id, provider: 'api_sathi', masked_phone: parsed.masked_phone ?? null, expires_in_seconds: parsed.expires_in_seconds ?? null }`.
  - `verifyOtp`: `POST <base><API_SATHI_AADHAAR_VERIFY_OTP_PATH>` JSON `{ reference_id: input.referenceId, otp: input.otp }`. Expected JSON contract: `{ verified: boolean, provider_reference?: string | null, name?: string | null, message?: string | null }`. HTTP 400/422 -> return `{ verified: false, provider_reference: null, name: null, message: typeof body?.message === 'string' ? body.message : 'Invalid OTP' }`; HTTP 429 -> `TooManyRequests(..., 'AADHAAR_PROVIDER_RATE_LIMITED')`; other non-2xx / timeout / network / invalid JSON -> log status and throw `ServiceUnavailable('Aadhaar verification provider unavailable', 'AADHAAR_PROVIDER_UNAVAILABLE')`. Normalize result: `verified: body.verified === true`, `provider_reference: typeof body.provider_reference === 'string' && body.provider_reference ? body.provider_reference : null`, `name`, `message`.
- `export const aadhaarProvider: AadhaarProvider = env.AADHAAR_PROVIDER === 'api_sathi' ? apiSathiAadhaarProvider : mockAadhaarProvider;`

## 2. Schemas & rate limiters
`src/modules/aadhaar/aadhaar.schema.ts`:
```ts
export const aadhaarSendOtpBodySchema = z.object({
  aadhaar_number: z.string().trim().min(12).max(20),
  consent: z.literal(true),
});
export const aadhaarVerifyOtpBodySchema = z.object({
  reference_id: z.string().trim().min(1).max(160),
  otp: z.string().regex(/^\d{4,8}$/, 'OTP must be 4 to 8 digits'),
});
export const aadhaarTargetParamSchema = z.object({ id: z.string().uuid() });
export const aadhaarSendOtpResponseSchema = z.object({
  reference_id: z.string(),
  provider: z.enum(['mock', 'api_sathi']),
  expires_in_seconds: z.number().int().positive(),
  masked_phone: z.string().nullable(),
});
export const aadhaarVerifyOtpResponseSchema = z.object({
  verified: z.literal(true),
  target_type: z.enum(['DRIVER', 'TRUCK', 'HIRED_VEHICLE']),
  target_id: z.string().uuid(),
  aadhaar_last4: z.string().regex(/^[0-9]{4}$/),
  aadhaar_masked: z.string(),
  aadhaar_verified_at: z.date(),
  aadhaar_provider: z.string(),
});
```
Never accept or define a request schema containing `aadhaar_hash`, `aadhaar_reference`, or a full Aadhaar outside `aadhaarSendOtpBodySchema`.
`src/modules/aadhaar/aadhaar.rate-limit.ts`: `aadhaarSendOtpLimiter = createRateLimiter({ prefix: 'rl:aadhaar:send:', windowMs: 15*60*1000, limit: 10, message: 'Too many Aadhaar OTP requests' })`; `aadhaarVerifyOtpLimiter = createRateLimiter({ prefix: 'rl:aadhaar:verify:', windowMs: 15*60*1000, limit: 20, message: 'Too many Aadhaar OTP verification attempts' })`.

## 3. Service `backend/src/modules/aadhaar/aadhaar.service.ts`
```ts
export type AadhaarTargetType = 'DRIVER' | 'TRUCK' | 'HIRED_VEHICLE';
export interface SendAadhaarOtpParams { organizationId: string; targetType: AadhaarTargetType; targetId: string; aadhaarNumber: string; consent: boolean; actorUserId: string; }
export interface SendAadhaarOtpResponse { reference_id: string; provider: 'mock' | 'api_sathi'; expires_in_seconds: number; masked_phone: string | null; }
export interface VerifyAadhaarOtpParams { organizationId: string; targetType: AadhaarTargetType; targetId: string; referenceId: string; otp: string; actorUserId: string; }
export interface VerifyAadhaarOtpResponse { verified: true; target_type: AadhaarTargetType; target_id: string; aadhaar_last4: string; aadhaar_masked: string; aadhaar_verified_at: Date; aadhaar_provider: string; }
export async function sendAadhaarOtp(params: SendAadhaarOtpParams): Promise<SendAadhaarOtpResponse>
export async function verifyAadhaarOtp(params: VerifyAadhaarOtpParams): Promise<VerifyAadhaarOtpResponse>
```
`assertTargetExists(executor, organizationId, targetType, targetId)`: select `id` from the matching table (`drivers`/`trucks`/`hired_vehicles`) where `organization_id` + `id`; missing -> `NotFound('Aadhaar verification target not found', 'AADHAAR_TARGET_NOT_FOUND')`.

`sendAadhaarOtp`:
1. `aadhaarNumber = normalizeAadhaar(params.aadhaarNumber)`; null -> `Unprocessable('Enter a valid 12-digit Aadhaar number', 'VALIDATION_ERROR', [{ path: 'aadhaar_number', message: 'Invalid Aadhaar number' }])`. If `params.consent !== true` -> `Unprocessable('Consent is required for Aadhaar verification', 'AADHAAR_CONSENT_REQUIRED')`.
2. Assert target exists (org scoped). Cooldown key `aadhaar:cooldown:<organizationId>:<targetType>:<targetId>`: try `redis.set(key, '1', 'EX', env.AADHAAR_SEND_COOLDOWN_SECONDS, 'NX')` (if `env.AADHAAR_SEND_COOLDOWN_SECONDS <= 0` skip); if not `'OK'` -> `ttl = await redis.pttl(key)` -> `TooManyRequests('Please wait before requesting another Aadhaar OTP', 'AADHAAR_OTP_COOLDOWN', { retry_after_seconds: Math.max(1, Math.ceil(Math.max(ttl, 1000) / 1000)) })`.
3. Compute `aadhaarHash = sha256Hex(aadhaarNumber)`, `last4 = aadhaarNumber.slice(-4)`. Call `aadhaarProvider.sendOtp({ aadhaarNumber, consent: true })`; on error best-effort `DEL` cooldown key then rethrow. Never log the raw number.
4. Store pending `aadhaar:pending:<reference_id>` JSON `{ organization_id, target_type, target_id, aadhaar_hash, aadhaar_last4, provider: providerResult.provider, attempts: 0, actor_user_id, created_at: ISO }` with `EX env.AADHAAR_OTP_TTL_SECONDS`; if Redis set fails best-effort delete cooldown and throw `ServiceUnavailable('Aadhaar verification is temporarily unavailable', 'AADHAAR_PROVIDER_UNAVAILABLE')`.
5. Audit via `writeAuditLog({ organizationId: params.organizationId, actorUserId: params.actorUserId, action: 'aadhaar.otp_requested', entityType: targetType.toLowerCase(), entityId: targetId, metadata: { target_type: targetType, target_id: targetId, aadhaar_last4: last4, provider: providerResult.provider } })` (`writeAuditLog` never throws; never include hash/Aadhaar/OTP). Return `{ reference_id, provider: providerResult.provider, expires_in_seconds: providerResult.expires_in_seconds ?? env.AADHAAR_OTP_TTL_SECONDS, masked_phone: providerResult.masked_phone ?? null }`.

`verifyAadhaarOtp`:
1. Read `aadhaar:pending:<params.referenceId>`; missing/unparsable -> `Unprocessable('Aadhaar verification session expired or invalid', 'AADHAAR_VERIFICATION_EXPIRED')`.
2. Pending `organization_id`, `target_type`, `target_id` must match params; mismatch -> `Forbidden('Aadhaar verification does not belong to this record', 'AADHAAR_VERIFICATION_MISMATCH')` (leave key).
3. If `pending.attempts >= env.AADHAAR_OTP_MAX_VERIFY_ATTEMPTS` -> `DEL` key -> `TooManyRequests('Maximum Aadhaar OTP attempts exceeded. Request a new OTP.', 'AADHAAR_MAX_ATTEMPTS_EXCEEDED')`.
4. Call `aadhaarProvider.verifyOtp({ referenceId: params.referenceId, otp: params.otp })`. If `!result.verified`: `nextAttempts = pending.attempts + 1`; if `nextAttempts >= env.AADHAAR_OTP_MAX_VERIFY_ATTEMPTS` -> `DEL` key -> throw `TooManyRequests('Maximum Aadhaar OTP attempts exceeded. Request a new OTP.', 'AADHAAR_MAX_ATTEMPTS_EXCEEDED')`; else `SET key JSON { ...pending, attempts: nextAttempts } KEEPTTL` and throw `Unprocessable('Invalid OTP', 'INVALID_AADHAAR_OTP', { attempts_remaining: env.AADHAAR_OTP_MAX_VERIFY_ATTEMPTS - nextAttempts })`.
5. On verified: `now = new Date()`; run `db.transaction`: lock target row (`FOR UPDATE`) by org+id; missing -> `NotFound(..., 'AADHAAR_TARGET_NOT_FOUND')`. Update columns using `tx`: for `DRIVER` -> `aadhaar_last4: pending.aadhaar_last4`, `aadhaar_hash: pending.aadhaar_hash`, `aadhaar_verified_at: now`, `aadhaar_provider: pending.provider`, `aadhaar_reference: result.provider_reference ?? params.referenceId`; for `TRUCK`/`HIRED_VEHICLE` -> the matching `owner_aadhaar_last4`, `owner_aadhaar_hash`, `owner_aadhaar_verified_at: now`, `owner_aadhaar_provider: pending.provider`, `owner_aadhaar_reference: result.provider_reference ?? params.referenceId`; set `updated_at: now`. Write audit inside tx via `writeAuditLog({ organizationId: params.organizationId, actorUserId: params.actorUserId, action: 'aadhaar.verified', entityType: TARGET_TABLE[targetType], entityId: targetId, metadata: { target_type: targetType, target_id: targetId, aadhaar_last4: pending.aadhaar_last4, provider: pending.provider } }, tx)` where `TARGET_TABLE = { DRIVER: 'driver', TRUCK: 'truck', HIRED_VEHICLE: 'hired_vehicle' }`.
6. After commit `DEL` pending key best-effort. Return `{ verified: true, target_type: params.targetType, target_id: params.targetId, aadhaar_last4: pending.aadhaar_last4, aadhaar_masked: maskAadhaar(pending.aadhaar_last4), aadhaar_verified_at: now, aadhaar_provider: pending.provider }`.

Sanitizers (exported from this service; used by every route returning drivers/vehicles):
```ts
export function sanitizeDriverRow<T extends Record<string, unknown>>(row: T): Omit<T, 'aadhaar_hash' | 'aadhaar_reference'> & { aadhaar_verified: boolean; aadhaar_masked: string | null; aadhaar_verified_at: Date | null; aadhaar_provider: string | null }
export function sanitizeVehicleRow<T extends Record<string, unknown>>(row: T): Omit<T, 'owner_aadhaar_hash' | 'owner_aadhaar_reference'> & { owner_aadhaar_verified: boolean; owner_aadhaar_masked: string | null; owner_aadhaar_verified_at: Date | null; owner_aadhaar_provider: string | null }
```
`sanitizeDriverRow` destructures away `aadhaar_hash` and `aadhaar_reference` and adds `aadhaar_verified: Boolean(row.aadhaar_verified_at)`, `aadhaar_masked: typeof row.aadhaar_last4 === 'string' ? maskAadhaar(row.aadhaar_last4) : null`, `aadhaar_verified_at`, `aadhaar_provider` (keep `aadhaar_last4` so the UI can show `XXXX XXXX 1234` consistently). `sanitizeVehicleRow` removes `owner_aadhaar_hash`/`owner_aadhaar_reference` and adds `owner_aadhaar_verified`, `owner_aadhaar_masked`, `owner_aadhaar_verified_at`, `owner_aadhaar_provider` (keep `owner_aadhaar_last4`). Keep all tracker columns (`gps_imei`, `gps_sim_number`, `gps_sim_iccid`, `gps_provider`, `last_gps_at`) on the sanitized vehicle object. Never mutate input. `sanitizeDriverRow`/`sanitizeVehicleRow` accept generic rows without DB columns too and return the extra fields safely (`null` when absent).

## 4. Vehicle GPS tracker mapping helper `backend/src/services/vehicle-gps.service.ts`
```ts
export interface TrackerIdentifierInput { gps_imei?: string | null; gps_sim_number?: string | null; gps_sim_iccid?: string | null; }
export interface NormalizedTrackerIdentifiers { gps_imei?: string | null; gps_sim_number?: string | null; gps_sim_iccid?: string | null; }
export function normalizeTrackerIdentifiers(input: TrackerIdentifierInput): NormalizedTrackerIdentifiers
export async function assertTrackerIdentifiersAvailable(executor: DbClient, params: { organizationId: string; exclude?: { truckId?: string | null; hiredVehicleId?: string | null }; identifiers: TrackerIdentifierInput }): Promise<NormalizedTrackerIdentifiers>
```
- `normalizeTrackerIdentifiers`: include a key only when its input is `!== undefined`. `null` or blank after normalization -> key value `null` (clear). Non-blank normalized values must match: `gps_imei` via `normalizeGpsImei` -> `/^\d{14,17}$/`; `gps_sim_number` via `normalizeGpsSimNumber` -> `/^\d{10,22}$/`; `gps_sim_iccid` via `normalizeGpsIccid` -> `/^[A-Z0-9]{18,22}$/`; invalid -> `Unprocessable('Invalid GPS tracker identifier', 'VALIDATION_ERROR', [{ path: field, message }])`. Return only present keys.
- `assertTrackerIdentifiersAvailable`: normalize input; for each provided non-null identifier check `trucks` then `hired_vehicles` in same org where the matching column equals the value (exclude `params.exclude.truckId` / `params.exclude.hiredVehicleId` respectively when provided); any match -> `Conflict('GPS tracker identifier is already mapped to another vehicle', 'GPS_TRACKER_ALREADY_MAPPED', { field })`. Return normalized identifiers. Used by truck/hired-vehicle create/update routes (Prompts 18, 26, 28); DB partial unique indexes are the final guard.

## 5. Tests `backend/tests/aadhaar.test.ts`
Unit tests (no DB): `normalizeAadhaar` via core-utils; `sanitizeDriverRow`/`sanitizeVehicleRow` remove hash/reference and add masked/verified fields; `normalizeTrackerIdentifiers` accepts valid 15-digit IMEI, 10-22 digit SIM, 18-22 char ICCID, clears with null/empty, rejects malformed; `aadhaarSendOtpBodySchema` rejects `consent: false`, `aadhaarVerifyOtpBodySchema` rejects non-digit OTP.
Optional DB+Redis integration (skip cleanly if `!process.env.DATABASE_URL` or Redis unavailable): create temp org + driver; `sendAadhaarOtp({ organizationId, targetType: 'DRIVER', targetId: driver.id, aadhaarNumber: '2345 6789 0123', consent: true, actorUserId })` -> reference_id; immediate second send -> 429 `AADHAAR_OTP_COOLDOWN`; verify wrong OTP `'000000'` -> 422 `INVALID_AADHAAR_OTP` with `attempts_remaining`; verify `'123456'` -> verified true, `aadhaar_masked === 'XXXX XXXX 0123'`; driver row has `aadhaar_last4 === '0123'`, `aadhaar_hash === sha256Hex('234567890123')`, `aadhaar_verified_at` set, `aadhaar_provider === 'mock'`, `aadhaar_reference` non-null; `sanitizeDriverRow(driver)` has no `aadhaar_hash`/`aadhaar_reference`; pending Redis key deleted; replay same reference -> 422 `AADHAAR_VERIFICATION_EXPIRED`. Test TRUCK target sets `owner_aadhaar_*` similarly (use separate truck/cooldown). Clean up drivers/trucks/org and Redis keys `aadhaar:pending:*`, `aadhaar:mock:*`, `aadhaar:cooldown:<orgId>:<targetType>:<targetId>` in FK-safe/order. Never log raw Aadhaar in test output. Also assert `aadhaarSendOtpResponseSchema`/`aadhaarVerifyOtpResponseSchema` parse a representative response and that `aadhaarSendOtpResponseSchema` does not contain `aadhaar_number`.

## Finish
Run `npm run typecheck` and `npm test`. Report results. Do not add HTTP routes in this prompt; route prompts 18, 26, 28, 29 add the per-portal send/verify endpoints.
