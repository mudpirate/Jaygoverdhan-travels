# Prompt 13 — Transporter OTP Onboarding (OTP-Saving Flow)

Read conventions, Prompt 12 auth files, `src/db/schema/core.ts`, `src/db/redis.ts`, `src/lib/crypto.ts`, `src/lib/strings.ts`, `src/middleware/rate-limit.ts`. **Only new transporter self-registration uses OTP. Never create customer/other-role onboarding.**

## Files

### `src/modules/auth/sms.provider.ts`
```ts
export interface SmsProvider { sendOtp(phone: string, code: string): Promise<void>; }
```
- `mockSmsProvider`: logs with `logger.info({ phone: maskPhone(phone), provider: 'mock' }, 'mock SMS OTP generated')` — **never log the raw OTP in production**; in non-production only, log `{ otp: code, phone: maskPhone(phone) }`. Keep a `Map<string, string>` of phone -> last code ONLY when `env.NODE_ENV === 'test'`, exported as `getLastMockOtpForTest(phone: string): string | undefined` (not used by app code; tests only).
- `msg91SmsProvider`: `POST https://control.msg91.com/api/v5/flow/` with headers `authkey: env.MSG91_AUTH_KEY`, `Content-Type: application/json`, body `{ template_id: env.MSG91_TEMPLATE_ID, sender: env.MSG91_SENDER_ID, short_url: '0', recipients: [{ mobiles: '91' + phone, VAR1: code }] }`. If response not ok, log status (not body secrets) and throw `ServiceUnavailable('Unable to send OTP right now', 'SMS_PROVIDER_UNAVAILABLE')`. If MSG91 env vars are missing, throw at send time with the same error (log configuration issue).
- `export const smsProvider: SmsProvider = env.SMS_PROVIDER === 'msg91' ? msg91SmsProvider : mockSmsProvider`.

### `src/modules/auth/otp.schema.ts`
- `otpRequestBodySchema`: `{ phone: z.string().trim() }` (normalize mobile inside handler; invalid -> 422 `VALIDATION_ERROR` with path `phone`).
- `otpVerifyBodySchema`: `{ phone: z.string().trim(), otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits') }`.
- `completeOnboardingBodySchema`: `{ name: z.string().trim().min(2).max(150), email: z.string().trim().email().max(255), password: z.string().min(8).max(128), company_name: z.string().trim().min(2).max(200), city: z.string().trim().max(100).optional() }`.

### `src/modules/auth/otp.service.ts`
Constants: `OTP_BUDGET_KEY = 'otp_budget_used'`; helpers `otpCodeKey(phone) = 'otp:code:' + phone`, `otpCooldownKey(phone) = 'otp:cooldown:' + phone`, `otpDailyKey(phone) = 'otp:daily:' + phone + ':' + new Date().toISOString().slice(0, 10)`.
Functions:
- `requestOtp(phoneInput: string): Promise<{ expires_in_seconds: number; resend_after_seconds: number }>`:
  1. `phone = normalizeIndianMobile(phoneInput)`; null -> `Unprocessable('Enter a valid 10-digit Indian mobile number')` details path `phone`.
  2. Look up `users` by `phone` (any org). If found -> `Conflict('Account already exists for this mobile. Please log in with email and password.', 'USE_PASSWORD_LOGIN')`. Do not send OTP.
  3. Budget check: `used = Number(await redis.get(OTP_BUDGET_KEY) ?? 0)`; if `used >= env.OTP_GLOBAL_BUDGET` -> `ServiceUnavailable('OTP service limit reached. Please try again later.', 'OTP_BUDGET_EXHAUSTED')`.
  4. Daily phone cap: `daily = Number(await redis.get(otpDailyKey(phone)) ?? 0)`; if `daily >= env.OTP_DAILY_PER_PHONE` -> `TooManyRequests('Daily OTP limit reached for this number', 'OTP_DAILY_LIMIT_REACHED')`.
  5. Cooldown: `SET otp:cooldown:<phone> '1' NX EX env.OTP_COOLDOWN_SECONDS`; if null -> get `PTTL` -> `TooManyRequests('Please wait before requesting another OTP', 'OTP_COOLDOWN', { retry_after_seconds })`.
  6. **Re-check budget atomically before spending:** `const count = await redis.incr(OTP_BUDGET_KEY)`; if `count > env.OTP_GLOBAL_BUDGET` -> `DECR`, delete cooldown, throw `OTP_BUDGET_EXHAUSTED`. If `count === env.OTP_ALERT_THRESHOLD` or `count === env.OTP_GLOBAL_BUDGET`: `logger.error({ otp_budget_used: count, alert_threshold: env.OTP_ALERT_THRESHOLD, global_budget: env.OTP_GLOBAL_BUDGET }, 'OTP budget alert threshold reached')`; also set `otp:budget:alerted:<YYYY-MM-DD>` NX EX 86400 and write an `audit_logs` row with `organization_id` = first organization id (null if none) action `otp.budget_alert` metadata `{ otp_budget_used, threshold, budget }` (if no organization exists, skip audit row; never fail request).
  7. Daily increment (`INCR`, set `EXPIRE 86400` on first); if > `OTP_DAILY_PER_PHONE` -> rollback (`DECR` budget, delete cooldown, `DECR` daily) and throw `OTP_DAILY_LIMIT_REACHED`.
  8. `code = randomNumericCode(6)`; `hash = sha256Hex(code)`; `redis.set(otpCodeKey(phone), JSON.stringify({ hash, attempts: 0 }), 'EX', env.OTP_TTL_SECONDS)`.
  9. `await smsProvider.sendOtp(phone, code)`; on failure rollback budget (`DECR`), daily (`DECR`), delete cooldown, delete OTP code, rethrow.
  10. Return `{ expires_in_seconds: env.OTP_TTL_SECONDS, resend_after_seconds: env.OTP_COOLDOWN_SECONDS }`.
- `verifyOtp(phoneInput: string, otp: string): Promise<{ onboardingToken: string; expiresIn: number }>`:
  1. Normalize phone (same error). `raw = await redis.get(otpCodeKey(phone))`; if null -> `Unprocessable('OTP expired or not requested', 'OTP_EXPIRED')`.
  2. Parse `{ hash, attempts }`; if `attempts >= env.OTP_MAX_VERIFY_ATTEMPTS` -> delete key, throw `TooManyRequests('Maximum OTP attempts exceeded. Request a new OTP.', 'OTP_MAX_ATTEMPTS_EXCEEDED')`.
  3. Compare `constantTimeEqual(hash, sha256Hex(otp))`. If false: increment attempts, save with remaining TTL via `SET ... KEEPTTL` (use `redis.set(key, JSON.stringify({ hash, attempts: attempts + 1 }), 'KEEPTTL')`; if remaining attempts <= 0 delete key and throw `TooManyRequests('Maximum OTP attempts exceeded. Request a new OTP.', 'OTP_MAX_ATTEMPTS_EXCEEDED')`); else throw `Unprocessable('Invalid OTP', 'INVALID_OTP', { attempts_remaining: env.OTP_MAX_VERIFY_ATTEMPTS - (attempts + 1) })`.
  4. On success `DEL otpCodeKey(phone)`. Re-check user by phone exists -> `Conflict(..., 'USE_PASSWORD_LOGIN')` (race guard).
  5. Create onboarding token: `jti = randomUUID()`; `redis.set('onboarding:' + jti, JSON.stringify({ phone, role: 'transporter' }), 'EX', env.ONBOARDING_TOKEN_TTL_SECONDS)`; sign `jose` `SignJWT({ scope: 'onboarding', phone, role: 'transporter' })` HS256 with `env.JWT_ACCESS_SECRET`, `iss: 'jgrl-api'`, `aud: 'jgrl-web'`, `jti`, expiry `env.ONBOARDING_TOKEN_TTL_SECONDS`. Return `{ onboardingToken, expiresIn }`.
- `verifyOnboardingToken(token: string): Promise<{ jti: string; phone: string }>`: verify JWT (`jose.jwtVerify` with issuer/audience, secret); require payload `scope === 'onboarding'`, `role === 'transporter'`, string `jti`/`phone`; verify Redis `onboarding:<jti>` exists and JSON phone matches; otherwise `Unauthorized('Onboarding session expired. Verify OTP again.', 'ONBOARDING_TOKEN_INVALID')`.
- `completeOnboarding(token: string, input: CompleteOnboardingInput)`:
  - `{ jti, phone } = verifyOnboardingToken(token)`; `email = normalizeEmail(input.email)`; check existing user by email -> `Conflict('Email is already registered', 'EMAIL_TAKEN')`; existing by phone -> `Conflict('Account already exists for this mobile. Please log in.', 'USE_PASSWORD_LOGIN')`.
  - `passwordHash = await hashPassword(input.password)`.
  - Run `db.transaction`: re-check inside tx email/phone conflicts (query by normalized values), insert `users` `{ organization_id: defaultOrgId, role: 'transporter', name, email, phone, password_hash, company_name, city: input.city ?? null, status: 'ACTIVE', phone_verified_at: new Date() }`. Determine `defaultOrgId`: select first organization ordered by `created_at ASC` (single-tenant deployment; admin seed creates it). If no organization exists -> `ServiceUnavailable('Organization is not initialized. Run seed:admin.', 'ORG_NOT_INITIALIZED')`. Use `createSessionFamily(tx, user, meta)`; update `last_login_at = now()`. Return user/session.
  - After commit: `DEL onboarding:<jti>` (single-use); `clear onboarding cookie` in route; cache snapshot, sign access token. Return `{ user: toPublicUser(user), accessToken, refreshToken, accessTokenExpiresIn }`.
  - If transaction throws unique violation (Postgres 23505), map to 409 (email/phone re-check message) and **do not delete** onboarding Redis key.
- Export helper `consumeOnboardingKey(jti)`? not needed.

### `src/modules/auth/otp.routes.ts` (mount at `/auth` in `src/routes/v1.ts`, after auth router or before — no path conflicts)
Rate limiters: `otpRequestLimiter` prefix `rl:otp:req:` 10/hour/IP; `otpVerifyLimiter` prefix `rl:otp:verify:` 30/15min/IP; `onboardingLimiter` prefix `rl:onboarding:` 20/15min/IP.
- `POST /otp/request`: limiter, validate body, `const result = await requestOtp(body.phone)`, `sendOk(res, { sent: true, ...result })`.
- `POST /otp/verify`: limiter, validate body, `const { onboardingToken, expiresIn } = await verifyOtp(phone, otp)`; `res.cookie(ONBOARDING_COOKIE, onboardingToken, onboardingCookieOptions())`; `sendOk(res, { verified: true, expires_in: expiresIn })` (do not return raw token in JSON; cookie is HttpOnly).
- `POST /complete-onboarding`: limiter, read `req.cookies[ONBOARDING_COOKIE]`; missing -> `Unauthorized('Onboarding session missing. Verify OTP again.', 'ONBOARDING_TOKEN_INVALID')`; validate body; call `completeOnboarding(token, req.validated.body)`; `clear` onboarding cookie (`res.clearCookie(ONBOARDING_COOKIE, { ...onboardingCookieOptions(), maxAge: undefined })` or helper `clearOnboardingCookie(res)` exported from tokens.ts — add that helper in this prompt if missing); `setAuthCookies(res, accessToken, refreshToken)`; `sendCreated(res, { user, access_token_expires_in: accessTokenExpiresIn })`.

## Tests
`backend/tests/otp-onboarding.test.ts`: use unique test phone `9xxxxxxxxx` and email; POST `/api/v1/auth/otp/request` with Origin -> 200; `getLastMockOtpForTest(phone)` (only defined in test env) -> POST `/otp/verify` with agent -> 200 and onboarding cookie set; POST `/complete-onboarding` -> 201 and auth cookies set, `/me` returns role `transporter` + `phone_verified: true`; then POST `/otp/request` for same phone -> 409 `USE_PASSWORD_LOGIN`; cleanup created user/session/org? Only delete test user, sessions, and Redis keys (`otp:*` for phone, onboarding key); keep pre-existing org. Also test wrong OTP increments attempts and 6th attempt returns 429 `OTP_MAX_ATTEMPTS_EXCEEDED` (clean keys before).

## Finish
Run `npm run typecheck` and `npm test`. Report results.
