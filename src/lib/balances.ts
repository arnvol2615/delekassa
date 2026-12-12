import type { ExpenseWithShares, Settlement } from "./types";

/**
 * Saldo per person (øre). Positiv = skal ha penger tilbake, negativ = skylder.
 * saldo = betalt for andre - egne andeler + oppgjør betalt - oppgjør mottatt
 */
export function computeBalances(
  memberIds: string[],
  expenses: ExpenseWithShares[],
  settlements: Settlement[],
): Map<string, number> {
  const bal = new Map<string, number>(memberIds.map((id) => [id, 0]));
  const add = (id: string, v: number) => bal.set(id, (bal.get(id) ?? 0) + v);

  for (const e of expenses) {
    add(e.paid_by, e.amount_cents);
    for (const s of e.expense_shares) add(s.user_id, -s.amount_cents);
  }
  for (const s of settlements) {
    add(s.from_user, s.amount_cents);
    add(s.to_user, -s.amount_cents);
  }
  return bal;
}

export type Transfer = { from: string; to: string; amount: number };

/**
 * Forenkler gjeld til færrest mulig overføringer (grådig: største skyldner
 * betaler største kreditor). Optimalt i praksis for små husholdninger.
 */
export function simplifyDebts(balances: Map<string, number>): Transfer[] {
  const debtors: { id: string; v: number }[] = [];
  const creditors: { id: string; v: number }[] = [];
  for (const [id, v] of balances) {
    if (v < 0) debtors.push({ id, v: -v });
    else if (v > 0) creditors.push({ id, v });
  }
  debtors.sort((a, b) => b.v - a.v);
  creditors.sort((a, b) => b.v - a.v);

  const out: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].v, creditors[j].v);
    if (amount > 0) out.push({ from: debtors[i].id, to: creditors[j].id, amount });
    debtors[i].v -= amount;
    creditors[j].v -= amount;
    if (debtors[i].v === 0) i++;
    if (creditors[j].v === 0) j++;
  }
  return out;
}
