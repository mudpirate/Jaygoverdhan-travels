# Prompt 04 — Schema 1: Core, Auth, Sequences, Audit, Notifications

Create `backend/src/db/schema/core.ts` and `backend/src/db/schema/index.ts` (re-export it). Follow Prompt 02/03. **3 roles only: `admin`, `transporter`, `driver`.** Do not create customer/transporter profile tables, KYC tables, or permission columns.

## Enums
- `user_role`: `admin`, `transporter`, `driver`.
- `user_status`: `ACTIVE`, `INACTIVE`, `SUSPENDED`.

## Tables (snake_case Drizzle keys)

### `organizations`
`id` uuid PK; `slug` varchar(80) NOT NULL UNIQUE; `name` varchar(200) NOT NULL; `legal_name` varchar(200)`; `gstin` varchar(15)`; `pan` varchar(10)`; `address` text`; `city` varchar(100)`; `state` varchar(100)`; `state_code` varchar(2) NOT NULL default `'09'`; `pincode` varchar(6)`; `phone` varchar(20)`; `email` varchar(255)`; `logo_key` text`; `bank_account_name` varchar(200)`; `bank_account_number` varchar(40)`; `bank_ifsc` varchar(11)`; `bank_name` varchar(150)`; `upi_id` varchar(120)`; `lr_prefix` varchar(12) NOT NULL default `'JGRL'`; `invoice_prefix` varchar(12) NOT NULL default `'INV'`; `default_language` varchar(2) NOT NULL default `'EN'` (check in EN/HI); `default_gst_rate` numeric(5,2) NOT NULL default `'5.00'`; `feature_flags` jsonb `$type<Record<string, boolean>>()` NOT NULL default `{}`; `created_at`, `updated_at` timestamptz NOT NULL defaultNow.

### `users`
`id` uuid PK; `organization_id` uuid NOT NULL FK organizations(id) onDelete restrict; `role` user_role NOT NULL; `name` varchar(150) NOT NULL; `email` varchar(255) NOT NULL UNIQUE (stored lowercase); `phone` varchar(10) UNIQUE (nullable; 10-digit Indian mobile); `password_hash` text (nullable; null means login disabled until password set/linked); `company_name` varchar(200)` (transporter fleets; null for admin/driver); `city` varchar(100)`; `status` user_status NOT NULL default `'ACTIVE'`; `token_version` integer NOT NULL default 0; `phone_verified_at` timestamptz`; `last_login_at` timestamptz`; `created_by` uuid`; `created_at`, `updated_at`.
Indexes: `(organization_id, role)`, `(organization_id, status)`. Do **not** add a `permissions` column.

### `user_sessions`
One row per refresh-token generation; `family_id` groups a login session.
`id` uuid PK; `organization_id` uuid NOT NULL FK organizations; `user_id` uuid NOT NULL FK users onDelete cascade; `family_id` uuid NOT NULL; `refresh_token_hash` varchar(64) NOT NULL UNIQUE; `user_agent` text`; `ip_address` varchar(64)`; `expires_at` timestamptz NOT NULL; `revoked_at` timestamptz`; `revoked_reason` varchar(32)` (`LOGOUT`, `ROTATED`, `REUSE_DETECTED`, `PASSWORD_CHANGED`, `PASSWORD_RESET`, `ADMIN_REVOKED`); `replaced_by_session_id` uuid`; `last_used_at` timestamptz`; `created_at` timestamptz NOT NULL defaultNow.
Indexes: `(user_id, family_id)`, `(family_id)`, `(expires_at)`, `(user_id, revoked_at)`.

### `sequences`
`id` uuid PK; `organization_id` uuid NOT NULL FK organizations; `key` varchar(64) NOT NULL (`LR`, `INV`, `TRIP`, `PICKUP_CHALLAN`, `MANIFEST`, `DRS`, `TRANSIT_UNLOADING`, `GATE_PASS`, `CROSSING`, `CASH_MEMO`, `TICKET`); `prefix` varchar(24) NOT NULL default `''`; `current_value` integer NOT NULL default 0; `pad_length` smallint NOT NULL default 6; `updated_at` timestamptz NOT NULL defaultNow.
Unique `uq_sequences_org_key (organization_id, key)`.

### `audit_logs`
`id` uuid PK; `organization_id` uuid NOT NULL FK organizations; `actor_user_id` uuid` (no FK); `action` varchar(100) NOT NULL; `entity_type` varchar(64) NOT NULL; `entity_id` varchar(64)`; `metadata` jsonb `$type<Record<string, unknown>>()` NOT NULL default `{}`; `ip_address` varchar(64)`; `request_id` varchar(64)`; `created_at` timestamptz NOT NULL defaultNow.
Indexes: `(organization_id, created_at)`, `(organization_id, entity_type, entity_id)`, `(organization_id, actor_user_id, created_at)`.

### `notifications`
`id` uuid PK; `organization_id` uuid NOT NULL FK organizations; `user_id` uuid NOT NULL FK users onDelete cascade; `type` varchar(64) NOT NULL; `title` varchar(200) NOT NULL; `body` text NOT NULL; `data` jsonb `$type<Record<string, unknown>>()` NOT NULL default `{}`; `read_at` timestamptz`; `created_at` timestamptz NOT NULL defaultNow.
Indexes: `(organization_id, user_id, read_at, created_at)`, `(organization_id, created_at)`.

## Finish
Run `npm run db:generate` (confirm SQL tables/enums/indexes) and `npm run typecheck`; run `npm run db:migrate` if local Postgres is up. Report migration file.
