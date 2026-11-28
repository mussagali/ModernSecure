import { toKztCents } from "./money";

type Payment = { id: string; status: string };
type Allocation = { payment_id: string; schedule_id: string; amount_kzt: string | number };

// A bank transaction can cover several installments; voided payments retain
// their historical allocations but must not contribute to current balances.
export function installmentPaidAmounts(payments: Payment[], allocations: Allocation[]) {
  const confirmed = new Set(payments.filter((payment) => payment.status === "confirmed").map((payment) => payment.id));
  const totals = new Map<string, bigint>();
  for (const allocation of allocations) {
    if (!confirmed.has(allocation.payment_id)) continue;
    totals.set(allocation.schedule_id, (totals.get(allocation.schedule_id) ?? BigInt(0)) + toKztCents(allocation.amount_kzt));
  }
  return totals;
}

export function paymentSchedule<T extends { id: string; amount_kzt: string | number; cancelled_at: string | null }>(rows: T[], paidByInstallment: Map<string, bigint>) {
  const active = rows.filter((row) => !row.cancelled_at).map((row) => {
    const amount = toKztCents(row.amount_kzt);
    const paid = paidByInstallment.get(row.id) ?? BigInt(0);
    return { ...row, amount, paid, remaining: paid < amount ? amount - paid : BigInt(0) };
  });
  const next = active.findIndex((row) => row.remaining > BigInt(0));
  return {
    next: next < 0 ? undefined : { ...active[next], position: next + 1 },
    count: active.length,
    paidCount: active.filter((row) => row.remaining === BigInt(0)).length,
    paid: active.reduce((sum, row) => sum + row.amount - row.remaining, BigInt(0)),
    total: active.reduce((sum, row) => sum + row.amount, BigInt(0)),
  };
}
