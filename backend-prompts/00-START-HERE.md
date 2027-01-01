# Jay Govardhan Road Lines — Modular Backend Prompt Pack

This folder splits the backend spec into **small, sequential prompts** for a small code-generation model. Feed one prompt at a time. The existing static frontend at repo root stays untouched; all generated backend code goes in a new `backend/` folder.

> **Scope authority:** this pack follows `AGENTS.md` in the repo root. The system has **only 3 roles** — `admin`, `transporter`, `driver` — plus public tracking. There is **no customer role, no super_admin/sub_admin, no KYC, no rental bidding, no customer portal, no warehouse/hub/inventory**. Consignors/consignees are admin-managed non-login records (`saved_parties` / `shipment_parties`).

## How to feed each prompt

1. If the model has no memory between chats, prepend `01-SHARED-CONVENTIONS.md`; if it can read files, tell it to read that file first.
2. Paste **one** prompt with this wrapper:

```text
Follow backend-prompts/01-SHARED-CONVENTIONS.md strictly (3 roles only: admin, transporter, driver; no customer/super_admin/sub_admin, no KYC, no rental bidding, no warehouse/hub/inventory).
Read the files listed in this prompt's opening "Read ..." line (the shared conventions plus its referenced prompts/files).
Implement only this prompt. Do not invent route, table, column or helper names that differ from this prompt.
When done: run `npm run typecheck` (and `npm test` if tests exist), fix all errors, and report files created/changed.
```

3. Verify after every prompt (`cd backend && npm run typecheck`). Do not continue until it passes.
4. If output is cut off, say: *"Continue from the exact file and function where you stopped. Do not restart."*

## Prompt order

### Phase A — Foundation & Schema
| # | File | Builds |
|---|------|--------|
| 01 | `01-SHARED-CONVENTIONS.md` | Rules every prompt must follow (attach to every prompt) |
| 02 | `02-scaffold-config-docker.md` | `backend/` project, dependencies, env, logger, Docker Compose, Nginx, backups |
| 03 | `03-runtime-core.md` | DB/Redis clients, errors, responses, validation, storage, app/server, health, queue producers |
| 04 | `04-schema-core.md` | `organizations`, `users`, `user_sessions`, `sequences`, `audit_logs`, `notifications` |
| 05 | `05-schema-fleet.md` | `vendors`, `trucks`, images, documents, maintenance, drivers, fuel logs, `hired_vehicles` |
| 06 | `06-schema-parties-master.md` | `saved_parties`, `stations`, `master_data` |
| 07 | `07-schema-shipments.md` | `shipments`, parties, items, charges, tracking, assignments |
| 08 | `08-schema-operations.md` | challans, crossings, gate passes, manifests, DRS, transit unloadings, realtime entries, PODs |
| 09 | `09-schema-trips-payroll.md` | finance enums, trip sheets, advances, expenses, hired trips/payments, attendance, salaries, loading staff |
| 10 | `10-schema-billing-config.md` | invoices/items, payments, cash memos, templates, support tickets, GPS integrations, report exports |

### Phase B — Core services, auth, realtime
| # | File | Builds |
|---|------|--------|
| 11 | `11-types-audit-sequences-helpers.md` | Domain types, audit service, sequence allocator, string/money/HTML helpers |
| 12 | `12-auth-core.md` | Login, refresh rotation + reuse detection, logout, me, change password, `requireAuth`/`requireRole`/`requireDriver` |
| 13 | `13-auth-otp-transporter.md` | OTP quota guard, SMS adapter, OTP request/verify, transporter complete-onboarding |
| 14 | `14-password-reset-seed-admin.md` | Email reset link, `seed:admin` CLI, default org + GPS integration row |
| 15 | `15-realtime-notifications.md` | Socket.IO + Redis adapter/emitter, rooms, notification service |
| 16 | `16-billing-core-org-service.md` | Org/GPS integration getters, TBB/consolidated invoices, payment allocation, cancellation helpers |
| 16A | `16a-aadhaar-verification-sim-mapping.md` | Aadhaar verification provider adapter (API Sathi + mock), send/verify service, sanitizers, vehicle tracker SIM/IMEI mapping helper |

### Phase C — Admin & transporter modules
| # | File | Builds |
|---|------|--------|
| 17 | `17-admin-dashboard.md` | 8 KPI cards, booking trend, status mix, fleet readiness, billing totals (Redis cached) |
| 18 | `18-transporter-fleet-drivers.md` | Transporter dashboard, own fleet trucks/images/docs, own drivers with login provisioning |
| 19 | `19-admin-shipments.md` | Admin LR/Bilty CRUD, LR sequence, GST calc, TBB auto-invoice, EDD reschedule/cancel |
| 20 | `20-shipment-documents.md` | HTML LR/label/challan/invoice renderer + admin printable document routes |
| 21 | `21-public-tracking.md` | Public sanitized tracking timeline |
| 22 | `22-admin-assignments-geofence.md` | Assign/release vehicle + driver, active trips, Redis GPS store, geofence auto-OFD |
| 23 | `23-challans.md` | Admin pickup challans + transporter pickup/dispatch challans |
| 24 | `24-admin-crossings-gatepasses.md` | Crossings with Katt modes + gate passes with branch snapshot and TDS |
| 25 | `25-admin-manifests-drs-transit.md` | Manifests, DRS, transit unloadings, realtime entries |
| 26 | `26-admin-fleet-master.md` | `/fleet/vehicles`, images/docs, maintenance, fuel log review, document expiry, vehicle P&L |
| 27 | `27-admin-trips-settlement.md` | Trip sheets, expense review, advances, settle, trip P&L |
| 28 | `28-admin-vendors-hired.md` | Vendors, hired vehicles/docs, hired trips, hired payments |
| 29 | `29-admin-drivers-attendance.md` | Admin drivers, link-login, attendance daily/monthly register |
| 30 | `30-admin-payroll-loading-staff.md` | Salary preview/generate/partial-or-full pay, loading staff incentives |
| 31 | `31-admin-billing-accounts.md` | Invoices, monthly consolidated, status→PAID payment, payments, cash memos, freight summary |
| 32 | `32-admin-ledger.md` | Party ledger, transporter ledger + entries, day book, outstanding aging |
| 33 | `33-admin-reports.md` | Streaming CSV/JSON reports + async export jobs |
| 34 | `34-admin-master-data-templates.md` | Saved parties, stations, master data, LR/invoice templates with versioning |
| 35 | `35-admin-notifications-support-settings.md` | Admin notifications, support tickets, org settings, GPS settings/token rotation, audit logs |

### Phase D — Portals, tracking, webhooks, workers, docs
| # | File | Builds |
|---|------|--------|
| 36 | `36-driver-assignments-milestones.md` | Driver dashboard, assignments respond, milestone state machine |
| 37 | `37-driver-expenses-fuel-pod.md` | Driver expenses, fuel logs, POD upload + admin POD review/photo |
| 38 | `38-transporter-operations.md` | Transporter trip sheets/settlements, ledger, POD viewing, support, notifications |
| 39 | `39-live-tracking-mobile-fallback.md` | Driver mobile GPS, admin/transporter live tracking, stale GPS fallback sweep |
| 40 | `40-webhook-gps-worker.md` | GPS hardware webhook, idempotency, `gps-ingest` worker (overspeed/geofence) |
| 41 | `41-webhook-payments.md` | Payment gateway webhook, HMAC, idempotent reconciliation |
| 42 | `42-worker-scheduled-jobs.md` | Notification dispatch, overdue EDD, doc expiry, salary prep, report exports, repeat schedules |
| 43 | `43-openapi-final-smoke.md` | Swagger UI/OpenAPI generated from Zod schemas, integration smoke tests, final checklist |

## Key design decisions (do not change midway)

- **Fleet table:** `trucks.ownership_type` = `COMPANY_OWNED | TRANSPORTER_OWNED`; `transporter_id` is set only for `TRANSPORTER_OWNED`. Admin `/fleet/vehicles` manages company trucks; transporter `/fleet/trucks` manages own trucks. Admin assignments accept a company/transporter truck or a market-hired vehicle.
- **Market-hired vehicles:** `hired_vehicles` linked to `vendors`; assignments use `vehicle_source = 'TRUCK' | 'HIRED_VEHICLE'` with exactly one matching id.
- **Drivers:** `drivers.transporter_id` is null for admin/company drivers and set to the owning transporter user for transporter-created drivers. Creating a driver with login creates a `driver` user + `drivers` row in one transaction (Argon2id temp password). Admin `/drivers/:id/link-login` can also attach a login to an existing unlinked driver.
- **No customer accounts:** invoice/billing uses a snapshot of the chosen consignor or consignee (`shipments.bill_to`) copied into `invoices` (`party_key`, `party_type`, `party_name`, ...). Monthly consolidated invoices group by `party_key`.
- **Payments are generalized:** `payments.party_type` = `CONSIGNOR | CONSIGNEE | TRANSPORTER | VENDOR | DRIVER`, `entry_type` = `PAYMENT_IN | PAYOUT | ADVANCE | REFUND`. Consignor/consignee receipts and transporter advances/payouts share one table.
- **Tracking number** is server-generated (`JGR` + 10 hex chars); **LR number** comes from `sequences` under row lock.
- **Storage:** multer memoryStorage + storage adapter; keys never leave the server except through authorized streaming routes.
- **Auth cookies:** `jgrl_access` (15 min), `jgrl_refresh` (30 days, path `/api/v1/auth`), `jgrl_onboarding` (15 min, path `/api/v1/auth`).
- **Admin seed:** `npm run seed:admin` reads `ADMIN_EMAIL`/`ADMIN_PASSWORD` and also ensures the default GPS integration row from `GPS_WEBHOOK_TOKEN`.
- **OTP economy:** only new transporter self-registration requests OTP; returning users always use password login or email reset link.
- **Aadhaar verification (Prompt 16A):** required before assigning a vehicle+driver: driver always needs verified Aadhaar; `TRANSPORTER_OWNED` trucks and every `HIRED_VEHICLE` also need verified vehicle-owner Aadhaar (`COMPANY_OWNED` trucks are owned by the organization, owner Aadhaar optional). Uses configurable API Sathi adapter or `mock` provider (fixed test OTP `123456`); only last-4, SHA-256 hash and provider reference are stored; raw Aadhaar is accepted only by dedicated send-OTP/verify-OTP endpoints and never logged/returned.
- **Tracker-SIM lorry mapping:** `trucks` and `hired_vehicles` store `gps_imei`, `gps_sim_number`, `gps_sim_iccid` (unique per org per table). GPS webhook resolves `truck_id` or IMEI/SIM number/SIM ICCID/normalized registration to a truck or hired vehicle, finds the active assignment and attaches the ping to that assignment/driver (`driver_id`), updating `last_gps_at`. Existing driver mobile GPS fallback remains. Public tracking never exposes tracker identifiers.

## Final smoke flow (after Prompt 43)

1. Start Postgres/Redis, `npm run db:migrate`, `npm run seed:admin`. Admin logs in.
2. New transporter requests OTP (mock logs code) → verifies → completes onboarding → gets cookies. Second OTP request for same phone returns 409 `USE_PASSWORD_LOGIN`.
3. Transporter adds a truck with photos/RC/insurance and tracker SIM/IMEI/ICCID and creates a driver login. Admin logs in, creates a saved party/station, books a TBB shipment (invoice auto-created).
4. Admin verifies the driver's Aadhaar via mock API Sathi OTP (`POST /admin/drivers/:id/aadhaar/send-otp` then `/verify-otp` with `123456`) → admin assigns vehicle + driver (blocked with 409 if driver or required vehicle-owner Aadhaar is unverified) → driver accepts → milestones through `DELIVERED` (shipment `DELIVERED`, vehicle released back to `AVAILABLE`) → driver uploads POD → admin approves → shipment `COMPLETED`.
5. GPS webhook with `X-GPS-Token` + `X-Idempotency-Key` and the lorry's mapped `sim_number` returns 202; duplicate returns `duplicate: true`; worker updates live map (linked to active assignment/driver), overspeed alert and geofence auto-OFD.
6. Payment webhook marks invoice `PAID`; ledgers/outstanding/reports reflect it.
7. Replaying an already-rotated refresh cookie returns 401 and revokes that session family.
