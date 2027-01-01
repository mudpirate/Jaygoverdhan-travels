# Prompt 07 — Schema 4: Shipments (LR/Bilty), Parties, Items, Charges, Tracking, Assignments

Create `backend/src/db/schema/shipments.ts`; append export to `src/db/schema/index.ts`. Import `trucks`/`hired_vehicles`/`drivers` from `./fleet.js`; import `saved_parties` from `./parties-master.js`.

## Enums
- `shipment_status`: `DRAFT`, `BOOKED`, `ASSIGNED`, `LOADING`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `UNLOADING`, `DELIVERED`, `COMPLETED`, `CANCELLED`
- `shipment_payment_mode`: `TO_PAY`, `PAID`, `TBB`, `CREDIT`
- `gst_type`: `CGST_SGST`, `IGST`, `EXEMPT`
- `party_type`: `CONSIGNOR`, `CONSIGNEE`
- `tracking_event_type`: `BOOKED`, `ASSIGNED`, `RESCHEDULED`, `START_LOADING`, `LOADING_COMPLETE`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `START_UNLOADING`, `UNLOADING_COMPLETE`, `DELIVERED`, `EDD_AUTO_EXTENDED`, `POD_APPROVED`, `COMPLETED`, `CANCELLED`, `GPS_PING`, `REALTIME_ENTRY`
- `tracking_source`: `DRIVER`, `ADMIN`, `SYSTEM`, `GPS`
- `vehicle_source`: `TRUCK`, `HIRED_VEHICLE`
- `assignment_status`: `ASSIGNED`, `ACCEPTED`, `REJECTED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`

## `shipments`
- `id` uuid PK
- `organization_id` uuid NOT NULL FK organizations
- `lr_number` varchar(40) NOT NULL
- `tracking_number` varchar(32) NOT NULL UNIQUE (global)
- `bill_to` party_type NOT NULL default `'CONSIGNOR'` (which party snapshot TBB/standard invoices bill)
- `status` shipment_status NOT NULL default `'BOOKED'`
- Route: `origin_city` varchar(100) NOT NULL, `origin_state` varchar(100) NOT NULL, `origin_state_code` varchar(2) NOT NULL, `origin_pincode` varchar(6)`, `origin_lat` numeric(10,7)`, `origin_lng` numeric(10,7)`; `destination_city` varchar(100) NOT NULL, `destination_state` varchar(100) NOT NULL, `destination_state_code` varchar(2) NOT NULL, `destination_pincode` varchar(6)`, `destination_lat` numeric(10,7)`, `destination_lng` numeric(10,7)`
- `route_total_km` numeric(10,2)`
- `route_progress_pct` numeric(5,2) NOT NULL default `'0.00'`
- `pickup_date` date`
- `expected_delivery_date` timestamptz NOT NULL (EDD)
- `actual_delivery_at` timestamptz`
- `edd_extension_count` integer NOT NULL default 0
- `last_edd_extended_at` timestamptz`
- `goods_description` text NOT NULL
- `package_type` varchar(60)`
- `package_count` integer`
- `gross_weight_kg` numeric(12,2)`
- `charged_weight_kg` numeric(12,2)`
- `declared_value` numeric(14,2)`
- E-way: `ewb_number` varchar(20)`, `ewb_date` date`, `ewb_expiry_date` date`
- Charges (all numeric(14,2) NOT NULL default `'0.00'` unless noted): `freight_amount`, `loading_charge`, `unloading_charge`, `other_charges`, `subtotal`, `cgst_amount`, `sgst_amount`, `igst_amount`, `total_amount`, `advance_amount`, `balance_amount`
- `gst_type` gst_type NOT NULL default `'EXEMPT'`; `gst_rate` numeric(5,2) NOT NULL default `'0.00'`
- `payment_mode` shipment_payment_mode NOT NULL default `'TO_PAY'`
- `cancelled_at` timestamptz`, `cancellation_reason` text`, `notes` text`, `created_by` uuid`, `updated_by` uuid`, `created_at`, `updated_at`
Constraints: amounts >= 0; `edd_extension_count >= 0`; `route_progress_pct BETWEEN 0 AND 100`; `package_count IS NULL OR package_count > 0`; weights > 0 when present.
Unique: `uq_shipments_org_lr (organization_id, lr_number)`. `uq_shipments_tracking (tracking_number)`.
Indexes: `(organization_id, status, created_at)`, `(organization_id, lr_number)`, `(organization_id, expected_delivery_date)`, `(organization_id, payment_mode, status)`, `(organization_id, ewb_number)`.

## `shipment_parties`
Snapshot consignor/consignee per shipment (max one of each).
`id` uuid PK; `organization_id` FK org; `shipment_id` uuid NOT NULL FK shipments onDelete cascade; `party_type` party_type NOT NULL; `name` varchar(200) NOT NULL; `phone` varchar(20); `gstin` varchar(15); `address` text NOT NULL; `city` varchar(100) NOT NULL; `state` varchar(100) NOT NULL; `state_code` varchar(2) NOT NULL; `pincode` varchar(6); `saved_party_id` uuid REFERENCES saved_parties(id) onDelete set null; `created_at`, `updated_at`.
Unique `(shipment_id, party_type)`. Index `(organization_id, shipment_id)`.

## `shipment_items`
`id` uuid PK; `organization_id`; `shipment_id` FK shipments onDelete cascade; `description` varchar(300) NOT NULL; `package_type` varchar(60); `quantity` integer NOT NULL default 1; `weight_kg` numeric(12,2); `declared_value` numeric(14,2)`; `created_at`. Check `quantity > 0`; index `(shipment_id)`.

## `shipment_charges`
`id` uuid PK; `organization_id`; `shipment_id` FK cascade; `charge_code` varchar(32) NOT NULL (`FREIGHT`, `LOADING`, `UNLOADING`, `OTHER`); `label` varchar(120) NOT NULL; `amount` numeric(14,2) NOT NULL; `sort_order` integer NOT NULL default 0; `created_at`. Check amount >= 0; index `(shipment_id, sort_order)`.

## `shipment_tracking` (append-only immutable events; never update/delete rows)
`id` uuid PK; `organization_id`; `shipment_id` uuid NOT NULL FK shipments onDelete cascade; `event_type` tracking_event_type NOT NULL; `status` shipment_status` (shipment status after event); `source` tracking_source NOT NULL; `actor_user_id` uuid`; `lat` numeric(10,7)`; `lng` numeric(10,7)`; `speed_kmph` numeric(6,2)`; `heading` numeric(6,2)`; `accuracy_m` numeric(8,2)`; `location_text` varchar(200)`; `remarks` text`; `metadata` jsonb `$type<Record<string, unknown>>()` NOT NULL default `{}`; `occurred_at` timestamptz NOT NULL defaultNow; `created_at` timestamptz NOT NULL defaultNow.
Indexes: `(shipment_id, occurred_at)`, `(organization_id, event_type, created_at)`, `(shipment_id, event_type)`.

## `shipment_assignments`
Assigns exactly one vehicle (`truck_id` OR `hired_vehicle_id`) and one driver to a shipment.
- `id` uuid PK; `organization_id`; `shipment_id` uuid NOT NULL FK shipments onDelete restrict; `vehicle_source` vehicle_source NOT NULL; `truck_id` uuid REFERENCES trucks(id) onDelete restrict; `hired_vehicle_id` uuid REFERENCES hired_vehicles(id) onDelete restrict; `driver_id` uuid NOT NULL REFERENCES drivers(id) onDelete restrict; `status` assignment_status NOT NULL default `'ASSIGNED'`; `assigned_by` uuid`; `assigned_at` timestamptz NOT NULL defaultNow; `responded_at` timestamptz`; `rejection_reason` text`; `started_at` timestamptz`; `completed_at` timestamptz`; `notes` text`; `created_at`, `updated_at`.
Checks:
- `(vehicle_source = 'TRUCK' AND truck_id IS NOT NULL AND hired_vehicle_id IS NULL) OR (vehicle_source = 'HIRED_VEHICLE' AND hired_vehicle_id IS NOT NULL AND truck_id IS NULL)`
- `status <> 'REJECTED' OR rejection_reason IS NOT NULL` is NOT required (reason optional).
Partial unique indexes (active statuses are `ASSIGNED`, `ACCEPTED`, `IN_PROGRESS`):
- `uq_assignments_active_shipment` on `(shipment_id) WHERE status IN ('ASSIGNED','ACCEPTED','IN_PROGRESS')`
- `uq_assignments_active_truck` on `(truck_id) WHERE truck_id IS NOT NULL AND status IN ('ASSIGNED','ACCEPTED','IN_PROGRESS')`
- `uq_assignments_active_hired_vehicle` on `(hired_vehicle_id) WHERE hired_vehicle_id IS NOT NULL AND status IN ('ASSIGNED','ACCEPTED','IN_PROGRESS')`
- `uq_assignments_active_driver` on `(driver_id) WHERE status IN ('ASSIGNED','ACCEPTED','IN_PROGRESS')`
Indexes: `(organization_id, shipment_id)`, `(organization_id, driver_id, status)`, `(organization_id, status, created_at)`, `(organization_id, truck_id)`.

## Finish
Run `npm run db:generate` (check every partial unique index and check constraint exists in SQL) and `npm run typecheck`. Report migration file.
