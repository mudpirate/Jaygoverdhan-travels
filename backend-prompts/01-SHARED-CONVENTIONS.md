# Shared Conventions (read before every prompt)

Repo: `jay-govardhan-roadlines`. Existing static frontend at repo root is frozen. All backend work lives in `backend/`. Stack: Node.js 22 LTS, Express 5, TypeScript strict ESM, PostgreSQL 16 + Drizzle ORM, Redis 7 (`ioredis`), BullMQ, Socket.IO, Zod, Pino, Vitest + Supertest, Docker Compose behind Nginx.

## 0. Hard scope (from project AGENTS.md — never violate)

- **Only 3 roles exist:** `admin`, `transporter`, `driver`. Never add `customer`, `super_admin`, `sub_admin`, permissions/RBAC matrices, `customer_kyc`, `rental_bids`, `/api/v1/customer/*`, or KYC gating.
- Consignors/consignees are non-login records managed by admin in `saved_parties` and snapshotted into `shipment_parties`.
- Admin is seeded only by `npm run seed:admin` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`). No public admin signup.
- Only **new transporter self-registration** uses SMS OTP, once per phone ever. Returning logins (all roles) and password resets never use SMS OTP.
- **No warehouse, hub, godown, inventory or storage-billing** tables/routes/modules/enums. File upload storage is allowed.
- **Aadhaar verification (Prompt 16A)** is an operations compliance gate for existing drivers and vehicle owners (trucks / hired vehicles) inside admin and transporter portals, required before a vehicle+driver assignment. It is **not** customer KYC, not a new role or login, and never stores/logs/returns a full Aadhaar number. Do not create `customer_kyc`, customer routes, or KYC role gating.
- Express 5: never mutate `req.query`. Every handler reads `req.validated.{body,query,params}`.

## 1. Engineering rules

1. ESM with `"type": "module"`, `moduleResolution: "NodeNext"`; every relative import ends in `.js`. TypeScript `strict: true`.
2. No TODOs, stubs, fake data or placeholder returns. Only touch files listed in the prompt plus mounting its router in `src/routes/v1.ts` (and edits explicitly allowed).
3. **snake_case at boundaries:** DB columns, Drizzle schema property names, JSON request/response keys and query params are `snake_case` (`mobile_gps_allowed`, `tracking_mode`). TypeScript variables/functions are `camelCase`. Drizzle schema fields are snake_case so `.returning()` is API-ready; no casing mapper.
4. **Multi-tenancy:** every business table has `organization_id uuid NOT NULL REFERENCES organizations(id)`. Every query filters `organization_id = req.auth.organizationId` unless explicitly public tracking or login lookup. Never trust `organization_id` from request input.
5. **Ownership:** transporter routes only access rows tied to `trucks.transporter_id = req.auth.userId` (or `drivers.transporter_id = req.auth.userId` for own-fleet drivers). Driver routes only access rows tied to `drivers.id = req.driver.id` (loaded by `requireDriver`). Admin scope is the whole organization.
6. Money: `numeric(14,2)` stored as strings; calculate with `src/lib/money.ts` (`toPaise`, `fromPaise`, `roundMoney`, `addMoney`, `subMoney`, `mulRate`). Never use JS floats for stored amounts.
7. Dates: `timestamptz` instants, `date` calendar dates, ISO strings in JSON. `monthRange("YYYY-MM")` returns UTC half-open range. Cron/scheduled jobs use timezone `Asia/Kolkata`.
8. UUID v4 ids (`gen_random_uuid()` in DB, `z.string().uuid()` in params).
9. Sensitive files are stored by opaque key and served only through authenticated, role/ownership-checked streaming routes (`pods`, truck documents, RC/Aadhaar, receipts). Never return `storage_key`; return relative `file_url` route paths. Never log secrets/OTPs/tokens/Aadhaar/full file bytes.
10. All financial operations, sequence increments, and vehicle/trip assignments run inside `db.transaction` with `SELECT ... FOR UPDATE` where the prompt specifies.
11. **Aadhaar & tracker secrecy:** full Aadhaar numbers are accepted only by the dedicated send-OTP/verify-OTP endpoints (`src/modules/aadhaar/*`); generic create/update schemas must never accept Aadhaar fields. Store only `aadhaar_last4`/`owner_aadhaar_last4`, `aadhaar_hash`/`owner_aadhaar_hash` (SHA-256 hex), `aadhaar_verified_at`/`owner_aadhaar_verified_at`, `aadhaar_provider`/`owner_aadhaar_provider`, and `aadhaar_reference`/`owner_aadhaar_reference`. Never log full Aadhaar, OTPs, hashes or tracker credentials. Every response returning a driver, truck or hired vehicle must use `sanitizeDriverRow` / `sanitizeVehicleRow` (Prompt 16A) so `aadhaar_hash`, `aadhaar_reference`, `owner_aadhaar_hash`, `owner_aadhaar_reference` never leave the server. Public tracking must never expose Aadhaar or GPS tracker identifiers.

## 2. Response contract

Success: `{ "success": true, "data": ..., "meta"?: { "page": 1, "limit": 20, "total": 0, "totalPages": 0 }, "requestId": "..." }`. `meta` only on paginated endpoints. File/HTML endpoints bypass the envelope.
Error: `{ "success": false, "error": { "code": "TRUCK_NOT_AVAILABLE", "message": "...", "details": [] }, "requestId": "..." }` — use standard codes: `VALIDATION_ERROR` 422, `BAD_REQUEST` 400, `UNAUTHENTICATED` 401, `TOKEN_EXPIRED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `RATE_LIMITED` 429, `PAYLOAD_TOO_LARGE` 413, `INTERNAL_ERROR` 500, `SERVICE_UNAVAILABLE` 503, plus specific codes named in prompts (e.g. `USE_PASSWORD_LOGIN`, `OTP_BUDGET_EXHAUSTED`, `REFRESH_TOKEN_REUSE`, `TRUCK_NOT_AVAILABLE`, `INVALID_MILESTONE_TRANSITION`).
Helpers from `src/lib/http.ts`: `sendOk(res, data, meta?)`, `sendCreated(res, data)`, `sendAccepted(res, data)`, `sendNoContent(res)`, `sendHtml(res, html)`, `sendFileStream(...)`. Never write the envelope manually.
Pagination: `page` default 1 min 1, `limit` default 20 max 100; `buildMeta(total, page, limit)`. Default sort `created_at DESC` unless specified.
Errors from `src/lib/errors.ts`: `AppError(message, code?, details?)` with `status: number`, `code: string`, `details?: unknown`, `expose = true`; subclasses `BadRequest` 400 `BAD_REQUEST`, `Unauthorized` 401 `UNAUTHENTICATED`, `Forbidden` 403 `FORBIDDEN`, `NotFound` 404 `NOT_FOUND`, `Conflict` 409 `CONFLICT`, `Unprocessable` 422 `VALIDATION_ERROR`, `TooManyRequests` 429 `RATE_LIMITED`, `ServiceUnavailable` 503 `SERVICE_UNAVAILABLE`. Constructor signature is `(message: string, code?: string, details?: unknown)` — never `new Conflict('CODE', 'message')` and never pass a status number as the first argument.

## 3. Request typing and validation

`src/types/express.d.ts` augments `Express.Request` with:
```ts
auth?: { userId: string; organizationId: string; role: UserRole; sessionId: string; tokenVersion: number; driverId?: string };
driver?: { id: string; organizationId: string; transporterId: string | null; mobileGpsAllowed: boolean };
requestId: string;
rawBody?: Buffer;
validated: { body: any; query: any; params: any };
```
`validate({ body?, query?, params? })` from `src/middleware/validate.ts` parses with Zod and sets `req.validated.{body,query,params}` (defaults `{}`), throwing `new Unprocessable('Validation failed', 'VALIDATION_ERROR', issues.map(i => ({ path: i.path.join('.'), message: i.message })))` on `ZodError`.
Every `*.schema.ts` exports all its Zod schemas as named exports. All schemas for a module live in `src/modules/<module>/<module>.schema.ts` unless the prompt says otherwise.

## 4. Auth and security

- Access JWT (HS256 `jose`): claims `{ sub, role, sid, orgId, tv }`, issuer `jgrl-api`, audience `jgrl-web`, 15 min. Cookie `jgrl_access` (`HttpOnly; Secure` iff `env.COOKIE_SECURE`; `SameSite=Lax`; path `/`).
- Refresh token: opaque 64-byte base64url; SHA-256 hex stored in `user_sessions.refresh_token_hash`; cookie `jgrl_refresh`, path `/api/v1/auth`, 30 days. `sid` = `user_sessions.family_id`. Rotation + reuse detection revokes entire family.
- Onboarding JWT (transporter only): HS256, `scope: "onboarding"`, `jti`, `phone`, `role: "transporter"`, 15 min; cookie `jgrl_onboarding` path `/api/v1/auth`; Redis `onboarding:<jti>` = JSON `{ phone, role: "transporter" }` TTL 900s; single-use via `DEL`.
- Middleware (`src/middleware/auth.ts`): `requireAuth` sets `req.auth`; `requireRole(...roles)` checks `req.auth.role`; `requireDriver` (after requireAuth+requireRole('driver')) loads the active driver row where `drivers.user_id = req.auth.userId` and sets `req.driver` + `req.auth.driverId` (404/403 `DRIVER_PROFILE_NOT_FOUND` if missing). Admin has full access; no granular permission arrays.
- Session cache: Redis `auth:session:<familyId>` JSON `{ sessionActive: true, userId, organizationId, role, tokenVersion, status }`, TTL 300s. `requireAuth` verifies JWT then uses cache or DB fallback (active non-revoked session in family, active user, `tv` matches). Logout/password change/reset/reuse detection/suspension delete cache keys.
- CSRF: global `originCheck` rejects unsafe methods (POST/PUT/PATCH/DELETE) when Origin/Referer origin is missing or not in `CORS_ORIGINS` (or origin of `PUBLIC_APP_URL`), except `/api/v1/webhooks/*`, `/health`, `/ready`.
- Rate limiting: `createRateLimiter({ prefix, windowMs, limit, keyGenerator?, message? })` in `src/middleware/rate-limit.ts` using `express-rate-limit` + `rate-limit-redis` on shared Redis client.

## 5. Module layout and exact shared names

```
backend/src/
  app.ts server.ts worker.ts
  config/{env.ts,constants.ts}
  db/{client.ts,redis.ts,migrate.ts,schema/index.ts,schema/*.ts,seeds/admin.ts}
  lib/{logger.ts,errors.ts,http.ts,crypto.ts,password.ts,money.ts,dates.ts,pagination.ts,strings.ts,html.ts,stream.ts}
  middleware/{request-context.ts,validate.ts,rate-limit.ts,origin-check.ts,error-handler.ts,auth.ts,upload.ts}
  storage/{types.ts,local.storage.ts,index.ts}
  realtime/{io.ts,events.ts,emitter.ts}
  jobs/{queues.ts,...}
  services/{audit.service.ts,sequence.service.ts,notification.service.ts,org.service.ts,vehicle-gps.service.ts}
  modules/aadhaar/{aadhaar.provider.ts,aadhaar.schema.ts,aadhaar.service.ts,aadhaar.rate-limit.ts}
  modules/<module>/<module>.routes.ts, .schema.ts, .service.ts
  routes/v1.ts
  types/{express.d.ts,auth.ts}
  docs/openapi.ts
```
- `src/types/auth.ts`: `export type UserRole = 'admin' | 'transporter' | 'driver'`.
- `db`, `withTransaction`, `DbClient`, `pool`, `closeDb` from `src/db/client.ts`.
- `redis`, `createRedisConnection`, `closeRedis` from `src/db/redis.ts`.
- `logger` from `src/lib/logger.ts`; `req.log` via pino-http.
- `storage` from `src/storage/index.ts`: `put(key, buffer, contentType)`, `getStream(key)`, `getBuffer(key)`, `delete(key)`, `exists(key)`, `stat(key)`.
- `imageUpload` / `documentUpload` multer instances from `src/middleware/upload.ts` (memoryStorage, max `STORAGE_MAX_UPLOAD_MB`, images jpeg/png/webp; documents also pdf); routes call `.single('photo')`, `.array('photos', 8)`, `.fields([...])` as needed.
- `hashPassword` / `verifyPassword` from `src/lib/password.ts` (Argon2id).
- `writeAuditLog(input, executor?)`, `auditFromRequest(req, input)` from `src/services/audit.service.ts`.
- `nextSequence(executor, organizationId, key, options?)` from `src/services/sequence.service.ts`.
- `createNotification(input, options?)` from `src/services/notification.service.ts` (Prompt 15).
- `getOrganization`, `getGpsIntegration` from `src/services/org.service.ts` (Prompt 16).
- Aadhaar (Prompt 16A): `aadhaarProvider` from `src/modules/aadhaar/aadhaar.provider.ts`; `sendAadhaarOtp`, `verifyAadhaarOtp`, `sanitizeDriverRow`, `sanitizeVehicleRow` from `src/modules/aadhaar/aadhaar.service.ts`; `aadhaarSendOtpBodySchema`, `aadhaarVerifyOtpBodySchema`, `aadhaarTargetParamSchema` from `src/modules/aadhaar/aadhaar.schema.ts`; `aadhaarSendOtpLimiter`, `aadhaarVerifyOtpLimiter` from `src/modules/aadhaar/aadhaar.rate-limit.ts`. Tracker mapping: `normalizeTrackerIdentifiers`, `assertTrackerIdentifiersAvailable` from `src/services/vehicle-gps.service.ts`.
- Realtime: `socketEvents` from `src/realtime/events.ts`; `emitToUser`, `emitToAdmins`, `emitToFleetOwner`, `emitToShipment` from `src/realtime/emitter.ts`.
- Queues from `src/jobs/queues.ts`: `QUEUE_NAMES = { gpsIngest: 'gps-ingest', notifications: 'notifications', maintenance: 'maintenance', reports: 'reports' }`; `gpsIngestQueue`, `notificationsQueue`, `maintenanceQueue`, `reportsQueue`, `queueConnection`, `closeQueues()`.

## 6. Status vocabularies (exact values)

- Roles: `admin`, `transporter`, `driver`.
- Shipment: `DRAFT | BOOKED | ASSIGNED | LOADING | IN_TRANSIT | OUT_FOR_DELIVERY | UNLOADING | DELIVERED | COMPLETED | CANCELLED`.
- Tracking events: `BOOKED, ASSIGNED, RESCHEDULED, START_LOADING, LOADING_COMPLETE, IN_TRANSIT, OUT_FOR_DELIVERY, START_UNLOADING, UNLOADING_COMPLETE, DELIVERED, EDD_AUTO_EXTENDED, POD_APPROVED, COMPLETED, CANCELLED, GPS_PING, REALTIME_ENTRY`.
- Assignment: `ASSIGNED | ACCEPTED | REJECTED | IN_PROGRESS | COMPLETED | CANCELLED` (active = first three).
- Truck: status `AVAILABLE | BOOKED | ON_TRIP | MAINTENANCE | INACTIVE`; ownership `COMPANY_OWNED | TRANSPORTER_OWNED`; tracking mode `AUTO | VEHICLE_ONLY | MOBILE_ONLY`. GPS source `HARDWARE | DRIVER_MOBILE | NONE`.
- POD: `PENDING | APPROVED | REJECTED`. Review status (fuel/trip expenses): `PENDING | APPROVED | REJECTED`.
- Invoice: type `TBB | STANDARD | MONTHLY_CONSOLIDATED`; status `DRAFT | ISSUED | PARTIALLY_PAID | PAID | CANCELLED | OVERDUE`.
- GST type: `CGST_SGST | IGST | EXEMPT`. Shipment payment mode: `TO_PAY | PAID | TBB | CREDIT`. Bill-to party: `CONSIGNOR | CONSIGNEE`.
- Payment method: `CASH | UPI | BANK | EASEBUZZ | RAZORPAY | CHEQUE`. Entry type: `PAYMENT_IN | PAYOUT | ADVANCE | REFUND`. Party type (payments): `CONSIGNOR | CONSIGNEE | TRANSPORTER | VENDOR | DRIVER`. Payment status: `SUCCESS | PENDING | FAILED | REFUNDED`.
- Hired vehicle: `AVAILABLE | ON_TRIP | INACTIVE`. Trip status: `OPEN | CLOSED | SETTLED`. Hired trip: `OPEN | COMPLETED | CANCELLED`. Attendance: `PRESENT | ABSENT | HALF_DAY | LEAVE`. Salary: `GENERATED | PARTIALLY_PAID | PAID`. Loading rate: `PER_KG | PER_QUINTAL`.
- Aadhaar verification targets (not DB enum): `DRIVER | TRUCK | HIRED_VEHICLE`. Verified state is `verified_at IS NOT NULL`; assignment requires driver `aadhaar_verified_at` and, for `TRANSPORTER_OWNED` trucks or any `HIRED_VEHICLE`, `owner_aadhaar_verified_at`.
- GPS tracker identifiers on trucks and hired vehicles: `gps_imei`, `gps_sim_number`, `gps_sim_iccid` (unique per org per table, partial unique indexes); webhook resolves any of these or registration to the assigned vehicle.

## 7. Definition of done for every prompt

- Listed files exist, `npm run typecheck` and `npm test` pass.
- Router mounted; exact paths/methods; guards: `requireAuth` + `requireRole(...)` (+ `requireDriver` for driver routes) + ownership checks.
- Multi-row/financial/sequence/assignment writes use transactions with row locks. Admin mutating actions write audit logs. State changes create notifications/socket events where the prompt says so.
- Report created/changed files and test results in a short list.
