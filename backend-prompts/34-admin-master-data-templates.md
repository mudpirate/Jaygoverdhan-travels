# Prompt 34 — Admin Master Data (Saved Parties, Stations, Master Data) + LR/Invoice Templates

Read conventions, `src/db/schema/parties-master.ts`, `billing-config.ts` (`lr_templates`, `invoice_templates`), `core.ts`, `src/services/audit.service.ts`, `src/lib/strings.ts` (`normalizeIndianMobile`, `partyKeyFor`), `src/lib/http.ts` (`sendHtml`). Admin role only. Mount routers in `src/routes/v1.ts`.

## 1. Saved Parties — `/api/v1/admin/saved-parties` (`src/modules/master-data/saved-parties.routes.ts`)
Schemas:
- list query: pagination + `party_type?: CONSIGNOR|CONSIGNEE|BOTH`, `search?` (name, phone, gstin, city), `is_active?: z.coerce.boolean()`.
- body: `{ name: string min2 max200, party_type: z.enum(['CONSIGNOR','CONSIGNEE','BOTH']), phone?: string max20, email?: email optional, gstin?: string max15, pan?: string max10, address: string min2 max500, city: string min2 max100, state: string min2 max100, state_code: string length 2, pincode?: string regex PINCODE_REGEX, contact_person?: string max150, credit_days?: int 0..180 default 0, credit_limit?: decimal>=0 default '0.00', notes?: string max1000, is_active?: boolean default true }`. Update partial (no party_type change? allow).
Routes guard admin:
- `GET /`: org scope, filters (party_type includes `BOTH` matches), search across fields; paginate ordered name asc. Include computed `party_key: partyKeyFor(id, name)`.
- `POST /`: normalize phone with `normalizeIndianMobile` if provided and valid else keep trimmed? Validate Indian mobile -> `Unprocessable('Enter a valid 10-digit Indian mobile number', 'VALIDATION_ERROR')` if provided invalid. Uppercase GSTIN/PAN/state_code; ensure GSTIN unique per org if provided -> 409 `GSTIN_ALREADY_EXISTS` (DB partial unique; catch). Insert org, created_by; audit `saved_party.created`; return `sendCreated(res, { ...row, party_key: partyKeyFor(row.id, row.name) })` (created row fields including `id` at top level plus `party_key`).
- `GET /:id`: org or 404 `SAVED_PARTY_NOT_FOUND`; include `party_key`.
- `PUT /:id`: lock; normalize/uppercase; verify GSTIN unique excluding self; update; audit; return.
- `DELETE /:id`: if referenced by `invoices` (saved_party_id) or historical `shipment_parties`? `shipment_parties.saved_party_id` has set null? Schema: saved_party_id likely FK set null? Check schema. Safer: if invoices reference -> `Conflict('Saved party has invoice history; deactivate instead', 'SAVED_PARTY_HAS_HISTORY')`; else delete; audit; 204.

## 2. Stations — `/api/v1/admin/stations` (`src/modules/master-data/stations.routes.ts`)
Schemas: list `{ page,limit,search?,is_active?: coerce boolean }`; body `{ name: string 2..150, city: string 2..100, state: string 2..100, state_code: string length2, pincode?: PINCODE_REGEX, address?: string max500, lat?: number -90..90, lng?: number -180..180, is_active?: boolean default true }`; update partial.
Routes admin:
- `GET /`: org filters/search name/city/state; paginate ordered name asc.
- `POST /`: check duplicate org lower(name)+city? Unique if schema has; catch 23505 -> `Conflict('Station already exists', 'STATION_ALREADY_EXISTS')`; insert; audit `station.created`; 201.
- `GET /:id`: 404 `STATION_NOT_FOUND`.
- `PUT /:id`: update; audit; return.
- `DELETE /:id`: if referenced by manifest/unloading via station name strings not FK (schema uses plain text) so delete allowed; audit; 204.

## 3. Master Data — `/api/v1/admin/master-data` (`src/modules/master-data/master-data.routes.ts`)
See `master_data` schema: id, organization_id, category, key, label, value?, sort_order, is_active, timestamps (adjust to exact columns in schema file). Categories used by forms (e.g. `package_type`, `goods_type`, `payment_mode_note`, `expense_type`, `crossing_point`, `fuel_station`, `document_type`, `vehicle_type`, `truck_type`). Schemas: list query `{ page,limit,category?,search?,is_active?: coerce boolean }`; body `{ category: string min2 max60, key: string min1 max80, label: string min1 max150, value?: string max500, sort_order?: int default 0, is_active?: boolean default true }`; update partial. Normalize key lowercase slug trim.
Routes admin:
- `GET /`: org filters; paginate ordered category asc, sort_order asc, label asc.
- `POST /`: tx/unique org+category+key -> catch 23505 `Conflict('Master data key already exists in this category', 'MASTER_DATA_EXISTS')`; insert; audit `master_data.created`; 201.
- `GET /:id`: 404 `MASTER_DATA_NOT_FOUND`.
- `PUT /:id`: update category/key/label/value/sort_order/is_active; catch unique conflict; audit; return.
- `DELETE /:id`: delete; audit; 204 (master data is config not referenced by FK).

## 4. LR Templates — `/api/v1/admin/lr-templates` (`src/modules/master-data/lr-templates.routes.ts`)
Exact schema from Prompt 10: `id`, `organization_id`, `name` default `'default'`, `version` int > 0, `html_content` text, `is_active` bool default true, `created_by`, `created_at`. Unique `(organization_id, name, version)`; partial unique `(organization_id, name) WHERE is_active = true` (so only one active version per name). Schemas: list `{ page,limit,name?,include_inactive?: coerce boolean }`; body `{ name?: string min1 max100 default 'default', html_content: string min 20 max 100000 }`.
Routes guard admin:
- `GET /`: org list grouped/filtered; order name asc, version desc; paginate. Add `created_by_name` via left join users.
- `GET /active`: query optional `name` default `'default'`; return active row for org+name; if none -> `NotFound('Template not found', 'TEMPLATE_NOT_FOUND')`.
- `POST /`: tx: normalize name trim; compute `nextVersion = max(version)+1 ?? 1` for org+name; set existing active rows for org+name `is_active = false`; insert new active row `version=nextVersion`, `created_by`; audit `lr_template.created`; return 201.
- `GET /:id`: org or 404 `TEMPLATE_NOT_FOUND`.
- `PUT /:id`: treat as new version: tx lock source row org+id; if missing 404; compute nextVersion for source.name; deactivate existing active rows for org+name; insert NEW row copying name, new `html_content` (required in body `{ html_content }`), version nextVersion, `is_active=true`, `created_by` actor; audit `lr_template.version_created` metadata `{ source_id, new_id, name, version }`; return created row. Never mutate existing version rows.
- `POST /:id/activate`: tx: load row org+id; if missing 404; deactivate other active rows for same org+name; set this row `is_active = true`; audit `lr_template.activated`; return row.
- `DELETE /:id`: soft deactivate `is_active = false`; if row is only active version for that name? Allowed to leave no active; return 204; audit `lr_template.deactivated`.
Never execute template HTML server-side; it is stored layout used safely by renderer.

## 5. Invoice Templates — `/api/v1/admin/invoice-templates` (`src/modules/master-data/invoice-templates.routes.ts`)
Exact same columns and constraints as `lr_templates` (see above) on `invoice_templates`. Same schema shape and endpoints/behavior as LR templates (`GET /`, `GET /active` default name `'default'`, `POST /` new version, `GET /:id`, `PUT /:id` creates new version, `POST /:id/activate`, `DELETE /:id` soft deactivate). Audits `invoice_template.*`. Validate `html_content` string 20..100000. `GET /active` response row matches `getActiveInvoiceTemplate` expectations (`id`, `name`, `version`, `html_content`).

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
