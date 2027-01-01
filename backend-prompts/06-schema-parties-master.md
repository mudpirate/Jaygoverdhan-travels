# Prompt 06 — Schema 3: Saved Parties, Stations, Master Data

Create `backend/src/db/schema/parties-master.ts`; append `export * from './parties-master.js';` to `src/db/schema/index.ts`. These are admin-managed non-login records (no customer role/KYC/bidding).

## Enums
- `saved_party_type`: `CONSIGNOR`, `CONSIGNEE`
- `master_data_category`: `PACKAGE_TYPE`, `GOODS_CONTENT`, `EXPENSE_TYPE`

## Tables

### `saved_parties`
`id` uuid PK; `organization_id` FK org; `party_type` saved_party_type NOT NULL; `name` varchar(200) NOT NULL; `phone` varchar(20); `gstin` varchar(15); `address` text; `city` varchar(100); `state` varchar(100); `state_code` varchar(2); `pincode` varchar(6); `is_active` boolean NOT NULL default true; `created_by` uuid; `created_at`, `updated_at`.
Indexes: `(organization_id, party_type, name)`, `(organization_id, is_active)`.

### `stations`
`id` uuid PK; `organization_id` FK org; `name` varchar(150) NOT NULL; `code` varchar(20); `city` varchar(100) NOT NULL; `state` varchar(100) NOT NULL; `state_code` varchar(2) NOT NULL; `pincode` varchar(6); `is_active` boolean NOT NULL default true; `created_by` uuid; `created_at`, `updated_at`.
Unique `uq_stations_org_name_city (organization_id, name, city)`. Index `(organization_id, is_active)`.

### `master_data`
`id` uuid PK; `organization_id` FK org; `category` master_data_category NOT NULL; `label` varchar(120) NOT NULL; `code` varchar(40); `sort_order` integer NOT NULL default 0; `is_active` boolean NOT NULL default true; `created_at`, `updated_at`.
Unique `uq_master_data_org_category_label (organization_id, category, label)`. Index `(organization_id, category, sort_order)`.

## Finish
Run `npm run db:generate` and `npm run typecheck`. Report migration file.
