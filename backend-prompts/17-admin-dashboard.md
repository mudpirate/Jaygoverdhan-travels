# Prompt 17 — Admin Dashboard Analytics

Read conventions, `src/db/schema/core.ts`, `fleet.ts`, `shipments.ts`, `operations.ts` (`pods`), `billing-config.ts`, `src/lib/dates.ts`, `src/db/redis.ts`, `src/middleware/auth.ts`. Only `admin` role.

## Files
- `backend/src/modules/dashboard/dashboard.schema.ts`
- `backend/src/modules/dashboard/dashboard.service.ts`
- `backend/src/modules/dashboard/dashboard.routes.ts`
- Mount `dashboardRouter` at `/admin/dashboard` in `src/routes/v1.ts`.

## Validation
`dashboardSummaryQuerySchema = z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() })`.
Defaults: `from` = first day of current UTC month (`YYYY-MM-01`), `to` = today (`toDateOnly(new Date())`). Reject `from > to` with `Unprocessable('Invalid date range', 'VALIDATION_ERROR')`.
Use date bounds `start = new Date(from + 'T00:00:00.000Z')`, `endExclusive = addDays(new Date(to + 'T00:00:00.000Z'), 1)`.

## Service `getAdminDashboard(organizationId, from, to)`
Return exact shape:
```ts
{
  period: { from, to },
  kpis: {
    total_shipments: number,
    active_shipments: number,
    delivered_shipments: number,
    total_revenue: string,
    collected_amount: string,
    outstanding_receivables: string,
    available_trucks: number,
    pending_pods: number
  },
  booking_trend: Array<{ date: string; bookings: number; revenue: string }>,
  status_mix: Array<{ status: string; count: number }>,
  fleet_readiness: {
    total_trucks: number;
    by_status: Array<{ status: string; count: number }>;
    by_ownership: { COMPANY_OWNED: number; TRANSPORTER_OWNED: number };
  },
  billing_totals: { invoiced: string; paid: string; outstanding: string; overdue_count: number }
}
```
Definitions (all org-scoped, `shipments.status <> 'CANCELLED'` unless stated):
- `total_shipments`: shipments created in `[start, endExclusive)`.
- `active_shipments`: shipments status in `ASSIGNED, LOADING, IN_TRANSIT, OUT_FOR_DELIVERY, UNLOADING` (all time, no date filter).
- `delivered_shipments`: status in `DELIVERED, COMPLETED` with `actual_delivery_at` in range (fallback `updated_at` when `actual_delivery_at` null).
- `total_revenue`: `SUM(total_amount)` of non-cancelled shipments created in range; string 2dp (`0.00` when none).
- `collected_amount`: `SUM(paid_amount)` of non-cancelled invoices with `invoice_date` in range.
- `outstanding_receivables`: `SUM(balance_amount)` of invoices where `status NOT IN ('CANCELLED','PAID')`.
- `available_trucks`: trucks `status = 'AVAILABLE'`.
- `pending_pods`: pods `status = 'PENDING'`.
- `booking_trend`: one entry per day from `from` to `to` inclusive (fill zero days) with bookings count and revenue sum for shipments created that UTC day.
- `status_mix`: group all org shipments by status (include zero for all enum statuses in canonical order).
- `fleet_readiness`: all trucks grouped by status and ownership (include all statuses with zero).
- `billing_totals`: non-cancelled invoices: invoiced=`SUM(total_amount)`, paid=`SUM(paid_amount)`, outstanding=`SUM(balance_amount)`, `overdue_count` = count where `balance_amount > 0`, `due_date < today`, status not `CANCELLED/PAID`.
Use SQL aggregates via Drizzle `sql<...>` or fetch aggregates; convert numeric strings with `roundMoney`/`fromPaise`; never use float for stored values. Revenue/billing sums can use SQL `COALESCE(SUM(...),0)` and `roundMoney(String(...))` (DB numeric returns string).

## Caching
Redis key `dashboard:admin:<orgId>:<from>:<to>`; on GET return cached JSON if present. On miss compute, `SET key JSON EX 60`, return. If Redis get/set fails, log warning and compute directly.

## Route
`GET /` guarded `requireAuth`, `requireRole('admin')`, `validate({ query: dashboardSummaryQuerySchema })`. Return `sendOk(res, data)`. No audit needed.
