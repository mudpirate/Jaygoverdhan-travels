# Prompt 38 — Transporter Portal: Trip Sheets/Settlements, Ledger, PODs, Support, Notifications

Read conventions, `src/db/schema/trips-payroll.ts`, `shipments.ts`, `operations.ts` (`pods`), `billing-config.ts` (`support_tickets`, `ticket_messages`), `core.ts` (`notifications`, `users`), `fleet.ts` (`trucks`), `src/modules/ledger/ledger.service.ts` (`getTransporterLedger`), `src/modules/trips/trips.service.ts` (`loadTripDetail`), `src/services/sequence.service.ts`, `src/services/notification.service.ts`, `src/services/audit.service.ts`, `src/lib/files.ts`, `src/storage/index.ts`, `src/middleware/upload.ts` (`documentUpload`), `src/lib/http.ts` (`sendFileStream`). **All ownership checks: `transporter_id = req.auth.userId` or trucks owned by `req.auth.userId`; foreign rows return 404.** Guard `requireAuth`, `requireRole('transporter')` on every route. Mount routers under `/transporter/*` in `src/routes/v1.ts`.

## 1. Trip Sheets & Settlements — `/api/v1/transporter/trips` (`src/modules/transporter/trips.routes.ts`)
Read-only; transporters view trips for trucks they own (`truck_id IN (select id from trucks where organization_id = org AND transporter_id = userId)`) OR `trip_sheets.trip_type = 'TRANSPORTER'` + truck ownership. Simpler scope predicate: join `trucks` on `trip_sheets.truck_id = trucks.id` where `trucks.transporter_id = userId` (a transporter trip must reference own truck; trips with null truck not visible). Schemas: list query `{ page, limit, status?: OPEN|CLOSED|SETTLED, date_from?, date_to? (start_date), search? (trip_number, origin_city, destination_city) }`; `uuidParamSchema`.
Routes:
- `GET /`: org + own truck scope; filters/search; join truck registration, driver name, shipment lr/tracking; order start_date desc nulls last, created_at desc; paginate rows + meta. Include settlement fields (`settlement_amount`, `status`, `settled_at`) and summary totals? rows enough.
- `GET /:id`: load trip via `loadTripDetail(db, orgId, id)`; then verify truck ownership: if `!trip.truck_id` or truck.transporter_id !== userId -> 404 `TRIP_NOT_FOUND`. Return detail sanitized: remove internal admin notes? Include settlement_status/notes? Include advances/expenses lists with receipt flags only, not internal `receipt_key`; `loadTripDetail` already returns receipt_url admin path — replace or omit receipt URLs for transporter; return `advances`, `expenses` (with `has_receipt: Boolean(receipt_key)` and `receipt_url: null`), summary `{ total_advances, approved_expenses, pending_expenses, settlement_amount: trip.settlement_amount ?? settlement_preview }`, trip + vehicle + driver name/phone (own driver) + shipment summary. Never expose `settled_by` internal id? fine omit.
- `GET /:id/settlements`: verify ownership; return `{ trip_id, trip_number, status, settlement_amount, settled_at, settlement_notes, summary: await calculateTripSettlement(db, orgId, id) }` using helper from Prompt 27 (or compute if not exported). Keep `loadTripDetail` verification.

## 2. Transporter Ledger — `/api/v1/transporter/ledger` (`src/modules/transporter/ledger.routes.ts`)
Guard transporter. Schemas: `ledgerQuerySchema = { date_from?: YYYY-MM-DD, date_to?: YYYY-MM-DD }` validate `date_from <= date_to` if both.
Routes:
- `GET /`: call `getTransporterLedger(orgId, req.auth.userId, { dateFrom: date_from, dateTo: date_to })`; return `sendOk(res, ledger)` (includes transporter summary, period, opening_balance, entries with running balance, total_credit, total_debit, closing_balance).
- `GET /summary`: call `getTransporterLedger(orgId, req.auth.userId)` (no date filters) and return `{ transporter, opening_balance: '0.00'? use result.opening_balance, total_credit, total_debit, closing_balance, periods? }` simplest return `{ total_credit, total_debit, balance_payable: closing_balance, transporter }` plus recent_entries latest 10. Reuse same service, no duplicated SQL.

## 3. POD Viewing — `/api/v1/transporter/pods` (`src/modules/transporter/pods.routes.ts`)
Transporter may view PODs for shipments assigned to own trucks (assignment not REJECTED/CANCELLED). Guard transporter.
Schemas: list `{ page, limit, status?: PENDING|APPROVED|REJECTED, shipment_id?, date_from?, date_to? }`; params id uuid.
Routes:
- `GET /`: query pods org where EXISTS assignment on pod.shipment_id joined trucks with `trucks.transporter_id = userId AND trucks.organization_id = org AND assignment.status NOT IN ('REJECTED','CANCELLED')`; join shipment lr/tracking; filters; paginate ordered created_at desc; map rows `photo_url: '/api/v1/transporter/pods/<id>/photo'`, never `photo_key`; include shipment status + `status`, dates.
- `GET /:id`: verify pod org + own assignment predicate (same EXISTS); missing/forbidden -> 404 `POD_NOT_FOUND`; return pod metadata + shipment summary + `photo_url`.
- `GET /:id/photo`: verify own scope; missing key -> 404 `PHOTO_NOT_FOUND`; `storage.getStream(photo_key)` -> `sendFileStream(res, stream, pod.content_type ?? contentTypeForKey(photo_key))`. Private, authenticated streaming only.

## 4. Support Tickets — `/api/v1/transporter/support-tickets` (`src/modules/transporter/support.routes.ts`)
Guard transporter. Tickets visible only where `organization_id = org AND created_by = req.auth.userId`. Admin/internal messages with `is_internal = true` must never be returned to transporter.
Schemas: list `{ page,limit,status?,priority?,search? }`; create `{ subject: string 2..200, category?: string max80, priority?: LOW|MEDIUM|HIGH default MEDIUM, message: string min1..5000 }` (JSON or multipart? support create JSON; allow optional attachment only on reply); reply multipart fields `{ message: string 1..5000 }` + optional file via `documentUpload.single('attachment')`; params ids uuid.
Routes:
- `GET /`: org tickets created_by = userId; filters; search ticket_number/subject; paginate ordered created_at desc; include last message preview? optional skip.
- `POST /`: tx: `ticket_number = nextSequence(tx, orgId, 'TICKET', { prefix: 'TKT-', padLength: 6 })`; insert ticket org, ticket_number, created_by userId, subject, category, priority, status OPEN; insert ticket_message `{ organization_id, ticket_id, sender_id: req.auth.userId, message, is_internal: false }`; audit `support_ticket.created`; after insert notify admins via `createAdminNotifications({ organizationId, type: 'SUPPORT_TICKET_CREATED', title: 'New support ticket', body: 'Ticket <number>: <subject>', data: { ticket_id, ticket_number } }, { executor: tx })`; return 201 ticket detail (messages visible only non-internal).
- `GET /:id`: verify ticket org + created_by userId else 404 `SUPPORT_TICKET_NOT_FOUND`; load messages where `is_internal = false` ordered created_at asc; return ticket + messages (each with `attachment_url: attachment_key ? '/api/v1/transporter/support-tickets/<ticketId>/messages/<messageId>/attachment' : null`, never key).
- `POST /:id/messages`: `documentUpload.single('attachment')`; validate multipart body `{ message }`; verify own ticket; if ticket.status === 'CLOSED' -> `Conflict('Ticket is closed', 'TICKET_CLOSED')`; if ticket.status === 'RESOLVED'? allow reopen? keep status unchanged or set IN_PROGRESS; if file store `support/<orgId>/<ticketId>/<uuid>.<ext>`, insert ticket_message sender_id userId, is_internal false, attachment_key; update ticket `updated_at = now`, if status OPEN/RESOLVED set status `IN_PROGRESS`? Keep simple: leave status unless CLOSED; actually if RESOLVED and transporter replies, set status `IN_PROGRESS`, closed_at null. Audit `support_ticket.message_added`; notify admins type `SUPPORT_TICKET_REPLY` title `'Support ticket reply'` body `'Reply on ticket <number>'` data `{ ticket_id, ticket_number, message_id }` executor tx; return 201 message with attachment_url.
- `GET /:id/messages/:messageId/attachment`: verify own ticket; load message where org+ticket_id+message row and `is_internal = false`; if no attachment_key -> 404 `ATTACHMENT_NOT_FOUND`; stream with contentTypeForKey.
- `POST /:id/close`: verify own ticket; if already CLOSED return current; set status CLOSED, closed_at now, updated_at now; audit `support_ticket.closed`; return updated ticket.

## 5. Notifications — `/api/v1/transporter/notifications` (`src/modules/transporter/notifications.routes.ts`)
Guard transporter. Own rows `organization_id = org AND user_id = req.auth.userId`.
Routes:
- `GET /`: query `{ page, limit, unread_only?: z.coerce.boolean() }`; paginate ordered created_at desc; return rows + meta.
- `GET /unread-count`: `sendOk(res, { unread_count })`.
- `POST /:id/read`: update own notification set read_at = now; if none 404 `NOTIFICATION_NOT_FOUND`; return updated.
- `POST /read-all`: mark all own unread read; return `{ updated: count }`.

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
