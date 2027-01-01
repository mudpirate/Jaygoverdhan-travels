# Prompt 32 — Admin Ledgers (Party, Transporter + Entries, Outstanding Aging, Day Book)

Read conventions, `src/db/schema/billing-config.ts` (`invoices`, `payments`, `cash_memos`), `shipments.ts`, `parties-master.ts`, `trips-payroll.ts` (`hired_payments`, `trip_advances`), `core.ts` (`users`), `finance-enums.ts`, `src/lib/money.ts`, `src/lib/dates.ts`, `src/lib/strings.ts`, `src/modules/billing/billing.service.ts` (`recordNonInvoicePayment`), `src/services/audit.service.ts`, `src/services/notification.service.ts`. Admin only; service functions reused by Prompt 38.

## Service `src/modules/ledger/ledger.service.ts`
Exports:
```ts
export async function getPartyLedger(organizationId: string, params: { partyKey?: string; savedPartyId?: string; partyType?: 'CONSIGNOR'|'CONSIGNEE'; dateFrom?: string; dateTo?: string }): Promise<PartyLedgerResult>
export async function getTransporterLedger(organizationId: string, transporterId: string, params?: { dateFrom?: string; dateTo?: string }): Promise<TransporterLedgerResult>
export async function getTransporterSummaries(organizationId: string): Promise<Array<{ transporter_id: string; name: string; company_name: string | null; total_credit: string; total_debit: string; balance_payable: string }>>
export async function getOutstandingAging(organizationId: string, asOfDate?: string): Promise<OutstandingAgingResult>
export async function getDayBook(organizationId: string, params: { dateFrom: string; dateTo: string; page: number; limit: number }): Promise<{ rows: DayBookRow[]; meta: PaginationMeta; totals: { total_in: string; total_out: string; net: string } }>
```
Use `monthRange`/UTC date bounds. All money strings via `addMoney`/`roundMoney`/`toPaise`.

### Party ledger
Resolve `partyKey`: if `savedPartyId` supplied -> `partyKeyFor(savedPartyId, '')`; else `partyKey`; if neither -> `Unprocessable('party_key or saved_party_id is required', 'VALIDATION_ERROR')`.
Load non-cancelled invoices org with `party_key` (and `party_type` if supplied), `invoice_date` <= dateTo if supplied. Invoice entries debit `total_amount`, type `'INVOICE'`, reference invoice_number, description `'Invoice ' + invoice_number + ' (' + invoice_type + ')'`, date invoice_date, invoice_id, source_id=id. Load payments org status SUCCESS `entry_type IN ('PAYMENT_IN','REFUND')`? For party ledger credits should be `PAYMENT_IN` (receipts) only; ignore refunds? include `PAYMENT_IN` credits. Match payments whose `invoice_id` is in invoice ids OR (`invoice_id IS NULL` AND party snapshot matches: if savedPartyId present `party_id = savedPartyId`; else no match). Avoid duplicates with set of payment ids. Payment entry credit amount, type `'PAYMENT'`, reference `reference_number ?? gateway_payment_id ?? ''`, description `'Payment received' + (notes ? ': ' + notes : '')`, date `paidAt` (convert to `YYYY-MM-DD`), payment_id.
Compute opening before dateFrom (if dateFrom): entries with date < dateFrom sum debit-credit; period entries filter `date >= dateFrom && date <= dateTo` (if provided). Sort all entries by date asc then created order (invoices before payments same day). Running balance from opening + debit - credit for period entries. Return `{ party_key, party_type: partyType ?? null, period: { date_from: dateFrom ?? null, date_to: dateTo ?? null }, opening_balance: fromPaise(Math.max? signed balance allowed), entries: entries.map(e => ({ ...e, balance: running })), closing_balance }`. Note balance can be negative (advance) use signed `fromPaise`.

### Transporter ledger
Verify user org role transporter else `NotFound('Transporter not found', 'TRANSPORTER_NOT_FOUND')`.
Credits: select distinct shipments joined `shipment_assignments` + `trucks` where org, `trucks.transporter_id = transporterId`, `shipments.status = 'COMPLETED'`, assignment status NOT IN ('REJECTED','CANCELLED'), date = `COALESCE(shipments.actual_delivery_at, shipments.updated_at)`; filter date within range if supplied. Each credit entry `{ type: 'FREIGHT_CREDIT', date: YYYY-MM-DD, reference: lr_number, description: 'Freight earned - LR ' + lr_number, credit: roundMoney(freight_amount), debit: '0.00', source_id: shipment_id }`.
Debits: select `payments` org, `party_type='TRANSPORTER'`, `party_id=transporterId`, `status='SUCCESS'`, `entry_type IN ('ADVANCE','PAYOUT')`, paid_at range; debit entry type = entry_type (`'ADVANCE'|'PAYOUT'`), date YYYY-MM-DD, reference `reference_number ?? gateway_payment_id ?? ''`, description `(entry_type === 'ADVANCE' ? 'Advance paid' : 'Payout paid') + (notes ? ': ' + notes : '')`, credit `'0.00'`, debit amount, source_id payment id.
Compute opening before dateFrom, period entries sorted date asc (credit entries before payments same day), running balance = credit - debit. Return `{ transporter: { id, name, company_name, phone, email }, period, opening_balance, entries: [... with balance], total_credit, total_debit, closing_balance }`. `total_credit`/`total_debit` over period entries.
`getTransporterSummaries`: for each active org transporter compute lifetime using `getTransporterLedger`? N+1 acceptable for small fleet; better query each (active transporters only) and map summary. Ensure no crash.

### Outstanding aging
`asOfDate` default `toDateOnly(new Date())`; validate date format. Non-cancelled invoices org `balance_amount > 0` and `due_date <= asOfDate`? Aging includes invoices not yet due as current; include all with balance > 0. Days overdue = floor((asOfUTC - dueDateUTC)/86400000); if days <= 0 bucket `current`; `1..30` -> `days_1_30`; `31..60` -> `days_31_60`; `61..90` -> `days_61_90`; `>90` -> `days_90_plus`. Group by `(party_key, party_type, party_name)` summing balance into buckets via `addMoney`; invoice_count; oldest_due_date min. Return rows sorted `total_outstanding` desc (compare paise) with fields `{ party_key, party_type, party_name, invoice_count, current, days_1_30, days_31_60, days_61_90, days_90_plus, total_outstanding, oldest_due_date }`; `totals` summing each bucket + total_outstanding; `as_of_date`.

### Day book
Sources (all org, filtered by date range inclusive on local date columns/UTC `paid_at` for timestamps convert to date `YYYY-MM-DD` in UTC):
1. `payments` where status SUCCESS: direction `IN` for `entry_type = 'PAYMENT_IN'`; `OUT` for `PAYOUT`, `ADVANCE`, `REFUND`; source `'PAYMENT'`; party_name `party_name ?? party_type`; reference `reference_number ?? gateway_payment_id ?? ''`; description `entry_type` or notes; method.
2. `cash_memos`: direction `IN`; source `'CASH_MEMO'`; reference memo_number; party_name; description; method `'CASH'`; date memo_date.
3. `hired_payments`: direction `OUT`; source `'HIRED_PAYMENT'`; reference `reference_number ?? ''`; party_name vendor name (join vendors); description `'Hired vehicle payment'` or notes; method; date paid_at.
4. `trip_advances`: direction `OUT`; source `'TRIP_ADVANCE'`; reference `reference_number ?? ''`; party_name driver name (join drivers); description `'Trip advance' + notes`; method; date paid_at.
Merge all rows: shape `{ date: 'YYYY-MM-DD', source, source_id, reference, party_name, description, method, direction: 'IN'|'OUT', amount }`; totals over all (not just page): total_in, total_out, net = subMoney(total_in, total_out). Sort date desc then source_id; paginate slice `offsetOf(page,limit)`. Return meta via `buildMeta(total, page, limit)` and `totals`. Validate range <= 366 days else `Unprocessable('Date range cannot exceed 366 days', 'DATE_RANGE_TOO_LARGE')`.

## Routes `/api/v1/admin/ledgers` (`src/modules/ledger/ledger.routes.ts`, schemas `ledger.schema.ts`)
Guard admin.
Schemas:
- `partyLedgerQuerySchema = { party_key?: string max200, saved_party_id?: uuid, party_type?: enum CONSIGNOR|CONSIGNEE, date_from?: YYYY-MM-DD, date_to?: YYYY-MM-DD }` refine party_key or saved_party_id; date range check in service/handler (`date_from <= date_to`).
- `transporterLedgerQuerySchema = { date_from?: YYYY-MM-DD, date_to?: YYYY-MM-DD }`.
- `transporterEntryBodySchema = { entry_type: z.enum(['ADVANCE','PAYOUT']), amount: decimal>0, method: enum payment_method, reference_number?: string max120, paid_at?: ISO datetime, notes?: string max1000 }`.
- `agingQuerySchema = { as_of_date?: YYYY-MM-DD }`.
- `dayBookQuerySchema`: pagination + `{ date_from?: YYYY-MM-DD, date_to?: YYYY-MM-DD }` default current UTC month first..today.
- `uuidParamSchema`.
Routes:
- `GET /party`: validate query; call `getPartyLedger`; return `sendOk`.
- `GET /transporters`: `sendOk(res, await getTransporterSummaries(orgId))`.
- `GET /transporters/:id`: parse id; call `getTransporterLedger`; return `sendOk`.
- `POST /transporters/:id/entries`: validate params/body; tx: verify transporter org active via user query (404 `TRANSPORTER_NOT_FOUND`); call `payment = await recordNonInvoicePayment(tx, { organizationId, partyType: 'TRANSPORTER', partyId: transporter.id, partyName: transporter.company_name ?? transporter.name, entryType: body.entry_type, amount: body.amount, method: body.method, referenceNumber: body.reference_number ?? null, paidAt: body.paid_at ? new Date(body.paid_at) : undefined, recordedBy: req.auth.userId, notes: body.notes ?? null, idempotencyKey: null })`; audit `transporter.ledger_entry_created` metadata `{ payment_id, transporter_id, entry_type, amount }`; after tx notify transporter user: `createNotification({ organizationId, userId: transporter.id, type: 'TRANSPORTER_PAYMENT', title: body.entry_type === 'ADVANCE' ? 'Advance received' : 'Payout received', body: '<amount> recorded to your ledger', data: { payment_id, entry_type: body.entry_type, amount: payment.amount } })`; return `sendCreated` with `{ payment, ledger: await getTransporterLedger(...) }`? keep simple `sendCreated(res, payment)`.
- `GET /outstanding`: validate query; `sendOk(res, await getOutstandingAging(orgId, query.as_of_date))`.
- `GET /daybook`: validate query; compute defaults from/to current UTC month if omitted; call getDayBook; return `sendOk(res, { rows, totals }, meta)` — **shape**: `sendOk(res, { rows: result.rows, totals: result.totals }, result.meta)`.

`src/lib/pagination.ts` exports `PaginationMeta`? If not exported, define structural type `{ page,limit,total,totalPages }` locally (do not edit pagination if unsure).

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
