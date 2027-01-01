# Prompt 02 — Project Scaffold, Config, Logger, Docker, Nginx, Backups

Create the `backend/` project skeleton. Do not create business routes or DB tables yet. Read `01-SHARED-CONVENTIONS.md`.

## Files to create

### `backend/package.json`
- `"name": "jgrl-backend"`, `"private": true`, `"type": "module"`, `"engines": { "node": ">=22" }`.
- Dependencies: `express` ^5.1.0, `helmet` ^8.1.0, `cors` ^2.8.5, `cookie-parser` ^1.4.7, `express-rate-limit` ^7.5.0, `rate-limit-redis` ^4.2.0, `ioredis` ^5.6.1, `bullmq` ^5.52.0, `socket.io` ^4.8.1, `@socket.io/redis-adapter` ^8.3.0, `@socket.io/redis-emitter` ^5.1.0, `drizzle-orm` ^0.44.2, `pg` ^8.16.0, `zod` ^3.25.0, `jose` ^6.0.11, `argon2` ^0.43.0, `pino` ^9.7.0, `pino-http` ^10.4.0, `multer` ^2.0.0, `dotenv` ^16.5.0, `@asteasolutions/zod-to-openapi` ^7.3.0, `swagger-ui-express` ^5.0.1.
- Dev dependencies: `typescript` ^5.8.3, `tsx` ^4.19.4, `drizzle-kit` ^0.31.1, `vitest` ^3.2.3, `supertest` ^7.1.1, `@types/node` ^22.15.0, `@types/express` ^5.0.1, `@types/pg` ^8.15.0, `@types/cookie-parser` ^1.4.8, `@types/cors` ^2.8.17, `@types/multer` ^2.0.0, `@types/supertest` ^6.0.3, `@types/swagger-ui-express` ^4.1.8.
- Scripts:
  - `dev`: `tsx watch src/server.ts`
  - `build`: `tsc -p tsconfig.json`
  - `start`: `node dist/server.js`
  - `worker:dev`: `tsx watch src/worker.ts`
  - `worker`: `node dist/worker.js`
  - `typecheck`: `tsc --noEmit`
  - `test`: `vitest run`
  - `test:watch`: `vitest`
  - `db:generate`: `drizzle-kit generate`
  - `db:migrate`: `tsx src/db/migrate.ts`
  - `db:migrate:prod`: `node dist/db/migrate.js`
  - `seed:admin`: `tsx src/db/seeds/admin.ts`
  - `openapi:generate`: `tsx src/docs/generate-openapi.ts`

### `backend/tsconfig.json`
`target ES2022`, `module NodeNext`, `moduleResolution NodeNext`, `strict true`, `noUncheckedIndexedAccess true`, `esModuleInterop true`, `skipLibCheck true`, `resolveJsonModule true`, `outDir dist`, `rootDir src`, `types ["node"]`, `include ["src/**/*.ts", "tests/**/*.ts"]`. Check `allowImportingTsExtensions` is not needed (imports use `.js`).

### `backend/drizzle.config.ts`
Reads `DATABASE_URL` from `.env` via `dotenv/config`; `schema: './src/db/schema/index.ts'`, `out: './drizzle'`, `dialect: 'postgresql'`, `dbCredentials: { url: process.env.DATABASE_URL! }`, `strict: true`, `verbose: true`.

### `backend/vitest.config.ts`
`test.globals = true`, `environment = 'node'`, `include ['tests/**/*.test.ts']`, `setupFiles ['tests/setup.ts']`, `pool: 'forks'`, `poolOptions.forks.singleFork = true` (sequential DB tests). Create `tests/setup.ts` loading `.env.test` if present and setting `NODE_ENV=test`; no tests yet.

### `backend/.env.example` and `backend/.env.test.example`
Include every variable below with safe local defaults:
```
NODE_ENV=development
PORT=4000
API_BASE_PATH=/api/v1
APP_NAME=Jay Govardhan Road Lines
PUBLIC_APP_URL=http://localhost:3000
CORS_ORIGINS=http://localhost:3000,http://localhost:4173
TRUST_PROXY=1
LOG_LEVEL=info

DATABASE_URL=postgresql://jgrl:jgrl_dev_password@localhost:5432/jgrl
POSTGRES_USER=jgrl
POSTGRES_PASSWORD=jgrl_dev_password
POSTGRES_DB=jgrl
DB_POOL_MAX=20

REDIS_URL=redis://localhost:6379

JWT_ACCESS_SECRET=change-me-to-at-least-32-random-characters
ACCESS_TOKEN_TTL_SECONDS=900
REFRESH_TOKEN_TTL_DAYS=30
ONBOARDING_TOKEN_TTL_SECONDS=900
PASSWORD_RESET_TTL_SECONDS=900
COOKIE_SECURE=false
COOKIE_DOMAIN=

OTP_COOLDOWN_SECONDS=60
OTP_DAILY_PER_PHONE=3
OTP_GLOBAL_BUDGET=200
OTP_ALERT_THRESHOLD=150
OTP_TTL_SECONDS=300
OTP_MAX_VERIFY_ATTEMPTS=5
SMS_PROVIDER=mock
MSG91_AUTH_KEY=
MSG91_SENDER_ID=
MSG91_TEMPLATE_ID=

MAIL_PROVIDER=mock
MAIL_FROM=no-reply@jaygovardhan.in
RESEND_API_KEY=

STORAGE_DRIVER=local
STORAGE_LOCAL_ROOT=./storage
STORAGE_MAX_UPLOAD_MB=10

ADMIN_NAME=Admin
ADMIN_EMAIL=admin@jaygovardhan.in
ADMIN_PASSWORD=ChangeMe@12345
ADMIN_PHONE=9876543210
ORG_SLUG=jgrl
ORG_NAME=Jay Govardhan Road Lines
ORG_LEGAL_NAME=Jay Govardhan Road Lines
ORG_GSTIN=
ORG_PAN=
ORG_ADDRESS=
ORG_CITY=
ORG_STATE=Uttar Pradesh
ORG_STATE_CODE=09
ORG_PINCODE=
ORG_PHONE=
ORG_EMAIL=
ORG_BANK_ACCOUNT_NAME=
ORG_BANK_ACCOUNT_NUMBER=
ORG_BANK_IFSC=
ORG_BANK_NAME=
ORG_UPI_ID=
ORG_DEFAULT_GST_RATE=5

GPS_WEBHOOK_TOKEN=dev-gps-webhook-token-change-me
GPS_FALLBACK_TIMEOUT_SECONDS=90
GPS_DEFAULT_SPEED_LIMIT_KMPH=60
GEOFENCE_OFD_PROGRESS_PCT=90
GEOFENCE_DEST_RADIUS_KM=50
GPS_DB_THROTTLE_SECONDS=60
DRIVER_GPS_MIN_INTERVAL_SECONDS=10
GPS_OVERSPEED_ALERT_COOLDOWN_SECONDS=900
OTP_ALERT_LOG_LEVEL=warn

# Aadhaar verification (driver + vehicle owner) before assignment.
# mock = fixed OTP 123456 for local/tests, never production; api_sathi = real provider.
# API Sathi JSON contract (paths configured below, header x-api-key: API_SATHI_API_KEY):
#   POST send-otp path   body { aadhaar_number, consent: true }
#                        -> { reference_id, masked_phone?, expires_in_seconds? }
#   POST verify-otp path body { reference_id, otp }
#                        -> { verified, provider_reference?, name?, message? }
# For a real API Sathi account set AADHAAR_PROVIDER=api_sathi and fill base URL/key/paths.
AADHAAR_PROVIDER=mock
API_SATHI_BASE_URL=
API_SATHI_API_KEY=
API_SATHI_AADHAAR_SEND_OTP_PATH=/aadhaar/otp/send
API_SATHI_AADHAAR_VERIFY_OTP_PATH=/aadhaar/otp/verify
API_SATHI_TIMEOUT_MS=15000
AADHAAR_OTP_TTL_SECONDS=600
AADHAAR_OTP_MAX_VERIFY_ATTEMPTS=5
AADHAAR_SEND_COOLDOWN_SECONDS=60

PAYMENT_WEBHOOK_SECRET=dev-payment-webhook-secret
PAYMENT_WEBHOOK_PROVIDER=generic

NOTIFICATION_PROVIDER=mock
NOTIFICATION_WEBHOOK_URL=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_ACCESS_TOKEN=

EDD_AUTO_EXTEND_HOURS=24
EDD_AUTO_EXTEND_MAX_COUNT=3
DOC_EXPIRY_ALERT_DAYS=30
SALARY_CRON=0 2 1 * *
BACKUP_DIR=/backups
BACKUP_RETENTION_DAYS=14
```
`.env.test.example` uses `DATABASE_URL=postgresql://jgrl:jgrl_dev_password@localhost:5432/jgrl_test`, `REDIS_URL=redis://localhost:6379/1`, `NODE_ENV=test`, mock providers (`SMS_PROVIDER=mock`, `MAIL_PROVIDER=mock`, `AADHAAR_PROVIDER=mock`, `NOTIFICATION_PROVIDER=mock`).

### `backend/src/config/env.ts`
- Load `dotenv/config` only when `NODE_ENV !== 'production'` (Docker injects env in production).
- Zod schema validating all variables above with types, defaults matching `.env.example`, and refinements: `JWT_ACCESS_SECRET` min 32 chars; `CORS_ORIGINS` transform comma list into `string[]` (trim, filter empty); `COOKIE_SECURE` coerced boolean; `COOKIE_DOMAIN` optional string -> `undefined`; numbers coerced with sensible min/max; `ORG_DEFAULT_GST_RATE` number default 5; `SALARY_CRON` string; `AADHAAR_PROVIDER` enum `['mock','api_sathi']` default `'mock'`; `API_SATHI_BASE_URL` and `API_SATHI_API_KEY` treat empty string as `undefined` (optional); `API_SATHI_AADHAAR_SEND_OTP_PATH` and `API_SATHI_AADHAAR_VERIFY_OTP_PATH` default to the paths above (must start with `/`); `API_SATHI_TIMEOUT_MS` int 1000..60000 default 15000; `AADHAAR_OTP_TTL_SECONDS` int 60..3600 default 600; `AADHAAR_OTP_MAX_VERIFY_ATTEMPTS` int 1..10 default 5; `AADHAAR_SEND_COOLDOWN_SECONDS` int 0..3600 default 60; `superRefine`: when `AADHAAR_PROVIDER === 'api_sathi'` require `API_SATHI_BASE_URL` (valid URL) and `API_SATHI_API_KEY` (min 8 chars) with issues on `API_SATHI_BASE_URL`/`API_SATHI_API_KEY`.
- Export `const env = parsed.data` typed and `type Env = typeof env`. On failure print flattened field errors and `process.exit(1)`.
- Add derived `isProduction`, `isTest`, `isDevelopment` booleans.

### `backend/src/config/constants.ts`
Export `ACCESS_COOKIE = 'jgrl_access'`, `REFRESH_COOKIE = 'jgrl_refresh'`, `ONBOARDING_COOKIE = 'jgrl_onboarding'`, `REFRESH_COOKIE_PATH = '/api/v1/auth'`, `BCRYPT_FREE_ARGON2_OPTIONS`? No — export `ARGON2_OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }` in `src/lib/crypto.ts` later. Constants only: cookie names/paths, `DEFAULT_PAGE_SIZE=20`, `MAX_PAGE_SIZE=100`, `TRUCK_REGISTRATION_REGEX` (Indian format loose: `^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$` after stripping spaces/hyphens; expose `normalizeRegistrationNumber` in `lib/strings.ts`? Do not create strings helper now; keep regex only), `INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/`, `PINCODE_REGEX = /^[1-9][0-9]{5}$/`, `GSTIN_REGEX`, `PAN_REGEX`, `IFSC_REGEX`.

### `backend/src/lib/logger.ts`
Pino JSON logger, level `env.LOG_LEVEL`, base `{ service: env.APP_NAME, env: env.NODE_ENV }`, redact paths `req.headers.authorization`, `req.headers.cookie`, `res.headers["set-cookie"]`, `*.password`, `*.otp`, `*.token`, `*.refresh_token`, `*.onboardingToken`, `*.aadhaar_number`, `*.aadhaarNumber`, `*.aadhaar_hash`, `*.aadhaarHash`, `*.aadhaar_reference`, `*.aadhaar_last4`, `*.owner_aadhaar_hash`, `*.owner_aadhaar_reference`, `*.owner_aadhaar_last4`, `*.gps_imei`, `*.gps_sim_number`, `*.gps_sim_iccid`, `*.api_sathi_api_key`, `*.API_SATHI_API_KEY`. Export `logger`. Custom code must never log raw Aadhaar, Aadhaar OTPs, Aadhaar hashes/references, tracker SIMs/ICCIDs/IMEIs or API keys.

### `.gitignore` additions (`backend/.gitignore`)
`node_modules/`, `dist/`, `.env`, `.env.*` (keep `.env.example` and `.env.test.example`), `storage/`, `coverage/`, `backups/`, `*.log`.

### Docker files (inside `backend/`)
- `Dockerfile`: multi-stage Node 22 bookworm-slim. Stage `deps` runs `npm ci`; stage `build` copies source and runs `npm run build`; stage `runtime` sets `NODE_ENV=production`, copies `package*.json`, `node_modules` (prod only via `npm ci --omit=dev`), `dist`, `drizzle`, `docker-entrypoint.sh`; creates non-root user `nodeapp` (uid 1001), creates `/data/storage` and owns it; `EXPOSE 4000`; entrypoint script `docker-entrypoint.sh` (runs `node dist/db/migrate.js` only when `RUN_MIGRATIONS=true`, then `exec "$@"`). Add `.dockerignore` (`node_modules`, `dist`, `.env*`, `storage`, `coverage`, `tests`).
- `docker-compose.yml` (Compose v2, no obsolete `version` key). Services:
  - `postgres`: `postgres:16-alpine`, env `POSTGRES_*`, volume `pgdata:/var/lib/postgresql/data`, `mem_limit: 2g`, healthcheck `pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}`, command tuning `shared_buffers=512MB`, `effective_cache_size=1536MB`, `work_mem=16MB`, `maintenance_work_mem=128MB`, `max_connections=100`.
  - `redis`: `redis:7-alpine`, command `redis-server --appendonly yes --maxmemory 384mb --maxmemory-policy noeviction`, volume `redisdata:/data`, `mem_limit: 512m`, healthcheck `redis-cli ping`.
  - `migrate`: builds `api`, `command: ["node", "dist/db/migrate.js"]`, `depends_on` postgres healthy, env_file `.env`, `restart: "no"`.
  - `api`: build `.`, command `node dist/server.js`, env_file `.env`, `RUN_MIGRATIONS=false` (migrate service handles it), ports `127.0.0.1:4000:4000` (Nginx proxies; for local direct also expose? Keep internal + optional comment), depends_on postgres/redis healthy + migrate completed, volumes `storage:/data/storage`, `mem_limit: 1g`, `restart: unless-stopped`, healthcheck `node -e "fetch('http://127.0.0.1:4000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"`.
  - `worker`: build `.`, command `node dist/worker.js`, same env, depends_on migrate completed + redis healthy, volumes `storage:/data/storage`, `mem_limit: 512m`, `restart: unless-stopped`.
  - `nginx`: `nginx:1.27-alpine`, ports `80:80`, `443:443`, mounts `./nginx/nginx.conf:/etc/nginx/conf.d/default.conf:ro`, `./nginx/certs:/etc/nginx/certs:ro`, depends_on api, `restart: unless-stopped`.
  - `backup`: `postgres:16-alpine`, entrypoint `["/bin/sh", "/scripts/backup.sh"]`, env POSTGRES_*, `BACKUP_DIR`, `BACKUP_RETENTION_DAYS`, mounts `./scripts/backup.sh:/scripts/backup.sh:ro`, `backups:/backups`, depends_on postgres healthy, `restart: unless-stopped`. Note `backup.sh` itself loops daily (sleep 86400).
  - Volumes: `pgdata`, `redisdata`, `storage`, `backups`. Network `jgrl-net`.
- `nginx/nginx.conf`: upstream `api:4000`; HTTP→HTTPS redirect except `/.well-known/acme-challenge/`; HTTPS server TLS 1.2/1.3 with `/etc/nginx/certs/fullchain.pem` and `privkey.pem`; `client_max_body_size 10m`; gzip on for json/text/css/js; proxy headers (`Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`, `X-Request-Id $request_id`); `location /socket.io/` with `proxy_http_version 1.1`, `Upgrade`, `Connection "upgrade"`, `proxy_read_timeout 3600s`, `proxy_buffering off`; `location /api/` proxy_pass `http://api:4000` with read timeout 120s; `location = /health` and `/ready`; basic security headers. Add `nginx/certs/.gitkeep` and a comment explaining cert issuance via Certbot before first start.
- `scripts/backup.sh`: POSIX sh, `set -eu`; loop: `pg_dump -h postgres -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f "$BACKUP_DIR/jgrl_$(date +%Y%m%d_%H%M%S).dump"`, delete files older than `BACKUP_RETENTION_DAYS` (`find "$BACKUP_DIR" -name 'jgrl_*.dump' -mtime +"$BACKUP_RETENTION_DAYS" -delete`), log line, `sleep 86400`. Also support `BACKUP_ONCE=true` to run one dump then exit (for tests/manual).

## Acceptance
- `npm install` then `npm run typecheck` succeeds (only config/logger files exist).
- `docker compose config` validates (if Docker available; otherwise state it wasn't run).
- No route files or business logic yet.
