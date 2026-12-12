"use client";

import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";
import { CATEGORIES, categoryEmoji, guessCategory } from "@/lib/categories";
import { formatDate, todayISO } from "@/lib/dates";
import { formatKr, parseKr } from "@/lib/money";
import type { RecurringExpense } from "@/lib/types";

function nextOccurrence(day: number): string {
  const today = todayISO();
  const [y, m] = today.split("-").map(Number);
  const thisMonth = `${today.slice(0, 7)}-${String(day).padStart(2, "0")}`;
  if (thisMonth >= today) return thisMonth;
  const d = new Date(y, m, 1); // m er 1-basert => neste måned
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export default function RecurringPage() {
  const { group, members, me, name, refresh } = useApp();
  const [list, setList] = useState<RecurringExpense[]>([]);
  const [adding, setAdding] = useState(false);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [paidBy, setPaidBy] = useState("");
  const [day, setDay] = useState(1);
  const [participants, setParticipants] = useState<Set<string>>(new Set());
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (group) setList(await api.listRecurring(group.id));
  }, [group]);

  useEffect(() => {
    if (!group) return;
    let alive = true;
    api.listRecurring(group.id).then((l) => alive && setList(l));
    return () => {
      alive = false;
    };
  }, [group]);

  function startAdding() {
    setDescription("");
    setAmount("");
    setCategory("");
    setPaidBy(me?.id ?? "");
    setDay(1);
    setParticipants(new Set(members.map((m) => m.id)));
    setErr(null);
    setAdding(true);
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const cents = parseKr(amount);
    if (!group || !cents || !description.trim() || participants.size === 0) {
      return setErr("Fyll inn beskrivelse, beløp og minst én deltaker");
    }
    try {
      await api.addRecurring({
        group_id: group.id,
        description: description.trim(),
        amount_cents: cents,
        paid_by: paidBy,
        category: category || guessCategory(description, new Map()) || "Annet",
        participants: members.map((m) => m.id).filter((id) => participants.has(id)),
        day_of_month: day,
        next_date: nextOccurrence(day),
      });
      setAdding(false);
      // Dersom datoen er i dag, opprett utlegget med en gang
      await api.runDueRecurring(group.id);
      await Promise.all([load(), refresh()]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Kunne ikke lagre");
    }
  }

  return (
    <Shell title="Faste utlegg" back="/mer">
      <p className="mb-4 text-sm text-slate-500">
        Faste utlegg (husleie, strøm, abonnementer) legges inn automatisk hver måned og deles likt.
      </p>

      {list.length > 0 && (
        <div className="card mb-4 divide-y divide-slate-100 py-0!">
          {list.map((r) => (
            <div key={r.id} className={`flex items-center gap-3 py-3 ${r.active ? "" : "opacity-50"}`}>
              <div className="text-xl">{categoryEmoji(r.category)}</div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{r.description}</div>
                <div className="text-xs text-slate-500">
                  {formatKr(r.amount_cents)} · den {r.day_of_month}. · betales av {name(r.paid_by)}
                  {r.active && ` · neste ${formatDate(r.next_date).toLowerCase()}`}
                </div>
              </div>
              <button
                className="text-sm text-slate-500"
                onClick={async () => {
                  await api.setRecurringActive(r.id, !r.active);
                  load();
                }}
              >
                {r.active ? "Pause" : "Start"}
              </button>
              <button
                className="px-1 text-slate-400"
                aria-label="Slett"
                onClick={async () => {
                  if (confirm(`Slette «${r.description}»? Utlegg som allerede er laget beholdes.`)) {
                    await api.deleteRecurring(r.id);
                    load();
                  }
                }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {!adding ? (
        <button className="btn-primary w-full" onClick={startAdding}>
          ＋ Nytt fast utlegg
        </button>
      ) : (
        <form onSubmit={add} className="card space-y-4">
          <input className="input" placeholder="Beskrivelse (f.eks. Husleie)" value={description} onChange={(e) => setDescription(e.target.value)} autoFocus />
          <div className="flex gap-2">
            <input className="input" inputMode="decimal" placeholder="Beløp (kr)" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <label className="flex shrink-0 items-center gap-2 text-sm text-slate-600">
              Dag
              <select className="input w-20!" value={day} onChange={(e) => setDay(Number(e.target.value))}>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
            {CATEGORIES.map((c) => (
              <button type="button" key={c.name} className={`${(category || guessCategory(description, new Map()) || "Annet") === c.name ? "chip-on" : "chip"} shrink-0`} onClick={() => setCategory(c.name)}>
                {c.emoji} {c.name}
              </button>
            ))}
          </div>
          <div>
            <span className="label">Betales av</span>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => (
                <button type="button" key={m.id} className={paidBy === m.id ? "chip-on" : "chip"} onClick={() => setPaidBy(m.id)}>
                  {name(m.id)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="label">Deles likt mellom</span>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => (
                <button
                  type="button"
                  key={m.id}
                  className={participants.has(m.id) ? "chip-on" : "chip"}
                  onClick={() => {
                    const s = new Set(participants);
                    if (s.has(m.id)) s.delete(m.id);
                    else s.add(m.id);
                    setParticipants(s);
                  }}
                >
                  {name(m.id)}
                </button>
              ))}
            </div>
          </div>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className="btn-secondary" onClick={() => setAdding(false)}>
              Avbryt
            </button>
            <button className="btn-primary">Lagre</button>
          </div>
        </form>
      )}
    </Shell>
  );
}
