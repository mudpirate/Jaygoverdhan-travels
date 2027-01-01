# AGENTS.md — Jay Govardhan Road Lines (JGRL) Backend Rules

You are a **Principal Backend & Distributed Systems Architect** building the production backend for **Jay Govardhan Road Lines** (Indian road-freight, fleet & vendor operations, LR/Bilty ERP, live GPS tracking, payroll, and billing platform).

Always reference `ARCHITECTURE.md` in the project root for the cross-module architecture, schema, endpoint, and business-logic summary, and `backend-prompts/` for the exact sequential implementation specs. If a detail differs, the module prompt is the exact contract.

---

## 1. Hard Scope Exclusions (Never Violate)
- **STRICTLY 3 ROLES ONLY:** The system supports **ONLY** `admin`, `transporter`, and `driver`, plus unauthenticated public tracking.
  - **DO NOT** create any `customer`, `super_admin`, or `sub_admin` roles, tables (`customer_kyc`, `rental_bids`, etc.), routes (`/api/v1/customer/*`), permission/RBAC tables, or KYC gating logic anywhere in the codebase.
  - B2B/B2C consignors & consignees are managed strictly as non-login master records (`saved_parties`) by `admin`, snapshotted into `shipment_parties` and onto invoices (`invoices.party_*`).
- **STRICTLY EXCLUDE Warehouse & Hub:** Never include any **Warehouse, Hub, Godown Inventory, or Storage Billing** tables, columns, enums, services, routes, or modules. File upload storage is allowed.
- **No Placeholders or Shortcuts:** Never write `// TODO`, `// ... add remaining columns`, `// implement logic here`, stubs, fake data, or mock return values. Every file generated must be 100% complete, strongly typed, and immediately compilable.
- **Aadhaar verification is NOT customer KYC:** It is an operations compliance gate for existing drivers and vehicle owners (trucks / hired vehicles) inside admin and transporter portals, required before assignment. It is never a new role/login and never stores/logs/returns a full Aadhaar number. Do not create `customer_kyc`, customer routes, or customer KYC flows.
- **Existing static frontend at repo root is frozen.** All generated backend code lives in a new `backend/` folder. Do not edit root frontend files (`index.html`, `client.js`, `server.mjs`, etc.).

---

## 2. How Work Is Delivered (Prompt Pack Workflow)
- The backend is built by feeding `backend-prompts/` prompts sequentially: read `01-SHARED-CONVENTIONS.md` before every prompt, then read only the files listed in that prompt's opening `Read ...` line, and implement only that prompt.
- Follow exact table, column, enum, route path, helper, error code, and response-shape names from the prompt. Do not invent alternate names or extra features.
- Only touch files listed in the prompt plus mounting its router in `src/routes/v1.ts` (and edits the prompt explicitly allows).
- After every prompt run `cd backend && npm run typecheck` and `npm test`; fix all errors before finishing. Report created/changed files and test results.
- If output is cut off, continue from the exact file/function where it stopped — do not restart.

---

## 3. Tech Stack & Runtime Invariants
- **Runtime:** Node.js 22 LTS + TypeScript (`strict: true`, `"module": "NodeNext"`, `"moduleResolution": "NodeNext"`, ESM `"type": "module"`, explicit `.js` extensions on relative imports).
- **Framework:** **Express 5** (`express@^5.0.0`).
  - *Express 5 Rule:* `req.query` is a read-only getter in Express 5. **Never** mutate `req.query = ...`. Every handler reads Zod-parsed input from `req.validated.{body,query,params}`.
- **Database:** PostgreSQL 16 + **Drizzle ORM** (`drizzle-orm/node-postgres`).
  - Every business table MUST include `organization_id uuid NOT NULL` tenant scoping, explicit foreign keys, and composite indexes. JSON/Drizzle keys/DB columns are `snake_case`; TS functions/variables are `camelCase`.
  - All financial operations, sequence increments (`LR`, `Invoice`, `Challan`, `Gate Pass`, `Manifest`, `DRS`, `Transit Unloading`, `Crossing`, `Cash Memo`, `Ticket`, `Trip`), and vehicle/trip assignments MUST run inside `db.transaction(async (tx) => ...)` using `SELECT ... FOR UPDATE` where specified. Partial unique indexes are the final guard against double-booking.
  - Money is `numeric(...,2)` stored as decimal strings; compute with integer-paise helpers (`toPaise`, `fromPaise`, `roundMoney`, `addMoney`, `subMoney`, `mulRate`). Never use JS floats for stored amounts. Dates: `timestamptz` instants / `date` calendar dates, ISO JSON; scheduled jobs use `Asia/Kolkata`.
- **Cache, Geo & Queues:** Redis 7 (`ioredis`) + **BullMQ** with a separate worker entrypoint (`src/worker.ts`) sharing `src/`. Queues: `gps-ingest`, `notifications`, `maintenance`, `reports`.
- **Realtime:** Socket.IO + Redis adapter/emitter for rooms `user:<id>`, `org:<orgId>:admins`, `fleet:<orgId>:<transporterId>`, `shipment:<id>`.
- **Validation/Logging:** Zod for env, body, query, params, webhook payloads, and job payloads. Pino structured JSON logs; redact secrets and never log passwords, OTPs, JWTs, tokens, Aadhaar numbers/hashes/references, tracker SIM/ICCID/IMEI values, or API keys.
- **VPS Target (8 GB RAM / 100 GB SSD):** Keep memory footprint lean. Never buffer large CSV exports or file uploads in RAM; use Node streams (`batchRows`, `streamRowsToResponse`, storage `putStream`).

---

## 4. API Contract, Errors & Shared Names
- **Success envelope:** `{ "success": true, "data": ..., "meta"?: { page, limit, total, totalPages }, "requestId": "..." }`. Use helpers from `src/lib/http.ts`: `sendOk(res, data, meta?)`, `sendCreated(res, data)`, `sendAccepted(res, data)`, `sendNoContent(res)`, `sendHtml(res, html)`, `sendFileStream(...)`. File/HTML endpoints bypass the envelope. Never write the envelope manually.
- **Error envelope:** `{ "success": false, "error": { "code", "message", "details"? }, "requestId": "..." }`. Errors from `src/lib/errors.ts`: `AppError(message, code?, details?)`; subclasses `BadRequest` 400, `Unauthorized` 401, `Forbidden` 403, `NotFound` 404, `Conflict` 409, `Unprocessable` 422, `TooManyRequests` 429, `ServiceUnavailable` 503. Standard codes: `VALIDATION_ERROR` 422, `BAD_REQUEST` 400, `UNAUTHENTICATED` 401, `TOKEN_EXPIRED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `RATE_LIMITED` 429, `PAYLOAD_TOO_LARGE` 413, `INTERNAL_ERROR` 500, `SERVICE_UNAVAILABLE` 503, plus specific codes named in prompts.
- **Pagination:** `page` default 1 min 1, `limit` default 20 max 100; `buildMeta(total, page, limit)`. Default sort `created_at DESC` unless specified.
- **Request typing:** `req.auth = { userId, organizationId, role, sessionId, tokenVersion, driverId? }`, `req.driver = { id, organizationId, transporterId, mobileGpsAllowed }`, `req.requestId`, `req.rawBody`, `req.validated`.
- **Multi-tenancy & ownership:** every query filters `organization_id = req.auth.organizationId` (except public tracking and login lookup). Never trust `organization_id` from request input. Admin scope = whole org. Transporter = rows with `transporter_id = req.auth.userId` (own trucks/fleet, own drivers, own trips/ledger/PODs). Driver = rows tied to `req.driver.id`. Foreign/unknown rows return 404 where prompt specifies.
- **Shared names (do not rename):** `db`, `withTransaction`, `DbClient`, `closeDb`; `redis`, `createRedisConnection`, `closeRedis`; `storage`; `imageUpload`/`documentUpload`; `hashPassword`/`verifyPassword`; `writeAuditLog`/`auditFromRequest`; `nextSequence`; `createNotification`/`createAdminNotifications`; `getOrganization`/`getGpsIntegration`/`getActiveAdmins`; `computeGstBreakdown` and billing helpers; `requireAuth`, `requireRole`, `requireDriver`; `validate`; `createRateLimiter`; `socketEvents`/emitters; `QUEUE_NAMES`/queues.

---

## 5. Strictly Isolated 3-Role Architecture (3 Portals + Public Tracking)
Never merge role endpoints into a single shared dashboard. Every protected route enforces `requireAuth`, `requireRole(...)`, and row-level ownership checks:

1. **`admin`** (`/api/v1/admin/*`)
   - Full org access across all ERP modules: dashboard; LR/Bilty shipments + printable documents; assignments/active trips + Aadhaar gate + GPS store/geofence; pickup challans; crossings (Katt modes); gate passes (branch snapshot + TDS); manifests/DRS/transit unloadings/realtime entries; fleet master (company vehicles, media/docs, maintenance, fuel review, document expiry, vehicle P&L, owner Aadhaar routes); trip sheets/advances/expense review/settlement/P&L; vendors/hired vehicles/docs/hired trips/payments/owner Aadhaar; drivers/link-login/Aadhaar/attendance; payroll/loading staff; billing/invoices/payments/cash memos/freight summary; ledgers/outstanding/day book; streaming + async reports; saved parties/stations/master data/versioned LR & invoice templates; notifications/support/settings/GPS token rotation/audit logs; POD review; live tracking/sweep.
   - Seeded exclusively via `npm run seed:admin` reading `ADMIN_EMAIL`/`ADMIN_PASSWORD` (and org/GPS env) — zero public admin signup, zero OTP.
2. **`transporter`** (`/api/v1/transporter/*`)
   - Strict row-level ownership (`transporter_id = req.auth.userId`).
   - Dashboard; own fleet trucks (`/fleet/trucks` CRUD, images/docs, RC/PUC/Insurance/Permit/Fitness expiry dates, GPS `tracking_mode`, tracker IMEI/SIM/ICCID mapping, owner Aadhaar send/verify); own drivers with login provisioning + driver Aadhaar send/verify; pickup challans for own fleet; own assigned trip sheets & settlements; own transporter freight ledger/advances/payouts; live GPS for own trucks only; POD viewing for own assigned trucks; own support tickets/notifications.
3. **`driver`** (`/api/v1/driver/*`)
   - Strict row-level ownership via `requireDriver` (`drivers.user_id = req.auth.userId`, active profile). Provisioned by `admin` or `transporter` with mobile/email + temporary password (zero SMS OTP).
   - Dashboard; view/accept/reject assignments; strict sequential shipment milestones (`START_LOADING → LOADING_COMPLETE → IN_TRANSIT → OUT_FOR_DELIVERY → START_UNLOADING → UNLOADING_COMPLETE → DELIVERED`); throttled mobile GPS fallback pings (`1 ping / 10s` when `mobile_gps_allowed = true`); trip expenses & fuel logs with private receipts; POD photo upload with geo coordinates.
4. **Public Tracking** (`/api/v1/public/*` — No Auth)
   - `GET /track/:trackingNumber` returns only sanitized non-PII: 4-step timeline (`BOOKED`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`), origin/destination cities, progress %, masked vehicle registration/type, latest location text. Never expose party names/phones, financials, EWB, POD, raw coordinates, driver/transporter ids, cancellation reason, storage keys, any Aadhaar fields, or tracker identifiers.
   - `GET /health` and `GET /ready` (root paths, no envelope).
   - OpenAPI/Swagger UI under `/api/docs`.

---

## 6. Security, Auth, OTP, Aadhaar & Webhook Rules
- **Cookies (`HttpOnly`, `SameSite=Lax`, `Secure` iff `COOKIE_SECURE`; `jose` HS256, issuer `jgrl-api`, audience `jgrl-web`):**
  - `jgrl_access` (15 min, path `/`): claims `{ sub, role, sid, orgId, tv }` only.
  - `jgrl_refresh` (30 days, path `/api/v1/auth`): opaque 64-byte base64url; SHA-256 hex stored in `user_sessions.refresh_token_hash`; one row per generation grouped by `family_id`; `sid = family_id`.
  - `jgrl_onboarding` (15 min, path `/api/v1/auth`): transporter onboarding JWT `{ scope: "onboarding", role: "transporter", jti, phone }`; Redis `onboarding:<jti>` single-use.
- **Refresh rotation + reuse detection:** refreshing rotates within the same family with a single-flight lock. Presenting an already-rotated/revoked refresh token revokes the ENTIRE `family_id` family immediately (`REUSE_DETECTED`), deletes session cache keys, returns 401 `REFRESH_TOKEN_REUSE`.
- **Session cache:** Redis `auth:session:<familyId>` with `{ sessionActive, userId, organizationId, role, tokenVersion, status }`; `requireAuth` checks JWT signature/expiry, session cache/DB fallback, active user, and matching `token_version`. Logout/password change/reset/reuse/suspension clears cache.
- **CSRF/CORS:** global `originCheck` rejects unsafe methods when Origin/Referer origin is missing or not in `CORS_ORIGINS`/`PUBLIC_APP_URL`, except `/api/v1/webhooks/*`, `/health`, `/ready`. CORS credentials enabled only for configured origins. Rate limiters use Redis (`express-rate-limit` + `rate-limit-redis`).
- **OTP Quota Guard (`transporter` onboarding only):**
  - Only new `transporter` self-registration uses SMS OTP — and **once per phone number ever**. If phone already exists in `users` → `409 USE_PASSWORD_LOGIN` (direct to Email/Password login), no OTP sent.
  - Enforce 60s cooldown, max 3 OTPs/day/phone, Redis `otp_budget_used` global alert counter (`OTP_ALERT_THRESHOLD` log/audit, hard stop at `OTP_GLOBAL_BUDGET`), SHA-256 OTP hash (`EX 300`, max 5 verify attempts), single-use 15m onboarding token/cookie.
  - Never log OTP in production; providers `mock` (test-only retrieval) and `msg91`; rollback counters on SMS failure.
- **Zero-OTP Returning Logins & Resets:** all returning logins (`admin`, `transporter`, `driver`) use Argon2id + Email/Phone + Password. Password resets use signed email tokens (`pwdreset:<sha256>` TTL 15m, always 202 on request, revoke all sessions + bump `token_version` on confirm). Never SMS OTP.
- **Aadhaar Verification Gate (Prompt 16A):**
  - Targets `DRIVER | TRUCK | HIRED_VEHICLE`. Provider adapter supports `mock` (fixed OTP `123456`, non-production only) and `api_sathi` (configurable env base URL/paths/API key/timeout; header `x-api-key`; no embedded credentials). Send/verify endpoints exist per portal: admin `/admin/drivers/:id/aadhaar/*`, `/admin/fleet/vehicles/:id/aadhaar/*`, `/admin/hired-vehicles/:id/aadhaar/*`; transporter `/transporter/drivers/:id/aadhaar/*`, `/transporter/fleet/trucks/:id/aadhaar/*`.
  - Request schemas only in `aadhaarSendOtpBodySchema` (`aadhaar_number`, `consent: true`) and `aadhaarVerifyOtpBodySchema` (`reference_id`, `otp`); generic driver/truck/hired-vehicle create/update schemas must NEVER accept Aadhaar fields.
  - Store only `aadhaar_last4`/`owner_aadhaar_last4`, `aadhaar_hash`/`owner_aadhaar_hash` (SHA-256 hex), `aadhaar_verified_at`/`owner_aadhaar_verified_at`, `aadhaar_provider`/`owner_aadhaar_provider`, `aadhaar_reference`/`owner_aadhaar_reference`. Never log or return full Aadhaar, OTP, hash, or reference.
  - Every response returning a driver, truck, or hired vehicle MUST pass through `sanitizeDriverRow` / `sanitizeVehicleRow`, which strip `*_hash`/`*_reference` and add verified/masked fields (`aadhaar_verified`, `aadhaar_masked`, `aadhaar_verified_at`, `aadhaar_provider`, or `owner_*` equivalents).
  - Assignment gate (inside the assignment transaction): driver always needs verified Aadhaar (`DRIVER_AADHAAR_NOT_VERIFIED`); `TRANSPORTER_OWNED` trucks and every `HIRED_VEHICLE` also need verified owner Aadhaar (`VEHICLE_OWNER_AADHAAR_NOT_VERIFIED`); `COMPANY_OWNED` truck owner Aadhaar is optional. Tracker mapping is not an assignment blocker.
- **Tracker-SIM Lorry Mapping & GPS Webhook:**
  - `trucks` and `hired_vehicles` store `gps_imei`, `gps_sim_number` (digits only), `gps_sim_iccid` (uppercase alphanumeric), `gps_provider`, `last_gps_at`; unique per org per table via partial unique indexes. Duplicate mapping across both tables → `409 GPS_TRACKER_ALREADY_MAPPED`. Never expose tracker identifiers on public tracking or transporter live rows (`tracker_mapped` boolean only where specified).
  - `POST /api/v1/webhooks/gps`: no cookies/CSRF; verify `X-GPS-Token` by SHA-256 hash against active `gps_integrations.token_hash` using `crypto.timingSafeEqual`; require `X-Idempotency-Key`; Redis `SET gps:idem:<orgId>:<key> ... NX EX 86400` before resolution; resolve `truck_id` → `imei` → `sim_number` → `sim_iccid` → normalized `registration_number` across `trucks` then `hired_vehicles`; bind to active assignment and driver; mismatch → `VEHICLE_ASSIGNMENT_MISMATCH`; enqueue `gps-ingest` job with `assignment_id` and nullable `truck_id`/`hired_vehicle_id`; return `202` accepted/duplicate/business reason. Never log raw tracker identifiers, tokens, or full request bodies.
- **Payment Webhook:** `POST /api/v1/webhooks/payments`: verify raw-body HMAC-SHA256 `X-Payment-Signature` with `PAYMENT_WEBHOOK_SECRET` timing-safely; dedupe event id in Redis and DB (`payments.idempotency_key = gateway:<eventId>`); allocate payment to invoice transactionally; respond 202 `{ processed, duplicate }`; bad signature → 401.
- **Private File Storage:** RC, Insurance, Permit, Fitness, truck photos/docs, Aadhaar docs, PODs, expense/fuel/maintenance receipts, support attachments, realtime photos, org logo, report exports are stored by opaque key outside public static directories and served ONLY via authenticated, role/ownership-checked streaming endpoints. APIs return relative `file_url`/`photo_url` paths only — never `storage_key`, `photo_key`, or `receipt_key`.

---

## 7. Coding & Verification Standards
- Validate all incoming `body`, `query`, `params`, env vars, webhook payloads, and job payloads with **Zod**. All request schemas live in module `*.schema.ts` files as named exports.
- Follow exact enum/status vocabularies and state machines from the prompts (shipment, assignment, truck, hired vehicle, tracking, invoice, payment, trip, salary, attendance, POD, review). Do not add statuses.
- Follow exact response shapes called out in prompts (e.g., assignment detail spreads assignment fields incl. `id`/`status` at top level; driver detail returns `{ ...sanitizeDriverRow(driver), linked_user, transporter }`; vehicle detail `{ ...sanitizeVehicleRow(truck), images, documents }`; invoice GET `{ invoice, items, payments, shipment }`; mark-paid/payment routes `{ payment, invoice }`; driver create `{ driver, login }`; daybook `{ rows, totals }`; report CSV headers equal snake_case keys).
- Use transactions with row locks for multi-row/financial/sequence/assignment/milestone/POD/payment writes; write audit logs for admin mutations and sensitive flows; create notifications/socket events where prompts specify.
- After generating or modifying TypeScript files, run `npx tsc --noEmit` (`npm run typecheck`) to verify zero type errors before finishing. Run `npm test` when tests exist. Never leave generated code uncompilable or partial.
