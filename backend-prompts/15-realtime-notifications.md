# Prompt 15 — Realtime Socket.IO + Redis Adapter/Emitter + Notification Service

Read conventions, Prompt 12 auth (`tokens.ts`, `auth.service.ts`), `src/db/schema/core.ts` (`notifications`), `src/db/schema/shipments.ts`, `src/db/redis.ts`, `src/jobs/queues.ts`, `src/server.ts`, `src/app.ts`. **Rooms and events exist only for admin, transporter and driver; there is no customer room.**

## `src/realtime/events.ts`
```ts
export const socketEvents = {
  notificationNew: 'notification:new',
  shipmentMilestone: 'shipment:milestone',
  shipmentUpdated: 'shipment:updated',
  gpsUpdate: 'gps:update',
  gpsFallback: 'gps:fallback',
  gpsSharing: 'gps:sharing',
  alertOverspeed: 'alert:overspeed',
} as const;
export const rooms = {
  user: (userId: string) => `user:${userId}`,
  admins: (orgId: string) => `org:${orgId}:admins`,
  fleet: (orgId: string, transporterId: string) => `fleet:${orgId}:${transporterId}`,
  shipment: (shipmentId: string) => `shipment:${shipmentId}`,
};
```
Export type `SocketEventName = typeof socketEvents[keyof typeof socketEvents]`.

## `src/realtime/emitter.ts`
Use `@socket.io/redis-emitter` (`Emitter`) configured with a dedicated ioredis connection from `createRedisConnection()` (close on shutdown). Export synchronous functions (they publish to Redis; safe from API and worker processes):
- `emitToUser(userId, event, payload)`
- `emitToAdmins(orgId, event, payload)`
- `emitToFleetOwner(orgId, transporterId | null | undefined, event, payload)` — no-op if transporterId falsy.
- `emitToShipment(shipmentId, event, payload)`
- `emitGpsUpdate(payload: { organization_id: string; shipment_id?: string | null; truck_id?: string | null; transporter_id?: string | null; [key: string]: unknown })` — emits `socketEvents.gpsUpdate` to `rooms.admins(org)`, `rooms.fleet(org, transporter_id)` when present, and `rooms.shipment(shipment_id)` when present.
- `closeEmitter(): Promise<void>`.

## `src/realtime/io.ts`
- `initRealtime(httpServer: HttpServer): Promise<Server>`:
  - Create `pubClient = createRedisConnection()`, `subClient = createRedisConnection()`; wait for both connected (or they auto-connect; attach error logs).
  - `const io = new Server(httpServer, { cors: { origin: env.CORS_ORIGINS, credentials: true }, transports: ['websocket', 'polling'], pingInterval: 25000, pingTimeout: 20000 })`; `io.adapter(createAdapter(pubClient, subClient))`.
  - Handshake auth middleware `io.use(async (socket, next) => { ... })`: read cookie header from `socket.handshake.headers.cookie`; parse `jgrl_access` value (use a small cookie parser helper, do not add dependency in this file); missing -> `next(new Error('UNAUTHENTICATED'))`; `verifyAccessToken`; `getAuthSnapshot(claims.sid)`; validate snapshot, userId/role/org/tokenVersion match; on success set `socket.data = { userId, organizationId, role, sessionId: claims.sid }`; call `next()`. Any error -> `next(new Error('UNAUTHENTICATED'))` (never include reason/token).
  - On `connection`: join `rooms.user(userId)`; if role `admin` join `rooms.admins(orgId)`; if role `transporter` join `rooms.fleet(orgId, userId)`.
  - Event `shipment:subscribe` (payload `{ shipment_id: string }`, ack callback optional): validate UUID; authorize:
    - admin: always true;
    - driver: load driver row (`status ACTIVE`, `user_id = userId`, org) then check `shipment_assignments` exists for shipment + driver with status in `ASSIGNED, ACCEPTED, IN_PROGRESS, COMPLETED` (not CANCELLED/REJECTED);
    - transporter: check `shipment_assignments` joined `trucks` where shipment_id, `trucks.transporter_id = userId`, `trucks.organization_id = orgId`, assignment status not in `CANCELLED, REJECTED`.
    If allowed: `socket.join(rooms.shipment(shipmentId))` and `ack?.({ ok: true, room: rooms.shipment(shipmentId) })`; else `ack?.({ ok: false, error: 'FORBIDDEN' })`. Never throw.
  - Event `shipment:unsubscribe`: validate UUID, `socket.leave(rooms.shipment(id))`, ack `{ ok: true }`.
  - Return `io`; store module-level reference (`getIO()`), plus clients for closing.
- `getIO(): Server` throws if not initialized.
- `closeRealtime(): Promise<void>`: close io (if any), quit pubClient/subClient, and call `closeEmitter()`.

## Modify `src/server.ts`
- Make startup async: create HTTP server from `createApp()`, `await initRealtime(server)`, then `server.listen(env.PORT, ...)`.
- Shutdown order: stop accepting new connections (`server.close()`), `await closeRealtime()`, `await closeQueues()`, `await closeRedis()`, `await closeDb()`, exit 0 (force exit after 10s).

## `src/services/notification.service.ts`
```ts
export interface CreateNotificationInput {
  organizationId: string; userId: string; type: string; title: string; body: string;
  data?: Record<string, unknown>;
}
export interface NotificationOptions { executor?: DbClient; dispatchExternal?: boolean; }
export const EXTERNAL_NOTIFICATION_TYPES: ReadonlySet<string> = new Set([
  'ASSIGNMENT_CREATED', 'ASSIGNMENT_ACCEPTED', 'ASSIGNMENT_REJECTED', 'MILESTONE_UPDATE',
  'POD_APPROVED', 'POD_REJECTED', 'EDD_AUTO_EXTENDED', 'OVERSPEED_ALERT', 'PAYMENT_RECEIVED',
  'TRIP_SETTLED', 'DOCUMENT_EXPIRY', 'SALARY_GENERATED',
]);
export async function createNotification(input: CreateNotificationInput, options?: NotificationOptions)
export async function createAdminNotifications(input: Omit<CreateNotificationInput, 'userId'>, options?: NotificationOptions)
```
- `createNotification`: insert into `notifications` using `options?.executor ?? db`, `.returning()` first row. Emit `socketEvents.notificationNew` via `emitToUser(input.userId, ...)` with payload `{ id, type, title, body, data, created_at, read_at: null }`. If `options?.dispatchExternal !== false` and `EXTERNAL_NOTIFICATION_TYPES.has(input.type)`, enqueue on `notificationsQueue`: job name `dispatch-notification`, data `{ notification_id: row.id, organization_id: input.organizationId }`, options `{ attempts: 5, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: { count: 1000 }, removeOnFail: { count: 5000 }, jobId: 'notif_' + row.id }`. Enqueue failures must be caught and logged, never fail the caller. Return row.
- `createAdminNotifications`: select active admin users in org (`role = 'admin'`, `status = 'ACTIVE'`); if none return `[]`; call `createNotification` for each with `{}, options`; return rows.
- Never throw from socket/emitter calls: wrap emit and queue in try/catch logging warnings.

## Tests
`backend/tests/notifications.test.ts`: create temp org + admin user; call `createAdminNotifications({ organizationId, type: 'TEST_EVENT', title: 't', body: 'b' })`; assert one row inserted and returned, `read_at` null; delete rows/user/org. (No socket connection assertion needed; emitter publish must not throw.)

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
