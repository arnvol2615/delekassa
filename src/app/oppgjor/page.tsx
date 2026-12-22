"use client";

import { useMemo, useState } from "react";
import { SettlementRow } from "@/components/ActivityList";
import { useApp } from "@/components/AppProvider";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";
import { computeBalances, simplifyDebts, type Transfer } from "@/lib/balances";
import { todayISO } from "@/lib/dates";
import { centsToInput, formatKr, parseKr } from "@/lib/money";

export default function SettlePage() {
  const { me, members, expenses, settlements, group, name, refresh } = useApp();
  const [open, setOpen] = useState<Transfer | null>(null);
  const [custom, setCustom] = useState(false);

  const transfers = useMemo(
    () => simplifyDebts(computeBalances(members.map((m) => m.id), expenses, settlements)),
    [members, expenses, settlements],
  );

  async function removeSettlement(id: string) {
    if (!confirm("Angre dette oppgjøret?")) return;
    await api.deleteSettlement(id);
    await refresh();
  }

  return (
    <Shell title="Oppgjør">
      <section className="card mb-4">
        <h2 className="mb-2 text-sm font-semibold text-slate-500">Forslag til oppgjør</h2>
        {transfers.length === 0 ? (
          <p className="py-6 text-center text-lg">{members.length < 2 ? "Bare du er med ennå, så det er ingenting å gjøre opp." : "Alt er gjort opp 🎉"}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {transfers.map((t) => {
              const involved = t.from === me?.id || t.to === me?.id;
              return (
                <li key={t.from + t.to} className="flex items-center gap-3 py-3">
                  <div className="flex-1">
                    <div className={involved ? "font-semibold" : ""}>
                      {name(t.from)} → {name(t.to)}
                    </div>
                    <div className="text-sm text-slate-500">{formatKr(t.amount)}</div>
                  </div>
                  <button
                    className="btn-primary px-3! py-2! text-sm"
                    onClick={() => {
                      setCustom(false);
                      setOpen(t);
                    }}
                  >
                    Merk betalt
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-xs text-slate-400">
          Gjelden er forenklet til færrest mulig overføringer. Betal med Vipps eller bank, og trykk «Merk betalt».
        </p>
      </section>

      <button
        className="btn-secondary mb-4 w-full text-sm"
        onClick={() => {
          setCustom(true);
          setOpen({ from: me?.id ?? "", to: members.find((m) => m.id !== me?.id)?.id ?? "", amount: 0 });
        }}
      >
        Registrer annen betaling
      </button>

      {settlements.length > 0 && (
        <section className="card">
          <h2 className="mb-1 text-sm font-semibold text-slate-500">Tidligere oppgjør</h2>
          <div className="divide-y divide-slate-100">
            {settlements.slice(0, 30).map((s) => (
              <SettlementRow key={s.id} s={s} onDelete={() => removeSettlement(s.id)} />
            ))}
          </div>
        </section>
      )}

      {open && group && (
        <SettleSheet
          initial={open}
          custom={custom}
          onClose={() => setOpen(null)}
          onSaved={async () => {
            setOpen(null);
            await refresh();
          }}
        />
      )}
    </Shell>
  );
}

function SettleSheet({
  initial,
  custom,
  onClose,
  onSaved,
}: {
  initial: Transfer;
  custom: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { members, group, name } = useApp();
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [amount, setAmount] = useState(initial.amount ? centsToInput(initial.amount) : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cents = parseKr(amount);

  async function save() {
    if (!group) return;
    if (!cents || cents <= 0) return setErr("Ugyldig beløp");
    if (from === to) return setErr("Velg to forskjellige personer");
    setBusy(true);
    try {
      await api.addSettlement({ group_id: group.id, from_user: from, to_user: to, amount_cents: cents, settled_on: todayISO() });
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Kunne ikke lagre");
      setBusy(false);
    }
  }

  async function copyAmount() {
    if (cents) await navigator.clipboard?.writeText(centsToInput(cents)).catch(() => {});
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end bg-black/40" onClick={onClose}>
      <div
        className="mx-auto w-full max-w-md rounded-t-3xl bg-slate-50 p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-300" />
        <h2 className="mb-4 text-lg font-bold">Registrer betaling</h2>

        {custom ? (
          <div className="mb-3 grid grid-cols-2 gap-3">
            <label>
              <span className="label">Fra</span>
              <select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {name(m.id)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Til</span>
              <select className="input" value={to} onChange={(e) => setTo(e.target.value)}>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {name(m.id)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <p className="mb-3 text-slate-600">
            <b>{name(from)}</b> betaler <b>{name(to)}</b>
          </p>
        )}

        <label className="label" htmlFor="settle-amount">
          Beløp
        </label>
        <div className="flex gap-2">
          <input
            id="settle-amount"
            className="input text-xl font-semibold"
            inputMode="decimal"
            value={amount}
            autoFocus={custom}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d,.\s]/g, ""))}
          />
          <button type="button" className="btn-secondary shrink-0 text-sm" onClick={copyAmount}>
            Kopier
          </button>
        </div>

        {err && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button className="btn-secondary" onClick={onClose}>
            Avbryt
          </button>
          <button className="btn-primary" onClick={save} disabled={busy}>
            {busy ? "Lagrer …" : "Bekreft betalt"}
          </button>
        </div>
      </div>
    </div>
  );
}
