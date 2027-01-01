# Prompt 12 — Auth Core (Login, Refresh Rotation, Logout, Me, Change Password) + Middleware

Read conventions, Prompt 11 (`src/types/auth.ts`), `src/db/schema/core.ts`, `src/db/schema/fleet.ts` (drivers), `src/db/redis.ts`, `src/lib/crypto.ts`, `src/middleware/rate-limit.ts`. **3 roles only: admin, transporter, driver. No permission arrays, no KYC bootstrap.**

## Files

### `src/lib/password.ts`
Argon2id via `argon2`: `hashPassword(plain)` with `{ type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }`; `verifyPassword(hash, plain)` returns `false` on malformed hash, never throws.

### `src/modules/auth/tokens.ts`
- `signAccessToken(input: { userId: string; role: UserRole; familyId: string; organizationId: string; tokenVersion: number }): Promise<string>` — `jose` `SignJWT` HS256, secret `env.JWT_ACCESS_SECRET`, `iss: 'jgrl-api'`, `aud: 'jgrl-web'`, `sub: userId`, expiry `now + env.ACCESS_TOKEN_TTL_SECONDS`, claims `{ role, sid: familyId, orgId: organizationId, tv: tokenVersion }`. No secrets/passwords in JWT.
- `verifyAccessToken(token): Promise<{ sub: string; role: UserRole; sid: string; orgId: string; tv: number }>` validating signature, issuer, audience, expiry.
- `accessCookieOptions()` (`httpOnly`, `secure: env.COOKIE_SECURE`, `sameSite: 'lax'`, `path: '/'`, `maxAge: env.ACCESS_TOKEN_TTL_SECONDS * 1000`, domain if `env.COOKIE_DOMAIN`); `refreshCookieOptions()` (`path: '/api/v1/auth'`, maxAge `env.REFRESH_TOKEN_TTL_DAYS * 86400 * 1000`); `onboardingCookieOptions()` (`path: '/api/v1/auth'`, maxAge `env.ONBOARDING_TOKEN_TTL_SECONDS * 1000`); `clearAuthCookies(res)` clears `jgrl_access` (path `/`) and `jgrl_refresh` + `jgrl_onboarding` (path `/api/v1/auth`) with matching secure/sameSite/domain; `setAuthCookies(res, accessToken, refreshToken)`.

### `src/modules/auth/auth.schema.ts`
`loginBodySchema` = `{ identifier: string trim 3..255, password: string 1..128 }`; `changePasswordBodySchema` = `{ current_password: string 1..128, new_password: string 8..128 }` with refine `new_password !== current_password`.

### `src/modules/auth/auth.service.ts`
`SessionSnapshot = { sessionActive: true; userId: string; organizationId: string; role: UserRole; tokenVersion: number; status: string }`. `SESSION_CACHE_PREFIX = 'auth:session:'`.
- `toPublicUser(user)` returns `PublicUser` (never `password_hash`, `token_version`).
- `createSessionFamily(executor, user, meta: { ipAddress?: string | null; userAgent?: string | null })` -> generates `familyId = randomUUID()`, first row `id = familyId`, raw token `randomToken(64)`, `refresh_token_hash = sha256Hex(raw)`, expiry now + `REFRESH_TOKEN_TTL_DAYS` days, inserts `user_sessions` (`id`, `family_id`, `organization_id`, `user_id`, `refresh_token_hash`, `user_agent`, `ip_address`, `expires_at`); returns `{ familyId, sessionId, refreshToken, refreshExpiresAt }`.
- `issueAccessTokenForUser(user, familyId)` signs access with `user.token_version`.
- `cacheSession(familyId, snapshot)` sets JSON EX 300; `deleteSessionCache(familyIds: string[])` deletes keys.
- `buildSnapshot(user)` -> `SessionSnapshot`.
- `revokeSessionFamily(executor, familyId, reason)` updates unrevoked rows in family `revoked_at = now(), revoked_reason = reason`; `revokeAllUserSessions(executor, userId, reason): Promise<string[]>` returns all active family ids after updating `revoked_at = now(), revoked_reason = reason`.
- `getAuthSnapshot(familyId): Promise<SessionSnapshot | null>`: Redis GET parse; on miss query first active session row (`family_id = familyId AND revoked_at IS NULL AND expires_at > now()`) joined to `users`; require user exists & `status === 'ACTIVE'`; build snapshot, cache 300s, return; else null.
- `authenticateWithPassword(identifier, password)`: normalize identifier (email lowercase if contains `@`; else `normalizeIndianMobile`; if invalid return generic invalid credentials). Find user by email or phone. If missing, `password_hash` null, verify fails -> `Unauthorized('Invalid credentials', 'INVALID_CREDENTIALS')`. If `status !== 'ACTIVE'` -> `Forbidden('Account is not active', 'ACCOUNT_INACTIVE')`. Return user.
- `login(identifier, password, meta)`: authenticate; transaction: `createSessionFamily`, `UPDATE users SET last_login_at = now()`; after commit build snapshot, cache, access token; return `{ user: toPublicUser(updated), accessToken, accessTokenExpiresIn, refreshToken }`.
- `rotateRefreshToken(rawToken, meta)`:
  1. `hash = sha256Hex(rawToken)`; lock key `auth:refresh:lock:<hash>`, value `randomToken(12)`, `SET ... NX EX 10`. Not acquired -> throw `Unauthorized('Refresh already in progress', 'REFRESH_IN_PROGRESS')` (no revocation).
  2. In `try/finally` releasing lock via compare-and-delete Lua (`if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('del',KEYS[1]) else return 0 end`), run DB transaction: select session by `refresh_token_hash = hash FOR UPDATE`; load user.
     - Missing -> `Unauthorized('Invalid refresh token', 'UNAUTHENTICATED')`.
     - `revoked_at IS NOT NULL` -> **reuse detected**: update all family rows `revoked_at = now(), revoked_reason = 'REUSE_DETECTED'` where `revoked_at IS NULL`; return marker `{ outcome: 'reuse', familyId, userId, organizationId }` (do NOT throw inside tx so revocation commits).
     - Expired -> `Unauthorized('Refresh token expired', 'TOKEN_EXPIRED')`.
     - User missing/inactive -> revoke unrevoked family rows reason `ADMIN_REVOKED`; return marker `{ outcome: 'inactive', familyId }`.
     - Rotate: new raw token/hash, new session UUID, expiry now + 30 days; insert new row same `family_id`; mark old row `revoked_at = now(), revoked_reason = 'ROTATED', replaced_by_session_id = newId, last_used_at = now()`; return success data.
  3. After transaction: for `reuse` -> delete cache, `writeAuditLog({ organizationId, actorUserId: userId, action: 'auth.refresh_reuse_detected', entityType: 'user_session', entityId: familyId })`, throw `Unauthorized('Refresh token reuse detected; session revoked', 'REFRESH_TOKEN_REUSE')`. For `inactive` -> delete cache, throw `Unauthorized('Account is not active', 'ACCOUNT_INACTIVE')`. For success -> cache new snapshot, sign access token, return `{ user: toPublicUser(user), accessToken, accessTokenExpiresIn, refreshToken }`.
- `logout(rawRefreshToken?)`: if present find row by hash; if found revoke family (`revoked_at IS NULL`) reason `LOGOUT`, delete cache; never throws for missing/invalid.
- `changePassword(userId, currentPassword, newPassword)`: load user; `verifyPassword` false -> `Unprocessable('Current password is incorrect', 'INVALID_CURRENT_PASSWORD')`; hash new; transaction update `password_hash`, `token_version = token_version + 1`, `updated_at = now()`, and revoke all user sessions reason `PASSWORD_CHANGED`; after commit delete caches for returned family ids.

### `src/middleware/auth.ts`
- `requireAuth`: read `req.cookies?.[ACCESS_COOKIE]`; missing -> `Unauthorized('Authentication required', 'UNAUTHENTICATED')`. Verify token: expired -> `Unauthorized('Access token expired', 'TOKEN_EXPIRED')`; other -> `Unauthorized('Invalid access token', 'UNAUTHENTICATED')`. Load snapshot via `getAuthSnapshot(claims.sid)`; require snapshot exists, `userId === claims.sub`, role/org/tokenVersion match `claims`. On failure -> `Unauthorized('Session expired', 'TOKEN_EXPIRED')`. Set `req.auth = { userId, organizationId, role, sessionId: claims.sid, tokenVersion: claims.tv }`; next.
- `requireRole(...roles: UserRole[])`: requires `req.auth`; role not included -> `Forbidden('Insufficient role', 'FORBIDDEN')`.
- `requireDriver`: requires `req.auth` with role `driver` (else `Forbidden`); query `drivers` where `user_id = req.auth.userId AND organization_id = req.auth.organizationId AND status = 'ACTIVE'`; missing -> `Forbidden('Driver profile not found or inactive', 'DRIVER_PROFILE_NOT_FOUND')`; set `req.driver = { id, organizationId, transporterId: driver.transporter_id, mobileGpsAllowed: driver.mobile_gps_allowed }` and `req.auth.driverId = driver.id`; next.

### `src/modules/auth/auth.routes.ts` (mount at `/auth` in `src/routes/v1.ts`)
- `POST /login` with `loginLimiter` (prefix `rl:login:`, 30 / 15 min / IP). Failure key `login:fail:<sha256Hex(ip + '|' + identifier.trim().toLowerCase())>`; if counter >= 5 -> `TooManyRequests('Too many failed login attempts. Try again later.', 'TOO_MANY_ATTEMPTS')`. On `INVALID_CREDENTIALS` failure -> INCR + EXPIRE 900; on success -> DEL. Call service.login, `setAuthCookies`, `sendOk(res, { user, access_token_expires_in })`.
- `POST /refresh` with `refreshLimiter` (prefix `rl:refresh:`, 60 / 15 min / IP). Missing cookie -> `Unauthorized('Refresh token missing')`. Call rotate. If it throws `REFRESH_TOKEN_REUSE`, `TOKEN_EXPIRED`, `ACCOUNT_INACTIVE`, `REFRESH_IN_PROGRESS`? clear cookies for reuse/expired/inactive (also `INVALID` maybe not); set cookies on success; return `{ user, access_token_expires_in }`.
- `POST /logout`: no auth guard; read refresh cookie, call `logout`, `clearAuthCookies(res)`, `sendNoContent(res)`.
- `POST /change-password`: `requireAuth`, `changePasswordLimiter` (prefix `rl:changepwd:`, 10 / 15 min / IP), validate, call `changePassword(req.auth.userId, ...)`, `clearAuthCookies(res)`, `sendNoContent(res)`.
- `GET /me`: `requireAuth`. Load user (by `req.auth.userId`, org), organization (`id, name, slug, default_language, state, state_code`), and if role `driver` load driver row (`id, transporter_id, mobile_gps_allowed, status, license_number, license_expiry_date, city`). Return:
```
{
  user: toPublicUser(user),
  organization: { id, name, slug, default_language },
  driver: driverProfileOrNull,
  bootstrap: {
    role,
    dashboard_path: role === 'admin' ? '/admin' : '/' + role,
    phone_verified: Boolean(user.phone_verified_at),
    profile_complete: role === 'transporter' ? Boolean(user.company_name) : true
  }
}
```
No password/token fields. For a driver with `driverProfile === null`, still return 200 with `driver: null` and `profile_complete: false` (requireDriver will 403 on driver portal routes).

## Tests
`backend/tests/auth.test.ts`: create/cleanup test org + user directly via DB (email `auth-test-<uuid>@example.com`, unique phone, Argon2id hash, role `admin`); use `supertest.agent(createApp())` with `Origin: http://localhost:3000`; assert login sets cookies + `/me` 200; refresh rotates, then replaying old refresh cookie (manually set) returns 401 `REFRESH_TOKEN_REUSE`; fresh login works; logout clears session. Clean up by org id.

## Finish
Mount auth router in `src/routes/v1.ts`. Run `npm run typecheck` and `npm test`. Report files/results.
