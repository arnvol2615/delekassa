import assert from "node:assert/strict";
import { test } from "node:test";
import { computeBalances, simplifyDebts } from "../src/lib/balances";
import { allocate, formatKr, parseKr } from "../src/lib/money";
import { computeSplit } from "../src/lib/split";
import type { ExpenseWithShares } from "../src/lib/types";

test("parseKr", () => {
  assert.equal(parseKr("123,45"), 12345);
  assert.equal(parseKr("123.4"), 12340);
  assert.equal(parseKr("1 234"), 123400);
  assert.equal(parseKr("0,1"), 10);
  assert.equal(parseKr("abc"), null);
  assert.equal(parseKr("1,234"), null);
});

test("formatKr", () => {
  assert.match(formatKr(10000), /^100 kr$/);
  assert.match(formatKr(12345), /^123,45 kr$/);
});

test("allocate fordeler eksakt uten å miste øre", () => {
  assert.deepEqual(allocate(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(allocate(1001, [1, 1]), [501, 500]);
  assert.deepEqual(allocate(1000, [1, 0, 1]), [500, 0, 500]);
  for (const total of [1, 7, 99, 12345, 99999]) {
    const parts = allocate(total, [3, 1, 2.5]);
    assert.equal(parts.reduce((a, b) => a + b, 0), total);
  }
});

const ids = ["a", "b", "c"];
const mk = (paid_by: string, amount: number, shares: [string, number][]): ExpenseWithShares =>
  ({
    id: Math.random().toString(), group_id: "g", description: "x", amount_cents: amount, paid_by,
    expense_date: "2026-01-01", category: "Mat", split_mode: "equal", receipt_path: null, recurring_id: null,
    created_by: null, created_at: "", updated_by: null, updated_at: null,
    expense_shares: shares.map(([user_id, amount_cents]) => ({ user_id, amount_cents, weight: null })),
  });

test("saldo og forenkling av gjeld", () => {
  const exps = [
    mk("a", 300, [["a", 100], ["b", 100], ["c", 100]]),
    mk("b", 150, [["a", 50], ["b", 50], ["c", 50]]),
  ];
  const bal = computeBalances(ids, exps, []);
  assert.equal(bal.get("a"), 150);
  assert.equal(bal.get("b"), 0);
  assert.equal(bal.get("c"), -150);
  assert.deepEqual(simplifyDebts(bal), [{ from: "c", to: "a", amount: 150 }]);

  const after = computeBalances(ids, exps, [
    { id: "s", group_id: "g", from_user: "c", to_user: "a", amount_cents: 150, settled_on: "", note: null, created_by: null, created_at: "" },
  ]);
  assert.deepEqual(simplifyDebts(after), []);
});

test("forenkling gir maks n-1 overføringer og summerer til null", () => {
  const bal = new Map([["a", 500], ["b", -200], ["c", -300], ["d", 0]]);
  const t = simplifyDebts(bal);
  assert.ok(t.length <= 3);
  const net = new Map(bal);
  for (const x of t) {
    net.set(x.from, net.get(x.from)! + x.amount);
    net.set(x.to, net.get(x.to)! - x.amount);
  }
  for (const v of net.values()) assert.equal(v, 0);
});

test("computeSplit", () => {
  const eq = computeSplit(1000, ids, { mode: "equal", participants: new Set(["a", "b", "c"]), values: {} });
  assert.equal(eq.error, null);
  assert.deepEqual(eq.shares.map((s) => s.amount_cents), [334, 333, 333]);

  const ex = computeSplit(1000, ids, { mode: "exact", participants: new Set(), values: { a: "6", b: "4" } });
  assert.equal(ex.error, null);
  assert.deepEqual(ex.shares.map((s) => [s.user_id, s.amount_cents]), [["a", 600], ["b", 400]]);

  const bad = computeSplit(1000, ids, { mode: "exact", participants: new Set(), values: { a: "6" } });
  assert.match(bad.error!, /gjenstår/);

  const pct = computeSplit(1000, ids, { mode: "percent", participants: new Set(), values: { a: "70", b: "30" } });
  assert.deepEqual(pct.shares.map((s) => s.amount_cents), [700, 300]);
  assert.match(computeSplit(1000, ids, { mode: "percent", participants: new Set(), values: { a: "70" } }).error!, /100/);

  const sh = computeSplit(900, ids, { mode: "shares", participants: new Set(), values: { a: "2", b: "1", c: "0" } });
  assert.deepEqual(sh.shares.map((s) => s.amount_cents), [600, 300]);
});
