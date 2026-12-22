"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ActivityItems, mergeActivity } from "@/components/ActivityList";
import { useApp } from "@/components/AppProvider";
import { Shell } from "@/components/Shell";
import { computeBalances, simplifyDebts } from "@/lib/balances";
import { formatKr } from "@/lib/money";

export default function Overview() {
  const { me, members, expenses, settlements, name, status } = useApp();

  const { mine, transfers, others } = useMemo(() => {
    const bal = computeBalances(
      members.map((m) => m.id),
      expenses,
      settlements,
    );
    const transfers = simplifyDebts(bal);
    const others = members.filter((m) => m.id !== me?.id).map((m) => ({ ...m, bal: bal.get(m.id) ?? 0 }));
    return { mine: bal.get(me?.id ?? "") ?? 0, transfers, others };
  }, [members, expenses, settlements, me]);

  const myTransfers = transfers.filter((t) => t.from === me?.id || t.to === me?.id);
  const alone = others.length === 0;
  const recent = mergeActivity(expenses, settlements).slice(0, 8);

  return (
    <Shell>
      {status === "ready" && (
        <>
          <section
            className={`card mb-4 text-center ${mine > 0 ? "bg-emerald-600! text-white ring-0!" : mine < 0 ? "bg-orange-500! text-white ring-0!" : ""}`}
          >
            <div className="text-sm opacity-80">
              {mine > 0 ? "Du skal ha tilbake" : mine < 0 ? "Du skylder totalt" : "Status"}
            </div>
            <div className={`mt-1 font-bold tracking-tight ${alone && mine === 0 ? "text-2xl" : "text-4xl"}`}>
              {mine !== 0 ? formatKr(Math.abs(mine)) : alone ? "Bare du er med ennå" : "Alt er gjort opp 🎉"}
            </div>
            {alone && (
              <p className="mt-2 text-sm opacity-80">
                Utlegg fordeles først når flere har logget inn. Tidligere utlegg må du redigere for å dele dem.
              </p>
            )}
            {myTransfers.length > 0 && (
              <div className="mt-3 space-y-0.5 text-sm">
                {myTransfers.map((t) => (
                  <div key={t.from + t.to}>
                    {t.from === me?.id
                      ? `Du skylder ${name(t.to)} ${formatKr(t.amount)}`
                      : `${name(t.from)} skylder deg ${formatKr(t.amount)}`}
                  </div>
                ))}
              </div>
            )}
            {transfers.length > 0 && (
              <Link
                href="/oppgjor"
                className={`mt-4 inline-block rounded-full px-4 py-1.5 text-sm font-semibold ${mine === 0 ? "bg-slate-100 text-slate-700" : "bg-white/20"}`}
              >
                Gjør opp →
              </Link>
            )}
          </section>

          {others.length > 1 && (
            <section className="card mb-4">
              <h2 className="mb-2 text-sm font-semibold text-slate-500">Saldo per person</h2>
              <ul className="space-y-1.5">
                {others.map((o) => (
                  <li key={o.id} className="flex justify-between text-sm">
                    <span>{o.display_name}</span>
                    <span className={o.bal > 0 ? "text-emerald-700" : o.bal < 0 ? "text-orange-600" : "text-slate-400"}>
                      {o.bal === 0 ? "i balanse" : o.bal > 0 ? `skal ha ${formatKr(o.bal)}` : `skylder ${formatKr(-o.bal)}`}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card">
            <div className="mb-1 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-500">Siste aktivitet</h2>
              <Link href="/historikk" className="text-sm text-emerald-700">
                Se alle
              </Link>
            </div>
            {recent.length === 0 ? (
              <p className="py-6 text-center text-slate-500">
                Ingen utlegg ennå. Trykk <b>＋ Utlegg</b> for å registrere det første.
              </p>
            ) : (
              <ActivityItems items={recent} />
            )}
          </section>
        </>
      )}
    </Shell>
  );
}
