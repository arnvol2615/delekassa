"use client";

import { useMemo, useState } from "react";
import { ExpenseRow, SettlementRow, mergeActivity, type Activity } from "@/components/ActivityList";
import { useApp } from "@/components/AppProvider";
import { Shell } from "@/components/Shell";
import { CATEGORIES } from "@/lib/categories";
import { monthLabel } from "@/lib/dates";
import { formatKr } from "@/lib/money";

export default function HistoryPage() {
  const { expenses, settlements, members, name } = useApp();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [person, setPerson] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  const groupsByMonth = useMemo(() => {
    const query = q.trim().toLowerCase();
    const filtered: Activity[] = mergeActivity(expenses, settlements).filter((a) => {
      if (a.kind === "settlement") {
        if (cat || query) return false;
        return !person || a.s.from_user === person || a.s.to_user === person;
      }
      const e = a.e;
      if (query && !e.description.toLowerCase().includes(query)) return false;
      if (cat && e.category !== cat) return false;
      if (person && e.paid_by !== person && !e.expense_shares.some((s) => s.user_id === person)) return false;
      return true;
    });
    const map = new Map<string, { items: Activity[]; total: number }>();
    for (const a of filtered) {
      const key = a.date.slice(0, 7);
      const g = map.get(key) ?? { items: [], total: 0 };
      g.items.push(a);
      if (a.kind === "expense") g.total += a.e.amount_cents;
      map.set(key, g);
    }
    return [...map.entries()];
  }, [expenses, settlements, q, cat, person]);

  const activeFilters = (cat ? 1 : 0) + (person ? 1 : 0);

  return (
    <Shell title="Historikk">
      <div className="mb-3 flex gap-2">
        <input
          className="input"
          type="search"
          placeholder="Søk i utlegg …"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button className="btn-secondary shrink-0" onClick={() => setShowFilters(!showFilters)}>
          Filter{activeFilters ? ` (${activeFilters})` : ""}
        </button>
      </div>

      {showFilters && (
        <div className="card mb-3 space-y-3">
          <div>
            <span className="label">Kategori</span>
            <div className="flex flex-wrap gap-2">
              <button className={!cat ? "chip-on" : "chip"} onClick={() => setCat("")}>
                Alle
              </button>
              {CATEGORIES.map((c) => (
                <button key={c.name} className={cat === c.name ? "chip-on" : "chip"} onClick={() => setCat(c.name)}>
                  {c.emoji} {c.name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="label">Person</span>
            <div className="flex flex-wrap gap-2">
              <button className={!person ? "chip-on" : "chip"} onClick={() => setPerson("")}>
                Alle
              </button>
              {members.map((m) => (
                <button key={m.id} className={person === m.id ? "chip-on" : "chip"} onClick={() => setPerson(m.id)}>
                  {name(m.id)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {groupsByMonth.length === 0 && <p className="py-10 text-center text-slate-500">Ingen treff.</p>}

      {groupsByMonth.map(([month, g]) => (
        <section key={month} className="mb-4">
          <div className="mb-1 flex justify-between px-1 text-sm font-semibold text-slate-500">
            <span>{monthLabel(month)}</span>
            <span>{formatKr(g.total)}</span>
          </div>
          <div className="card divide-y divide-slate-100 py-0!">
            {g.items.map((a) =>
              a.kind === "expense" ? <ExpenseRow key={a.e.id} e={a.e} /> : <SettlementRow key={a.s.id} s={a.s} />,
            )}
          </div>
        </section>
      ))}
    </Shell>
  );
}
