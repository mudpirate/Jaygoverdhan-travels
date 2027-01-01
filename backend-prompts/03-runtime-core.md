# Prompt 03 — Runtime Core (DB, Redis, Errors, Validation, Storage, App, Health, Queues)

Read `01-SHARED-CONVENTIONS.md` and Prompt 02 files. Create the runtime foundation. No business tables/routes yet.

## Files to create

### `backend/src/types/express.d.ts`
Augment `Express.Request`: `auth?: { userId: string; organizationId: string; role: 'admin' | 'transporter' | 'driver'; sessionId: string; tokenVersion: number; driverId?: string }`, `driver?: { id: string; organizationId: string; transporterId: string | null; mobileGpsAllowed: boolean }`, `requestId: string`, `rawBody?: Buffer`, `validated: { body: any; query: any; params: any }`. Add `pino-http` declaration merge if needed so `req.log` is typed (pino-http already augments `http.IncomingMessage`; confirm `req.log` compiles).

### `backend/src/db/client.ts`
- `pg.Pool` with `connectionString: env.DATABASE_URL`, `max: env.DB_POOL_MAX`, `idleTimeoutMillis: 30_000`, `connectionTimeoutMillis: 5_000`, `allowExitOnIdle: false`.
- `pool.on('error', err => logger.error({ err }, 'pg pool error'))`.
- `export const db = drizzle(pool);` (no schema import needed; all queries use explicit tables).
- `export type DbClient = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];`
- `export async function withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>` calling `db.transaction(tx => fn(tx))`.
- `export async function closeDb(): Promise<void>` calls `pool.end()`.

### `backend/src/db/redis.ts`
- `export const redis = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: 3, enableReadyCheck: true, lazyConnect: false })`; log `error` events; do not crash process on transient errors.
- `export function createRedisConnection(): IORedis { return new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true }) }`.
- `export async function closeRedis(): Promise<void>` closes shared `redis`.

### `backend/src/lib/errors.ts`
`AppError extends Error` with `status: number`, `code: string`, `details?: unknown`, `expose = true`. Subclasses: `BadRequest` 400 `BAD_REQUEST`, `Unauthorized` 401 `UNAUTHENTICATED`, `Forbidden` 403 `FORBIDDEN`, `NotFound` 404 `NOT_FOUND`, `Conflict` 409 `CONFLICT`, `Unprocessable` 422 `VALIDATION_ERROR`, `TooManyRequests` 429 `RATE_LIMITED`, `ServiceUnavailable` 503 `SERVICE_UNAVAILABLE`. Constructor accepts optional custom code override: `new Conflict('SHIPMENT_ALREADY_ASSIGNED', '...')` style is NOT used; signature is `(message: string, code?: string, details?: unknown)`.

### `backend/src/lib/http.ts`
- `sendOk(res, data, meta?)` -> 200 `{ success: true, data, ...(meta ? { meta } : {}), requestId: res.locals.requestId }`.
- `sendCreated(res, data)` -> 201 envelope.
- `sendAccepted(res, data)` -> 202 envelope.
- `sendNoContent(res)` -> 204 empty.
- `sendHtml(res, html)` -> 200 `text/html; charset=utf-8`; `sendFileStream(res, stream, contentType, downloadName?)` sets `Content-Type`, `Content-Disposition` (`inline` by default, `attachment` if `downloadName`), pipes stream and handles stream error (destroy response).
- `parseUuidParam(value: unknown, name = 'id'): string` throws `Unprocessable` if not UUID.

### `backend/src/lib/crypto.ts`
- `randomToken(bytes = 32): string` base64url; `randomNumericCode(digits = 6): string` using `crypto.randomInt(0, 10)` per digit; `sha256Hex(value: string): string`; `constantTimeEqual(a: string, b: string): boolean` compares SHA-256 hex buffers with `timingSafeEqual` after length check; `hmacSha256Hex(secret: string, payload: string | Buffer): string`; `safeCompareHex(a: string, b: string): boolean` for equal-length hex signatures.

### `backend/src/lib/money.ts`
Export `toPaise(value: string | number): number` (string decimal parser, supports up to 2 decimals after rounding half-up at 3rd decimal), `fromPaise(paise: number): string` (`"1234.50"`, negative supported), `roundMoney(value: string | number): string`, `addMoney(...values: Array<string|number>): string`, `subMoney(a, b): string`, `mulRate(amount: string|number, ratePercent: string|number): string` (amount × rate ÷ 100, rounded half-up to paise), `formatInr(value): string` (`₹1,234.50` via `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`). Use integer paise arithmetic; never store floats.

### `backend/src/lib/dates.ts`
`monthRange(month: string): { start: Date; end: Date }` validating `YYYY-MM` (UTC half-open, throws `Unprocessable` on bad format); `addDays(date: Date, days: number): Date`; `addHours(date, hours)`; `toDateOnly(date: Date): string` (`YYYY-MM-DD` UTC); `isValidMonth(value: string): boolean`; `previousMonth(month: string): string`.

### `backend/src/lib/pagination.ts`
Zod `paginationQuerySchema = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) })`; `buildMeta(total: number, page: number, limit: number)` -> `{ page, limit, total, totalPages: Math.ceil(total / limit) }`; `offsetOf(page, limit)`.

### `backend/src/middleware/request-context.ts`
- `requestIdMiddleware`: use `X-Request-Id` if `/^[A-Za-z0-9_-]{8,64}$/` else `randomUUID()`; assign `req.requestId`, `res.locals.requestId`, set response header `X-Request-Id`.
- `httpLogger`: `pinoHttp({ logger, genReqId: req => req.requestId, customLogLevel: (_req, res, err) => err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info', autoLogging: { ignore: req => req.url === '/health' || req.url === '/ready' }, serializers: { req: req => ({ method: req.method, url: req.url, requestId: req.raw?.requestId }), res: res => ({ statusCode: res.statusCode }) } })`.

### `backend/src/middleware/validate.ts`
`validate(schemas: { body?: ZodTypeAny; query?: ZodTypeAny; params?: ZodTypeAny })` returns async middleware: parse each provided part (params/query/body or `{}`), on `ZodError` throw `Unprocessable('Validation failed', 'VALIDATION_ERROR', error.issues.map(i => ({ path: i.path.join('.'), message: i.message })))`; assign `req.validated = { body, query, params }`. Cast parsed values to `any` only there.

### `backend/src/middleware/rate-limit.ts`
`createRateLimiter({ prefix, windowMs, limit, keyGenerator?, message? })` uses `rateLimit` from `express-rate-limit` with `store: new RedisStore({ prefix, sendCommand: (...args: string[]) => redis.call(args[0] as string, ...args.slice(1)) as Promise<any> })`, `standardHeaders: 'draft-7'`, `legacyHeaders: false`, `keyGenerator: keyGenerator ?? (req => req.ip ?? 'unknown')`, handler throws `TooManyRequests(message ?? 'Too many requests', 'RATE_LIMITED')`. Export `globalApiLimiter = createRateLimiter({ prefix: 'rl:global:', windowMs: 15*60*1000, limit: 600 })`. TypeScript: if `express-rate-limit` v7 store typings complain, cast store minimally without `any` leaking to callers.

### `backend/src/middleware/origin-check.ts`
Skip if method is `GET`, `HEAD`, `OPTIONS`; skip paths starting `/api/v1/webhooks/`, `/health`, `/ready`. Determine origin: `Origin` header, else origin of `Referer` header (via `new URL`). If missing or not in `env.CORS_ORIGINS` (also allow `env.PUBLIC_APP_URL` origin), throw `Forbidden('Request origin not allowed', 'CSRF_ORIGIN_REJECTED')`.

### `backend/src/middleware/error-handler.ts`
- `notFoundHandler(req, res)` throws/responds envelope 404 `NOT_FOUND` `Route not found` with requestId.
- `errorHandler(err, req, res, _next)`:
  - `AppError` -> status, code, message, details.
  - `ZodError` -> 422 `VALIDATION_ERROR`.
  - multer `MulterError`: `LIMIT_FILE_SIZE` -> 413 `PAYLOAD_TOO_LARGE`, others -> 422 `VALIDATION_ERROR`.
  - Postgres error codes: `23505` -> 409 `CONFLICT` message "Resource already exists" (details constraint name only in non-production); `23503` -> 409 `CONFLICT` "Referenced record is missing or in use"; `23514` -> 422 `VALIDATION_ERROR` "Constraint violation"; `22P02` -> 422 `VALIDATION_ERROR` "Invalid input format".
  - Otherwise log `req.log?.error({ err }, 'unhandled error')` and return 500 `INTERNAL_ERROR` `Internal server error` (never leak stack).
  - If headers already sent, delegate to default Express handler (`next(err)`).
  - Response shape exactly per conventions.

### Storage + upload
- `src/storage/types.ts`: `StorageAdapter` interface `{ put(key, buffer, contentType): Promise<void>; getStream(key): Promise<Readable>; getBuffer(key): Promise<Buffer>; delete(key): Promise<void>; exists(key): Promise<boolean>; stat(key): Promise<{ size: number } | null> }`.
- `src/storage/local.storage.ts`: `LocalStorageAdapter(root: string)`. `put`: resolve key safely under root (`path.resolve(root, key)`, reject if outside root or key empty/absolute/contains `..`), mkdir recursive, atomic write to temp file then rename. `getStream`: `createReadStream`, missing file -> throw `NotFound('File not found', 'FILE_NOT_FOUND')`. `getBuffer`, `delete` (ignore ENOENT), `exists`, `stat`.
- `src/storage/index.ts`: select adapter by `env.STORAGE_DRIVER` (only `local` now; unknown driver fails at startup in env schema: add `z.enum(['local']).default('local')`), export `storage`, `StorageAdapter` type.
- `src/middleware/upload.ts`: `multer({ storage: multer.memoryStorage(), limits: { fileSize: env.STORAGE_MAX_UPLOAD_MB * 1024 * 1024, files: 8 }, fileFilter })`. `imageUpload` allows `image/jpeg`, `image/png`, `image/webp`; `documentUpload` allows those plus `application/pdf`. On rejected type call `cb(new Unprocessable('Unsupported file type', 'INVALID_FILE_TYPE'))`. Export both Multer instances and `ALLOWED_IMAGE_TYPES`, `ALLOWED_DOCUMENT_TYPES`.

### `src/jobs/queues.ts`
- `QUEUE_NAMES = { gpsIngest: 'gps-ingest', notifications: 'notifications', maintenance: 'maintenance', reports: 'reports' } as const`.
- `queueConnection = createRedisConnection()`.
- Create and export `gpsIngestQueue`, `notificationsQueue`, `maintenanceQueue`, `reportsQueue` with `connection: queueConnection` and defaultJobOptions `{ removeOnComplete: { count: 1000 }, removeOnFail: { count: 5000 } }`.
- `closeQueues(): Promise<void>` closes all queues then `queueConnection.quit()`.
- Note for connections: `queueConnection` is created on import; attach error logger.

### `src/routes/v1.ts`, `src/app.ts`, `src/server.ts`
- `routes/v1.ts`: `export const apiRouter = Router();` (empty for now; later prompts mount routers here). Default export not required; app imports `{ apiRouter }`.
- `health.routes.ts` under `src/modules/health/health.routes.ts`: exports `healthRouter`. `GET /health` -> 200 `{ status: 'ok', uptime_seconds: Math.floor(process.uptime()), timestamp: new Date().toISOString() }` (no envelope). `GET /ready` -> check `SELECT 1` via pool and `redis.ping() === 'PONG'`; 200 `{ status: 'ready', checks: { postgres: 'ok', redis: 'ok' } }`; on failure 503 `{ status: 'not_ready', checks: { postgres: 'ok'|'error', redis: 'ok'|'error' } }`.
- `app.ts`: build and export `createApp()` (and `export const app = createApp()`? export function only; server/tests call it). Setup: `app.disable('x-powered-by')`; `app.set('trust proxy', env.TRUST_PROXY)`; `helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } })`; `cors({ origin: (origin, cb) => { if (!origin || env.CORS_ORIGINS.includes(origin)) return cb(null, true); cb(new Forbidden('Origin not allowed', 'CORS_ORIGIN_REJECTED')); }, credentials: true, methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'] })`; `express.json({ limit: '1mb', verify: (req, _res, buf) => { (req as Request).rawBody = Buffer.from(buf); } })`; `express.urlencoded({ extended: false, limit: '1mb' })`; `cookieParser()`; `requestIdMiddleware`; `httpLogger`; mount `/health` and `/ready` via `healthRouter`; `app.use('/api', globalApiLimiter)`; `app.use('/api', originCheck)` BEFORE routers (webhooks excluded inside middleware); `app.use('/api/v1', apiRouter)`; `app.use(notFoundHandler)`; `app.use(errorHandler)`. Export default app? Export `createApp`.
- `server.ts`: create HTTP server from `createApp()`, listen on `env.PORT` logging URL. Graceful shutdown on `SIGTERM`/`SIGINT`: log, `server.close()` wait (promisified), then `closeQueues()`, `closeRedis()`, `closeDb()`, exit 0; force exit after 10s timer; handle `unhandledRejection`/`uncaughtException` logging. (Socket.IO attach comes later.)
- `tests/health.test.ts`: supertest `createApp()` checks `GET /health` 200 and `GET /ready` 200 (requires local Postgres/Redis from env). Add `tests/helpers.ts` with `TEST_ORIGIN = 'http://localhost:3000'`.

## Acceptance
`npm run typecheck` and `npm test` pass. `GET /health` and `/ready` return expected JSON. No business tables/routes exist yet.
