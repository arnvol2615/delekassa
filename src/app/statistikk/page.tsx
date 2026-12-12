"use client";

import { useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Shell } from "@/components/Shell";
import { categoryEmoji } from "@/lib/categories";
import { monthLabel } from "@/lib/dates";
import { formatKr } from "@/lib/money";

export default function StatsPage() {
  const { expenses, me } = useApp();
  const months = useMemo(
    () => [...new Set(expenses.map((e) => e.expense_date.slice(0, 7)))].sort().reverse(),
    [expenses],
  );
  const [month, setMonth] = useState<string>("");
  const [mineOnly, setMineOnly] = useState(false);
  const active = month || months[0] || "";

  const { byCat, total, trend } = useMemo(() => {
    const amountOf = (e: (typeof expenses)[number]) =>
      mineOnly ? (e.expense_shares.find((s) => s.user_id === me?.id)?.amount_cents ?? 0) : e.amount_cents;
    const map = new Map<string, number>();
    let total = 0;
    for (const e of expenses) {
      if (e.expense_date.slice(0, 7) !== active) continue;
      const a = amountOf(e);
      map.set(e.category, (map.get(e.category) ?? 0) + a);
      total += a;
    }
    const trendMap = new Map<string, number>();
    for (const e of expenses) {
      const k = e.expense_date.slice(0, 7);
      trendMap.set(k, (trendMap.get(k) ?? 0) + amountOf(e));
    }
    const trend = [...trendMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-6);
    return { byCat: [...map.entries()].sort((a, b) => b[1] - a[1]), total, trend };
  }, [expenses, active, mineOnly, me]);

  const maxTrend = Math.max(1, ...trend.map((t) => t[1]));

  return (
    <Shell title="Statistikk" back="/mer">
      {months.length === 0 ? (
        <p className="py-10 text-center text-slate-500">Ingen utlegg ennå.</p>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2">
            <select className="input" value={active} onChange={(e) => setMonth(e.target.value)} aria-label="Måned">
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
            <div className="grid shrink-0 grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm">
              <button className={`rounded-lg px-3 ${!mineOnly ? "bg-white font-semibold shadow-sm" : ""}`} onClick={() => setMineOnly(false)}>
                Totalt
              </button>
              <button className={`rounded-lg px-3 ${mineOnly ? "bg-white font-semibold shadow-sm" : ""}`} onClick={() => setMineOnly(true)}>
                Min del
              </button>
            </div>
          </div>

          <section className="card">
            <div className="text-sm text-slate-500">{mineOnly ? "Din andel" : "Totalt brukt"}</div>
            <div className="mb-4 text-3xl font-bold">{formatKr(total)}</div>
            <ul className="space-y-3">
              {byCat.map(([cat, amount]) => (
                <li key={cat}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>
                      {categoryEmoji(cat)} {cat}
                    </span>
                    <span className="text-slate-600">{formatKr(amount)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${total ? (amount / total) * 100 : 0}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="card">
            <h2 className="mb-3 text-sm font-semibold text-slate-500">Siste måneder</h2>
            <div className="flex h-36 items-end justify-center gap-2">
              {trend.map(([m, v]) => (
                <button key={m} className="flex h-full max-w-14 flex-1 flex-col items-center justify-end gap-1" onClick={() => setMonth(m)}>
                  <div
                    className={`w-full rounded-t-md ${m === active ? "bg-emerald-600" : "bg-emerald-200"}`}
                    style={{ height: `${(v / maxTrend) * 100}%`, minHeight: 2 }}
                    title={formatKr(v)}
                  />
                  <span className="text-[10px] text-slate-500">{monthLabel(m).slice(0, 3)}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </Shell>
  );
}
