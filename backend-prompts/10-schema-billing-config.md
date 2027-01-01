# Prompt 10 — Schema 7: Billing, Payments, Cash Memos, Templates, Support, GPS Integration, Report Exports

Create `backend/src/db/schema/billing-config.ts`; append export to `src/db/schema/index.ts`. Import `gst_type` and `party_type` from `./shipments.js`; payment enums from `./finance-enums.js`; `saved_parties` from `./parties-master.js`. (`saved_parties`, `stations`, `master_data` already exist from Prompt 06 — do not redefine.)

## Enums
- `invoice_type`: `TBB`, `STANDARD`, `MONTHLY_CONSOLIDATED`
- `invoice_status`: `DRAFT`, `ISSUED`, `PARTIALLY_PAID`, `PAID`, `CANCELLED`, `OVERDUE`
- `ticket_priority`: `LOW`, `MEDIUM`, `HIGH`
- `ticket_status`: `OPEN`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`
- `report_format`: `CSV`, `JSON`
- `report_export_status`: `QUEUED`, `PROCESSING`, `COMPLETED`, `FAILED`

## Tables

### `invoices` (billing party is a consignor/consignee snapshot; no customer accounts)
`id` uuid PK; `organization_id` FK org; `invoice_number` varchar(40) NOT NULL; `invoice_type` invoice_type NOT NULL; `shipment_id` uuid REFERENCES shipments(id) onDelete set null; `consolidated_month` varchar(7); `party_key` varchar(200) NOT NULL (computed via `partyKeyFor(saved_party_id, party_name)` from Prompt 11: `saved:<uuid>` when saved_party_id present, else `name:` + lowercased trimmed collapsed party name); `party_type` party_type NOT NULL; `saved_party_id` uuid REFERENCES saved_parties(id) onDelete set null; `party_name` varchar(200) NOT NULL; `party_gstin` varchar(15); `party_phone` varchar(20); `party_address` text; `party_state_code` varchar(2) NOT NULL; `invoice_date` date NOT NULL; `due_date` date NOT NULL; `place_of_supply_state_code` varchar(2) NOT NULL; `gst_type` gst_type NOT NULL default `'EXEMPT'`; `subtotal`, `cgst_amount`, `sgst_amount`, `igst_amount`, `total_amount`, `paid_amount`, `balance_amount` numeric(14,2) NOT NULL default `'0.00'`; `status` invoice_status NOT NULL default `'DRAFT'`; `notes` text; `template_version` integer; `template_snapshot` jsonb `$type<{ template_id: string; name: string; version: number; html_content: string }>()`; `issued_at` timestamptz; `paid_at` timestamptz; `cancelled_at` timestamptz; `created_by` uuid; `created_at`, `updated_at`.
Checks: amounts >= 0; `consolidated_month IS NULL OR consolidated_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`; `invoice_type <> 'MONTHLY_CONSOLIDATED' OR consolidated_month IS NOT NULL`.
Unique: `uq_invoices_org_number (organization_id, invoice_number)`.
Partial unique indexes:
- `uq_invoices_active_shipment` on `(shipment_id) WHERE shipment_id IS NOT NULL AND invoice_type IN ('TBB','STANDARD') AND status <> 'CANCELLED'`
- `uq_invoices_monthly_party` on `(organization_id, party_key, consolidated_month) WHERE invoice_type = 'MONTHLY_CONSOLIDATED' AND status <> 'CANCELLED'`
Indexes: `(organization_id, party_key, status, created_at)`, `(organization_id, status, invoice_date)`, `(organization_id, due_date)`.

### `invoice_items`
`id` uuid PK; `organization_id` FK org; `invoice_id` uuid NOT NULL FK invoices onDelete cascade; `shipment_id` uuid REFERENCES shipments(id) on delete set null; `description` varchar(300) NOT NULL; `lr_number` varchar(40); `hsn_sac` varchar(10) NOT NULL default `'996511'`; `quantity` numeric(12,2) NOT NULL default `'1.00'`; `rate` numeric(14,2) NOT NULL; `taxable_amount` numeric(14,2) NOT NULL; `gst_rate` numeric(5,2) NOT NULL default `'0.00'`; `cgst_amount`, `sgst_amount`, `igst_amount`, `line_total` numeric(14,2) NOT NULL default `'0.00'`; `sort_order` integer NOT NULL default 0; `created_at`. Checks amounts >= 0, quantity > 0. Indexes: `(invoice_id, sort_order)`, `(organization_id, shipment_id)`.

### `payments` (consignor/consignee receipts + transporter advances/payouts + vendor/driver ledger entries)
`id` uuid PK; `organization_id` FK org; `invoice_id` uuid REFERENCES invoices(id) on delete restrict; `party_type` payment_party_type NOT NULL default `'CONSIGNOR'`; `party_id` uuid (saved_party id for CONSIGNOR/CONSIGNEE, transporter user id, vendor id, or driver id depending on party_type); `party_name` varchar(200)` (optional snapshot for receipts); `shipment_id` uuid REFERENCES shipments(id) on delete set null; `entry_type` payment_entry_type NOT NULL default `'PAYMENT_IN'`; `amount` numeric(14,2) NOT NULL; `method` payment_method NOT NULL; `status` payment_status NOT NULL default `'SUCCESS'`; `reference_number` varchar(120); `gateway_order_id` varchar(120); `gateway_payment_id` varchar(120); `gateway_payload` jsonb `$type<Record<string, unknown>>()`; `paid_at` timestamptz NOT NULL defaultNow; `recorded_by` uuid; `notes` text; `idempotency_key` varchar(160); `created_at`, `updated_at`.
Check `amount > 0`. Partial unique `uq_payments_org_idempotency` on `(organization_id, idempotency_key) WHERE idempotency_key IS NOT NULL`.
Indexes: `(organization_id, invoice_id)`, `(organization_id, party_type, party_id, paid_at)`, `(organization_id, paid_at)`, `(organization_id, status, entry_type)`.

### `cash_memos`
`id` uuid PK; `organization_id` FK org; `memo_number` varchar(40) NOT NULL; `memo_date` date NOT NULL; `party_name` varchar(200) NOT NULL; `phone` varchar(20); `description` text NOT NULL; `amount` numeric(14,2) NOT NULL; `received_by` varchar(150); `created_by` uuid; `created_at`, `updated_at`. Unique `(organization_id, memo_number)`. Check `amount > 0`. Index `(organization_id, memo_date)`.

### `lr_templates` and `invoice_templates`
Identical columns: `id` uuid PK; `organization_id` FK org; `name` varchar(100) NOT NULL default `'default'`; `version` integer NOT NULL; `html_content` text NOT NULL; `is_active` boolean NOT NULL default true; `created_by` uuid; `created_at`.
Per table: unique `(organization_id, name, version)`; partial unique `(organization_id, name) WHERE is_active = true` (names `uq_lr_templates_active`, `uq_invoice_templates_active`); check `version > 0`.

### `support_tickets`
`id` uuid PK; `organization_id` FK org; `ticket_number` varchar(40) NOT NULL; `created_by` uuid NOT NULL FK users(id) on delete restrict; `subject` varchar(200) NOT NULL; `category` varchar(80); `priority` ticket_priority NOT NULL default `'MEDIUM'`; `status` ticket_status NOT NULL default `'OPEN'`; `assigned_to` uuid; `closed_at` timestamptz; `created_at`, `updated_at`. Unique `(organization_id, ticket_number)`. Indexes: `(organization_id, status, created_at)`, `(organization_id, created_by, created_at)`.

### `ticket_messages`
`id` uuid PK; `organization_id` FK org; `ticket_id` uuid NOT NULL FK support_tickets onDelete cascade; `sender_id` uuid NOT NULL FK users(id) on delete restrict; `message` text NOT NULL; `attachment_key` text; `is_internal` boolean NOT NULL default false; `created_at`. Index `(ticket_id, created_at)`.

### `gps_integrations`
`id` uuid PK; `organization_id` uuid NOT NULL UNIQUE FK organizations; `provider` varchar(40) NOT NULL default `'GENERIC'`; `token_hash` varchar(64) NOT NULL UNIQUE (SHA-256 hex of raw `X-GPS-Token`); `token_last_four` varchar(4); `fallback_timeout_seconds` integer NOT NULL default 90; `default_speed_limit_kmph` integer NOT NULL default 60; `is_active` boolean NOT NULL default true; `rotated_at` timestamptz; `created_at`, `updated_at`. Checks: `fallback_timeout_seconds BETWEEN 15 AND 3600`; `default_speed_limit_kmph BETWEEN 20 AND 120`.

### `report_exports`
`id` uuid PK; `organization_id` FK org; `report_type` varchar(40) NOT NULL; `format` report_format NOT NULL default `'CSV'`; `status` report_export_status NOT NULL default `'QUEUED'`; `filters` jsonb `$type<Record<string, unknown>>()` NOT NULL default `{}`; `file_key` text; `file_name` varchar(255); `row_count` integer; `error_message` text; `requested_by` uuid; `created_at`, `updated_at`. Index `(organization_id, requested_by, created_at)`.

## Finish
Run `npm run db:generate` (check partial unique indexes and checks) and `npm run typecheck`. Report migration file.
