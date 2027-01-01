# ARCHITECTURE.md — Jay Govardhan Road Lines (JGRL) Backend

This is the authoritative architecture reference for the JGRL backend. It summarizes the schema, endpoints, business rules, security model, integrations, jobs, and deployment defined in detail by the sequential prompt pack under `backend-prompts/` (`00-START-HERE.md` through `43-openapi-final-smoke.md`, including `16a-aadhaar-verification-sim-mapping.md`). When building any module, read `AGENTS.md`, `backend-prompts/01-SHARED-CONVENTIONS.md`, this file, and the specific prompt for that module. If a detail conflicts, the module prompt is the exact implementation spec and this file is the cross-module contract.

## 1. Purpose and Scope

JGRL is an Indian road-freight ERP for one logistics organization (single-tenant deployment, multi-tenant schema): LR/Bilty booking, pickup challans, crossings, gate passes, manifests, DRS, transit unloadings, fleet and vendor management, driver assignment and trip milestones, live GPS tracking, POD handling, trip sheets/settlements, payroll, billing/GST invoices, payments, ledgers, and reports.

**Hard exclusions (never add):**
- Only three login roles exist: `admin`, `transporter`, `driver`, plus unauthenticated public tracking.
- No `customer`, `super_admin`, `sub_admin`, permission/RBAC tables, customer KYC, rental bidding, customer portal routes, or customer accounts.
- Consignors/consignees are admin-managed non-login records in `saved_parties`, snapshotted per shipment in `shipment_parties`, and snapshotted onto invoices.
- No warehouse, hub, godown, inventory, or storage-billing tables/columns/enums/routes/modules.
- Aadhaar verification is an operations compliance gate for drivers and vehicle owners only — not customer KYC and not a role or login.

The existing static frontend at the repository root is frozen and untouched. All generated backend code lives under `backend/`.

## 2. System Context and Components

```
                    ┌──────────────────────────────┐
  Admin SPA ───────▶│                              │
  Transporter SPA ─▶│  Nginx (TLS, /api, /socket.io)│
  Driver PWA ──────▶│                              │
  Public tracker ──▶└──────────────┬───────────────┘
                                   │
                    ┌──────────────▼───────────────┐
  GPS hardware ────▶│  Express 5 API (src/server.ts)│◀── Payment gateway webhook
  (X-GPS-Token)     │  auth, Zod, rate limit, CSRF │
                    └───┬───────────┬───────────┬──┘
                        │           │           │
               ┌────────▼──┐  ┌─────▼────┐  ┌───▼─────────┐
               │ PostgreSQL│  │ Redis 7  │  │ File storage│
               │ 16+Drizzle│  │cache/rate│  │ (private,   │
               └────────▲──┘  │/idem/GPS │  │ local disk) │
                        │     └────▲─────┘  └───▲─────────┘
                        │          │            │
                    ┌───┴──────────┴────────────┴───┐
                    │  Worker (src/worker.ts)        │
                    │  BullMQ queues + schedules     │
                    │  gps-ingest, notifications,    │
                    │  maintenance, reports          │
                    └────────────────────────────────┘
```

- **API process** (`src/server.ts`): Express app, Socket.IO, all HTTP routes, graceful shutdown.
- **Worker process** (`src/worker.ts`): separate entrypoint sharing `src/`; BullMQ workers + repeatable scheduled jobs.
- **PostgreSQL 16**: system of record; Drizzle ORM with snake_case schema keys and raw SQL checks/partial indexes.
- **Redis 7**: sessions cache, rate limiting, OTP/Aadhaar state, GPS live state/geofencing, webhook idempotency, job queues, report/dashboard/public-tracking cache.
- **Storage**: private local file adapter (`STORAGE_DRIVER=local`) with opaque keys; only streamed through authorized routes.
- **Realtime**: Socket.IO with Redis adapter/emitter; rooms for admins, fleet owner, shipment, and individual users.

## 3. Technology Stack

- Node.js 22 LTS, TypeScript `strict: true`, `module`/`moduleResolution` `NodeNext`, ESM (`"type": "module"`), explicit `.js` extensions on relative imports.
- Express 5 (`req.query` is read-only; handlers use `req.validated.{body,query,params}`).
- PostgreSQL 16 + Drizzle ORM (`drizzle-orm/node-postgres`, `pg`), migrations in `backend/drizzle/`.
- Redis 7 via `ioredis`; BullMQ for background jobs.
- Socket.IO + `@socket.io/redis-adapter` + `@socket.io/redis-emitter`.
- Zod validation for env, request bodies/queries/params, webhook payloads, and job payloads.
- Pino structured JSON logging; pino-http request logging with redaction.
- Argon2id password hashing; `jose` HS256 JWTs; `crypto` for SHA-256, HMAC, timing-safe comparisons.
- Multer memoryStorage uploads (size/type limits) before storing to the storage adapter.
- OpenAPI from `@asteasolutions/zod-to-openapi` with Swagger UI (`/api/docs`).
- Testing: Vitest + Supertest; DB/Redis integration tests skip cleanly when services are absent.
- Deployment: Docker Compose (postgres, redis, migrate, api, worker, nginx, backup) behind Nginx; VPS target 8 GB RAM / 100 GB SSD.

## 4. Repository Layout

```
backend/
  package.json  tsconfig.json  drizzle.config.ts  vitest.config.ts
  .env.example  .env.test.example  Dockerfile  docker-entrypoint.sh
  docker-compose.yml  .dockerignore  .gitignore
  nginx/nginx.conf  nginx/certs/.gitkeep
  scripts/backup.sh
  drizzle/                      # generated SQL migrations
  src/
    app.ts  server.ts  worker.ts
    config/{env.ts,constants.ts}
    db/{client.ts,redis.ts,migrate.ts,schema/index.ts,schema/*.ts,seeds/admin.ts}
    lib/{logger.ts,errors.ts,http.ts,crypto.ts,password.ts,money.ts,dates.ts,
         pagination.ts,strings.ts,html.ts,stream.ts,files.ts}
    middleware/{request-context.ts,validate.ts,rate-limit.ts,origin-check.ts,
                error-handler.ts,auth.ts,upload.ts}
    storage/{types.ts,local.storage.ts,index.ts}
    realtime/{io.ts,events.ts,emitter.ts}
    jobs/{queues.ts,scheduler.ts,scheduled-jobs.ts,workers/*.ts}
    services/{audit.service.ts,sequence.service.ts,notification.service.ts,
              org.service.ts,gps.service.ts,vehicle-gps.service.ts,
              driver-account.service.ts,mail.provider.ts,
              notification-dispatcher.service.ts}
    modules/aadhaar/{aadhaar.provider.ts,aadhaar.schema.ts,aadhaar.service.ts,aadhaar.rate-limit.ts}
    modules/
      auth/ health/ dashboard/ transporter-dashboard/ transporter-fleet/
      transporter-drivers/ transporter/ shipments/ documents/ public-tracking/
      assignments/ challans/ crossings/ gate-passes/ manifests/ drs/
      transit-unloadings/ realtime-entries/ fleet/ trips/ vendors/
      hired-vehicles/ hired-trips/ hired-payments/ drivers/ attendance/
      payroll/ loading-staff/ billing/ ledger/ reports/ master-data/
      notifications/ support/ settings/ audit/ driver/ pods/ tracking/
      webhooks/
        # each module: <module>.routes.ts, .schema.ts, .service.ts (as needed)
    routes/v1.ts
    types/{express.d.ts,auth.ts}
    docs/openapi.ts  docs/generate-openapi.ts
  tests/                        # unit, HTTP, DB/Redis integration, final smoke
```

Schema files: `core.ts`, `fleet.ts`, `parties-master.ts`, `shipments.ts`, `operations.ts`, `finance-enums.ts`, `trips-payroll.ts`, `billing-config.ts`, all re-exported from `schema/index.ts`.

## 5. Roles, Portals, and Authorization

| Role | Base path | Scope / ownership |
|---|---|---|
| `admin` | `/api/v1/admin/*` | Whole organization. Every ERP module including master data, assignments, billing, ledgers, reports, settings, audit, POD/trip/fuel approval. |
| `transporter` | `/api/v1/transporter/*` | Row-level ownership: own trucks (`trucks.transporter_id = userId`), own drivers (`drivers.transporter_id = userId`), own trip sheets via own truck, own ledger (`party_type = 'TRANSPORTER'`), PODs for own assigned trucks, own notifications/tickets, live GPS for own trucks only. |
| `driver` | `/api/v1/driver/*` | Row-level ownership via `requireDriver` (`drivers.user_id = auth.userId`, active row). Own assignments, milestones, expenses, fuel logs, PODs, own mobile GPS ping, own GPS status. |
| Public | `/api/v1/public/*` | No auth: sanitized tracking by tracking number only. |

Also unauthenticated: `GET /health`, `GET /ready`, `POST /api/v1/auth/login|refresh|logout|otp/*|password-reset/*`, and webhook routes `/api/v1/webhooks/gps` and `/api/v1/webhooks/payments` (verified by token/signature, not cookies).

Guards:
- `requireAuth` verifies `jgrl_access` JWT and session snapshot, sets `req.auth = { userId, organizationId, role, sessionId, tokenVersion, driverId? }`.
- `requireRole(...roles)` checks role; no granular permission arrays.
- `requireDriver` loads active driver row, sets `req.driver = { id, organizationId, transporterId, mobileGpsAllowed }` and `req.auth.driverId`.
- Every handler validates input with Zod via `validate(...)`; every query filters by `req.auth.organizationId`; ownership checks return 404 for foreign/unknown rows where the prompt specifies.

## 6. Authentication, Sessions, and Security

### 6.1 Cookies and Tokens
- `jgrl_access`: HttpOnly, `Secure` iff `COOKIE_SECURE`, `SameSite=Lax`, path `/`, 15 min. HS256 JWT issuer `jgrl-api`, audience `jgrl-web`, claims `{ sub, role, sid, orgId, tv }` only. `sid` is `user_sessions.family_id`.
- `jgrl_refresh`: HttpOnly, path `/api/v1/auth`, 30 days. Opaque 64-byte base64url token; SHA-256 hex stored in `user_sessions.refresh_token_hash`. One row per token generation, grouped by `family_id` (a login session family).
- `jgrl_onboarding`: HttpOnly, path `/api/v1/auth`, 15 min. Transporter onboarding JWT with `scope: "onboarding"`, `role: "transporter"`, `jti`, `phone`. Redis `onboarding:<jti>` = `{ phone, role: "transporter" }` TTL 900s; single-use (`DEL` on completion).

### 6.2 Login, Refresh Rotation, and Reuse Detection
- Login accepts email or 10-digit phone + password (Argon2id). On success creates session family, caches auth snapshot, sets both cookies, returns public user + `access_token_expires_in`. Login rate limiter + per-identifier/IP failure counter (`login:fail:<sha256(ip|identifier)>`, lock after 5 failures for 15 min).
- Refresh rotates within the same family: marks old row `revoked_at`, reason `ROTATED`, links `replaced_by_session_id`, inserts new row. Single-flight lock prevents concurrent rotation (`REFRESH_IN_PROGRESS` conflict).
- **Reuse detection:** presenting an already-rotated/revoked refresh token immediately revokes the entire `family_id` session family (`REUSE_DETECTED`), clears Redis session cache, returns 401 `REFRESH_TOKEN_REUSE`.
- Logout revokes current session and clears cookies. Password change/reset revokes all user sessions (`PASSWORD_CHANGED` / `PASSWORD_RESET`) and increments `users.token_version`.
- Session cache: Redis `auth:session:<familyId>` JSON `{ sessionActive, userId, organizationId, role, tokenVersion, status }`, TTL 300s. `requireAuth` checks cache, falls back to DB (active non-revoked session in family, active user, matching `tv`), then caches. Invalidation deletes keys on logout/password change/reset/reuse/suspension.
- Admin is created only by `npm run seed:admin` (upserts org, admin user, and default `gps_integrations` row; bumps admin `token_version`). No public admin signup and no customer driver self-signup.

### 6.3 Transporter Onboarding OTP (the only SMS OTP flow)
- Only new transporter self-registration: `POST /api/v1/auth/otp/request` → `POST /otp/verify` → `POST /complete-onboarding`.
- If `users.phone` already exists (any role/org) → `409 USE_PASSWORD_LOGIN`; never send an OTP to returning users.
- Guards: global `otp_budget_used` counter (`OTP_GLOBAL_BUDGET`, alert threshold audit log), max `OTP_DAILY_PER_PHONE` (3) per phone/day, 60s per-phone cooldown, 6-digit OTP stored as SHA-256 hash with TTL 300s and max 5 verify attempts, rollback of counters on SMS failure. Providers: `mock` (test-only retrieval) and `msg91`.
- Successful verify issues single-use onboarding cookie/JWT; complete-onboarding creates the transporter user in the default organization, creates the first session family, clears onboarding cookie/key, sets auth cookies.

### 6.4 Password Reset (email link, no OTP)
- `POST /api/v1/auth/password-reset/request` always returns 202 (no account enumeration), throttles per email hash (3/hour), stores Redis `pwdreset:<sha256(token)> -> userId` TTL 900s, emails link via `mock` or `resend` provider.
- `POST /api/v1/auth/password-reset/confirm` validates token, updates password hash, increments `token_version`, revokes all sessions, deletes token, clears cookies.

### 6.5 CSRF, CORS, Rate Limiting
- Global `originCheck` rejects unsafe methods when Origin/Referer origin is missing or not in `CORS_ORIGINS`/`PUBLIC_APP_URL`; skipped for `/api/v1/webhooks/*`, `/health`, `/ready`, and safe methods.
- CORS credentials enabled only for configured origins.
- Redis-backed rate limiters per scope (global API, login, refresh, change password, OTP request/verify/onboarding, password reset, Aadhaar send/verify, public tracking, GPS webhook, login failures). Errors use `429 RATE_LIMITED` or specific codes.

### 6.6 Aadhaar Verification (Drivers + Vehicle Owners)
- Purpose: compliance gate before assignment. Targets: `DRIVER`, `TRUCK`, `HIRED_VEHICLE`.
- Provider adapter (`src/modules/aadhaar/aadhaar.provider.ts`): `mock` (fixed OTP `123456`, never production) and `api_sathi` (configurable base URL/paths/API key/timeout via env, header `x-api-key`, global `fetch` with timeout; 429 mapped to `AADHAAR_PROVIDER_RATE_LIMITED`, other failures `AADHAAR_PROVIDER_UNAVAILABLE`). Selected by `AADHAAR_PROVIDER`.
- Flow: send-otp normalizes 12-digit Aadhaar (spaces allowed), requires `consent: true`, enforces per-target cooldown, calls provider, stores pending Redis `aadhaar:pending:<reference_id>` `{ organization_id, target_type, target_id, aadhaar_hash, aadhaar_last4, provider, attempts, actor_user_id, created_at }` TTL 600s. Verify checks org/target match, max 5 attempts, calls provider; on success locks target row `FOR UPDATE`, writes only `aadhaar_last4`/`aadhaar_hash`/`aadhaar_verified_at`/`aadhaar_provider`/`aadhaar_reference` (or `owner_*` for vehicles), audits `aadhaar.verified`, deletes pending key.
- **Never store/log/return full Aadhaar.** Generic create/update schemas for drivers/trucks/hired vehicles never accept Aadhaar fields. Every driver/vehicle response passes through `sanitizeDriverRow` / `sanitizeVehicleRow`, which remove `*_hash` and `*_reference` and add `aadhaar_verified`/`aadhaar_masked`/`verified_at`/`provider` (or `owner_*` equivalents). Logger redacts Aadhaar/tracker/API-key paths.
- Endpoints: admin `/admin/drivers/:id/aadhaar/*`, `/admin/fleet/vehicles/:id/aadhaar/*`, `/admin/hired-vehicles/:id/aadhaar/*`; transporter `/transporter/drivers/:id/aadhaar/*`, `/transporter/fleet/trucks/:id/aadhaar/*` (own records only). Each has `send-otp` and `verify-otp`.

### 6.7 GPS Tracker Identifiers
- `trucks` and `hired_vehicles` each store `gps_imei`, `gps_sim_number` (digits only), `gps_sim_iccid` (uppercase alphanumeric), `gps_provider`, `last_gps_at`. IMEI `^\d{14,17}$`, SIM `^\d{10,22}$`, ICCID `^[A-Z0-9]{18,22}$`.
- `normalizeTrackerIdentifiers` + `assertTrackerIdentifiersAvailable` validate and reject duplicates across both tables in the org with `409 GPS_TRACKER_ALREADY_MAPPED`. DB partial unique indexes per table are the final guard. `null`/blank clears an identifier on update; omission leaves it unchanged.
- Tracker mapping is not an assignment blocker; it feeds GPS webhook resolution.

### 6.8 Webhooks and Private Storage
- GPS webhook `POST /api/v1/webhooks/gps`: `X-GPS-Token` compared as SHA-256 hash to active `gps_integrations.token_hash` in constant time across all rows; requires `X-Idempotency-Key`; Redis `gps:idem:<orgId>:<key>` (`SET NX EX 86400`) dedupes before resolution; returns 202 accepted/duplicate/business reason.
- Payment webhook `POST /api/v1/webhooks/payments`: raw-body HMAC-SHA256 signature verified via `X-Payment-Signature` with `PAYMENT_WEBHOOK_SECRET` (timing-safe), `X-Idempotency-Key`/event id deduped in Redis and DB payment `idempotency_key` (`gateway:<eventId>`).
- All sensitive files (RC/insurance/permit/fitness, truck photos, Aadhaar docs, POD photos, expense/fuel receipts, maintenance receipts, support attachments, realtime photos, org logo, report export files) are stored under opaque keys outside public static dirs and served only via authenticated, role/ownership-checked streaming routes returning relative `file_url`/`photo_url` paths. APIs never return `storage_key`, `photo_key`, or `receipt_key`.
- Logging: Pino redacts cookies/auth headers and secret fields; custom code never logs passwords, OTPs, JWTs, tokens, Aadhaar numbers/hashes/references, tracker identifiers, or API keys.

## 7. Data Model (PostgreSQL 16 / Drizzle)

### 7.1 Conventions
- JSON bodies, query params, Drizzle schema keys, and DB columns are `snake_case`; TypeScript functions/variables are camelCase. Drizzle `.returning()` rows are API-ready.
- Every business table includes `organization_id uuid NOT NULL REFERENCES organizations(id)`; all queries are org-scoped.
- PKs are `uuid` (`gen_random_uuid()`); timestamps `timestamptz`; calendar dates `date`; money `numeric(14,2)` (some `numeric(12,2)`/`numeric(10,2)`) stored as decimal strings and computed with integer-paise helpers in `src/lib/money.ts`.
- Enums are PostgreSQL enums from Drizzle; checks and partial unique indexes are declared with `sql` and verified in generated migrations.
- Shared request envelope: `{ success: true, data, meta?, requestId }` or `{ success: false, error: { code, message, details? }, requestId }`. Helpers: `sendOk`, `sendCreated`, `sendAccepted`, `sendNoContent`, `sendHtml`, `sendFileStream`. Pagination: `page` default 1, `limit` default 20 max 100, `meta = { page, limit, total, totalPages }`. Default sort `created_at DESC` unless specified.
- Errors: `AppError(message, code?, details?)` with subclasses `BadRequest` 400, `Unauthorized` 401, `Forbidden` 403, `NotFound` 404, `Conflict` 409, `Unprocessable` 422, `TooManyRequests` 429, `ServiceUnavailable` 503. Postgres `23505` → 409, `23503` → 409, `23514`/`22P02` → 422; unknown → 500 `INTERNAL_ERROR` with no stack leak.

### 7.2 Core — `src/db/schema/core.ts`
Enums: `user_role` = `admin | transporter | driver`; `user_status` = `ACTIVE | INACTIVE | SUSPENDED`.

| Table | Key columns / constraints |
|---|---|
| `organizations` | `slug` unique, `name`, `legal_name`, `gstin`, `pan`, address/city/state/`state_code` default `'09'`/pincode/phone/email, `logo_key`, bank fields, `upi_id`, `lr_prefix` default `JGRL`, `invoice_prefix` default `INV`, `default_language` (`EN`/`HI`), `default_gst_rate` default 5.00, `feature_flags` jsonb, timestamps. |
| `users` | `organization_id`, `role`, `name`, `email` unique lowercase, `phone` unique nullable 10-digit, `password_hash` nullable (null = login disabled), `company_name` (transporter), `city`, `status`, `token_version`, `phone_verified_at`, `last_login_at`, `created_by`, timestamps. Indexes `(org, role)`, `(org, status)`. No permissions column. |
| `user_sessions` | One row per refresh generation; `organization_id`, `user_id` cascade, `family_id`, `refresh_token_hash` unique, `user_agent`, `ip_address`, `expires_at`, `revoked_at`, `revoked_reason` (`LOGOUT|ROTATED|REUSE_DETECTED|PASSWORD_CHANGED|PASSWORD_RESET|ADMIN_REVOKED`), `replaced_by_session_id`, `last_used_at`, `created_at`. Indexes `(user_id, family_id)`, `(family_id)`, `(expires_at)`, `(user_id, revoked_at)`. |
| `sequences` | `(organization_id, key)` unique; keys `LR, INV, TRIP, PICKUP_CHALLAN, MANIFEST, DRS, TRANSIT_UNLOADING, GATE_PASS, CROSSING, CASH_MEMO, TICKET`; `prefix`, `current_value`, `pad_length`. Incremented under row lock inside transactions. |
| `audit_logs` | `organization_id`, `actor_user_id`, `action`, `entity_type`, `entity_id`, `metadata` jsonb, `ip_address`, `request_id`, `created_at`; append-only. Indexes by org/date, org/entity, org/actor/date. |
| `notifications` | `organization_id`, `user_id` cascade, `type`, `title`, `body`, `data` jsonb, `read_at`, `created_at`; indexes for unread listing and recent org notifications. |

### 7.3 Fleet — `src/db/schema/fleet.ts`
Enums: `vendor_status` (`ACTIVE|INACTIVE`), `ownership_type` (`COMPANY_OWNED|TRANSPORTER_OWNED`), `truck_status` (`AVAILABLE|BOOKED|ON_TRIP|MAINTENANCE|INACTIVE`), `tracking_mode` (`AUTO|VEHICLE_ONLY|MOBILE_ONLY`), `gps_source` (`HARDWARE|DRIVER_MOBILE|NONE`), `truck_document_type` (`RC|PUC|INSURANCE|PERMIT|FITNESS|OTHER`), `driver_status` (`ACTIVE|INACTIVE`), `salary_type` (`MONTHLY|DAILY|PER_TRIP`), `review_status` (`PENDING|APPROVED|REJECTED`), `hired_vehicle_status` (`AVAILABLE|ON_TRIP|INACTIVE`).

| Table | Key columns / constraints |
|---|---|
| `vendors` | Org vendor master: name, contact, phone, email, address, city/state/state_code, `gstin`, `pan`, bank/UPI fields, `status`, audit columns. |
| `trucks` | Unified fleet table. `ownership_type`, `transporter_id` (nullable; required iff `TRANSPORTER_OWNED` via `chk_trucks_owner`), `registration_number` (uppercase normalized, unique per org), `truck_type`, make/model/year, capacities, `status`, current city/state/state_code, RC/PUC/insurance/permit/fitness expiry dates, tracker fields (`gps_imei`, `gps_sim_number`, `gps_sim_iccid`, `gps_provider`), `speed_limit_kmph` 20–120, `tracking_mode`, `gps_source`, `last_gps_at`, owner Aadhaar columns (`owner_aadhaar_last4`, `owner_aadhaar_hash`, `owner_aadhaar_verified_at`, `owner_aadhaar_provider`, `owner_aadhaar_reference`) with `chk_trucks_owner_aadhaar`, notes, audit columns. Partial unique per org on each tracker identifier (`WHERE ... IS NOT NULL`); indexes `(org, ownership_type, status)`, `(org, transporter_id, status)`, `(org, owner_aadhaar_hash)`. |
| `truck_images` | `truck_id` cascade, `storage_key` unique, `file_name`, `content_type`, `caption`, `sort_order`, `created_at`. |
| `truck_documents` | Private compliance files: `truck_id` cascade, `document_type`, `storage_key` unique, `file_name`, `content_type`, `expires_at`, `uploaded_by`. Index `(org, expires_at)` for alerts. |
| `drivers` | `user_id` unique nullable (login link), `transporter_id` nullable (owning transporter user; null = admin/company driver), `name`, `phone` (unique per org after normalize), `email`, `license_number` (unique per org), `license_expiry_date`, Aadhaar columns (`aadhaar_last4`, `aadhaar_hash`, `aadhaar_verified_at`, `aadhaar_provider`, `aadhaar_reference`) with `chk_drivers_aadhaar`, address/city/state, `joining_date`, `salary_type`, `base_salary`, `mobile_gps_allowed`, `status`, `created_by`. Indexes `(org, status)`, `(org, user_id)`, `(org, transporter_id, status)`, `(org, aadhaar_hash)`. |
| `maintenance_logs` | `truck_id` restrict, `maintenance_type`, description, vendor name, odometer, `cost`, `performed_at`, `next_due_date`, private `receipt_key`, audit columns. |
| `fuel_logs` | `truck_id`/`driver_id` nullable, `filled_at`, `odometer_km`, `liters` > 0, `rate_per_liter`, `amount` >= 0, `fuel_station`, private `receipt_key`, review `status`, `reviewed_by/at`, `rejection_reason`, `created_by`. |
| `hired_vehicles` | Market-hired vendor fleet, separate from `trucks`: `vendor_id` restrict, `registration_number` unique per org, `vehicle_type`, capacities, `owner_name`, `owner_phone`, private `rc_document_key`/`aadhaar_document_key`, tracker fields, `last_gps_at`, owner Aadhaar columns + check, `status`, notes, audit. Partial unique per org on tracker identifiers; indexes `(org, vendor_id, status)`, `(org, status)`, `(org, owner_aadhaar_hash)`. |

### 7.4 Master Data — `src/db/schema/parties-master.ts`
Enums: `saved_party_type` (`CONSIGNOR|CONSIGNEE`), `master_data_category` (`PACKAGE_TYPE|GOODS_CONTENT|EXPENSE_TYPE`).

- `saved_parties`: admin-managed non-login party master with `party_type`, `name`, `phone`, `gstin`, address/city/state/state_code/pincode, `is_active`, `created_by`. Indexes `(org, party_type, name)`, `(org, is_active)`. `party_key` computed by `partyKeyFor(savedPartyId, partyName)` = `saved:<uuid>` or `name:<normalized name>`.
- `stations`: `name`, `code`, city/state/state_code/pincode, `is_active`; unique `(org, name, city)`.
- `master_data`: `category`, `label`, `code`, `sort_order`, `is_active`; unique `(org, category, label)`.

### 7.5 Shipments / LR-Bilty — `src/db/schema/shipments.ts`
Enums:
- `shipment_status`: `DRAFT|BOOKED|ASSIGNED|LOADING|IN_TRANSIT|OUT_FOR_DELIVERY|UNLOADING|DELIVERED|COMPLETED|CANCELLED`.
- `shipment_payment_mode`: `TO_PAY|PAID|TBB|CREDIT`.
- `gst_type`: `CGST_SGST|IGST|EXEMPT`.
- `party_type`: `CONSIGNOR|CONSIGNEE`.
- `tracking_event_type`: `BOOKED, ASSIGNED, RESCHEDULED, START_LOADING, LOADING_COMPLETE, IN_TRANSIT, OUT_FOR_DELIVERY, START_UNLOADING, UNLOADING_COMPLETE, DELIVERED, EDD_AUTO_EXTENDED, POD_APPROVED, COMPLETED, CANCELLED, GPS_PING, REALTIME_ENTRY`.
- `tracking_source`: `DRIVER|ADMIN|SYSTEM|GPS`.
- `vehicle_source`: `TRUCK|HIRED_VEHICLE`.
- `assignment_status`: `ASSIGNED|ACCEPTED|REJECTED|IN_PROGRESS|COMPLETED|CANCELLED` (active = first three).

| Table | Key columns / constraints |
|---|---|
| `shipments` | `lr_number` unique per org (sequence), `tracking_number` globally unique (`JGR` + 10 uppercase hex), `bill_to` (`CONSIGNOR|CONSIGNEE`), `status`, origin/destination city/state/state_code/pincode with optional lat/lng, `route_total_km`, `route_progress_pct` 0–100, `pickup_date`, `expected_delivery_date` (EDD), `actual_delivery_at`, `edd_extension_count`, `last_edd_extended_at`, goods description/package type/count/weights/declared value, EWB number/date/expiry, charge totals (`freight_amount`, `loading_charge`, `unloading_charge`, `other_charges`, `subtotal`, `cgst_amount`, `sgst_amount`, `igst_amount`, `total_amount`, `advance_amount`, `balance_amount`), `gst_type`, `gst_rate`, `payment_mode`, `cancelled_at`, `cancellation_reason`, notes, audit columns. Checks on non-negative amounts, progress 0–100, positive counts/weights. Indexes `(org, status, created_at)`, `(org, lr_number)`, `(org, expected_delivery_date)`, `(org, payment_mode, status)`, `(org, ewb_number)`. |
| `shipment_parties` | Snapshot of consignor/consignee per shipment: `party_type`, `name`, `phone`, `gstin`, `address`, `city`, `state`, `state_code`, `pincode`, optional `saved_party_id`. Unique `(shipment_id, party_type)`. |
| `shipment_items` | Line items: description, package_type, quantity > 0, weight_kg, declared_value. |
| `shipment_charges` | Charge breakdown: `charge_code` (`FREIGHT|LOADING|UNLOADING|OTHER`), label, amount >= 0, `sort_order`. |
| `shipment_tracking` | Append-only immutable events (never update/delete): `event_type`, `status` after event, `source`, `actor_user_id`, lat/lng/speed/heading/accuracy, `location_text`, `remarks`, `metadata` jsonb, `occurred_at`, `created_at`. Indexes `(shipment_id, occurred_at)`, `(org, event_type, created_at)`, `(shipment_id, event_type)`. |
| `shipment_assignments` | Assigns exactly one vehicle (`vehicle_source` + matching `truck_id` xor `hired_vehicle_id`, enforced by check) and one driver. `status`, `assigned_by`, `assigned_at`, `responded_at`, `rejection_reason`, `started_at`, `completed_at`, `notes`. Partial unique indexes prevent active double-booking of shipment, truck, hired vehicle, and driver; indexes `(org, shipment_id)`, `(org, driver_id, status)`, `(org, status, created_at)`, `(org, truck_id)`. |

### 7.6 Operations — `src/db/schema/operations.ts`
Enums: `pickup_challan_status` (`DRAFT|DISPATCHED|PICKED_UP|CANCELLED`), `crossing_direction` (`OUTWARD|INWARD`), `katt_rate_mode` (`PERCENT|PER_NAG|PER_KG|CUSTOM`), `gate_pass_status` (`DRAFT|ISSUED|CANCELLED`), `manifest_status` (`DRAFT|DISPATCHED|RECEIVED|CANCELLED`), `drs_status` (`OPEN|CLOSED`), `transit_unloading_status` (`DRAFT|SETTLED`), `realtime_entry_type` (`CHECKPOST|SEAL|OTHER`), `pod_status` (`PENDING|APPROVED|REJECTED`).

| Table | Key columns / constraints |
|---|---|
| `pickup_challans` | `challan_number` unique per org (sequence), `transporter_id` user restrict, optional `truck_id`/`driver_id`/`shipment_id`, `pickup_date`, `pickup_location`, contact name/phone, goods description, package_count/weight, `status`, notes, `created_by`. |
| `crossings` | `crossing_number` unique per org, `direction`, `crossing_date`, `crossing_point`, optional truck/hired vehicle/driver/shipment, goods/package/nag/weight, `base_amount`, `katt_rate_mode`, `katt_rate_value`, `katt_amount`, `other_charges`, `total_amount`, notes. Katt calculation modes: PERCENT of base amount, PER_NAG × nag count, PER_KG × weight, CUSTOM lump sum. |
| `gate_passes` | `gate_pass_number` unique per org, `branch_snapshot` jsonb `{ name, address, gstin, state_code, phone? }`, optional shipment/truck/hired vehicle, `party_name`, goods/package/weight, `freight_amount`, `other_charges`, `gross_amount`, `tds_rate` default 2.00 (0–10), `tds_amount`, `net_total`, `status`, `issued_at`, `issued_by`, notes. |
| `manifests` / `manifest_shipments` | Manifest header (`manifest_number` unique per org, from/to station, optional vehicle/driver, `status`, dispatch/received timestamps, totals) + join table unique `(manifest_id, shipment_id)`. |
| `drs` | Delivery Run Sheet: `drs_number` unique per org, `shipment_id` restrict, optional driver/truck, `dispatch_date`, `status`, `has_pending_pod`, `closed_at`, `closed_by`, remarks. Partial unique one `OPEN` DRS per shipment. |
| `transit_unloadings` | `unloading_number` unique per org, optional manifest, from/to station, vehicle/driver/vendor refs, `inward_date`, totals, `freight_amount`, `advance_amount`, `other_charges`, `detention_amount`, `tds_amount`, `deductions`, `net_payable`, `status`, settle audit. |
| `realtime_entries` | Optional shipment/truck, `entry_type`, `location_text`, lat/lng, remarks, private `photo_key`, `recorded_by`, `recorded_at`. |
| `pods` | `shipment_id` restrict, `driver_id`, `uploaded_by`, private `photo_key`, `content_type`, lat/lng/accuracy, `captured_at`, `status`, review fields (`reviewed_by/at`, `rejection_reason`), notes. Partial unique one active (`PENDING|APPROVED`) POD per shipment; rejected PODs allow re-upload. |

### 7.7 Trips, Expenses, Payroll — `src/db/schema/finance-enums.ts` and `trips-payroll.ts`
Shared finance enums (used by payments/invoices too):
- `payment_method`: `CASH|UPI|BANK|EASEBUZZ|RAZORPAY|CHEQUE`.
- `payment_entry_type`: `PAYMENT_IN|PAYOUT|ADVANCE|REFUND`.
- `payment_party_type`: `CONSIGNOR|CONSIGNEE|TRANSPORTER|VENDOR|DRIVER`.
- `payment_status`: `SUCCESS|PENDING|FAILED|REFUNDED`.

Trips/payroll enums: `trip_type` (`OWN_FLEET|HIRED|TRANSPORTER`), `trip_status` (`OPEN|CLOSED|SETTLED`), `hired_trip_status` (`OPEN|COMPLETED|CANCELLED`), `attendance_status` (`PRESENT|ABSENT|HALF_DAY|LEAVE`), `salary_status` (`GENERATED|PARTIALLY_PAID|PAID`), `loading_rate_type` (`PER_KG|PER_QUINTAL`).

| Table | Key columns / constraints |
|---|---|
| `trip_sheets` | `trip_number` unique per org, `trip_type`, optional shipment/truck/hired vehicle/driver/vendor (check at most one of truck/hired vehicle), origin/destination city, `start_date`/`end_date`, odometer start/end (end >= start), `total_km`, `freight_amount`, `status`, `settlement_amount`, `settled_at/by`, `settlement_notes`, notes, `created_by`. |
| `trip_advances` | `trip_sheet_id` cascade, `driver_id` restrict, `amount` > 0, `method`, `reference_number`, `paid_at`, `paid_by`, notes. |
| `trip_expenses` | Optional trip/shipment, `driver_id` restrict, `expense_type` varchar (`DIESEL|TOLL|PARKING|LOLO|REPAIR|BHATA|OTHER`), `amount` > 0, `expense_date`, description, private `receipt_key`, review `status`, `reviewed_by/at`, `rejection_reason`, `created_by`. |
| `hired_trips` | `hired_vehicle_id` restrict, `vendor_id` restrict, optional shipment/trip sheet, `trip_date`, origin/destination city, `freight_amount`, `advance_amount` (<= freight), `balance_amount`, `status`, notes. |
| `hired_payments` | Optional `hired_trip_id`, `vendor_id` restrict, `amount` > 0, `method`, reference, `paid_at`, `paid_by`, notes. |
| `driver_attendance` | Unique `(driver_id, attendance_date)`; `status`, `check_in_at`/`check_out_at`, remarks, `marked_by`. |
| `driver_salaries` | Unique `(driver_id, month)` with `month` `YYYY-MM`; `base_amount`, `incentive_amount`, `deductions`, `advance_amount`, `net_amount`, `paid_amount`, `status`, `generated_at`, `paid_at`, `paid_by`, notes. |
| `loading_staff` | `name`, `phone`, `rate_type`, `rate` > 0, `is_active`. |

### 7.8 Billing, Payments, Templates, Support, Config — `src/db/schema/billing-config.ts`
Enums: `invoice_type` (`TBB|STANDARD|MONTHLY_CONSOLIDATED`), `invoice_status` (`DRAFT|ISSUED|PARTIALLY_PAID|PAID|CANCELLED|OVERDUE`), `ticket_priority` (`LOW|MEDIUM|HIGH`), `ticket_status` (`OPEN|IN_PROGRESS|RESOLVED|CLOSED`), `report_format` (`CSV|JSON`), `report_export_status` (`QUEUED|PROCESSING|COMPLETED|FAILED`).

| Table | Key columns / constraints |
|---|---|
| `invoices` | `invoice_number` unique per org, `invoice_type`, optional `shipment_id`, `consolidated_month` (required for MONTHLY_CONSOLIDATED, `YYYY-MM`), party snapshot (`party_key`, `party_type`, `saved_party_id`, `party_name`, `party_gstin`, `party_phone`, `party_address`, `party_state_code`), `invoice_date`, `due_date`, `place_of_supply_state_code`, `gst_type`, amounts (`subtotal`, `cgst_amount`, `sgst_amount`, `igst_amount`, `total_amount`, `paid_amount`, `balance_amount`), `status`, notes, template version/snapshot jsonb, `issued_at`, `paid_at`, `cancelled_at`, audit columns. Partial uniques: one active TBB/STANDARD invoice per shipment; one active monthly consolidated per `(org, party_key, consolidated_month)`. |
| `invoice_items` | `invoice_id` cascade, optional `shipment_id`, description, `lr_number`, `hsn_sac` default `996511`, quantity > 0, rate, taxable_amount, `gst_rate`, CGST/SGST/IGST, line_total, `sort_order`. |
| `payments` | Generalized ledger: optional `invoice_id`, `party_type`, `party_id`, `party_name`, optional `shipment_id`, `entry_type`, `amount` > 0, `method`, `status`, `reference_number`, gateway order/payment ids, `gateway_payload` jsonb, `paid_at`, `recorded_by`, notes, `idempotency_key`; partial unique `(org, idempotency_key) WHERE idempotency_key IS NOT NULL`. |
| `cash_memos` | `memo_number` unique per org (sequence `CM-`), `memo_date`, `party_name`, `phone`, description, `amount` > 0, `received_by`, `created_by`. |
| `lr_templates` / `invoice_templates` | Versioned HTML templates: `name` default `'default'`, `version`, `html_content`, `is_active`, `created_by`. Unique `(org, name, version)`; partial unique active `(org, name) WHERE is_active = true`. Immutable versions: edits create a new version; activate toggles active row. |
| `support_tickets` / `ticket_messages` | Ticket `ticket_number` unique per org (sequence `TKT-`), `created_by`, subject/category/priority/status, `assigned_to`, `closed_at`; messages with `sender_id`, `message`, private `attachment_key`, `is_internal`. |
| `gps_integrations` | One per org (`organization_id` unique): `provider` default `GENERIC`, `token_hash` unique SHA-256 hex of raw `X-GPS-Token`, `token_last_four`, `fallback_timeout_seconds` 15–3600 default 90, `default_speed_limit_kmph` 20–120 default 60, `is_active`, `rotated_at`. |
| `report_exports` | `report_type`, `format`, `status`, `filters` jsonb, private `file_key`, `file_name`, `row_count`, `error_message`, `requested_by`. |

### 7.9 Key Derived Data Rules
- Tracking number `JGR` + 10 uppercase hex chars generated server-side with collision retry; LR/Invoice/Challan/Gate Pass/Manifest/DRS/Transit Unloading/Gate Pass/Crossing/Cash Memo/Ticket numbers come from `sequences` under row locks.
- `partyKeyFor(savedPartyId, partyName)` normalizes party name (trim, lowercase, collapse whitespace) when no saved party id exists; monthly consolidated invoices group by `party_key`.
- GST: `computeGstBreakdown({ subtotal, gstType, gstRate })` — `EXEMPT` gives zero tax; `CGST_SGST` splits rate equally; `IGST` applies full rate; totals computed in integer paise and returned as decimal strings.
- Vehicle and trip assignment workflows lock rows (`SELECT ... FOR UPDATE`) inside transactions; partial unique indexes are the last line of defense against double-booking.

## 8. Domain Workflows and Business Rules

### 8.1 Shipment (LR/Bilty) Lifecycle and Driver Milestones
- Booking (`POST /api/v1/admin/shipments`, admin): in one transaction — load org, snapshot consignor/consignee rows, compute charges/GST (`subtotal = freight + loading + unloading + other`; rate defaults to `org.default_gst_rate`; `advance <= total`; `balance = total - advance`), allocate LR number from `sequences` (`prefix = org.lr_prefix + '-'`), generate unique tracking number `JGR` + 10 hex, insert shipment (`BOOKED`), parties, items, charges, tracking `BOOKED`; for `payment_mode = TBB` auto-create the TBB invoice in the same transaction (rollback all on failure). Emits `shipment:updated`.
- Edits allowed only in `BOOKED | ASSIGNED | LOADING`; if an active non-cancelled invoice exists, billing-related changes are rejected `INVOICE_EXISTS`. Reschedule updates EDD and appends `RESCHEDULED` event. Cancel releases active assignments/vehicles, cancels unpaid invoices (`SHIPMENT_HAS_PAID_INVOICE` if any payment exists), marks shipment `CANCELLED`, appends tracking, clears GPS state, notifies driver/transporter.
- Strict driver milestone sequence (enforced from existing tracking event indexes; geofence-created `OUT_FOR_DELIVERY` counts as completed):
  `START_LOADING → LOADING_COMPLETE → IN_TRANSIT → OUT_FOR_DELIVERY → START_UNLOADING → UNLOADING_COMPLETE → DELIVERED`.
  Out-of-order → `409 MILESTONE_OUT_OF_SEQUENCE`, duplicate → `409 MILESTONE_ALREADY_COMPLETED`.
- Status transitions by milestone:
  - `START_LOADING`: shipment `ASSIGNED → LOADING`; assignment `ACCEPTED → IN_PROGRESS` (`started_at`); truck `BOOKED → ON_TRIP` if truck assignment.
  - `LOADING_COMPLETE`: stays `LOADING`. `IN_TRANSIT`: `LOADING → IN_TRANSIT`. `OUT_FOR_DELIVERY`: `IN_TRANSIT → OUT_FOR_DELIVERY`.
  - `START_UNLOADING`: `OUT_FOR_DELIVERY → UNLOADING`. `UNLOADING_COMPLETE`: stays `UNLOADING`.
  - `DELIVERED`: `UNLOADING → DELIVERED`, sets `actual_delivery_at`, assignment `COMPLETED` (`completed_at`), releases vehicle to `AVAILABLE` (truck from `BOOKED`/`ON_TRIP`, hired vehicle from `ON_TRIP`). Does NOT complete the shipment; admin POD approval later moves `DELIVERED → COMPLETED`.
- Driver assignment responses: accept only `ASSIGNED` → `ACCEPTED` (notifies admins); reject only `ASSIGNED` → `REJECTED` with reason, restores shipment `BOOKED`, releases vehicle to `AVAILABLE`, clears GPS, notifies admins and owning transporter. Driver-visible assignment detail spreads assignment fields (`id`, `status`) at top level plus shipment, consignor/consignee contact snapshots, vehicle summary, milestones, recent tracking.

### 8.2 Assignment, Aadhaar Gate, and Vehicle Lifecycle
- `POST /api/v1/admin/assignments` transaction locks shipment (`BOOKED` only, no active assignment), locks chosen vehicle (`trucks` `AVAILABLE` or `hired_vehicles` `AVAILABLE`), locks driver (`ACTIVE`, no active assignment), then enforces the Aadhaar gate inside the same transaction:
  - Driver must have `aadhaar_verified_at` → else `409 DRIVER_AADHAAR_NOT_VERIFIED`.
  - `HIRED_VEHICLE` must have `owner_aadhaar_verified_at`; `TRANSPORTER_OWNED` truck must have `owner_aadhaar_verified_at` → else `409 VEHICLE_OWNER_AADHAAR_NOT_VERIFIED`. `COMPANY_OWNED` truck owner Aadhaar is optional.
  - Tracker identifiers do not block assignment.
- On success: insert assignment `ASSIGNED`; truck → `BOOKED`, hired vehicle → `ON_TRIP`; shipment → `ASSIGNED`; append tracking `ASSIGNED`; audit; notify driver user and owning transporter; emit tracking + updates. Response detail is `{ ...assignment, shipment, driver, truck | hired_vehicle }` with sanitized vehicle rows.
- Release (`POST /:id/release`, reason required) allowed only for `ASSIGNED|ACCEPTED` while shipment is `ASSIGNED`: cancels assignment, restores vehicle `AVAILABLE`, shipment `BOOKED`, clears GPS, notifies driver/transporter.
- Vehicle status machine: `AVAILABLE → BOOKED/ON_TRIP` on assignment; truck `BOOKED → ON_TRIP` on `START_LOADING`; at `DELIVERED`, truck and hired vehicle return to `AVAILABLE`. Rejection/release/cancel also restores `AVAILABLE`. Truck status edits by transporter cannot change status while `BOOKED`/`ON_TRIP` or active assignment exists (`TRUCK_IN_USE`).
- Fleet management: admin `/admin/fleet/vehicles` manages `COMPANY_OWNED` trucks (and can read any org truck/media); transporter `/transporter/fleet/trucks` manages only `TRANSPORTER_OWNED` trucks. Admin `/admin/hired-vehicles` manages vendor-linked market vehicles. `options` endpoint lists available trucks/hired vehicles/drivers with verification flags and `tracker_mapped` booleans, never raw Aadhaar hashes/references.

### 8.3 Printable Documents and Templates
- `document.service.ts` renders HTML for LR/bilty, shipping label, pickup challan, tax invoice, gate pass, etc., using active `lr_templates` / `invoice_templates` (versioned HTML with placeholder substitution). Invoice rendering snapshots the template into `invoices.template_snapshot` at invoice creation so reprints stay immutable.
- Admin document/print endpoints return `text/html` via `sendHtml` (bypass envelope); templates managed at `/admin/lr-templates` and `/admin/invoice-templates` (list, active, create new version, get, update = new version, activate, soft deactivate).

### 8.4 Billing, Payments, and Webhook Reconciliation
- Invoice creation helpers in `billing.service.ts`: `computeGstBreakdown`, `buildShipmentInvoiceDraft`, `createTbbInvoiceForShipment` (idempotent; returns existing active invoice if present), `createSingleInvoiceForShipment` (`STANDARD`), `createMonthlyConsolidatedInvoice` (delivered/completed shipments in month with no active invoice item, grouped by `party_key`; `NO_BILLABLE_SHIPMENTS` if none), `allocatePaymentToInvoice`, `recordNonInvoicePayment`, `cancelInvoicesForShipment`, `cancelInvoice`.
- Invoices start `ISSUED` (TBB/standard/monthly), due date default +15 days, place of supply = destination state code, due/paid tracked with `paid_amount`/`balance_amount`.
- Payment allocation locks the invoice: rejects cancelled (`INVOICE_CANCELLED`), already paid (`INVOICE_ALREADY_PAID`), overpayment (`PAYMENT_EXCEEDS_BALANCE`), idempotency key returns existing payment. Inserts `PAYMENT_IN` payment, updates `paid_amount`, `balance_amount`, status `PARTIALLY_PAID` or `PAID` (`paid_at` set when fully paid).
- Admin endpoints: invoices list/get/create from shipment/from monthly-consolidated/`POST /:id/payments`/`POST /:id/mark-paid`/`POST /:id/cancel`/`GET /:id/print`; payments list/get/create non-invoice; cash memos CRUD with `CASH_MEMO` sequence; freight summary; dashboard billing cards.
- Payment webhook (`POST /api/v1/webhooks/payments`): raw JSON body preserved for HMAC; verify signature; validate event; dedupe by event id (`event_id` / `X-Idempotency-Key`) in Redis and via payment `idempotency_key = gateway:<eventId>`; supported events include `payment.success` (allocates `PAYMENT_IN` to invoice via service with gateway ids/payload), failure/refund handling updates payment/invoice state as specified in Prompt 41; responds 202 `{ processed, duplicate }`; bad signature → 401.
- Invoice cancellation blocked when payments exist (`INVOICE_HAS_PAYMENTS`); shipment cancellation cancels unpaid invoices only.

### 8.5 Ledgers, Outstanding, Day Book, Reports
- `ledger.service.ts`:
  - Party ledger: invoices and payments for a consignor/consignee (`party_key`/`saved_party_id`/`party_type`), date filters, opening balance, entries, totals, closing balance.
  - Transporter ledger: advances/payouts (`payments.party_type = TRANSPORTER`, `party_id = transporter user id`) plus freight earned from shipments moved by transporter-owned trucks; running balance; admin can post ledger entries (`POST /admin/ledgers/transporters/:id/entries`, `recordNonInvoicePayment`, notifies transporter).
  - Outstanding aging: unpaid invoice balances bucketed by days overdue / due date as of date.
  - Day book: cash/bank receipts and payouts for a period with `{ rows, totals }`; smoke expects `totals.total_in`.
- Reports (`/admin/reports`): predefined report types (shipments, fleet, trips, expenses, fuel, invoices, payments, party ledger/outstanding, etc. — see Prompt 33). Synchronous export streams CSV/JSON with batched SQL paging (500 rows) using `batchRows` + `streamRowsToResponse`; CSV headers equal snake_case column keys; `Content-Type: text/csv; charset=utf-8`; CSV formula-injection escaping. Async exports: insert `report_exports` (`QUEUED`), enqueue `reports` queue, worker calls `generateReportExport` writing file via `storage.putStream`, sets `COMPLETED`/`FAILED`; download only when completed; retry re-enqueues; never expose `file_key`.

### 8.6 Operations Documents
- Pickup challans: admin CRUD/status transitions with `PICKUP_CHALLAN` sequence; transporter can view/create challans for own fleet/drivers; statuses `DRAFT → DISPATCHED → PICKED_UP` or `CANCELLED`.
- Crossings: admin CRUD with Katt calculation performed in `crossings.service.ts` (`PERCENT`, `PER_NAG`, `PER_KG`, `CUSTOM`; `total = katt + other_charges`), `CROSSING` sequence.
- Gate passes: admin CRUD/issue with `branch_snapshot` copied from organization at creation/issue, TDS calculation (`tds_amount = mulRate(gross_amount, tds_rate)`, `net_total = gross - tds`), `GATE_PASS` sequence; issue sets `ISSUED`/`issued_at`/`issued_by`.
- Manifests: header + shipment membership (`manifest_shipments`), dispatch/receive transitions, `MANIFEST` sequence, totals from member shipments.
- DRS: one `OPEN` sheet per shipment, `DRS` sequence; track pending POD; close sets `CLOSED`/`closed_at`/`has_pending_pod`.
- Transit unloadings: `TRANSIT_UNLOADING` sequence; draft/settled, net payable computation from freight/advance/other/detention/TDS/deductions; settle fields.
- Realtime entries: admin creates checkpoint/seal/other entries with optional private photo; when linked to a shipment appends `REALTIME_ENTRY` tracking event and emits realtime updates.
- All sequences are allocated inside transactions using `nextSequence(tx, orgId, key, { prefix, padLength })`.

### 8.7 Trip Sheets, Expenses, Fuel, and POD
- Trip sheets (`/admin/trips`): `trip_number` via `TRIP` sequence; link shipment/truck/hired vehicle/driver/vendor; record odometer/km; advances (`trip_advances`), driver expenses (`trip_expenses`, `PENDING` → `APPROVED`/`REJECTED` by admin review), compute settlement preview (`calculateTripSettlement`: freight/advances/approved expenses etc.), settle (`status SETTLED`, `settlement_amount`, `settled_at/by`), trip P&L. Transporter reads only trips for own trucks and settlement summary.
- Driver expenses (`/driver/expenses`): multipart `documentUpload.single('receipt')`; ownership checks on linked trip/shipment; private receipt key `expenses/<orgId>/<driverId>/<uuid>.<ext>`; `receipt_url` relative path; notifies admins.
- Driver fuel logs (`/driver/fuel-logs`): multipart `documentUpload.single('receipt')`; optional `truck_id` (verified org) or derived from latest active assignment; amount computed from liters × rate or supplied; private `receipt_key`; `PENDING` until admin review via `/admin/fleet/fuel-logs/:id/review` (`APPROVED`/`REJECTED`).
- POD: driver uploads one photo per delivered shipment (`POST /driver/assignments/:id/pod`, `imageUpload.single('photo')`, lat/lng/accuracy/notes) using private key; active POD unique per shipment (`PENDING|APPROVED`). Admin approves (`POST /admin/pods/:id/approve`: POD `APPROVED`, shipment `DELIVERED → COMPLETED`, tracking `POD_APPROVED`/`COMPLETED` as specified, notifications/emits) or rejects with reason (frees re-upload; notifies driver). Transporter can view streamed PODs for own assigned trucks. All POD photo streaming endpoints enforce auth/ownership and return image content type.

### 8.8 Drivers, Attendance, and Payroll
- Driver creation (`createDriverWithLogin`): transaction creates optional `driver`-role user (Argon2id temporary password if not supplied; global email/phone uniqueness) + `drivers` row with `transporter_id` (null for admin/company, owner user for transporter-created). Returns `{ driver, login }` for create; `login.temporary_password` shown only when generated. `linkDriverLogin` attaches a login to an existing unlinked driver. Deactivating a driver suspends linked user and revokes sessions.
- Attendance (`/admin/attendance`): daily marking/bulk mark with upsert on `(driver_id, attendance_date)`, check-in/out timestamps, statuses `PRESENT|ABSENT|HALF_DAY|LEAVE`; monthly register view.
- Payroll (`/admin/salaries`): `previewSalaries` computes per driver for `YYYY-MM` from base salary, attendance, trips/incentives, advances, deductions; `generateSalariesForMonth` creates/updates `driver_salaries` (unique driver+month, statuses `GENERATED|PARTIALLY_PAID|PAID`); `POST /:id/pay` locks salary, validates amount ≤ remaining (`PAYMENT_EXCEEDS_BALANCE`), updates paid amount/status and records a `DRIVER`/`PAYOUT` payment row; notifies driver user. Loading staff CRUD + incentive calculation (`PER_KG`/`PER_QUINTAL` rate × weight).

### 8.9 Live GPS, Geofence, Mobile Fallback, and Hardware Webhook
- Redis live state (`gps.service.ts`): `gps:latest:<shipmentId>` hash (`organization_id`, `shipment_id`, `assignment_id`, `truck_id`, `hired_vehicle_id`, `driver_id`, `transporter_id`, `source`, lat/lng/speed/heading/accuracy, `recorded_at`, `route_progress_pct`, `shipment_status`; nullable ids stored as empty string and normalized to null; TTL 86400s), `gps:active:<orgId>` set of shipment ids, `gps:geo:<orgId>` GEO set, `gps:dbthrottle:<shipmentId>` NX EX `GPS_DB_THROTTLE_SECONDS`.
- `ingestGpsPosition`: validates shipment/active assignment (any vehicle source), writes Redis state (best-effort) and updates `last_gps_at`/`gps_source` on truck or hired vehicle; computes progress from origin/destination coordinates when available (monotonic increase, clamped 0–100); auto-marks `IN_TRANSIT → OUT_FOR_DELIVERY` when progress ≥ `GEOFENCE_OFD_PROGRESS_PCT` or within `GEOFENCE_DEST_RADIUS_KM` of destination (tracking event source `GPS`, metadata `{ auto: true }`); logs throttled `GPS_PING` tracking events; emits `gps:update` with assignment/hired vehicle fields.
- Hardware webhook resolution precedence: `truck_id` → `imei` → `sim_number` → `sim_iccid` → normalized `registration_number`, matching `trucks` first then `hired_vehicles` within the token's org. Requires active assignment; explicit `shipment_id` must match resolved vehicle else business reason `VEHICLE_ASSIGNMENT_MISMATCH`; unknown vehicle `UNKNOWN_VEHICLE`; no active trip `NO_ACTIVE_TRIP`; terminal shipment `SHIPMENT_TERMINAL`; unknown/terminal shipment `UNKNOWN_SHIPMENT`. Business failures return 202 `{ accepted: false, duplicate: false, queued: false, reason }` and consume the idempotency key. Success enqueues `gps-ingest` job with `assignment_id`, nullable `truck_id`/`hired_vehicle_id`, `driver_id`, `transporter_id`, coordinates, and idempotency key; worker calls `ingestGpsPosition(source HARDWARE)` and `handleOverspeedCheck`.
- Driver mobile GPS fallback: `POST /api/v1/driver/gps-ping` allowed only when `req.driver.mobileGpsAllowed`; throttled to one ping per `DRIVER_GPS_MIN_INTERVAL_SECONDS` (10s) via Redis key (429 when throttled); passes explicit assignment/vehicle/transporter fields into `ingestGpsPosition(source DRIVER_MOBILE)`; emits `gps:fallback`/`gps:update` as specified. `GET /driver/gps/status` returns permission/throttle/active trip.
- Stale sweep (`sweepStaleGpsForOrganization` / `runGpsFallbackSweep`): for active trips without fresh GPS (> `fallback_timeout_seconds`, from `gps_integrations`, default 90s), request driver mobile fallback once per cooldown; admin/transporter live map helpers return latest positions, `is_gps_stale`, `tracker_mapped` boolean only (never raw tracker identifiers/Aadhaar).
- Overspeed helper (`handleOverspeedCheck`): compares speed to truck `speed_limit_kmph` or integration default; throttled overspeed alert notification/event with `GPS_OVERSPEED_ALERT_COOLDOWN_SECONDS`.

### 8.10 Notifications, Realtime, and Caching
- Notification service: `createNotification(input, { executor?, dispatchExternal? })` inserts row, emits `notification:new` to user room, and enqueues external dispatch for types in `EXTERNAL_NOTIFICATION_TYPES`; `createAdminNotifications` notifies all active org admins. External dispatcher supports `mock` and webhook/WhatsApp providers per env.
- Socket.IO (`src/realtime`): JWT/cookie auth on handshake; rooms `user:<userId>`, `org:<orgId>:admins`, `fleet:<orgId>:<transporterId>`, `shipment:<shipmentId>`; events include `notification:new`, `shipment:milestone`, `shipment:updated`, `gps:update`, `gps:fallback`, `gps:sharing`, `alert:overspeed`. Emitter uses `@socket.io/redis-emitter` so API and worker can emit across processes.
- Caching: admin dashboard cached in Redis with short TTL keyed by org+date range; public tracking `public:track:<TRACKING_NUMBER>` TTL 30s; both fall back to DB on Redis errors.

### 8.11 Admin Support, Settings, Audit
- Support tickets: admin list/create on behalf/update/messages/attachment stream/close; transporter creates/lists/own tickets/messages/attachment stream/close (never sees `is_internal` messages); ticket numbering `TKT-` via `TICKET` sequence; notifications on updates/replies.
- Org settings: get/update organization profile, bank/UPI, prefixes, default GST/language; logo upload/stream/delete (`logo_url` only). GPS settings: get/update integration fields, rotate token (generate/accept token, store SHA-256 hash + last4, return raw token once, never log/store plaintext), webhook URL shown. Audit logs list/detail with actor join and filters.
- Master data: saved parties (CRUD + `party_key`, GSTIN uniqueness, delete blocked if invoice history), stations (CRUD, unique name+city), master data (categories `PACKAGE_TYPE|GOODS_CONTENT|EXPENSE_TYPE`), templates (versioned, activate, soft deactivate).

## 9. API Surface (all under `/api/v1` unless noted)

### 9.1 Auth & Public
- Auth: `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/change-password`, `GET /auth/me`, `POST /auth/otp/request`, `POST /auth/otp/verify`, `POST /auth/complete-onboarding`, `POST /auth/password-reset/request`, `POST /auth/password-reset/confirm`.
- Public: `GET /public/track/:trackingNumber` (sanitized 4-step timeline; excludes PII, financials, Aadhaar, tracker identifiers, raw coords, cancellation reason). Rate-limited.
- Health (root, no envelope): `GET /health`, `GET /ready`.
- OpenAPI docs: Swagger UI/JSON under `/api/docs` (Prompt 43).

### 9.2 Admin (`/api/v1/admin/*`, `admin` role)
| Area | Routes |
|---|---|
| Dashboard | `GET /dashboard` (cached KPIs, trends, status mix, fleet readiness, billing totals). |
| Shipments (LR) | `GET/POST /shipments`, `GET/PUT /shipments/:id`, `POST /shipments/:id/reschedule`, `POST /shipments/:id/cancel`; `GET /shipments/:id/documents/{lr,label,challan,invoice}`. |
| Assignments | `GET /assignments/options`, `GET /assignments`, `GET /assignments/active`, `POST /assignments`, `GET /assignments/:id`, `POST /assignments/:id/release`. |
| Pickup challans | `GET/POST /pickup-challans`, `GET/PUT/DELETE /pickup-challans/:id`, `POST /pickup-challans/:id/status`, `GET /pickup-challans/:id/print`. |
| Crossings | `GET/POST /crossings`, `GET/PUT/DELETE /crossings/:id`. |
| Gate passes | `GET/POST /gate-passes`, `GET/PUT/DELETE /gate-passes/:id`, `POST /gate-passes/:id/issue`, `POST /gate-passes/:id/cancel`. |
| Manifests | `GET/POST /manifests`, `GET/PUT/DELETE /manifests/:id`, `POST/DELETE /manifests/:id/shipments[/:shipmentId]`, `POST /manifests/:id/{dispatch,receive,cancel}`. |
| DRS | `GET/POST /drs`, `GET/PUT /drs/:id`, `POST /drs/:id/close`. |
| Transit unloadings | `GET/POST /transit-unloadings`, `GET/PUT/DELETE /transit-unloadings/:id`, `POST /transit-unloadings/:id/settle`. |
| Realtime entries | `GET /realtime-entries`, `GET /realtime-entries/:id`, `GET /realtime-entries/:id/photo`, create endpoint (multipart `photo`). |
| Fleet master | `/fleet/vehicles` CRUD + `/:id/aadhaar/{send-otp,verify-otp}`; `/fleet/vehicles/:id/images` (POST, file GET, DELETE); `/fleet/vehicles/:id/documents` (POST/GET, file GET, DELETE); `GET /fleet/vehicles/document-expiry?days=`; `/fleet/vehicles/:id/maintenance` (GET/POST, receipt GET, DELETE); `GET /fleet/fuel-logs`, `GET /fleet/fuel-logs/:id`, `GET /fleet/fuel-logs/:id/receipt`, `POST /fleet/fuel-logs/:id/review`; `GET /fleet/vehicles/:id/pnl`. |
| Trips | `GET/POST /trips`, `GET/PUT/DELETE /trips/:id`, `POST /trips/:id/{close,settle}`, `GET/POST /trips/:id/advances`, `DELETE /trips/:id/advances/:advanceId`, `GET /trips/:id/pnl`; `GET /trip-expenses`, `GET /trip-expenses/:id`, `GET /trip-expenses/:id/receipt`, `POST /trip-expenses/:id/review`. |
| Vendors & hired | `/vendors` CRUD; `/hired-vehicles` CRUD + `/:id/aadhaar/{send-otp,verify-otp}` + `/:id/documents/:kind` upload/file/delete; `/hired-trips` CRUD + `/:id/{complete,cancel}`; `/hired-payments` list/create/get/delete. |
| Drivers | `/drivers` list/create/get/update/delete + `/:id/link-login` + `/:id/aadhaar/{send-otp,verify-otp}`. |
| Attendance | `GET /attendance`, `GET /attendance/daily`, `GET /attendance/monthly`, `POST /attendance/mark`, `POST /attendance/mark-bulk`, `DELETE /attendance/:id`. |
| Payroll | `/salaries` (GET preview, POST generate, GET list/detail, POST `/:id/pay`, DELETE `/:id`); `/loading-staff` CRUD + `POST /:id/calculate-incentive`. |
| Billing | `/invoices` list/get, `POST /from-shipment`, `POST /monthly-consolidated`, `POST /:id/payments`, `POST /:id/mark-paid`, `POST /:id/cancel`, `GET /:id/print`; `/payments` list/get/create; `/cash-memos` CRUD; `GET /freight-summary`. |
| Ledgers | `GET /ledgers/party`, `GET /ledgers/transporters`, `GET /ledgers/transporters/:id`, `POST /ledgers/transporters/:id/entries`, `GET /ledgers/outstanding`, `GET /ledgers/daybook`. |
| Reports | `GET /reports/:reportType/export?format=csv|json`, `POST /reports/exports`, `GET /reports/exports`, `GET /reports/exports/:id`, `GET /reports/exports/:id/download`, `POST /reports/exports/:id/retry`. |
| Master data | `/saved-parties` CRUD; `/stations` CRUD; `/master-data` CRUD; `/lr-templates` and `/invoice-templates` (list, active, create version, get, update-as-new-version, activate, deactivate). |
| Notifications | `/notifications` list, `GET /unread-count`, `POST /:id/read`, `POST /read-all`, `DELETE /:id`. |
| Support tickets | `/support-tickets` list/create/get, update, messages (multipart attachment), attachment stream, close. |
| Settings | `/settings` GET/PUT, `POST/GET/DELETE /settings/logo`; `/gps` GET/PUT, `POST /gps/rotate-token`. |
| Audit | `GET /audit-logs`, `GET /audit-logs/:id`. |
| PODs | `GET /pods`, `GET /pods/:id`, `GET /pods/:id/photo`, `POST /pods/:id/approve`, `POST /pods/:id/reject`. |
| Live tracking | `GET /tracking/live`, `GET /tracking/:shipmentId`, `POST /tracking/sweep`. |

### 9.3 Transporter (`/api/v1/transporter/*`, `transporter` role, own rows only)
- `GET /dashboard`.
- `/fleet/trucks`: list/create/get/update/delete; `/:id/aadhaar/{send-otp,verify-otp}`; images and documents upload/list/stream/delete.
- `/drivers`: list/create/get/update/deactivate, `/:id/link-login`, `/:id/aadhaar/{send-otp,verify-otp}`.
- `/pickup-challans`: list/create/get/update/status/print/delete for own fleet.
- `/trips`: list/get/`/:id/settlements` for trips on own trucks.
- `/ledger`: `GET /`, `GET /summary` (transporter freight ledger, advances, payouts).
- `/pods`: list/get/photo for own assigned shipments.
- `/support-tickets`: list/create/get/messages/attachment/close (own; non-internal messages only).
- `/notifications`: list/unread-count/read/read-all.
- `/tracking/live`, `/tracking/:shipmentId` (own trucks only).

### 9.4 Driver (`/api/v1/driver/*`, `driver` role, `requireDriver`)
- `GET /dashboard`, `GET /assignments`, `GET /assignments/:id`, `POST /assignments/:id/accept`, `POST /assignments/:id/reject`, `POST /assignments/:id/milestones`.
- `/expenses` list/create/get/receipt stream; `/fuel-logs` list/create/get/receipt stream; `/pods` list, `POST /assignments/:id/pod`, get, photo stream.
- `POST /gps-ping`, `GET /gps/status`.

### 9.5 Webhooks (`/api/v1/webhooks/*`, no cookies/CSRF)
- `POST /webhooks/gps` (`X-GPS-Token`, `X-Idempotency-Key`).
- `POST /webhooks/payments` (`X-Payment-Signature`, `X-Idempotency-Key`, raw body).

## 10. Integrations and Adapters

| Integration | Provider / config | Behavior |
|---|---|---|
| SMS OTP | `SMS_PROVIDER=mock|msg91`; `MSG91_AUTH_KEY/TEMPLATE_ID/SENDER_ID` | Only transporter onboarding. Mock keeps test-only last-code map; never logs OTP in production. |
| Email reset | `MAIL_PROVIDER=mock|resend`; `RESEND_API_KEY`, `MAIL_FROM` | Password reset link only; mock exposes last reset URL in test env. |
| Aadhaar verification | `AADHAAR_PROVIDER=mock|api_sathi`; `API_SATHI_BASE_URL`, `API_SATHI_API_KEY`, configurable send/verify paths, `API_SATHI_TIMEOUT_MS`, TTL/attempt/cooldown envs | Mock fixed OTP `123456`; API Sathi REST adapter with `x-api-key` and configurable JSON contract. `api_sathi` requires base URL + API key at env validation. |
| GPS hardware | `gps_integrations` per org, token hash, `GPS_WEBHOOK_TOKEN` seed, fallback timeout/speed limits | Webhook verifies token, dedupes, resolves tracker SIM/ICCID/IMEI/registration, enqueues `gps-ingest`. |
| Payment gateway | `PAYMENT_WEBHOOK_SECRET`, `PAYMENT_WEBHOOK_PROVIDER=generic` | HMAC-SHA256 raw-body verification, event idempotency, invoice allocation/reconciliation. |
| External notifications | `NOTIFICATION_PROVIDER=mock|webhook|whatsapp` (per Prompt 15/42 env: `NOTIFICATION_WEBHOOK_URL`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`) | Async dispatch via `notifications` queue for external event types. |
| Storage | `STORAGE_DRIVER=local`, `STORAGE_LOCAL_ROOT`, `STORAGE_MAX_UPLOAD_MB` | Private local filesystem adapter with path traversal guard and atomic writes; report worker uses `putStream` extension. |

Env validation is strict Zod in `src/config/env.ts`; `.env.example` documents every variable with safe local defaults. Production secrets must be replaced (JWT secret ≥ 32 chars, webhook tokens/secrets, API keys); `SMS_PROVIDER=mock`/`AADHAAR_PROVIDER=mock` are for dev/test only.

## 11. Background Jobs, Queues, and Workers

Queues (`src/jobs/queues.ts`): `QUEUE_NAMES = { gpsIngest: 'gps-ingest', notifications: 'notifications', maintenance: 'maintenance', reports: 'reports' }`; default job retention 1000 completed / 5000 failed.

| Queue | Producer | Worker |
|---|---|---|
| `gps-ingest` | GPS webhook (`ingest-position`, job id `gps_<orgId>_<idempotencyKey>`) | `gps-ingest.worker.ts`: parse job with Zod, call `ingestGpsPosition(HARDWARE)`, run `handleOverspeedCheck`, emit updates. Concurrency 10. |
| `notifications` | Notification service (external dispatch), scheduled jobs | `notifications.worker.ts`: `dispatchExternalNotification` for queued external notifications (mock/webhook/WhatsApp). |
| `reports` | `POST /admin/reports/exports`, retry | `reports.worker.ts`: `generateReportExport(exportId)` streams CSV/JSON to private storage, updates `report_exports` status/row_count/file_key; retries via queue backoff. |
| `maintenance` | Repeatable scheduler | `maintenance.worker.ts`: runs scheduled job name; `maintenance` queue repeat schedules. |

Scheduled jobs (`src/jobs/scheduled-jobs.ts`, `SCHEDULED_JOBS = ['gps-fallback-sweep','edd-auto-extend','document-expiry-alerts','salary-prep']`, timezone `Asia/Kolkata`):
- `runEddAutoExtend`: finds overdue shipments in `BOOKED|ASSIGNED|LOADING|IN_TRANSIT|OUT_FOR_DELIVERY|UNLOADING` with `expected_delivery_date < now` and `edd_extension_count < EDD_AUTO_EXTEND_MAX_COUNT` (limit 500/run); per shipment transaction locks row, extends EDD by `EDD_AUTO_EXTEND_HOURS`, increments count, appends `EDD_AUTO_EXTENDED` tracking event, notifies admins and active driver/transporter, emits updates.
- `runDocumentExpiryAlerts`: scans truck/hired-vehicle documents expiring within `DOC_EXPIRY_ALERT_DAYS` and notifies admins.
- `runSalaryPrep`: cron `SALARY_CRON` (default `0 2 1 * *`) generates salary rows via payroll service idempotently, skips existing.
- `runGpsFallbackJob`: invokes `runGpsFallbackSweep()` and returns counts.
- Repeat schedules registered by `src/jobs/scheduler.ts` on `maintenance` queue: `gps-fallback-sweep` every minute (`* * * * *`), `edd-auto-extend` hourly at minute 15 (`15 * * * *`), `document-expiry-alerts` daily 08:00 IST (`0 8 * * *`), `salary-prep` per validated `SALARY_CRON` (5 fields; invalid pattern logged/skipped).

`src/worker.ts` starts all workers and scheduler, and on `SIGTERM`/`SIGINT` closes workers, queues, Redis, and DB (with 10s force-exit guard). `src/server.ts` does the same for the API process (including Socket.IO/HTTP server close).

## 12. Redis Key Map

| Key pattern | Purpose / TTL |
|---|---|
| `auth:session:<familyId>` | Auth snapshot JSON; TTL 300s. |
| `login:fail:<sha256(ip|identifier)>` | Login failure counter; 15 min window (EXPIRE 900). |
| `otp:code:<phone>` | OTP `{ hash, attempts }`; TTL 300s. |
| `otp:cooldown:<phone>` | 60s resend cooldown. |
| `otp:daily:<phone>:<YYYY-MM-DD>` | Daily per-phone OTP count (max 3). |
| `otp_budget_used` | Global OTP spend counter; alert at `OTP_ALERT_THRESHOLD`, hard stop at `OTP_GLOBAL_BUDGET`. |
| `otp:budget:alerted:<YYYY-MM-DD>` | Daily alert dedupe. |
| `onboarding:<jti>` | Single-use onboarding session JSON; TTL 900s. |
| `pwdreset:<sha256(token)>` | User id for reset token; TTL 900s. |
| `pwdreset:req:<sha256(email)>` | Per-email reset request throttle. |
| `rl:<scope>:` | express-rate-limit counters (global, login, refresh, OTP, Aadhaar, public track, GPS webhook, etc.). |
| `aadhaar:cooldown:<orgId>:<targetType>:<targetId>` | Aadhaar send cooldown. |
| `aadhaar:pending:<reference_id>` | Pending verification JSON; TTL `AADHAAR_OTP_TTL_SECONDS`. |
| `aadhaar:mock:<reference_id>` | Mock provider session `{ otp_hash, aadhaar_hash, created_at }`; TTL. |
| `gps:latest:<shipmentId>` | Latest GPS hash (nullable ids empty-string normalized on read); TTL 86400s. |
| `gps:active:<orgId>` | Set of active shipment ids with GPS. |
| `gps:geo:<orgId>` | GEO set of shipment ids for geospatial queries. |
| `gps:dbthrottle:<shipmentId>` | GPS DB ping throttle NX EX `GPS_DB_THROTTLE_SECONDS`. |
| `gps:idem:<orgId>:<idempotencyKey>` | GPS webhook dedupe; EX 86400. |
| `payment:idem:<eventId>` | Payment webhook dedupe (see Prompt 41). |
| `driver:gps:throttle:<driverId>` | Driver mobile GPS 10s throttle. |
| `gps:fallback:<shipmentId>` | Fallback-request cooldown dedupe (stale sweep). |
| `overspeed:<shipmentId>` | Overspeed alert cooldown (`GPS_OVERSPEED_ALERT_COOLDOWN_SECONDS`). |
| `public:track:<TRACKING_NUMBER>` | Public tracking cache JSON; TTL 30s. |
| `dashboard:<orgId>:<from>:<to>` | Admin dashboard cache (short TTL). |
| `report_exports` storage keys | Async export files (private storage, not Redis). |

## 13. File Storage and Upload Handling

- `imageUpload` accepts JPEG/PNG/WebP; `documentUpload` accepts those plus PDF; Multer memory storage, max size `STORAGE_MAX_UPLOAD_MB`, max 8 files; oversize → 413 `PAYLOAD_TOO_LARGE`, wrong type → 422 `INVALID_FILE_TYPE`.
- Keys are built per module under opaque prefixes, e.g. `trucks/<orgId>/<truckId>/images/<uuid>.<ext>`, `trucks/<orgId>/<truckId>/documents/<uuid>.<ext>`, `expenses/<orgId>/<driverId>/<uuid>.<ext>`, `fuel/<orgId>/<driverId>/<uuid>.<ext>`, `support/<orgId>/<ticketId>/<uuid>.<ext>`, `realtime/<orgId>/<uuid>.<ext>`, `org/<orgId>/logo/<uuid>.<ext>`, `pods/...` (Prompt 37), `report_exports/...` (Prompt 33). Hired vehicle RC/Aadhaar docs and maintenance receipts also use private keys.
- Files are served only through streaming routes that verify auth, role, org, and ownership, then call `storage.getStream(key)` + `sendFileStream(res, stream, contentType, downloadName?)`. APIs expose relative URLs like `/api/v1/driver/pods/<id>/photo`, never storage keys. On DB failure after upload, stored objects are deleted best-effort; on delete/replace, old objects are deleted after commit.
- Storage adapter interface: `put(key, buffer, contentType)`, `putStream(key, stream, contentType)` (added Prompt 33), `getStream(key)`, `getBuffer(key)`, `delete(key)`, `exists(key)`, `stat(key)`; local adapter rejects path traversal/absolute keys and writes atomically (temp file + rename).

## 14. Observability, Error Handling, and Operations

- **Request logging:** `requestIdMiddleware` accepts/reuses `X-Request-Id` matching `^[A-Za-z0-9_-]{8,64}$` or generates UUID, sets `req.requestId`/`res.locals.requestId`/response header; `pino-http` logs method/url/requestId/status (excluding `/health`, `/ready`) with redaction.
- **Error handler:** maps `AppError`, `ZodError`, Multer errors, and Postgres error codes to the standard envelope; unknown errors log with stack server-side and return `500 INTERNAL_ERROR`. 404 handler returns standard envelope. Never leak stack or upstream provider bodies.
- **Health/readiness:** `GET /health` returns `{ status: 'ok', uptime_seconds, timestamp }`; `GET /ready` checks `SELECT 1` and Redis `PING`, returning 200 ready or 503 with per-check statuses.
- **Audit:** admin mutations and sensitive flows (auth, Aadhaar, assignments, shipments, billing, payments, payroll, settings, token rotation, OTP budget alert) write `audit_logs` via `writeAuditLog(input, executor?)`; metadata never contains secrets/Aadhaar/raw tokens.
- **Graceful shutdown:** API and worker trap `SIGINT`/`SIGTERM`, stop accepting connections/workers, close BullMQ queues/workers, Redis, and PG pool, then exit; 10s force-exit fallback. `unhandledRejection`/`uncaughtException` are logged.
- **Migrations:** Drizzle generates SQL migrations into `backend/drizzle/`; `npm run db:migrate` / `db:migrate:prod` runs them; Docker Compose has a dedicated `migrate` service (api/worker depend on its completion). `docker-entrypoint.sh` optionally migrates when `RUN_MIGRATIONS=true`.
- **Seed:** `npm run seed:admin` idempotently creates/updates org, admin user (Argon2id, bumps `token_version`), and default `gps_integrations` row from env; no other seed accounts.
- **Runbook/docs:** `backend/README.md` (setup, env, scripts, Docker, operations, webhook/API overview) and `backend/docs/FINAL-CHECKLIST.md`; OpenAPI spec built from Zod schemas via `npm run openapi:generate`, served with Swagger UI.

## 15. Deployment Architecture

Docker Compose services (in `backend/docker-compose.yml`, network `jgrl-net`):
- `postgres` (`postgres:16-alpine`, tuned buffers, 2 GB limit, healthcheck, `pgdata` volume).
- `redis` (`redis:7-alpine`, AOF, `maxmemory 384mb`, `noeviction`, healthcheck, `redisdata` volume).
- `migrate` (same api image, `node dist/db/migrate.js`, runs once after Postgres healthy).
- `api` (`node dist/server.js`, 1 GB limit, `storage:/data/storage`, depends on migrate + healthy Postgres/Redis, healthcheck `/health`).
- `worker` (`node dist/worker.js`, 512 MB limit, same env/volume, depends on migrate + Redis).
- `nginx` (`nginx:1.27-alpine`, ports 80/443, HTTPS redirect, TLS 1.2/1.3, proxies `/api/` to `api:4000`, WebSocket upgrade for `/socket.io/`, `client_max_body_size 10m`, security headers, `/health` and `/ready`).
- `backup` (`postgres:16-alpine` running `scripts/backup.sh`: daily `pg_dump -Fc` to `backups` volume, deletes dumps older than `BACKUP_RETENTION_DAYS`; supports `BACKUP_ONCE=true`).

Dockerfile: multi-stage Node 22 bookworm-slim, non-root `nodeapp` (uid 1001), production deps only in runtime, `EXPOSE 4000`, entrypoint runs migrations only if `RUN_MIGRATIONS=true`. Nginx certificates mounted from `nginx/certs/` (issued via Certbot before first start). VPS sizing target 8 GB RAM / 100 GB SSD; memory limits keep API + worker + DB + Redis + Nginx within budget.

## 16. Testing and Verification Strategy

- **Typecheck:** `npm run typecheck` (`tsc --noEmit`) must pass after every prompt/file change.
- **Unit tests:** pure helpers (money, dates, strings/Aadhaar/tracker normalization, sanitizers, schemas, calculators, PDF/HTML renderer helpers) and request validation.
- **HTTP/API tests:** Vitest + Supertest against `createApp()` with `Origin: http://localhost:3000`; auth cookie flows, guards/roles, CRUD validation, error codes, public tracking sanitization.
- **DB/Redis integration tests:** create isolated temp org/users/shipments/fixtures, assert transactional behavior and constraints (sequences, TBB invoice, assignment Aadhaar gate and double-booking protection, milestones, GPS ingest/geofence, webhook idempotency, payment allocation, report CSV header/stream), and clean up in FK-safe order + Redis keys. Tests skip cleanly when `DATABASE_URL`/Redis are unavailable. Vitest runs sequentially (`pool: 'forks'`, `singleFork: true`) against `jgrl_test` DB / Redis DB 1 via `.env.test`.
- **Final smoke (`tests/final-smoke.test.ts`, Prompt 43):** full flow from health/ready → admin login → saved party → company truck with tracker identifiers → driver with login → TBB shipment + invoice → blocked assignment (driver Aadhaar) → mock Aadhaar send/verify for driver and truck → assignment → driver accept + milestones to `DELIVERED` → GPS webhook by tracker SIM (202, duplicate 202, queued job payload has assignment/truck/driver) → driver expenses/fuel/POD upload + streams → POD approve (`COMPLETED`) → admin reviews expense/fuel → signed payment webhook partial payment → invoice detail → mark-paid → day book total → report CSV → dashboard → public tracking sanitized (steps exactly `BOOKED, IN_TRANSIT, OUT_FOR_DELIVERY, DELIVERED`; masked registration `UP****34`; no PII/Aadhaar/tracker identifiers/storage keys).

## 17. Prompt Pack Mapping (build order)

| Phase | Prompts | Scope |
|---|---|---|
| A — Foundation & schema | `01`–`10` | Conventions; scaffold/env/logger/Docker/Nginx/backups; runtime core (DB, Redis, errors, HTTP, validation, storage, app, health, queues); schemas core, fleet, parties/master, shipments, operations, trips/payroll, billing/config. |
| B — Core services, auth, realtime | `11`–`16A` | Types, audit, sequences, helpers, Aadhaar/GPS normalization; auth core (login/refresh/logout/me/change-password/guards); transporter OTP onboarding; password reset + `seed:admin`; Socket.IO + notifications; org service + billing core; Aadhaar provider/service/sanitizers + tracker mapping helper. |
| C — Admin & transporter modules | `17`–`35` | Dashboard; transporter dashboard/fleet/drivers; admin shipments; documents; public tracking; assignments/geofence; challans; crossings/gate passes; manifests/DRS/transit/realtime entries; fleet master; trips; vendors/hired; drivers/attendance; payroll/loading staff; billing/accounts; ledgers; reports; master data/templates; notifications/support/settings/audit. |
| D — Portals, tracking, webhooks, workers, docs | `36`–`43` | Driver assignments/milestones; driver expenses/fuel/POD + admin POD review; transporter operations; live tracking/mobile fallback; GPS webhook + gps-ingest worker; payment webhook; worker scheduled jobs; OpenAPI + final smoke + runbook/checklist. |

Prompt sequencing rules: feed one prompt at a time; each prompt lists the exact files to read and the files/routers to create or mount. After each prompt run `npm run typecheck` (and `npm test` when tests exist), fix errors, then start a fresh session for the next prompt. Never deviate from exact route paths, table/column/helper names, status enums, or response shapes defined in the prompts.

## 18. Non-Goals and Hard Exclusions (Repeated for Emphasis)

- No customer/consignor/consignee login portal, no `customer`, `super_admin`, `sub_admin` roles or RBAC permission matrices, no customer KYC, no rental bidding.
- No warehouse/hub/godown/inventory/storage-billing modules, tables, columns, enums, or routes.
- No full Aadhaar number storage, logging, or response exposure; no generic endpoints accepting Aadhaar fields.
- No public-file static serving of RC/insurance/permit/Aadhaar/POD/receipt/document files.
- No SMS OTP for returning logins, password resets, admin login, driver provisioning, or Aadhaar OTP outside the dedicated Aadhaar endpoints (Aadhaar provider OTP is separate from SMS OTP quota).
- No customer-side order booking or self-signup for admin/driver.
- No raw GPS tracker identifiers or Aadhaar metadata in public tracking or transporter live tracking responses.
- No unauthenticated admin/transporter/driver endpoints; webhooks are token/signature verified and rate-limited, not cookie-authenticated.





