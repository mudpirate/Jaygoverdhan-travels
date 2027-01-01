# Prompt 05 — Schema 2: Vendors, Fleet (Trucks), Drivers, Fuel, Hired Vehicles

Create `backend/src/db/schema/fleet.ts`; append `export * from './fleet.js';` to `src/db/schema/index.ts`. Follow Prompt 04 conventions.

## Enums (exported names)
- `vendor_status`: `ACTIVE`, `INACTIVE`
- `ownership_type`: `COMPANY_OWNED`, `TRANSPORTER_OWNED`
- `truck_status`: `AVAILABLE`, `BOOKED`, `ON_TRIP`, `MAINTENANCE`, `INACTIVE`
- `tracking_mode`: `AUTO`, `VEHICLE_ONLY`, `MOBILE_ONLY`
- `gps_source`: `HARDWARE`, `DRIVER_MOBILE`, `NONE`
- `truck_document_type`: `RC`, `PUC`, `INSURANCE`, `PERMIT`, `FITNESS`, `OTHER`
- `driver_status`: `ACTIVE`, `INACTIVE`
- `salary_type`: `MONTHLY`, `DAILY`, `PER_TRIP`
- `review_status`: `PENDING`, `APPROVED`, `REJECTED` (reused later by trip expenses)
- `hired_vehicle_status`: `AVAILABLE`, `ON_TRIP`, `INACTIVE`

## Tables

### `vendors`
`id` uuid PK; `organization_id` FK org; `name` varchar(200) NOT NULL; `contact_person` varchar(150); `phone` varchar(20); `email` varchar(255); `address` text; `city` varchar(100); `state` varchar(100); `state_code` varchar(2); `gstin` varchar(15); `pan` varchar(10); `bank_account_name` varchar(200); `bank_account_number` varchar(40); `bank_ifsc` varchar(11); `bank_name` varchar(150); `upi_id` varchar(120); `status` vendor_status NOT NULL default `'ACTIVE'`; `created_by` uuid; `created_at`, `updated_at`.
Indexes: `(organization_id, name)`, `(organization_id, status)`.

### `trucks` (single fleet table for company-owned and transporter-owned vehicles)
`id` uuid PK; `organization_id` FK org; `ownership_type` ownership_type NOT NULL; `transporter_id` uuid REFERENCES users(id) onDelete restrict (nullable); `registration_number` varchar(20) NOT NULL (uppercase, no spaces/hyphens); `truck_type` varchar(60) NOT NULL; `make` varchar(60); `model` varchar(60); `manufacture_year` smallint; `capacity_tons` numeric(8,2); `capacity_kg` integer; `status` truck_status NOT NULL default `'AVAILABLE'`; `current_city` varchar(100); `current_state` varchar(100); `current_state_code` varchar(2); `rc_expiry_date` date; `puc_expiry_date` date; `insurance_expiry_date` date; `permit_expiry_date` date; `fitness_expiry_date` date; `gps_imei` varchar(32); `gps_sim_number` varchar(22) (digits only; tracker SIM/MSISDN mapped to this lorry); `gps_sim_iccid` varchar(22) (uppercase alphanumeric); `gps_provider` varchar(64); `speed_limit_kmph` integer NOT NULL default 60; `tracking_mode` tracking_mode NOT NULL default `'AUTO'`; `gps_source` gps_source NOT NULL default `'NONE'`; `last_gps_at` timestamptz; `owner_aadhaar_last4` varchar(4); `owner_aadhaar_hash` varchar(64) (SHA-256 hex; never store full Aadhaar); `owner_aadhaar_verified_at` timestamptz; `owner_aadhaar_provider` varchar(40); `owner_aadhaar_reference` varchar(120); `notes` text; `created_by` uuid; `created_at`, `updated_at`.
Constraints:
- `unique('uq_trucks_org_registration').on(organization_id, registration_number)`
- Check `chk_trucks_owner`: `(ownership_type = 'TRANSPORTER_OWNED' AND transporter_id IS NOT NULL) OR (ownership_type = 'COMPANY_OWNED' AND transporter_id IS NULL)`.
- Check `chk_trucks_speed_limit`: `speed_limit_kmph BETWEEN 20 AND 120`.
- Check `chk_trucks_capacity`: `(capacity_tons IS NULL OR capacity_tons > 0) AND (capacity_kg IS NULL OR capacity_kg > 0)`.
- Check `chk_trucks_owner_aadhaar`: `(owner_aadhaar_last4 IS NULL OR owner_aadhaar_last4 ~ '^[0-9]{4}$') AND (owner_aadhaar_verified_at IS NULL OR (owner_aadhaar_hash IS NOT NULL AND owner_aadhaar_last4 IS NOT NULL))`.
- Partial unique index `uq_trucks_org_gps_imei` on `(organization_id, gps_imei)` `WHERE gps_imei IS NOT NULL`.
- Partial unique index `uq_trucks_org_gps_sim_number` on `(organization_id, gps_sim_number)` `WHERE gps_sim_number IS NOT NULL`.
- Partial unique index `uq_trucks_org_gps_sim_iccid` on `(organization_id, gps_sim_iccid)` `WHERE gps_sim_iccid IS NOT NULL`.
Indexes: `(organization_id, ownership_type, status)`, `(organization_id, transporter_id, status)`, `(organization_id, owner_aadhaar_hash)`.
Use `sql` from `drizzle-orm` for check/partial index expressions.

### `truck_images`
`id` uuid PK; `organization_id` FK org; `truck_id` uuid NOT NULL FK trucks onDelete cascade; `storage_key` text NOT NULL; `file_name` varchar(255); `content_type` varchar(100); `caption` varchar(200); `sort_order` integer NOT NULL default 0; `created_at`.
Indexes: `(truck_id, sort_order)`, unique `(storage_key)`.

### `truck_documents` (private compliance files)
`id` uuid PK; `organization_id` FK org; `truck_id` uuid NOT NULL FK trucks onDelete cascade; `document_type` truck_document_type NOT NULL; `storage_key` text NOT NULL; `file_name` varchar(255); `content_type` varchar(100); `expires_at` date; `uploaded_by` uuid; `created_at`.
Indexes: `(organization_id, truck_id, document_type)`, `(organization_id, expires_at)`, unique `(storage_key)`.

### `drivers`
`id` uuid PK; `organization_id` FK org; `user_id` uuid UNIQUE REFERENCES users(id) on delete set null (nullable; set when driver login is provisioned/linked); `transporter_id` uuid REFERENCES users(id) on delete set null (nullable; set when a transporter provisions this driver for their own fleet; null means admin/company driver); `name` varchar(150) NOT NULL; `phone` varchar(10) NOT NULL; `email` varchar(255); `license_number` varchar(40) NOT NULL; `license_expiry_date` date; `aadhaar_last4` varchar(4); `aadhaar_hash` varchar(64) (SHA-256 hex; never store full Aadhaar); `aadhaar_verified_at` timestamptz; `aadhaar_provider` varchar(40); `aadhaar_reference` varchar(120); `address` text; `city` varchar(100); `state` varchar(100); `joining_date` date; `salary_type` salary_type NOT NULL default `'MONTHLY'`; `base_salary` numeric(12,2) NOT NULL default `'0.00'`; `mobile_gps_allowed` boolean NOT NULL default false; `status` driver_status NOT NULL default `'ACTIVE'`; `created_by` uuid; `created_at`, `updated_at`.
Unique: `uq_drivers_org_license (organization_id, license_number)`, `uq_drivers_org_phone (organization_id, phone)`. Check `chk_drivers_aadhaar`: `(aadhaar_last4 IS NULL OR aadhaar_last4 ~ '^[0-9]{4}$') AND (aadhaar_verified_at IS NULL OR (aadhaar_hash IS NOT NULL AND aadhaar_last4 IS NOT NULL))`. Indexes: `(organization_id, status)`, `(organization_id, user_id)`, `(organization_id, transporter_id, status)`, `(organization_id, aadhaar_hash)`.

### `maintenance_logs`
`id` uuid PK; `organization_id` FK org; `truck_id` uuid NOT NULL FK trucks onDelete restrict; `maintenance_type` varchar(80) NOT NULL; `description` text; `vendor_name` varchar(200); `odometer_km` integer; `cost` numeric(12,2) NOT NULL default `'0.00'`; `performed_at` date NOT NULL; `next_due_date` date; `receipt_key` text; `created_by` uuid; `created_at`, `updated_at`.
Indexes: `(organization_id, truck_id, performed_at)`, `(organization_id, performed_at)`.

### `fuel_logs`
`id` uuid PK; `organization_id` FK org; `truck_id` uuid REFERENCES trucks(id) onDelete set null; `driver_id` uuid REFERENCES drivers(id) onDelete set null; `filled_at` timestamptz NOT NULL defaultNow; `odometer_km` integer; `liters` numeric(10,2) NOT NULL; `rate_per_liter` numeric(10,2); `amount` numeric(12,2) NOT NULL; `fuel_station` varchar(150); `receipt_key` text; `status` review_status NOT NULL default `'PENDING'`; `reviewed_by` uuid; `reviewed_at` timestamptz; `rejection_reason` text; `created_by` uuid; `created_at`, `updated_at`.
Checks: `liters > 0`, `amount >= 0`. Indexes: `(organization_id, status, created_at)`, `(organization_id, truck_id, filled_at)`, `(organization_id, driver_id, created_at)`.

### `hired_vehicles` (market-hired vendor fleet; separate from `trucks`)
`id` uuid PK; `organization_id` FK org; `vendor_id` uuid NOT NULL FK vendors onDelete restrict; `registration_number` varchar(20) NOT NULL; `vehicle_type` varchar(60) NOT NULL; `capacity_tons` numeric(8,2); `capacity_kg` integer; `owner_name` varchar(150); `owner_phone` varchar(20); `rc_document_key` text; `aadhaar_document_key` text; `gps_imei` varchar(32); `gps_sim_number` varchar(22) (digits only; tracker SIM/MSISDN mapped to this hired lorry); `gps_sim_iccid` varchar(22) (uppercase alphanumeric); `gps_provider` varchar(64); `last_gps_at` timestamptz; `owner_aadhaar_last4` varchar(4); `owner_aadhaar_hash` varchar(64) (SHA-256 hex; never store full Aadhaar); `owner_aadhaar_verified_at` timestamptz; `owner_aadhaar_provider` varchar(40); `owner_aadhaar_reference` varchar(120); `status` hired_vehicle_status NOT NULL default `'AVAILABLE'`; `notes` text; `created_by` uuid; `created_at`, `updated_at`.
Unique `(organization_id, registration_number)`. Check `chk_hired_vehicles_owner_aadhaar`: `(owner_aadhaar_last4 IS NULL OR owner_aadhaar_last4 ~ '^[0-9]{4}$') AND (owner_aadhaar_verified_at IS NULL OR (owner_aadhaar_hash IS NOT NULL AND owner_aadhaar_last4 IS NOT NULL))`. Partial unique indexes: `uq_hired_vehicles_org_gps_imei` on `(organization_id, gps_imei) WHERE gps_imei IS NOT NULL`; `uq_hired_vehicles_org_gps_sim_number` on `(organization_id, gps_sim_number) WHERE gps_sim_number IS NOT NULL`; `uq_hired_vehicles_org_gps_sim_iccid` on `(organization_id, gps_sim_iccid) WHERE gps_sim_iccid IS NOT NULL`. Indexes: `(organization_id, vendor_id, status)`, `(organization_id, status)`, `(organization_id, owner_aadhaar_hash)`.

## Finish
Run `npm run db:generate` (confirm the Aadhaar columns/checks and all tracker partial unique indexes appear in SQL) and `npm run typecheck`. Report migration file.
