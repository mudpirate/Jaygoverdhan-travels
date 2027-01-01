# Prompt 41 — Payment Gateway Webhook (Raw-Body HMAC, Idempotent Invoice Reconciliation)

Read conventions, `src/db/schema/billing-config.ts` (`invoices`, `payments`), `src/db/schema/finance-enums.ts`, `src/db/client.ts`, `src/modules/billing/billing.service.ts` (`allocatePaymentToInvoice`), `src/services/notification.service.ts`, `src/services/audit.service.ts`, `src/lib/crypto.ts` (`hmacSha256Hex`, `safeCompareHex`), `src/lib/errors.ts` (`AppError`), `src/lib/money.ts` (`roundMoney`, `toPaise`), `src/config/env.ts` (`PAYMENT_WEBHOOK_SECRET`, `PAYMENT_WEBHOOK_PROVIDER`), `src/middleware/validate.ts` (`validate`), `src/db/redis.ts`, `src/lib/http.ts` (`sendAccepted`), `src/app.ts` (JSON `verify` already stores `req.rawBody` Buffer). Webhook is unauthenticated by cookies and skips CSRF/origin check (`/api/v1/webhooks/*`). No customer accounts.

## 1. Webhook route `POST /api/v1/webhooks/payments` (`src/modules/webhooks/payment-webhook.routes.ts`, schema `payment-webhook.schema.ts`)
Export `paymentWebhookRouter` mounted at `/webhooks` in `src/routes/v1.ts` (final path `/api/v1/webhooks/payments`). No auth middleware.
**Route middleware order (signature BEFORE body schema validation):** `router.post('/payments', verifyPaymentSignatureMiddleware, validate({ body: paymentWebhookBodySchema }), paymentWebhookHandler)`. No handler ever reads a bare `body` variable; use `req.validated.body`.

### Step A — Raw-body HMAC verification (pure helper + middleware)
In `payment-webhook.service.ts` export:
```ts
export function verifyPaymentSignature(rawBody: Buffer | string, signature: string, secret: string): boolean
```
Implementation: normalize `provided = signature.trim().toLowerCase().replace(/^sha256=/, '')`; if `provided` is not exactly 64 lowercase hex chars return `false`; compute `expected = hmacSha256Hex(secret, rawBody)` (signature is `(secret, payload)` per Prompt 03); return `safeCompareHex(expected, provided)` (constant time). Never throw; never log signature/secret.
In `payment-webhook.routes.ts`, `verifyPaymentSignatureMiddleware`:
- Read `const signatureHeader = req.header('x-payment-signature')`; missing/empty -> `Unauthorized('Missing payment webhook signature', 'INVALID_WEBHOOK_SIGNATURE')`.
- Read `req.rawBody` (augmented `Express.Request`, Buffer); if missing or `length === 0` -> `BadRequest('Raw request body is required for signature verification', 'RAW_BODY_MISSING')`.
- Call `verifyPaymentSignature(req.rawBody, signatureHeader, env.PAYMENT_WEBHOOK_SECRET)`; if false -> `Unauthorized('Invalid payment webhook signature', 'INVALID_WEBHOOK_SIGNATURE')`; else `next()`.
Signature verification runs before body parsing/validation, so tampered/invalid requests return 401 even if payload shape is wrong.

### Step B — Validate payload (after signature verified)
`paymentWebhookBodySchema`:
```ts
z.object({
  event_id: z.string().trim().min(3).max(80).optional(),
  event_type: z.enum(['payment.success', 'payment.failed', 'refund.success']),
  invoice_id: z.string().uuid(),
  gateway_order_id: z.string().trim().max(120).optional(),
  gateway_payment_id: z.string().trim().min(3).max(120),
  amount: z.union([z.string().regex(/^\d+(\.\d{1,2})?$/), z.number().nonnegative()]),
  currency: z.string().trim().length(3).default('INR'),
  method: z.string().trim().max(30).optional(),
  paid_at: z.string().datetime({ offset: true }).optional(),
  failure_reason: z.string().max(500).optional(),
  provider_data: z.record(z.unknown()).optional(),
}).refine(v => v.currency === 'INR', { message: 'Only INR currency is supported', path: ['currency'] })
```
`validate({ body: paymentWebhookBodySchema })` throws 422 `VALIDATION_ERROR` on invalid shape. In handler: `const body = req.validated.body;`; `const paymentAmount = roundMoney(String(body.amount));` if `toPaise(paymentAmount) <= 0` throw `Unprocessable('Amount must be greater than zero', 'VALIDATION_ERROR')`.

### Step C — Event id + load invoice (before Redis dedupe)
Resolve `eventId = (req.header('x-idempotency-key') || body.event_id || '').trim()`; require length 3..80 matching `/^[A-Za-z0-9._:-]+$/` else `BadRequest('Event id or X-Idempotency-Key header is required', 'MISSING_IDEMPOTENCY_KEY')`.
Load invoice by `body.invoice_id` (global UUID lookup, no org scoping yet) from DB; if missing -> `NotFound('Invoice not found', 'INVOICE_NOT_FOUND')`. Keep full invoice row (`invoice.organization_id` used for all org-scoped writes). Unknown invoices must not consume the Redis idempotency key.

### Step D — Redis event idempotency
```ts
const idemRedisKey = 'payment:idem:' + eventId;
let ok: string | null;
try {
  ok = await redis.set(idemRedisKey, JSON.stringify({ event_type: body.event_type, invoice_id: body.invoice_id, at: new Date().toISOString() }), 'EX', 86400, 'NX');
} catch (err) {
  logger.error({ err }, 'payment idempotency redis error');
  throw new ServiceUnavailable('Payment deduplication unavailable', 'QUEUE_UNAVAILABLE');
}
if (ok !== 'OK') return sendAccepted(res, { duplicate: true, processed: false });
```
DB idempotency (`payments.idempotency_key`, partial unique `(organization_id, idempotency_key)`) is the second layer. If processing throws an **unexpected/retryable error** (DB down, unexpected exception, etc.), `await redis.del(idemRedisKey)` best-effort (catch/log) before rethrowing. Do **not** delete the key for handled business outcomes (success, duplicate, failure recorded, refund recorded, requires_review, `INVOICE_NOT_FOUND` is handled before the key is set).

### Step E — Process event (`src/modules/webhooks/payment-webhook.service.ts`)
Export `resolveWebhookPaymentMethod(provider: string, method?: string): 'CASH'|'UPI'|'BANK'|'EASEBUZZ'|'RAZORPAY'|'CHEQUE'`:
- provider lowercased: `'razorpay'` -> `'RAZORPAY'`; `'easebuzz'` -> `'EASEBUZZ'`; otherwise method lowercased includes `'upi'` -> `'UPI'`, includes `'bank'` or `'netbanking'` -> `'BANK'`, else `'UPI'`.

`gatewayPayload = { event_id: eventId, event_type: body.event_type, provider: env.PAYMENT_WEBHOOK_PROVIDER, ...(body.provider_data ?? {}) }`.

#### `payment.success`
Run `db.transaction(async (tx) => { ... })`:
1. Lock invoice: `select ... from invoices where id = invoice.id and organization_id = invoice.organization_id for update`; missing -> `NotFound('Invoice not found', 'INVOICE_NOT_FOUND')`. Keep `lockedInvoice`.
2. Duplicate check inside tx (serialized by invoice lock): `select ... from payments where organization_id = invoice.organization_id and idempotency_key = 'gateway:' + eventId limit 1`; if found return marker `{ duplicate: true, processed: true, payment_id: existing.id, invoice_id: lockedInvoice.id }` (no allocation, no audit, no notification).
3. Call `const { payment, invoice: updatedInvoice } = await allocatePaymentToInvoice(tx, { organizationId: invoice.organization_id, invoiceId: invoice.id, amount: paymentAmount, method: resolveWebhookPaymentMethod(env.PAYMENT_WEBHOOK_PROVIDER, body.method), referenceNumber: body.gateway_payment_id, gatewayOrderId: body.gateway_order_id ?? null, gatewayPaymentId: body.gateway_payment_id, gatewayPayload, paidAt: body.paid_at ? new Date(body.paid_at) : new Date(), recordedBy: null, notes: 'Payment gateway ' + env.PAYMENT_WEBHOOK_PROVIDER + ' event ' + eventId, idempotencyKey: 'gateway:' + eventId })`.
4. Audit inside tx: `writeAuditLog({ organizationId: invoice.organization_id, actorUserId: null, action: 'payment.webhook_received', entityType: 'payment', entityId: payment.id, metadata: { event_id: eventId, invoice_id: updatedInvoice.id, invoice_number: updatedInvoice.invoice_number, payment_id: payment.id, amount: paymentAmount, invoice_status: updatedInvoice.status, gateway_payment_id: body.gateway_payment_id } }, tx)` (use updated invoice status, e.g. `PARTIALLY_PAID`/`PAID`).
5. Return `{ duplicate: false, processed: true, payment_id: payment.id, invoice_id: updatedInvoice.id, invoice_number: updatedInvoice.invoice_number, invoice_status: updatedInvoice.status, amount: paymentAmount, method: payment.method }`.
After commit:
- If marker `duplicate === true`: return `sendAccepted(res, { duplicate: true, processed: true, payment_id })` (no duplicate notification/audit).
- Else call `await createAdminNotifications({ organizationId: invoice.organization_id, type: 'PAYMENT_RECEIVED', title: 'Payment received', body: paymentAmount + ' received against invoice ' + result.invoice_number + ' via ' + result.method, data: { invoice_id: result.invoice_id, invoice_number: result.invoice_number, payment_id: result.payment_id, amount: paymentAmount, method: result.method, gateway_payment_id: body.gateway_payment_id, invoice_status: result.invoice_status } }, { dispatchExternal: false })` (service never throws; wrap in try/catch anyway). Realtime emit still occurs.
- Return `sendAccepted(res, { duplicate: false, processed: true, invoice_id: result.invoice_id, invoice_number: result.invoice_number, invoice_status: result.invoice_status, payment_id: result.payment_id })` (HTTP 202).

**Success error mapping:** wrap the tx in try/catch. If caught `err instanceof AppError` and `['INVOICE_ALREADY_PAID','INVOICE_CANCELLED','PAYMENT_EXCEEDS_BALANCE'].includes(err.code)`:
- Transaction rolled back. `await writeAuditLog({ organizationId: invoice.organization_id, actorUserId: null, action: 'payment.webhook_review_required', entityType: 'invoice', entityId: invoice.id, metadata: { event_id: eventId, invoice_id: invoice.id, invoice_number: invoice.invoice_number, gateway_payment_id: body.gateway_payment_id, amount: paymentAmount, reason: err.code } })` (writeAuditLog never throws); `createAdminNotifications({ organizationId: invoice.organization_id, type: 'PAYMENT_RECONCILIATION_REQUIRED', title: 'Payment needs reconciliation', body: 'Gateway payment ' + body.gateway_payment_id + ' could not be applied to invoice ' + invoice.invoice_number + ': ' + err.message, data: { invoice_id: invoice.id, gateway_payment_id: body.gateway_payment_id, amount: paymentAmount, reason: err.code, event_id: eventId } }, { dispatchExternal: false })` catch/log.
- Return `sendAccepted(res, { duplicate: false, processed: false, requires_review: true, reason: err.code })` (keep Redis idempotency key).
Any other error: delete Redis key best-effort and rethrow.

#### `payment.failed`
Inside `db.transaction`:
1. Lock invoice row `FOR UPDATE` (same as success; missing 404). Check existing payment where `organization_id = invoice.organization_id AND idempotency_key = 'gateway-failed:' + eventId`; if exists return `{ duplicate: true, processed: true, payment_id: existing.id }` (no audit/notification).
2. Insert `payments`: `{ organization_id: invoice.organization_id, invoice_id: invoice.id, party_type: invoice.party_type, party_id: invoice.saved_party_id ?? null, party_name: invoice.party_name, shipment_id: invoice.shipment_id, entry_type: 'PAYMENT_IN', amount: paymentAmount, method: resolveWebhookPaymentMethod(env.PAYMENT_WEBHOOK_PROVIDER, body.method), status: 'FAILED', reference_number: body.gateway_payment_id, gateway_order_id: body.gateway_order_id ?? null, gateway_payment_id: body.gateway_payment_id, gateway_payload: gatewayPayload, paid_at: body.paid_at ? new Date(body.paid_at) : new Date(), recorded_by: null, notes: 'Gateway payment failed' + (body.failure_reason ? ': ' + body.failure_reason : ''), idempotency_key: 'gateway-failed:' + eventId }` returning row.
3. Audit inside tx: `payment.webhook_failed` metadata `{ event_id: eventId, invoice_id: invoice.id, payment_id: payment.id, gateway_payment_id: body.gateway_payment_id, amount: paymentAmount, failure_reason: body.failure_reason ?? null }`.
4. Notify admins inside tx: `createAdminNotifications({ organizationId: invoice.organization_id, type: 'PAYMENT_FAILED', title: 'Payment failed', body: 'Gateway payment failed for invoice ' + invoice.invoice_number, data: { invoice_id: invoice.id, payment_id: payment.id, gateway_payment_id: body.gateway_payment_id, failure_reason: body.failure_reason ?? null } }, { executor: tx, dispatchExternal: false })`.
5. Return `{ duplicate: false, processed: true, payment_id: payment.id }`. Does not change invoice. Route returns `sendAccepted(res, result)` with whatever the transaction returned (`{ duplicate: true, processed: true, payment_id }` or `{ duplicate: false, processed: true, payment_id }`).

#### `refund.success`
Inside `db.transaction`:
1. Lock invoice row `FOR UPDATE`; check existing payment where `organization_id = invoice.organization_id AND idempotency_key = 'gateway-refund:' + eventId`; if exists return `{ duplicate: true, processed: true, payment_id: existing.id }`.
2. Insert `payments`: `{ organization_id: invoice.organization_id, invoice_id: invoice.id, party_type: invoice.party_type, party_id: invoice.saved_party_id ?? null, party_name: invoice.party_name, shipment_id: invoice.shipment_id, entry_type: 'REFUND', amount: paymentAmount, method: resolveWebhookPaymentMethod(env.PAYMENT_WEBHOOK_PROVIDER, body.method), status: 'SUCCESS', reference_number: body.gateway_payment_id, gateway_order_id: body.gateway_order_id ?? null, gateway_payment_id: body.gateway_payment_id, gateway_payload: gatewayPayload, paid_at: body.paid_at ? new Date(body.paid_at) : new Date(), recorded_by: null, notes: 'Gateway refund ' + eventId, idempotency_key: 'gateway-refund:' + eventId }` returning row. **Do not mutate invoice paid_amount/balance/status automatically** (refund tracked as ledger REFUND; finance admin reconciles manually).
3. Audit inside tx: `payment.webhook_refund` metadata `{ event_id: eventId, invoice_id: invoice.id, payment_id: payment.id, amount: paymentAmount, gateway_payment_id: body.gateway_payment_id }`; notify admins inside tx: `PAYMENT_REFUNDED` title `'Payment refunded'` body `'Refund of ' + paymentAmount + ' recorded for invoice ' + invoice.invoice_number` data `{ invoice_id: invoice.id, payment_id: payment.id, gateway_payment_id: body.gateway_payment_id, amount: paymentAmount }` executor tx, dispatchExternal false.
4. Return `{ duplicate: false, processed: true, payment_id: payment.id }`; route returns `sendAccepted` with that payload (or `{ duplicate: true, processed: true, payment_id }` for duplicate).

All event branches share the route-level catch: handled results are returned normally (keep Redis key); unexpected errors delete Redis key best-effort and rethrow.

## 2. Tests `backend/tests/payment-webhook.test.ts`
- Unit: `verifyPaymentSignature(Buffer.from('{"a":1}'), hmacSha256Hex('secret', '{"a":1}'), 'secret') === true`; optional `sha256=` prefix accepted; tampered body returns false; `resolveWebhookPaymentMethod('razorpay', 'upi') === 'RAZORPAY'`, `resolveWebhookPaymentMethod('generic', 'netbanking') === 'BANK'`.
- DB integration (skip cleanly if no DB/Redis): temp org + admin + invoice (status ISSUED, total `100.00`, balance `100.00`, party snapshot) + invoice items; POST valid signed webhook `payment.success` amount `40.00` with `X-Payment-Signature` computed over exact JSON raw buffer (`hmacSha256Hex(env.PAYMENT_WEBHOOK_SECRET, raw)`) + `X-Idempotency-Key: evt-1` -> 202 processed true; invoice becomes PARTIALLY_PAID balance `60.00`, one payments row with gateway_payment_id and idempotency_key `gateway:evt-1`; repeat identical request -> 202 `duplicate: true` and still one payment row; signed wrong signature -> 401 and no payment. Cleanup FK-safe order (payments, invoice_items, invoices, user_sessions, user, org; Redis keys `payment:idem:evt-*`).
To sign exact JSON in test: compute `raw = JSON.stringify(payload)`, send `.set('Content-Type','application/json').set('X-Payment-Signature', hmacSha256Hex(env.PAYMENT_WEBHOOK_SECRET, raw)).set('X-Idempotency-Key','evt-1').send(raw)`.

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
