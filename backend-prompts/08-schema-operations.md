# Prompt 08 — Schema 5: Challans, Crossings, Gate Passes, Manifests, DRS, Transit Unloading, Realtime Entries, PODs

Create `backend/src/db/schema/operations.ts`; append export to `src/db/schema/index.ts`.

## Enums
- `pickup_challan_status`: `DRAFT`, `DISPATCHED`, `PICKED_UP`, `CANCELLED`
- `crossing_direction`: `OUTWARD`, `INWARD`
- `katt_rate_mode`: `PERCENT`, `PER_NAG`, `PER_KG`, `CUSTOM`
- `gate_pass_status`: `DRAFT`, `ISSUED`, `CANCELLED`
- `manifest_status`: `DRAFT`, `DISPATCHED`, `RECEIVED`, `CANCELLED`
- `drs_status`: `OPEN`, `CLOSED`
- `transit_unloading_status`: `DRAFT`, `SETTLED`
- `realtime_entry_type`: `CHECKPOST`, `SEAL`, `OTHER`
- `pod_status`: `PENDING`, `APPROVED`, `REJECTED`

## Tables

### `pickup_challans`
`id` uuid PK; `organization_id` FK org; `challan_number` varchar(40) NOT NULL; `transporter_id` uuid NOT NULL FK users(id) onDelete restrict; `truck_id` uuid REFERENCES trucks(id) onDelete set null; `driver_id` uuid REFERENCES drivers(id) onDelete set null; `shipment_id` uuid REFERENCES shipments(id) onDelete set null; `pickup_date` date NOT NULL; `pickup_location` text NOT NULL; `contact_name` varchar(150); `contact_phone` varchar(20); `goods_description` text NOT NULL; `package_count` integer; `weight_kg` numeric(12,2); `status` pickup_challan_status NOT NULL default `'DRAFT'`; `notes` text; `created_by` uuid; `created_at`, `updated_at`.
Unique `uq_pickup_challans_org_number (organization_id, challan_number)`. Checks: optional package_count > 0, weight_kg > 0. Indexes: `(organization_id, transporter_id, created_at)`, `(organization_id, status, created_at)`.

### `crossings`
`id` uuid PK; `organization_id` FK org; `crossing_number` varchar(40) NOT NULL; `direction` crossing_direction NOT NULL; `crossing_date` date NOT NULL; `crossing_point` varchar(200) NOT NULL; `truck_id` uuid REFERENCES trucks(id) onDelete set null; `hired_vehicle_id` uuid REFERENCES hired_vehicles(id) onDelete set null; `driver_id` uuid REFERENCES drivers(id) onDelete set null; `shipment_id` uuid REFERENCES shipments(id) onDelete set null; `goods_description` text; `package_count` integer; `nag_count` integer; `weight_kg` numeric(12,2); `base_amount` numeric(14,2) (consignment value used for PERCENT mode); `katt_rate_mode` katt_rate_mode NOT NULL; `katt_rate_value` numeric(12,2) NOT NULL (percent, per-nag rate, per-kg rate, or custom lump sum); `katt_amount` numeric(14,2) NOT NULL default `'0.00'`; `other_charges` numeric(14,2) NOT NULL default `'0.00'`; `total_amount` numeric(14,2) NOT NULL default `'0.00'`; `notes` text; `created_by` uuid; `created_at`, `updated_at`.
Unique `uq_crossings_org_number (organization_id, crossing_number)`. Checks: amounts >= 0, rates >= 0. Indexes: `(organization_id, direction, crossing_date)`, `(organization_id, shipment_id)`, `(organization_id, created_at)`.

### `gate_passes`
`id` uuid PK; `organization_id` FK org; `gate_pass_number` varchar(40) NOT NULL; `branch_snapshot` jsonb `$type<{ name: string; address: string; gstin: string | null; state_code: string; phone?: string | null }>()` NOT NULL; `shipment_id` uuid REFERENCES shipments(id) onDelete set null; `truck_id` uuid REFERENCES trucks(id) onDelete set null; `hired_vehicle_id` uuid REFERENCES hired_vehicles(id) onDelete set null; `party_name` varchar(200) NOT NULL; `goods_description` text NOT NULL; `package_count` integer; `weight_kg` numeric(12,2); `freight_amount` numeric(14,2) NOT NULL default `'0.00'`; `other_charges` numeric(14,2) NOT NULL default `'0.00'`; `gross_amount` numeric(14,2) NOT NULL default `'0.00'`; `tds_rate` numeric(5,2) NOT NULL default `'2.00'`; `tds_amount` numeric(14,2) NOT NULL default `'0.00'`; `net_total` numeric(14,2) NOT NULL default `'0.00'`; `status` gate_pass_status NOT NULL default `'DRAFT'`; `issued_at` timestamptz; `issued_by` uuid; `notes` text; `created_by` uuid; `created_at`, `updated_at`.
Unique `uq_gate_passes_org_number (organization_id, gate_pass_number)`. Checks amounts >= 0, `tds_rate BETWEEN 0 AND 10`. Indexes: `(organization_id, status, created_at)`, `(organization_id, shipment_id)`.

### `manifests`
`id` uuid PK; `organization_id` FK org; `manifest_number` varchar(40) NOT NULL; `from_station` varchar(150) NOT NULL; `to_station` varchar(150) NOT NULL; `truck_id` uuid REFERENCES trucks(id) onDelete set null; `hired_vehicle_id` uuid REFERENCES hired_vehicles(id) onDelete set null; `driver_id` uuid REFERENCES drivers(id) onDelete set null; `status` manifest_status NOT NULL default `'DRAFT'`; `dispatch_at` timestamptz; `received_at` timestamptz; `total_packages` integer NOT NULL default 0; `total_weight_kg` numeric(12,2) NOT NULL default `'0.00'`; `notes` text; `created_by` uuid; `created_at`, `updated_at`.
Unique `uq_manifests_org_number (organization_id, manifest_number)`. Index `(organization_id, status, created_at)`, `(organization_id, from_station, to_station)`.

### `manifest_shipments`
`id` uuid PK; `organization_id` FK org; `manifest_id` uuid NOT NULL FK manifests onDelete cascade; `shipment_id` uuid NOT NULL FK shipments onDelete restrict; `created_at`.
Unique `uq_manifest_shipments_pair (manifest_id, shipment_id)`. Index `(organization_id, shipment_id)`.

### `drs` (Delivery Run Sheets; one OPEN sheet per shipment)
`id` uuid PK; `organization_id` FK org; `drs_number` varchar(40) NOT NULL; `shipment_id` uuid NOT NULL FK shipments onDelete restrict; `driver_id` uuid REFERENCES drivers(id) onDelete set null; `truck_id` uuid REFERENCES trucks(id) onDelete set null; `dispatch_date` date NOT NULL; `status` drs_status NOT NULL default `'OPEN'`; `has_pending_pod` boolean NOT NULL default true; `closed_at` timestamptz; `closed_by` uuid; `remarks` text; `created_by` uuid; `created_at`, `updated_at`.
Unique `uq_drs_org_number (organization_id, drs_number)`. Partial unique `uq_drs_open_shipment` on `(shipment_id) WHERE status = 'OPEN'`. Index `(organization_id, status, created_at)`.

### `transit_unloadings`
`id` uuid PK; `organization_id` FK org; `unloading_number` varchar(40) NOT NULL; `manifest_id` uuid REFERENCES manifests(id) onDelete set null; `from_station` varchar(150) NOT NULL; `to_station` varchar(150) NOT NULL; `truck_id` uuid REFERENCES trucks(id) onDelete set null; `hired_vehicle_id` uuid REFERENCES hired_vehicles(id) onDelete set null; `driver_id` uuid REFERENCES drivers(id) onDelete set null; `vendor_id` uuid REFERENCES vendors(id) onDelete set null; `inward_date` date NOT NULL; `total_packages` integer NOT NULL default 0; `total_weight_kg` numeric(12,2) NOT NULL default `'0.00'`; `freight_amount` numeric(14,2) NOT NULL default `'0.00'`; `advance_amount` numeric(14,2) NOT NULL default `'0.00'`; `other_charges` numeric(14,2) NOT NULL default `'0.00'`; `detention_amount` numeric(14,2) NOT NULL default `'0.00'`; `tds_amount` numeric(14,2) NOT NULL default `'0.00'`; `deductions` numeric(14,2) NOT NULL default `'0.00'`; `net_payable` numeric(14,2) NOT NULL default `'0.00'`; `status` transit_unloading_status NOT NULL default `'DRAFT'`; `settled_at` timestamptz; `settled_by` uuid; `notes` text; `created_by` uuid; `created_at`, `updated_at`.
Unique `uq_transit_unloadings_org_number (organization_id, unloading_number)`. Checks amounts >= 0. Index `(organization_id, status, inward_date)`.

### `realtime_entries`
`id` uuid PK; `organization_id` FK org; `shipment_id` uuid REFERENCES shipments(id) onDelete set null; `truck_id` uuid REFERENCES trucks(id) onDelete set null; `entry_type` realtime_entry_type NOT NULL; `location_text` varchar(200) NOT NULL; `lat` numeric(10,7); `lng` numeric(10,7); `remarks` text; `photo_key` text (private); `recorded_by` uuid; `recorded_at` timestamptz NOT NULL defaultNow; `created_at`.
Indexes: `(organization_id, shipment_id, recorded_at)`, `(organization_id, entry_type, created_at)`.

### `pods`
`id` uuid PK; `organization_id` FK org; `shipment_id` uuid NOT NULL FK shipments onDelete restrict; `driver_id` uuid REFERENCES drivers(id) onDelete set null; `uploaded_by` uuid NOT NULL; `photo_key` text NOT NULL (private); `content_type` varchar(100); `lat` numeric(10,7); `lng` numeric(10,7); `accuracy_m` numeric(8,2); `captured_at` timestamptz; `status` pod_status NOT NULL default `'PENDING'`; `reviewed_by` uuid; `reviewed_at` timestamptz; `rejection_reason` text; `notes` text; `created_at`, `updated_at`.
Partial unique index `uq_pods_active_shipment` on `(shipment_id) WHERE status IN ('PENDING','APPROVED')` (at most one active POD per shipment; rejected PODs allow re-upload). Indexes: `(organization_id, status, created_at)`, `(organization_id, shipment_id, created_at)`.

## Finish
Run `npm run db:generate` and `npm run typecheck`. Report migration file.
