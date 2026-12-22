"use client";

import Link from "next/link";
import { categoryEmoji } from "@/lib/categories";
import { shortDate } from "@/lib/dates";
import { formatKr } from "@/lib/money";
import type { ExpenseWithShares, Settlement } from "@/lib/types";
import { useApp } from "./AppProvider";

export type Activity =
  | { kind: "expense"; date: string; created: string; e: ExpenseWithShares }
  | { kind: "settlement"; date: string; created: string; s: Settlement };

export function mergeActivity(expenses: ExpenseWithShares[], settlements: Settlement[]): Activity[] {
  return [
    ...expenses.map((e) => ({ kind: "expense" as const, date: e.expense_date, created: e.created_at, e })),
    ...settlements.map((s) => ({ kind: "settlement" as const, date: s.settled_on, created: s.created_at, s })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created));
}

function DateColumn({ iso }: { iso: string }) {
  const { month, day, year } = shortDate(iso);
  return (
    <time dateTime={iso} className="w-7 shrink-0 text-center leading-tight text-slate-500">
      <span className="block text-xs">{month}</span>
      <span className="block text-base font-medium text-slate-700">{day}</span>
      {year && <span className="block text-[10px]">{year}</span>}
    </time>
  );
}

export function ExpenseRow({ e }: { e: ExpenseWithShares }) {
  const { me, name } = useApp();
  const myShare = e.expense_shares.find((s) => s.user_id === me?.id)?.amount_cents ?? 0;
  const iPaid = e.paid_by === me?.id;
  const net = iPaid ? e.amount_cents - myShare : -myShare;

  return (
    <Link href={`/utlegg?id=${e.id}`} className="flex items-center gap-3 py-3 active:bg-slate-50">
      <DateColumn iso={e.expense_date} />
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xl">
        {categoryEmoji(e.category)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">
          {e.description}
          {e.recurring_id && <span className="ml-1 text-xs text-slate-400">↻</span>}
          {e.receipt_path && <span className="ml-1 text-xs text-slate-400">📎</span>}
        </div>
        <div className="truncate text-xs text-slate-500">
          {iPaid ? "Du" : name(e.paid_by)} betalte {formatKr(e.amount_cents)}
        </div>
      </div>
      <div className="text-right text-sm">
        {net > 0 && <span className="text-emerald-700">+{formatKr(net)}</span>}
        {net < 0 && <span className="text-orange-600">−{formatKr(-net)}</span>}
        {net === 0 && <span className="text-slate-400">–</span>}
      </div>
    </Link>
  );
}

export function SettlementRow({ s, onDelete }: { s: Settlement; onDelete?: () => void }) {
  const { me, name } = useApp();
  return (
    <div className="flex items-center gap-3 py-3">
      <DateColumn iso={s.settled_on} />
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-xl">💸</div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">
          {s.from_user === me?.id ? "Du" : name(s.from_user)} betalte {s.to_user === me?.id ? "deg" : name(s.to_user)}
        </div>
        <div className="text-xs text-slate-500">
          Oppgjør
          {s.note ? ` · ${s.note}` : ""}
        </div>
      </div>
      <div className="text-sm font-medium text-slate-700">{formatKr(s.amount_cents)}</div>
      {onDelete && (
        <button onClick={onDelete} className="ml-1 px-2 text-slate-400" aria-label="Slett oppgjør">
          ✕
        </button>
      )}
    </div>
  );
}

export function ActivityItems({ items }: { items: Activity[] }) {
  return (
    <div className="divide-y divide-slate-100">
      {items.map((a) =>
        a.kind === "expense" ? <ExpenseRow key={a.e.id} e={a.e} /> : <SettlementRow key={a.s.id} s={a.s} />,
      )}
    </div>
  );
}
