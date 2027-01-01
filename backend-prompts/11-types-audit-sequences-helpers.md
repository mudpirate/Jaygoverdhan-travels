# Prompt 11 — Domain Types, Audit Service, Sequence Allocator, String/HTML Helpers

Read conventions, `src/db/schema/core.ts`, `src/db/client.ts`, `src/lib/crypto.ts`, `src/lib/errors.ts`, `src/lib/logger.ts`.

## `backend/src/types/auth.ts`
```ts
export type UserRole = 'admin' | 'transporter' | 'driver';
export interface AuthContext {
  userId: string; organizationId: string; role: UserRole; sessionId: string; tokenVersion: number; driverId?: string;
}
export interface DriverContext { id: string; organizationId: string; transporterId: string | null; mobileGpsAllowed: boolean; }
```
Also export `type PublicUser = { id: string; name: string; email: string; phone: string | null; role: UserRole; organization_id: string; company_name: string | null; city: string | null; status: string; phone_verified_at: Date | null; created_at: Date }`.

## `backend/src/services/audit.service.ts`
```ts
export interface AuditInput {
  organizationId: string; actorUserId?: string | null; action: string; entityType: string;
  entityId?: string | number | null; metadata?: Record<string, unknown>;
  ipAddress?: string | null; requestId?: string | null;
}
export async function writeAuditLog(input: AuditInput, executor: DbClient = db): Promise<void>
export async function auditFromRequest(req: Request, input: Omit<AuditInput, 'organizationId' | 'actorUserId' | 'ipAddress' | 'requestId'>): Promise<void>
```
`writeAuditLog` inserts into `audit_logs` (`entityId` stringified or null, `metadata` default `{}`) and **never throws**: catch and `logger.error({ err }, 'audit log write failed')`. `auditFromRequest` no-ops without `req.auth`; otherwise uses `req.auth.organizationId`, `req.auth.userId`, `req.ip`, `req.requestId`.

## `backend/src/services/sequence.service.ts`
```ts
export interface SequenceOptions { prefix?: string; padLength?: number; }
export async function nextSequence(executor: DbClient, organizationId: string, key: string, options?: SequenceOptions): Promise<string>
```
Inside the caller's transaction/executor:
1. `INSERT INTO sequences (organization_id, key, prefix, current_value, pad_length) VALUES (org, key, options?.prefix ?? '', 0, options?.padLength ?? 6) ON CONFLICT (organization_id, key) DO NOTHING`.
2. `SELECT * FROM sequences WHERE organization_id = org AND key = key FOR UPDATE`.
3. `next = current_value + 1`; effective prefix = `options?.prefix ?? row.prefix`; effective pad = `options?.padLength ?? row.pad_length`.
4. `UPDATE sequences SET current_value = next, prefix = effectivePrefix, pad_length = effectivePad, updated_at = now() WHERE id = row.id`.
5. Return `` `${effectivePrefix}${String(next).padStart(effectivePad, '0')}` ``.
Use Drizzle query builder + `.for('update')`. Callers needing atomic multi-step work always pass a `tx`.

## `backend/src/lib/strings.ts`
- `normalizeEmail(value: string): string` trim + lowercase.
- `normalizeIndianMobile(value: string): string | null`: strip non-digits; if 12 digits starting `91`, drop `91`; return the 10 digits iff `/^[6-9]\d{9}$/`, else null.
- `normalizeRegistrationNumber(value: string): string`: uppercase, remove spaces and hyphens.
- `normalizeAadhaar(value: string): string | null`: trim, remove spaces and hyphens only; return the value iff `/^[2-9]\d{11}$/` (12 digits, does not start with 0/1), else null. Never log the input or output.
- `normalizeGpsImei(value: string): string`: strip non-digits (`\D`), return digits string (may be empty).
- `normalizeGpsSimNumber(value: string): string`: strip non-digits (`\D`), return digits string (may be empty).
- `normalizeGpsIccid(value: string): string`: uppercase, strip anything outside `[A-Z0-9]`, return string (may be empty).
- `maskAadhaar(last4: string): string` -> `XXXX XXXX 1234`.
- `maskRegistrationNumber(value: string): string`: normalize then first 2 + `****` + last 2 (`UP****34`; if length < 4 return `****`).
- `maskPhone(value: string): string`: first 2 + `******` + last 2 (if length < 4 return `****`).
- `normalizeGstin(value: string): string`: uppercase trim.
- `partyKeyFor(savedPartyId: string | null | undefined, partyName: string): string`: `saved:<uuid>` when id present, else `name:` + lowercase trimmed collapsed-whitespace name.
- `toTitleCase(value: string): string`.

## `backend/src/lib/html.ts`
- `escapeHtml(value: unknown): string`: escapes `& < > " '`.
- `renderHtmlTemplate(template: string, data: Record<string, string | number | null | undefined>): string`: replace `{{key}}` tokens with HTML-escaped values; unknown keys become empty string; trim whitespace in key names.

## Tests
`backend/tests/core-utils.test.ts` (Vitest): unit tests for mobile normalization, registration normalization, `normalizeAadhaar` (valid 12-digit starting 2-9 accepted; 11 digits, letters, starting 0/1 rejected; spaces/hyphens stripped), `normalizeGpsImei`/`normalizeGpsSimNumber` (non-digits stripped), `normalizeGpsIccid` (uppercased alphanumeric), masking, party key, `renderHtmlTemplate`; integration test for `nextSequence` when `DATABASE_URL` is set: create temp org, call `nextSequence(tx, orgId, 'TEST_SEQ', { prefix: 'T-', padLength: 4 })` twice -> `T-0001`, `T-0002`, then clean up rows (`sequences`/`organizations`). Skip DB test cleanly if `process.env.DATABASE_URL` is undefined.

## Finish
Run `npm run typecheck` and `npm test`. Report files and results.
