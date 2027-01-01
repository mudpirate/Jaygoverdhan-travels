# Prompt 14 — Password Reset (Email Link, No OTP) + `seed:admin` CLI

Read conventions, Prompt 12 auth service, `src/db/schema/core.ts`, `src/db/schema/billing-config.ts` (`gps_integrations`), `src/config/env.ts`. No SMS OTP in this prompt.

## Files

### `src/services/mail.provider.ts`
```ts
export interface MailProvider { sendPasswordReset(to: string, name: string, resetUrl: string): Promise<void>; }
```
- `mockMailProvider`: logs `logger.info({ to: maskedEmail, provider: 'mock' }, 'mock password reset email')`; in non-production logs reset URL (contains token only in mock); when `env.NODE_ENV === 'test'`, store last reset URL per email and export `getLastMockResetUrlForTest(email): string | undefined` (tests only).
- `resendMailProvider`: `POST https://api.resend.com/emails` with `Authorization: Bearer ${env.RESEND_API_KEY}`, JSON `{ from: env.MAIL_FROM, to: [to], subject: 'Reset your Jay Govardhan Road Lines password', html: ... }` where html includes the reset link and expiry minutes; missing key or non-ok response -> log status and throw `ServiceUnavailable('Unable to send email right now', 'MAIL_PROVIDER_UNAVAILABLE')`.
- `export const mailProvider: MailProvider = env.MAIL_PROVIDER === 'resend' ? resendMailProvider : mockMailProvider`.

### `src/modules/auth/password-reset.service.ts` + routes in `src/modules/auth/password-reset.routes.ts` (mount at `/auth` in `src/routes/v1.ts`)
Schemas in `auth.schema.ts` (append): `passwordResetRequestBodySchema = { email: z.string().trim().email().max(255) }`; `passwordResetConfirmBodySchema = { token: z.string().min(20).max(200), new_password: z.string().min(8).max(128) }`.
Service functions:
- `requestPasswordReset(emailInput)`: null-safe; normalize email. Per-email throttle: Redis key `pwdreset:req:<sha256Hex(email)>`; `INCR`, set `EXPIRE 3600` on first; if count > 3 return silently (still 202, do not send). Find active user by email (org any). If not found return. Generate `raw = randomToken(32)`, `hash = sha256Hex(raw)`, `redis.set('pwdreset:' + hash, userId, 'EX', env.PASSWORD_RESET_TTL_SECONDS)`. Build `resetUrl = env.PUBLIC_APP_URL.replace(/\/$/, '') + '/reset-password?token=' + encodeURIComponent(raw)`. Call `mailProvider.sendPasswordReset(user.email, user.name, resetUrl)`; catch and log error (never expose). Return void. Never log raw token in production.
- `confirmPasswordReset(token, newPassword)`: `hash = sha256Hex(token)`; `userId = await redis.get('pwdreset:' + hash)`; if null -> `BadRequest('Reset link is invalid or expired', 'RESET_TOKEN_INVALID')`. Load active user; if missing -> `BadRequest(..., 'RESET_TOKEN_INVALID')`. Hash new password; transaction: update `users` set `password_hash`, `token_version = token_version + 1`, `updated_at = now()`; `revokeAllUserSessions(tx, userId, 'PASSWORD_RESET')`. After commit: `DEL pwdreset:<hash>`, delete session caches for returned family ids, `writeAuditLog({ organizationId: user.organization_id, actorUserId: userId, action: 'auth.password_reset_completed', entityType: 'user', entityId: userId })`. Return void.
Routes:
- `POST /password-reset/request`: rate limiter prefix `rl:pwdreset:req:` 10/hour/IP; validate; call service (swallow provider errors inside service); always `sendAccepted(res, { message: 'If an account exists for that email, a reset link has been sent.' })`.
- `POST /password-reset/confirm`: rate limiter prefix `rl:pwdreset:confirm:` 20/15min/IP; validate; call service; `clearAuthCookies(res)`; `sendNoContent(res)`.

### `src/db/seeds/admin.ts` (run by `npm run seed:admin`)
- Import `dotenv/config`? `env.ts` loads dotenv in non-production; seed uses `env`. Use `pool`/`db` from `src/db/client.ts`, `hashPassword`, `sha256Hex`, `normalizeEmail`, `normalizeIndianMobile`, `logger`.
- In `db.transaction`:
  1. **Organization:** select by `slug = env.ORG_SLUG`. If missing, insert with `{ slug, name: env.ORG_NAME, legal_name: env.ORG_LEGAL_NAME, gstin: env.ORG_GSTIN || null, pan: env.ORG_PAN || null, address: env.ORG_ADDRESS || null, city: env.ORG_CITY || null, state: env.ORG_STATE, state_code: env.ORG_STATE_CODE, pincode: env.ORG_PINCODE || null, phone: env.ORG_PHONE || null, email: env.ORG_EMAIL || null, bank_account_name: env.ORG_BANK_ACCOUNT_NAME || null, bank_account_number: env.ORG_BANK_ACCOUNT_NUMBER || null, bank_ifsc: env.ORG_BANK_IFSC || null, bank_name: env.ORG_BANK_NAME || null, upi_id: env.ORG_UPI_ID || null, default_gst_rate: String(env.ORG_DEFAULT_GST_RATE) }`. If exists, leave admin-edited fields untouched.
  2. **Admin user:** `email = normalizeEmail(env.ADMIN_EMAIL)`; hash `env.ADMIN_PASSWORD` with Argon2id. Select user by email. If missing insert `{ organization_id: org.id, role: 'admin', name: env.ADMIN_NAME, email, phone: env.ADMIN_PHONE ? normalizeIndianMobile(env.ADMIN_PHONE) : null, password_hash, status: 'ACTIVE', phone_verified_at: new Date() }`. If exists update `{ role: 'admin', name: env.ADMIN_NAME, password_hash, status: 'ACTIVE', token_version: sql\`${users.token_version} + 1\`, updated_at: new Date() }` (keeps seed idempotent and invalidates old admin tokens). If phone normalization returns null -> throw clear config error.
  3. **GPS integration:** `tokenHash = sha256Hex(env.GPS_WEBHOOK_TOKEN)`; upsert `gps_integrations` by `organization_id`: insert `{ organization_id: org.id, provider: 'GENERIC', token_hash: tokenHash, token_last_four: env.GPS_WEBHOOK_TOKEN.slice(-4), fallback_timeout_seconds: env.GPS_FALLBACK_TIMEOUT_SECONDS, default_speed_limit_kmph: env.GPS_DEFAULT_SPEED_LIMIT_KMPH, is_active: true, rotated_at: new Date() }`; on conflict `organization_id` update token_hash, token_last_four, fallback_timeout_seconds, default_speed_limit_kmph, is_active true, rotated_at now. (Use `.onConflictDoUpdate({ target: gpsIntegrations.organization_id, set: ... })`.)
- Log `{ org_id, admin_email, gps_token_last_four }` (never password/token). Call `closeDb()` then `process.exit(0)`; on error log and `closeDb()` then `process.exit(1)`.
- Ensure `backend/package.json` has `"seed:admin": "tsx src/db/seeds/admin.ts"` (Prompt 02). No `seed:superadmin` script.

## Tests
`backend/tests/password-reset.test.ts`: create test user with known password, request reset via API with Origin, get URL via `getLastMockResetUrlForTest(email)` (only in test env), extract token, confirm new password -> 204; login with old password -> 401; login with new password -> 200; reuse same reset link -> 400 `RESET_TOKEN_INVALID`. Clean up test user/sessions & Redis key.

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
