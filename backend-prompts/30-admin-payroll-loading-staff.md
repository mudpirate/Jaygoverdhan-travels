# Prompt 30 — Admin Payroll (Salary Preview, Generate, Partial/Full Pay) + Loading Staff

Read conventions, `src/db/schema/trips-payroll.ts` (`driver_salaries`, `driver_attendance`, `trip_advances`, `trip_sheets`, `loading_staff`), `fleet.ts` (`drivers`), `core.ts`, `billing-config.ts` (`payments`), `finance-enums.ts` (`payment_method`), `src/services/audit.service.ts`, `src/services/notification.service.ts`, `src/lib/money.ts` (`toPaise`, `fromPaise`, `roundMoney`, `addMoney`, `subMoney`), `src/lib/dates.ts` (`monthRange`, `toDateOnly`). Admin role only.

## Salary computations `src/modules/payroll/payroll.service.ts`
Export:
```ts
export interface SalaryOverride { driver_id: string; base_amount?: string | number; incentive_amount?: string | number; deductions?: string | number; }
export async function previewSalaries(organizationId: string, month: string, driverId?: string): Promise<SalaryPreviewRow[]>
export async function generateSalariesForMonth(organizationId: string, month: string, actorUserId: string | null, options?: { driverIds?: string[]; overrides?: SalaryOverride[] }): Promise<{ month: string; generated: SalaryRow[]; skipped_driver_ids: string[] }>
```
Definitions using `monthRange(month)` (`start,end` UTC):
For each driver in org (optionally filtered `driverIds` / single driver): include active drivers; if driverIds specified load those org drivers regardless status; if preview and driver_id filter load that driver.
- Attendance counts in month: `present_days`, `half_days` from `driver_attendance` where driver_id, `attendance_date >= start date AND < end date` (`toDateOnly(start)` / `toDateOnly(end)` boundary; date column compare with `month + '-01'` and next month first date string; use `monthRange` dates converted `toDateOnly(start)` and `toDateOnly(end)` since end exclusive first day next month).
- `trip_count` for PER_TRIP: count `trip_sheets` where org, driver_id, status in `CLOSED, SETTLED`, `start_date >= startDate AND start_date < endDate`. If start_date null exclude.
- Base computation by `driver.salary_type`:
  - `MONTHLY`: base = `roundMoney(driver.base_salary)`.
  - `DAILY`: `presentEquivalent = present_days + half_days * 0.5`; `basePaise = Math.round(toPaise(driver.base_salary) * presentEquivalent)`; `fromPaise(basePaise)`.
  - `PER_TRIP`: `basePaise = toPaise(driver.base_salary) * trip_count`; `fromPaise(basePaise)`.
- `advance_amount`: sum `trip_advances.amount` for driver where `paid_at >= start AND paid_at < end` (org) via money add.
- `incentive_amount` = override?.incentive_amount ?? `'0.00'`; `deductions` = override?.deductions ?? `'0.00'`; `base_amount` = override?.base_amount ?? computed base.
- All rounded nonnegative; `gross = addMoney(base_amount, incentive_amount)`; subtract deductions and advance: `net = subMoney(gross, addMoney(deductions, advance_amount))`; if toPaise(net) < 0 -> net = `'0.00'`.
- Existing salary row for driver+month if any -> include `salary_id`, `status`, `paid_amount`, `net_amount` (existing).
Preview row shape: `{ driver_id, name, phone, salary_type, base_salary, present_days, half_days, trip_count, advance_amount, computed: { base_amount, incentive_amount, deductions, advance_amount, net_amount }, existing: { id, status, paid_amount, net_amount } | null }`.
`generateSalariesForMonth`:
- Validate month via `monthRange`.
- Load drivers; compute preview rows; apply `options.overrides` matched by driver_id (validate override driver in list; ignore unknown? throw 422 `VALIDATION_ERROR` details). Use options.driverIds filter if provided.
- For each driver: insert `driver_salaries` (`organization_id, driver_id, month, base_amount, incentive_amount, deductions, advance_amount, net_amount, paid_amount: '0.00', status: 'GENERATED', created_by: actorUserId`) with `ON CONFLICT (driver_id, month) DO NOTHING` returning row. If no row returned (existing) add driver id to `skipped_driver_ids`, else collect inserted row and audit `salary.generated` metadata `{ salary_id, driver_id, month, net_amount }`. After inserts notify drivers with linked user: `createNotification({ organizationId, userId: user_id, type: 'SALARY_GENERATED', title: 'Salary generated', body: 'Salary for <month> has been generated.', data: { salary_id, month, net_amount } })` — catch/log per notification? notification service never throws; call for inserted rows. Notification should happen for all generated rows; if called from worker too, fine.
- Return `{ month, generated, skipped_driver_ids }`. Wrap inserts in a transaction? Use `db.transaction` for all rows and notifications with executor tx; return after commit. For many drivers, sequential inserts okay.

## Routes 1: Salaries — `/api/v1/admin/salaries` (`src/modules/payroll/salaries.routes.ts`)
Guard admin. Schemas: month schema `{ month: YYYY-MM regex }`; preview query `{ month, driver_id? }`; generate body `{ month, driver_ids?: uuid[] max 500, overrides?: array max 500 of { driver_id, base_amount?, incentive_amount?, deductions? decimal>=0 } default [] }`; list query `{ page,limit,month?,status?,driver_id? }`; pay body `{ amount: decimal>0, method: enum payment_method, reference_number?: string max100, paid_at?: ISO datetime, notes?: string max500 }`.
- `GET /preview`: validate query; return `sendOk(res, await previewSalaries(orgId, month, driver_id))`.
- `POST /generate`: validate; call `generateSalariesForMonth(orgId, month, req.auth.userId, { driverIds: body.driver_ids, overrides: body.overrides })`; audit `salary.batch_generated` metadata `{ month, generated_count, skipped_count }`; return `sendCreated` with result.
- `GET /`: filters org join driver name/phone; month exact; status; driver_id; order month desc, created_at desc; paginate; return rows + meta.
- `GET /:id`: detail org join driver; 404 `SALARY_NOT_FOUND`.
- `POST /:id/pay`: tx lock salary org+id `FOR UPDATE`; if status `PAID` -> `Conflict('Salary is already fully paid', 'SALARY_ALREADY_PAID')`; remaining = `subMoney(net_amount, paid_amount)` (if negative treat `'0.00'`); paymentMoney = `roundMoney(body.amount)`; if `toPaise(paymentMoney) > toPaise(remaining)` -> `Unprocessable('Payment exceeds salary balance', 'PAYMENT_EXCEEDS_BALANCE', { remaining_amount: remaining })`; load driver; `newPaid = addMoney(paid_amount, paymentMoney)`; `newRemaining = subMoney(net_amount, newPaid)`; if <=0 set `newRemaining = '0.00'`; status `newRemaining === '0.00' ? 'PAID' : 'PARTIALLY_PAID'`; update salary `{ paid_amount: newPaid, status, paid_at: paidAt, paid_by: actor, updated_at }` where `paidAt = body.paid_at ? new Date(body.paid_at) : new Date()` (set paid_at only when PAID? keep paid_at = status PAID ? paidAt : salary.paid_at; partial payments recorded in payments row). Insert `payments` row in same tx: `{ organization_id, invoice_id: null, party_type: 'DRIVER', party_id: driver.id, party_name: driver.name, shipment_id: null, entry_type: 'PAYOUT', amount: paymentMoney, method: body.method, status: 'SUCCESS', reference_number: body.reference_number ?? null, paid_at: paidAt, recorded_by: actor, notes: body.notes ? 'Salary ' + salary.month + ': ' + body.notes : 'Salary ' + salary.month, idempotency_key: null }` returning payment. Audit `salary.paid` metadata `{ salary_id, driver_id, amount: paymentMoney, status: newStatus }`. If driver.user_id linked createNotification type `SALARY_PAID` title `'Salary payment recorded'` body `'Payment of <amount> recorded for <month>.'` data `{ salary_id, payment_id, month, amount: paymentMoney }` executor tx. Return `sendOk(res, { salary: updated, payment })`.
- `DELETE /:id` optional only GENERATED with paid_amount `'0.00'` and maybe delete payments? no payments; delete; audit; 204; else `Conflict('Salary cannot be deleted after payment', 'SALARY_HAS_PAYMENTS')`.

## Routes 2: Loading Staff — `/api/v1/admin/loading-staff` (`src/modules/loading-staff/*`)
Schemas: list `{ page,limit,search?,is_active?: coerce boolean }`; body `{ name: string 2..150, phone?: string, rate_type: z.enum(['PER_KG','PER_QUINTAL']), rate: decimal>0 }`; update partial; `incentiveBodySchema = { weight_kg: decimal>0 }`.
Helper `calculateLoadingIncentive(rateType: 'PER_KG' | 'PER_QUINTAL', rate: string | number, weightKg: string | number): string` returns 2dp string using integer paise:
- `PER_KG`: `fromPaise(Math.round((toPaise(rate) * toPaise(weightKg)) / 100))` (e.g. rate `2.50`/kg, weight `100.00` kg: `250 * 10000 / 100 = 25000` paise = `250.00`).
- `PER_QUINTAL`: `fromPaise(Math.round((toPaise(rate) * toPaise(weightKg)) / 10000))` (e.g. rate `50.00`/quintal, weight `250.00` kg = 2.5 quintals: `5000 * 25000 / 10000 = 12500` paise = `125.00`).
Both inputs must be positive; otherwise `Unprocessable('Invalid loading incentive input', 'VALIDATION_ERROR')`.
Routes guard admin:
- `GET /`: org list filters; search name/phone; paginate ordered name asc.
- `POST /`: validate normalize phone; insert org+created_by; audit `loading_staff.created`; 201.
- `GET /:id`: org or 404 `LOADING_STAFF_NOT_FOUND`.
- `PUT /:id`: lock/update fields including is_active optional; audit; return.
- `DELETE /:id`: org delete; audit; 204. (No FK references.)
- `POST /:id/calculate-incentive`: verify staff org; validate body; compute using helper; return `sendOk(res, { staff_id, name, rate_type, rate, weight_kg: roundMoney(weight), incentive_amount })`. No audit needed (calculation only).

## Finish
Run `npm run typecheck` and `npm test`. Report files/results.
