# Prompt 09 — Schema 6: Trip Sheets, Expenses, Hired Trips, Attendance, Salaries, Loading Staff

Create `backend/src/db/schema/finance-enums.ts` and `backend/src/db/schema/trips-payroll.ts`; export both from `src/db/schema/index.ts`.

## `finance-enums.ts` (shared by Prompt 10)
- `payment_method`: `CASH`, `UPI`, `BANK`, `EASEBUZZ`, `RAZORPAY`, `CHEQUE`
- `payment_entry_type`: `PAYMENT_IN`, `PAYOUT`, `ADVANCE`, `REFUND`
- `payment_party_type`: `CONSIGNOR`, `CONSIGNEE`, `TRANSPORTER`, `VENDOR`, `DRIVER`
- `payment_status`: `SUCCESS`, `PENDING`, `FAILED`, `REFUNDED`

## `trips-payroll.ts` enums (import `payment_method` and `review_status` from existing files; do not redefine)
- `trip_type`: `OWN_FLEET`, `HIRED`, `TRANSPORTER`
- `trip_status`: `OPEN`, `CLOSED`, `SETTLED`
- `hired_trip_status`: `OPEN`, `COMPLETED`, `CANCELLED`
- `attendance_status`: `PRESENT`, `ABSENT`, `HALF_DAY`, `LEAVE`
- `salary_status`: `GENERATED`, `PARTIALLY_PAID`, `PAID`
- `loading_rate_type`: `PER_KG`, `PER_QUINTAL`

## Tables

### `trip_sheets`
`id` uuid PK; `organization_id` FK org; `trip_number` varchar(40) NOT NULL; `trip_type` trip_type NOT NULL default `'OWN_FLEET'`; `shipment_id` uuid REFERENCES shipments(id) onDelete set null; `truck_id` uuid REFERENCES trucks(id) onDelete set null; `hired_vehicle_id` uuid REFERENCES hired_vehicles(id) onDelete set null; `driver_id` uuid REFERENCES drivers(id) onDelete set null; `vendor_id` uuid REFERENCES vendors(id) onDelete set null; `origin_city` varchar(100); `destination_city` varchar(100); `start_date` date; `end_date` date; `start_odometer_km` integer; `end_odometer_km` integer; `total_km` numeric(10,2) NOT NULL default `'0.00'`; `freight_amount` numeric(14,2) NOT NULL default `'0.00'`; `status` trip_status NOT NULL default `'OPEN'`; `settlement_amount` numeric(14,2); `settled_at` timestamptz; `settled_by` uuid; `settlement_notes` text; `notes` text; `created_by` uuid; `created_at`, `updated_at`.
Unique `uq_trip_sheets_org_number (organization_id, trip_number)`. Checks: at most one of `truck_id`/`hired_vehicle_id` is non-null; odometer/amounts >= 0; `end_odometer_km IS NULL OR start_odometer_km IS NULL OR end_odometer_km >= start_odometer_km`. Indexes: `(organization_id, status, created_at)`, `(organization_id, driver_id, start_date)`, `(organization_id, truck_id, start_date)`, `(organization_id, shipment_id)`.

### `trip_advances`
`id` uuid PK; `organization_id` FK org; `trip_sheet_id` uuid NOT NULL FK trip_sheets onDelete cascade; `driver_id` uuid NOT NULL FK drivers onDelete restrict; `amount` numeric(14,2) NOT NULL; `method` payment_method NOT NULL; `reference_number` varchar(100); `paid_at` timestamptz NOT NULL defaultNow; `paid_by` uuid; `notes` text; `created_at`. Check `amount > 0`. Indexes: `(organization_id, trip_sheet_id)`, `(organization_id, driver_id, paid_at)`.

### `trip_expenses`
`id` uuid PK; `organization_id` FK org; `trip_sheet_id` uuid REFERENCES trip_sheets(id) onDelete set null; `shipment_id` uuid REFERENCES shipments(id) onDelete set null; `driver_id` uuid NOT NULL FK drivers(id) onDelete restrict; `expense_type` varchar(40) NOT NULL (`DIESEL`, `TOLL`, `PARKING`, `LOLO`, `REPAIR`, `BHATA`, `OTHER`); `amount` numeric(14,2) NOT NULL; `expense_date` date NOT NULL; `description` text; `receipt_key` text (private); `status` review_status NOT NULL default `'PENDING'`; `reviewed_by` uuid; `reviewed_at` timestamptz; `rejection_reason` text; `created_by` uuid; `created_at`, `updated_at`. Check `amount > 0`. Indexes: `(organization_id, status, created_at)`, `(organization_id, driver_id, expense_date)`, `(organization_id, trip_sheet_id)`.

### `hired_trips`
`id` uuid PK; `organization_id` FK org; `hired_vehicle_id` uuid NOT NULL FK hired_vehicles onDelete restrict; `vendor_id` uuid NOT NULL FK vendors onDelete restrict; `shipment_id` uuid REFERENCES shipments(id) onDelete set null; `trip_sheet_id` uuid REFERENCES trip_sheets(id) onDelete set null; `trip_date` date NOT NULL; `origin_city` varchar(100) NOT NULL; `destination_city` varchar(100) NOT NULL; `freight_amount` numeric(14,2) NOT NULL; `advance_amount` numeric(14,2) NOT NULL default `'0.00'`; `balance_amount` numeric(14,2) NOT NULL default `'0.00'`; `status` hired_trip_status NOT NULL default `'OPEN'`; `notes` text; `created_by` uuid; `created_at`, `updated_at`. Checks all amounts >= 0 and `advance_amount <= freight_amount`. Indexes: `(organization_id, vendor_id, trip_date)`, `(organization_id, hired_vehicle_id, trip_date)`, `(organization_id, status, created_at)`.

### `hired_payments`
`id` uuid PK; `organization_id` FK org; `hired_trip_id` uuid REFERENCES hired_trips(id) onDelete set null; `vendor_id` uuid NOT NULL FK vendors onDelete restrict; `amount` numeric(14,2) NOT NULL; `method` payment_method NOT NULL; `reference_number` varchar(100); `paid_at` timestamptz NOT NULL defaultNow; `paid_by` uuid; `notes` text; `created_at`. Check `amount > 0`. Indexes: `(organization_id, vendor_id, paid_at)`, `(organization_id, hired_trip_id)`.

### `driver_attendance`
`id` uuid PK; `organization_id` FK org; `driver_id` uuid NOT NULL FK drivers onDelete cascade; `attendance_date` date NOT NULL; `status` attendance_status NOT NULL; `check_in_at` timestamptz; `check_out_at` timestamptz; `remarks` text; `marked_by` uuid; `created_at`, `updated_at`.
Unique `uq_driver_attendance_driver_date (driver_id, attendance_date)`. Index `(organization_id, attendance_date, status)`.

### `driver_salaries`
`id` uuid PK; `organization_id` FK org; `driver_id` uuid NOT NULL FK drivers onDelete restrict; `month` varchar(7) NOT NULL (`YYYY-MM`); `base_amount` numeric(14,2) NOT NULL default `'0.00'`; `incentive_amount` numeric(14,2) NOT NULL default `'0.00'`; `deductions` numeric(14,2) NOT NULL default `'0.00'`; `advance_amount` numeric(14,2) NOT NULL default `'0.00'`; `net_amount` numeric(14,2) NOT NULL default `'0.00'`; `paid_amount` numeric(14,2) NOT NULL default `'0.00'`; `status` salary_status NOT NULL default `'GENERATED'`; `generated_at` timestamptz NOT NULL defaultNow; `paid_at` timestamptz; `paid_by` uuid; `notes` text; `created_by` uuid; `created_at`, `updated_at`.
Unique `uq_driver_salaries_driver_month (driver_id, month)`. Checks: `month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`; all amounts >= 0; `paid_amount <= net_amount OR net_amount <= 0`? Do not require (overtime/incentive edge); simply `paid_amount >= 0`. Indexes: `(organization_id, month, status)`, `(organization_id, driver_id)`.

### `loading_staff`
`id` uuid PK; `organization_id` FK org; `name` varchar(150) NOT NULL; `phone` varchar(20); `rate_type` loading_rate_type NOT NULL; `rate` numeric(10,2) NOT NULL; `is_active` boolean NOT NULL default true; `created_by` uuid; `created_at`, `updated_at`. Check `rate > 0`. Index `(organization_id, is_active)`.

## Finish
Run `npm run db:generate` and `npm run typecheck`. Report migration file.
