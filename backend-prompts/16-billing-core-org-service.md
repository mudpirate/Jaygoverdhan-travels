# Prompt 16 — Org Service + Billing Core (TBB, Standard, Monthly Consolidated, Payment Allocation)

Read conventions, `src/db/schema/core.ts`, `parties-master.ts`, `shipments.ts`, `fleet.ts` (`finance-enums`), `billing-config.ts`, `src/services/sequence.service.ts`, `src/services/audit.service.ts`, `src/lib/money.ts`, `src/lib/dates.ts`, `src/lib/strings.ts`. No customer accounts exist: invoices bill a consignor/consignee snapshot.

## `src/services/org.service.ts`
- `getOrganization(organizationId: string, executor: DbClient = db)`: select `organizations` where `id = organizationId`; missing -> `NotFound('Organization not found', 'ORG_NOT_FOUND')`; return row.
- `getGpsIntegration(organizationId: string, executor: DbClient = db)`: select `gps_integrations` where `organization_id = organizationId`; missing -> `NotFound('GPS integration is not configured', 'GPS_NOT_CONFIGURED')`; return row.
- `getActiveAdmins(organizationId: string, executor: DbClient = db)`: return active `admin` users in org (`id, name, email, phone`).

## `src/modules/billing/billing.service.ts`
Types:
```ts
export interface PaymentAllocationInput {
  organizationId: string; invoiceId: string; amount: string | number; method: PaymentMethod;
  referenceNumber?: string | null; gatewayOrderId?: string | null; gatewayPaymentId?: string | null;
  gatewayPayload?: Record<string, unknown> | null; paidAt?: Date; recordedBy?: string | null;
  notes?: string | null; idempotencyKey?: string | null;
}
export interface NonInvoicePaymentInput {
  organizationId: string; partyType: 'CONSIGNOR' | 'CONSIGNEE' | 'TRANSPORTER' | 'VENDOR' | 'DRIVER';
  partyId?: string | null; partyName?: string | null; entryType: 'PAYMENT_IN' | 'PAYOUT' | 'ADVANCE' | 'REFUND';
  amount: string | number; method: PaymentMethod; referenceNumber?: string | null; paidAt?: Date;
  recordedBy?: string | null; notes?: string | null; shipmentId?: string | null; idempotencyKey?: string | null;
}
```
Export helpers:
- `computeGstBreakdown({ subtotal, gstType, gstRate }): { cgst_amount: string; sgst_amount: string; igst_amount: string; total_amount: string }`: if `gstType === 'EXEMPT'` or rate 0 -> all tax zero, total = subtotal; else `tax = mulRate(subtotal, gstRate)`; `CGST_SGST`: `cgst = roundMoney(Number(tax) / 2)` (use `toPaise` split: cgstPaise = Math.round(taxPaise/2), sgstPaise = taxPaise - cgstPaise), `IGST`: igst = tax; total = addMoney(subtotal, cgst, sgst, igst). All strings 2dp.
- `getActiveInvoiceTemplate(tx, organizationId)`: select active `invoice_templates` where org and `name = 'default'`; if none, select first active by `created_at DESC`; return row or null. Snapshot shape `{ template_id, name, version, html_content }` or null.
- `buildShipmentInvoiceDraft(tx, { organizationId, shipmentId, actorUserId, invoiceType: 'TBB' | 'STANDARD', dueDate? })` internal:
  - Load shipment by org+id `.for('update')` (callers pass tx). If missing NotFound. Check no active non-cancelled TBB/STANDARD invoice exists for this shipment (`invoice_type IN ('TBB','STANDARD') AND status <> 'CANCELLED'`); if exists throw `Conflict('An active invoice already exists for this shipment', 'INVOICE_ALREADY_EXISTS')` (TBB creation should be idempotent — see below).
  - Load `shipment_parties` for shipment where `party_type = shipment.bill_to`; missing -> `Conflict('Billing party snapshot is missing on the shipment', 'BILLING_PARTY_MISSING')`.
  - Load organization via `getOrganization(orgId, tx)`.
  - Party snapshot: `party_key = partyKeyFor(party.saved_party_id, party.name)`; `party_name = party.name`; `party_gstin = party.gstin`; `party_phone = party.phone`; `party_address = [party.address, party.city, party.state, party.pincode].filter(Boolean).join(', ')`; `party_state_code = party.state_code`; `saved_party_id = party.saved_party_id`.
  - Line: `{ description: 'Freight charges - LR ' + shipment.lr_number + ' (' + shipment.origin_city + ' to ' + shipment.destination_city + ')', lr_number: shipment.lr_number, hsn_sac: '996511', quantity: '1.00', rate: shipment.subtotal, taxable_amount: shipment.subtotal, gst_rate: shipment.gst_rate, cgst_amount: shipment.cgst_amount, sgst_amount: shipment.sgst_amount, igst_amount: shipment.igst_amount, line_total: shipment.total_amount, shipment_id: shipment.id, sort_order: 0 }`.
  - Invoice header: invoice number = `nextSequence(tx, orgId, 'INV', { prefix: org.invoice_prefix + '-', padLength: 6 })`; `invoice_type`; `shipment_id`; `party_*`; `invoice_date = toDateOnly(new Date())`; `due_date = dueDate ? toDateOnly(dueDate) : toDateOnly(addDays(new Date(), 15))`; `place_of_supply_state_code = shipment.destination_state_code`; `gst_type = shipment.gst_type`; amounts copied from shipment; `paid_amount '0.00'`; `balance_amount = shipment.total_amount`; `status 'ISSUED'`; `issued_at = now`; `notes = 'Auto-generated on TBB booking'` for TBB or null; `template_version`, `template_snapshot`; `created_by = actorUserId ?? null`.
  - Return `{ header, items }`.
- `createTbbInvoiceForShipment(tx, { organizationId, shipmentId, actorUserId? })`: load shipment by org+id `.for('update')`; if missing NotFound; if `payment_mode !== 'TBB'` -> `BadRequest('Shipment payment mode is not TBB', 'NOT_TBB_SHIPMENT')`; if active invoice for shipment exists (non-cancelled) return that existing invoice (idempotent; no duplicate). Otherwise call draft builder, insert invoice + one `invoice_items` row; audit via `writeAuditLog({ organizationId, actorUserId, action: 'invoice.tbb_auto_created', entityType: 'invoice', entityId: invoice.id, metadata: { shipment_id, invoice_number } }, tx)`; return inserted invoice.
- `createSingleInvoiceForShipment(tx, { organizationId, shipmentId, actorUserId?, dueDate? })`: draft builder type `'STANDARD'`, insert invoice + item, audit `invoice.created`, return invoice.
- `createMonthlyConsolidatedInvoice(tx, { organizationId, partyKey, month, dueDate?, actorUserId? })`:
  - Validate month via `monthRange(month)` (`start`, `end`).
  - Check existing non-cancelled monthly invoice for org+partyKey+month -> `Conflict('A consolidated invoice already exists for this party and month', 'MONTHLY_INVOICE_EXISTS')`.
  - Select candidate shipments: org; `status IN ('DELIVERED','COMPLETED')`; `COALESCE(actual_delivery_at, updated_at) >= start AND < end`; NOT EXISTS active invoice item: `NOT EXISTS (SELECT 1 FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id WHERE ii.shipment_id = shipments.id AND ii.organization_id = org AND i.status <> 'CANCELLED')`. For each, join billing party (`shipment_parties` on shipment_id and `party_type = shipments.bill_to`) and compute `partyKeyFor(saved_party_id, name) === partyKey` (filter in JS). Exclude shipments with no billing party. If none -> `Conflict('No unbilled delivered shipments found for this party in the month', 'NO_BILLABLE_SHIPMENTS')`.
  - Use first shipment's party snapshot for invoice header (party address same formatting). Build one line per shipment (description `LR <lr_number> - <origin_city> to <destination_city> (<invoice month>)`, shipment amounts copied, sort_order index).
  - Sum totals across lines with `addMoney` for `subtotal, cgst_amount, sgst_amount, igst_amount, total_amount`. `gst_type`: if `igst > 0 && cgst+sgst === 0` -> `IGST`; else if `cgst+sgst > 0` -> `CGST_SGST`; else `EXEMPT` (mixed taxes still store both columns; renderer shows all nonzero columns). `place_of_supply_state_code = party_state_code`. `invoice_type = 'MONTHLY_CONSOLIDATED'`, `consolidated_month = month`, `shipment_id = null`, `invoice_date = today`, `due_date = dueDate ? ... : +15 days`, status ISSUED, issued_at now, template snapshot. Insert header + items; audit `invoice.monthly_created` metadata `{ month, party_key, shipment_count }`; return invoice.
- `allocatePaymentToInvoice(tx, input)`:
  - Lock invoice: `SELECT ... FROM invoices WHERE id = invoiceId AND organization_id = org FOR UPDATE`; missing NotFound. If `idempotencyKey` provided: select existing payment by org+key; if found return `{ payment: existing, invoice }` (idempotent).
  - If invoice.status === 'CANCELLED' -> Conflict `INVOICE_CANCELLED`. If invoice.status === 'PAID' or balance <= 0 -> Conflict `INVOICE_ALREADY_PAID`. `amountMoney = roundMoney(input.amount)`; if toPaise(amountMoney) <= 0 -> Unprocessable. If toPaise(amountMoney) > toPaise(invoice.balance_amount) -> `Unprocessable('Payment exceeds invoice balance', 'PAYMENT_EXCEEDS_BALANCE', { balance_amount: invoice.balance_amount })`.
  - Insert `payments`: invoice_id, party_type = invoice.party_type, party_id = invoice.saved_party_id ?? null, party_name = invoice.party_name, shipment_id = invoice.shipment_id, entry_type `'PAYMENT_IN'`, amount, method, status `'SUCCESS'`, reference_number, gateway_order_id, gateway_payment_id, gateway_payload, paid_at = input.paidAt ?? new Date(), recorded_by, notes, idempotency_key; returning row.
  - `newPaid = addMoney(invoice.paid_amount, amountMoney)`; remaining = toPaise(invoice.total_amount) - toPaise(newPaid); `newBalance = remaining <= 0 ? '0.00' : fromPaise(remaining)`; `newStatus = remaining <= 0 ? 'PAID' : 'PARTIALLY_PAID'` (if `newPaid === '0.00'` impossible since amount >0); update invoice `{ paid_amount: newPaid, balance_amount: newBalance, status: newStatus, paid_at: newStatus === 'PAID' ? (input.paidAt ?? new Date()) : invoice.paid_at, updated_at: new Date() }` returning updated invoice. Return `{ payment, invoice: updated }`.
- `recordNonInvoicePayment(tx, input)`: validate amount > 0; if idempotencyKey select existing and return it; insert `payments` with invoice_id null, party_type, party_id, party_name, shipment_id, entry_type, amount rounded, method, status `'SUCCESS'`, reference_number, paid_at, recorded_by, notes, idempotency_key; returning row.
- `cancelInvoicesForShipment(tx, { organizationId, shipmentId, actorUserId? })`: select non-cancelled invoices for org + shipment_id FOR UPDATE. If any has `toPaise(paid_amount) > 0` -> throw `Conflict('Shipment has payments recorded against its invoice', 'SHIPMENT_HAS_PAID_INVOICE')`. Update each to `status 'CANCELLED'`, `cancelled_at now`, `balance_amount '0.00'`, `updated_at now`; audit `invoice.cancelled` for each metadata `{ reason: 'shipment_cancelled' }`; return cancelled rows.
- `cancelInvoice(tx, { organizationId, invoiceId, actorUserId?, reason? })`: lock invoice; if CANCELLED return; if paid_amount > 0 -> Conflict `INVOICE_HAS_PAYMENTS`; update CANCELLED/cancelled_at/balance 0; audit `invoice.cancelled`; return updated.

## Tests
`backend/tests/billing-core.test.ts` (DB integration): create temp org (state_code `09`, invoice_prefix `TST`) + admin user + saved consignor; create a shipment with `payment_mode 'TBB'`, `bill_to 'CONSIGNOR'`, party snapshot, totals (`subtotal 1000`, gst_rate 5, CGST_SGST => cgst 25, sgst 25, total 1050) plus one charge row; inside transaction call `createTbbInvoiceForShipment`; assert invoice_number `TST-000001`, total/balance `1050.00`, status `ISSUED`, one item; calling again returns same invoice; `allocatePaymentToInvoice` 500 -> `PARTIALLY_PAID`, balance `550.00`; paying 600 -> throws `PAYMENT_EXCEEDS_BALANCE`; paying 550 -> `PAID`, balance `0.00`; verify 2 payment rows. Clean up created rows in FK-safe order or delete org cascade? No cascade, delete children then parents.

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
