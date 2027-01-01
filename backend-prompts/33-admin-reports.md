# Prompt 33 — Admin Reports (Streaming CSV/JSON + Async Export Jobs)

Read conventions, all schemas (`shipments`, `fleet`, `operations`, `trips-payroll`, `billing-config`, `core`), `src/modules/ledger/ledger.service.ts`, `src/services/audit.service.ts`, `src/services/notification.service.ts`, `src/jobs/queues.ts` (`reportsQueue`, `QUEUE_NAMES`), `src/lib/dates.ts`, `src/lib/money.ts`, `src/lib/http.ts` (`sendFileStream`). Admin role only. **Never buffer large exports in RAM; use Node streams and batched SQL paging (500 rows).**

## `src/lib/stream.ts`
Exports:
- `csvEscape(value: unknown): string`: null/undefined -> `''`; Date -> ISO; object -> JSON.stringify; string/number/bool -> String; if contains `,`, `"`, `\n`, `\r` wrap in `"` and double internal `"`; prefix formula injection chars? prefix `'` if starts with `= + - @`? optional; implement safe: if starts with `=`, `+`, `-`, `@` prepend `'`.
- `interface StreamColumn { key: string; header: string }`
- `async function* batchRows(fetchBatch: (offset: number, limit: number) => Promise<Record<string, unknown>[]>, batchSize = 500): AsyncGenerator<Record<string, unknown>>` loops offset starting 0 until batch length < batchSize.
- `async function* csvChunks(columns: StreamColumn[], rows: AsyncIterable<Record<string, unknown>>): AsyncGenerator<string>` yields header line + `\r\n` then each row values in column order escaped joined comma + `\r\n`; and `async function* jsonChunks(rows: AsyncIterable<Record<string, unknown>>): AsyncGenerator<string>` yields `[` then comma-separated `JSON.stringify(row)` then `]`.
- `async function streamRowsToResponse(res: Response, format: 'csv'|'json', fileName: string, columns: StreamColumn[], rows: AsyncIterable<Record<string, unknown>>): Promise<void>`: set headers `Content-Type` (`text/csv; charset=utf-8` or `application/json; charset=utf-8`), `Content-Disposition: attachment; filename="<sanitized fileName>"`, then iterate chunks with `if (!res.write(chunk)) await once(res, 'drain')`; end response; catch -> destroy res/log. Do not use envelope.
- `function rowsToReadable(columns, format, rows): Readable` using `Readable.from(async function*(){ yield* chunks })`; used by async export to `storage.putStream`.
- `function parseDateFilters(filters)`: not needed.

## Storage adapter extension (explicitly allowed edits in Prompt 33)
Add to `src/storage/types.ts` interface: `putStream(key: string, stream: Readable, contentType: string): Promise<void>`.
Implement in `local.storage.ts`: validate key same as `put`; mkdir recursive; write to temp file `.tmp-<uuid>` in target dir via `pipeline(stream, createWriteStream(tmpPath))`, then `rename(tmpPath, finalPath)`; on error unlink temp best-effort then throw. Export type update in `index.ts` unchanged.

## Report definitions `src/modules/reports/reports.service.ts`
Export:
```ts
export const REPORT_TYPES = ['shipments','invoices','payments','outstanding','transporter_ledger','trips','fuel_logs','fleet','attendance','salaries','daybook'] as const;
export type ReportType = typeof REPORT_TYPES[number];
export interface ReportFilters { date_from?: string; date_to?: string; status?: string; transporter_id?: string; month?: string; party_key?: string; }
export interface ReportDefinition { columns: StreamColumn[]; fetchBatch(organizationId: string, filters: ReportFilters, offset: number, limit: number): Promise<Record<string, unknown>[]>; }
export function getReportDefinition(reportType: ReportType): ReportDefinition
export function validateReportFilters(reportType: ReportType, filters: ReportFilters): void
export async function generateReportExport(exportId: string): Promise<void>
```
`validateReportFilters`: if `date_from && date_to && date_from > date_to` -> `Unprocessable('Invalid date range')`; `transporter_ledger` requires `transporter_id`; `month` format `YYYY-MM` if present; range for daybook defaults current month and max 366 days. Filter helpers: date range on timestamp columns: `>= date_from 00:00Z` and `< addDays(date_to,1) 00:00Z`; on date columns: `>= date_from` and `<= date_to`.
Each definition returns rows ordered deterministically (`ORDER BY <date> DESC, id DESC`) with `limit`/`offset`. Use left joins for display names; all org scoped; never expose storage keys; map Dates to ISO strings (stream handles Date too; JSON serializes Date ISO; CSV csvEscape Date -> `.toISOString()`). **Every `StreamColumn` uses `header` equal to its snake_case `key`** (e.g. `{ key: 'lr_number', header: 'lr_number' }`) so CSV headers match the column names listed above.
Definitions:
1. `shipments` columns: `lr_number, tracking_number, status, payment_mode, bill_to, origin_city, destination_city, consignor_name, consignee_name, goods_description, package_count, gross_weight_kg, charged_weight_kg, freight_amount, subtotal, gst_type, gst_rate, cgst_amount, sgst_amount, igst_amount, total_amount, advance_amount, balance_amount, expected_delivery_date, actual_delivery_at, created_at`. Filter date range on `created_at`, status exact. Names via correlated subqueries on `shipment_parties`.
2. `invoices`: `invoice_number, invoice_type, status, party_type, party_name, party_gstin, consolidated_month, invoice_date, due_date, subtotal, cgst_amount, sgst_amount, igst_amount, total_amount, paid_amount, balance_amount`. Filters invoice_date range, status, party_key.
3. `payments`: `paid_at, party_type, party_name, entry_type, method, status, amount, reference_number, gateway_payment_id, invoice_number (left join invoices), shipment_id, notes`. Filters paid_at date range, status.
4. `outstanding`: columns `party_key, party_type, party_name, invoice_count, current, days_1_30, days_31_60, days_61_90, days_90_plus, total_outstanding, oldest_due_date`. `fetchBatch`: offset > 0 -> `[]`; call `getOutstandingAging(orgId)` rows.
5. `transporter_ledger`: columns `date, type, reference, description, credit, debit, balance`. `fetchBatch`: offset > 0 -> `[]`; call `getTransporterLedger(orgId, filters.transporter_id!, { dateFrom: filters.date_from, dateTo: filters.date_to })`; return entries.slice? entries already range-filtered; return offset === 0 ? entries : [] (if >500 entries, slice offset..offset+limit and return; implement `entries.slice(offset, offset+limit)`).
6. `trips`: `trip_number, trip_type, status, vehicle_registration (truck or hired reg), driver_name, origin_city, destination_city, start_date, end_date, total_km, freight_amount, settlement_amount, settled_at`. Filter start_date range, status.
7. `fuel_logs`: `filled_at, truck_registration, driver_name, liters, rate_per_liter, amount, odometer_km, fuel_station, status, rejection_reason`. Filter filled_at range, status.
8. `fleet`: `registration_number, ownership_type, transporter_name/company, truck_type, make, model, manufacture_year, capacity_tons, status, current_city, gps_imei, tracking_mode, gps_source, rc_expiry_date, puc_expiry_date, insurance_expiry_date, permit_expiry_date, fitness_expiry_date`. Filter status. Join users transporter left.
9. `attendance`: `driver_name, driver_phone, attendance_date, status, check_in_at, check_out_at, remarks`. If `month` provided validate and filter attendance_date between `month-01` and first day next month exclusive; else date range.
10. `salaries`: `driver_name, month, base_amount, incentive_amount, deductions, advance_amount, net_amount, paid_amount, status, generated_at, paid_at`. Filter month exact, status.
11. `daybook`: `date, source, reference, party_name, description, method, direction, amount`. Resolve date range: if month provided full month; else date_from/date_to; else current UTC month start..today. Call `getDayBook(orgId, { dateFrom, dateTo, page: 1, limit: 100000 })`? Daybook service paginates max 100 maybe; instead compute batches by calling getDayBook with page computed? `limit` internal can accept large? getDayBook signature limit number; call with `page: Math.floor(offset/limit)+1, limit` and return rows. Good: page = offset/limit + 1; return rows.
Implementation notes: For complex joins, Drizzle query builder with `leftJoin` and `sql` correlated subqueries; row object keys already snake_case. Coerce row Dates via helper `mapRows`? return raw objects; `csvEscape`/`JSON.stringify` handle Date (JSON Date -> ISO, csvEscape Date -> ISO).

## `generateReportExport(exportId: string)` (called by Prompt 42 reports worker)
1. Load `report_exports` row by id; if missing log warn and return.
2. Update status `PROCESSING`, `error_message: null`, `updated_at: now`.
3. Resolve definition via `getReportDefinition(row.report_type as ReportType)` (unknown -> throw); validate filters from `row.filters as ReportFilters`.
4. Build iterator `batchRows((offset, limit) => def.fetchBatch(row.organization_id, filters, offset, limit), 500)`. Need count rows: wrap generator with counter and use `rowsToReadable`? For CSV and JSON chunk generation plus count, create a Transform? Simpler build async generator that increments counter and transform rows? `csvChunks` takes AsyncIterable; wrap rows with counting generator: `async function* counting(){ for await (const r of batchRows(...)) { count++; yield r; } }`; then `Readable.from(chunks)` for format via `csvChunks(columns, counting())` or `jsonChunks(counting())`; `storage.putStream(key, readable, contentType)`. `key = reports/<orgId>/<exportId>.<csv|json>`, `fileName = report_type + '_' + toDateOnly(new Date()) + '.' + ext`.
5. Update row `status: COMPLETED`, `file_key: key`, `file_name: fileName`, `row_count: count`, `error_message: null`, `updated_at: now`; createNotification if `requested_by`: `{ organizationId: row.organization_id, userId: row.requested_by, type: 'REPORT_EXPORT_READY', title: 'Report export ready', body: 'Your ' + row.report_type + ' export is ready to download.', data: { export_id: exportId, download_url: '/api/v1/admin/reports/exports/' + exportId + '/download' } }`.
6. On any error: log; update `report_exports` status `FAILED`, `error_message: String(err.message).slice(0,1000)`, `updated_at: now`; rethrow (BullMQ retries). Note on retry step 2 sets PROCESSING.

## Routes `/api/v1/admin/reports` (`src/modules/reports/reports.routes.ts`, schemas `reports.schema.ts`)
Schemas:
- `reportTypeParamSchema = z.object({ reportType: z.enum(REPORT_TYPES) })`.
- `reportQuerySchema = z.object({ format: z.enum(['csv','json']).default('csv'), date_from?, date_to?, status?, transporter_id?: uuid, month?, party_key? })`.
- `createExportBodySchema = z.object({ report_type: z.enum(REPORT_TYPES), format: z.enum(['CSV','JSON']).default('CSV'), filters: z.object({ date_from?, date_to?, status?, transporter_id?: uuid, month?, party_key? }).default({}) })`.
- list query pagination; params uuid.
Routes guard admin:
- `GET /:reportType/export`: validate params/query; build filters from query (drop format); `validateReportFilters(reportType, filters)` catches; get def; `const rows = batchRows((o,l)=>def.fetchBatch(orgId, filters, o, l), 500)`; fileName `${reportType}_${toDateOnly(new Date())}.${format}`; `await streamRowsToResponse(res, format, fileName, def.columns, rows)` (do not use sendOk; no envelope). If error before headers, throw AppError handled by errorHandler.
- `POST /exports`: validate body; validate filters; insert `report_exports` org/report_type/format/status QUEUED/filters/requested_by actor returning row; enqueue on `reportsQueue`: `reportsQueue.add('generate-export', { export_id: row.id, organization_id: orgId }, { jobId: 'report_' + row.id, attempts: 3, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: { count: 1000 }, removeOnFail: { count: 5000 } })` in try/catch; on failure update row status FAILED error_message and throw `ServiceUnavailable('Could not queue report export', 'REPORT_QUEUE_UNAVAILABLE')`. Audit `report.export_requested` metadata `{ export_id, report_type, format }`. Return `sendAccepted(res, { ...row, download_url: null })` (never include? file_key null anyway; strip file_key from all responses; helper `publicExport(row)` returns fields id, report_type, format, status, filters, file_name, row_count, error_message, requested_by, created_at, updated_at, download_url if COMPLETED).
- `GET /exports`: list org report_exports (optionally only own? admin org all; filter requested_by optional not needed) ordered created_at desc paginate; map publicExport.
- `GET /exports/:id`: org row or 404 `REPORT_EXPORT_NOT_FOUND`; map publicExport.
- `GET /exports/:id/download`: org row; if status !== 'COMPLETED' || !file_key -> `Conflict('Report export is not ready', 'REPORT_NOT_READY')`; stream storage.getStream(file_key) via `sendFileStream(res, stream, row.format === 'CSV' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8', row.file_name ?? undefined)`.
- `POST /exports/:id/retry`: org row; if status QUEUED/PROCESSING -> `Conflict('Report export is already in progress', 'REPORT_IN_PROGRESS')`; update status QUEUED, error_message null, file_key? keep old? clear file_key/file_name/row_count? set null; enqueue same jobId? BullMQ jobId exists completed/failed and removeOnComplete count keeps; reusing same jobId may be ignored if existing job exists. Use jobId `report_${id}_${Date.now()}`; update row; audit; return accepted publicExport(row). Catch enqueue failure mark FAILED and throw.
- Mount `adminReportsRouter` at `/admin/reports`.

## Tests `backend/tests/reports.test.ts`
Unit tests for `csvEscape` (quotes, commas, newline, formula prefix) and `batchRows` with fake batch fetcher asserting batches/termination. No DB required.

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
