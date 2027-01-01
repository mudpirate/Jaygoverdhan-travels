# Prompt 35 — Admin Notifications, Support Tickets, Org Settings, GPS Settings/Token Rotation, Audit Logs

Read conventions, `src/db/schema/core.ts` (`notifications`, `audit_logs`, `users`, `organizations`), `billing-config.ts` (`support_tickets`, `ticket_messages`, `gps_integrations`), `src/services/org.service.ts`, `src/services/audit.service.ts`, `src/services/notification.service.ts`, `src/services/sequence.service.ts`, `src/lib/crypto.ts` (`sha256Hex`, `randomToken`), `src/lib/files.ts`, `src/lib/strings.ts`, `src/storage/index.ts`, `src/middleware/upload.ts` (`documentUpload`), `src/routes/v1.ts`. Admin role only. Mount routers at `/admin/notifications`, `/admin/support-tickets`, `/admin/settings`, `/admin/audit-logs`.

## 1. Admin Notifications — `/api/v1/admin/notifications` (`src/modules/notifications/admin-notifications.routes.ts`)
Guard `requireAuth`, `requireRole('admin')`. Queries operate on `notifications` where `organization_id = orgId AND user_id = req.auth.userId`.
Schemas: list query `{ page,limit,unread_only?: z.coerce.boolean() }`; `uuidParamSchema`.
Routes:
- `GET /`: filter org+user; if unread_only `read_at IS NULL`; order created_at desc; paginate; return rows + meta.
- `GET /unread-count`: count where org+user+read_at null; return `sendOk(res, { unread_count: count })`.
- `POST /:id/read`: validate params; update where org+user+id set `read_at = now` returning row; if none -> 404 `NOTIFICATION_NOT_FOUND`; return updated.
- `POST /read-all`: update all org+user unread set `read_at = now`; return `sendOk(res, { updated: count })` (use `.returning({ id })` length).
- `DELETE /:id`: delete org+user+id; if none 404; 204.

## 2. Admin Support Tickets — `/api/v1/admin/support-tickets` (`src/modules/support/admin-support-tickets.routes.ts`)
Guard admin. Schemas (`support.schema.ts`):
- list query: pagination + `status? OPEN|IN_PROGRESS|RESOLVED|CLOSED`, `priority? LOW|MEDIUM|HIGH`, `category? string`, `created_by? uuid`, `search?` (ticket_number, subject), `date_from?`/`date_to?` on created_at.
- `createTicketBodySchema = { subject: string 2..200, category?: string max80, priority?: enum default MEDIUM, message: string min1 max5000, created_for_user_id?: uuid, is_internal?: boolean }` (admin may open ticket on behalf of an org user; if omitted ticket created_by = admin).
- `updateTicketBodySchema = { status?: enum, priority?: enum, category?: string max80, assigned_to?: uuid | null }`.
- `replyBodySchema = { message: string min1 max5000, is_internal?: boolean default false }`.
- params id uuid.
Routes:
- `GET /`: org tickets; filters; search `or(ilike(ticket_number,...), ilike(subject,...))`; join creator user name/email/role; paginate ordered created_at desc. Include `message_count` via subquery optional.
- `POST /`: tx: if created_for_user_id verify user org exists else 404 `USER_NOT_FOUND`; `ticket_number = nextSequence(tx, orgId, 'TICKET', { prefix: 'TKT-', padLength: 6 })`; insert ticket status OPEN, created_by = created_for_user_id ?? actor; insert first ticket_message sender_id = req.auth.userId? Wait FK sender_id users; if on behalf, sender is admin actor still, ticket.created_by target user; message sender_id = actor, `is_internal: body.is_internal ?? false`; audit `support_ticket.created` metadata `{ ticket_number }`; notify ticket creator if different from actor via `createNotification({ organizationId, userId: ticket.created_by, type: 'SUPPORT_TICKET_CREATED', title: 'Support ticket created', body: 'Ticket <number>: <subject>', data: { ticket_id } }, { executor: tx })`; return 201 detail.
- `GET /:id`: org ticket + messages ordered created_at asc (include attachments metadata `attachment_url: '/api/v1/admin/support-tickets/'+ticketId+'/messages/'+messageId+'/attachment'` when key present, never `attachment_key`); join creator + sender names/roles; 404 `SUPPORT_TICKET_NOT_FOUND`.
- `POST /:id/update` or `PUT /:id`: validate update; tx lock ticket org+id; verify assignee if provided org user; if status changes to CLOSED set `closed_at = now`; if reopened from closed set `closed_at = null`; update priority/category/assigned_to/status, updated_at; audit `support_ticket.updated` metadata changes; return detail. Notify creator on status change to RESOLVED/CLOSED? optional; include `createNotification` type `SUPPORT_TICKET_UPDATED` to creator if creator != actor.
- `POST /:id/messages`: middleware `documentUpload.single('attachment')`; fields from multipart strings: use body schema `{ message: string min1 max5000, is_internal?: z.preprocess(v => v === 'true' || v === true, z.boolean()).default(false) }`. Verify ticket org; if ticket CLOSED -> `Conflict('Ticket is closed', 'TICKET_CLOSED')`; if file: key `support/<orgId>/<ticketId>/<uuid>.<ext>`, store, insert message with `attachment_key`, `sender_id = actor`, `is_internal`; if no file still insert; update ticket updated_at; audit `support_ticket.message_added`; notify creator if sender != creator && !is_internal type `SUPPORT_TICKET_REPLY`. Return 201 message with `attachment_url`.
- `GET /:id/messages/:messageId/attachment`: verify ticket org + message belongs ticket; if no attachment_key -> 404 `ATTACHMENT_NOT_FOUND`; stream with `contentTypeForKey` via `sendFileStream`.
- `POST /:id/close`: optional shortcut; call update status CLOSED via service.

## 3. Org Settings — `/api/v1/admin/settings` (`src/modules/settings/settings.routes.ts`)
Guard admin.
Schemas:
- `updateOrgSettingsBodySchema`: all optional but refine at least one: `name? string 2..200`, `legal_name? string max200`, `gstin? string regex ^[0-9A-Z]{15}$ optional or empty->null via preprocess`, `pan? regex ^[A-Z]{5}[0-9]{4}[A-Z]$`, `address? string max500`, `city? string max100`, `state? string max100`, `state_code? string length2`, `pincode? regex PINCODE_REGEX`, `phone? string max20`, `email? email`, `bank_account_name? max200`, `bank_account_number? max40`, `bank_ifsc? regex ^[A-Z]{4}0[A-Z0-9]{6}$`, `bank_name? max150`, `upi_id? max120`, `lr_prefix? string 1..12 alnum uppercase`, `invoice_prefix? string 1..12 alnum uppercase`, `default_language? EN|HI`, `default_gst_rate? decimal 0..100`, `feature_flags? Record<string, boolean>`. Handle empty string -> null for optional nullable fields with preprocess.
Routes:
- `GET /`: `getOrganization(orgId)`; include `gps_configured: Boolean(gps row)` maybe query `gps_integrations` org; return org sanitized (no secrets; org has none) + `gps_configured`; include `logo_url: org.logo_key ? '/api/v1/admin/settings/logo' : null` (never logo_key).
- `PUT /`: validate; normalize uppercase fields; update org updated_at; audit `org_settings.updated` metadata changed keys (never sensitive values); return updated with logo_url.
- `POST /logo`: `imageUpload.single('logo')` or `imageUpload.single('file')`? Use `imageUpload.single('logo')`; require file; mime allow jpeg/png/webp (imageUpload already filters); old key = org.logo_key; store new key `org/<orgId>/logo/<uuid>.<ext>`; tx? update org.logo_key; after commit delete old key best-effort; audit `org.logo_updated`; return `{ logo_url: '/api/v1/admin/settings/logo' }`.
- `GET /logo`: org logo_key; missing 404 `LOGO_NOT_FOUND`; stream storage with contentTypeForKey.
- `DELETE /logo`: clear key, delete old object best-effort, audit; 204.

## 4. GPS Settings & Token Rotation — `/api/v1/admin/gps` (`src/modules/settings/gps-settings.routes.ts`)
Guard admin.
Schemas:
- `updateGpsSettingsBodySchema = { fallback_timeout_seconds?: int 15..3600, default_speed_limit_kmph?: int 20..120, is_active?: boolean }` refine at least one.
- `rotateTokenBodySchema = { token: z.string().trim().min(16).max(128).optional() }` default `{}` (if omitted generate `randomToken(24)`).
Routes:
- `GET /`: load `gps_integrations` org (if missing -> `NotFound('GPS integration is not configured', 'GPS_NOT_CONFIGURED')`); return `{ provider, token_last_four, fallback_timeout_seconds, default_speed_limit_kmph, is_active, rotated_at, webhook_url: '/api/v1/webhooks/gps' }` **never `token_hash`**.
- `PUT /`: validate; load row org (missing 404 `GPS_NOT_CONFIGURED`); update fields + updated_at; audit `gps_settings.updated` metadata changed keys; return same sanitized.
- `POST /rotate-token`: validate body; `rawToken = body.token ?? randomToken(24)`; `hash = sha256Hex(rawToken)`; ensure hash unique among other org rows (query `gps_integrations` where token_hash=hash and organization_id <> org -> `Conflict('Token hash is already in use', 'GPS_TOKEN_IN_USE')`); load row org or 404; update `token_hash: hash`, `token_last_four: rawToken.slice(-4)`, `rotated_at: now`, `updated_at: now`; audit `gps_token.rotated` metadata `{ token_last_four }` (never token/hash); return `sendOk(res, { token: rawToken, token_last_four: rawToken.slice(-4), rotated_at, message: 'Store this token securely; it will not be shown again.' })`. Never log raw token.

## 5. Audit Logs — `/api/v1/admin/audit-logs` (`src/modules/audit/audit-logs.routes.ts`)
Guard admin. Read-only org-scoped.
Schemas: `auditListQuerySchema`: pagination + `action? string`, `entity_type? string`, `entity_id? string`, `actor_user_id? uuid`, `date_from?`/`date_to?` (created_at UTC dates).
Routes:
- `GET /`: where org; filters exact except action/entity_type allow ilike? Use exact `action`, `entity_type` and ilike partial for action if contains `%`? Keep exact filters plus `action` ilike prefix: `ilike(audit_logs.action, action + '%')`; entity_type exact; entity_id exact; actor; date bounds `>= date_from 00:00Z`, `< date_to+1d`. Left join actor users for `actor_name`, `actor_email` (null if deleted). Order created_at desc, id desc; paginate; return rows + meta.
- `GET /:id`: org row join actor; 404 `AUDIT_LOG_NOT_FOUND`; return row.
Never delete/modify audit logs.

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
