"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";
import { CATEGORIES, guessCategory } from "@/lib/categories";
import { formatDate, todayISO } from "@/lib/dates";
import { compressImage } from "@/lib/image";
import { centsToInput, formatKr, parseKr } from "@/lib/money";
import { computeSplit, type SplitState } from "@/lib/split";
import type { ExpenseWithShares, SplitMode } from "@/lib/types";

export default function ExpensePage() {
  return (
    <Suspense>
      <ExpenseRoute />
    </Suspense>
  );
}

function ExpenseRoute() {
  const id = useSearchParams().get("id");
  const { status, expenses, me } = useApp();
  const [nonce, setNonce] = useState(0);

  if (status !== "ready" || !me) return <Shell title="Utlegg" hideFab>{null}</Shell>;

  const existing = id ? expenses.find((e) => e.id === id) ?? null : null;
  if (id && !existing) {
    return (
      <Shell title="Utlegg" back="/historikk" hideFab>
        <p className="py-10 text-center text-slate-500">Fant ikke utlegget.</p>
      </Shell>
    );
  }
  // key => nytt, tomt skjema hver gang (også etter lagring, siden Next bevarer sidetilstand)
  return (
    <ExpenseForm key={`${id ?? "new"}-${nonce}`} existing={existing} onDone={() => setNonce((n) => n + 1)} />
  );
}

const MODES: { mode: SplitMode; label: string }[] = [
  { mode: "equal", label: "Likt" },
  { mode: "exact", label: "Beløp" },
  { mode: "percent", label: "Prosent" },
  { mode: "shares", label: "Andeler" },
];

function initialSplit(e: ExpenseWithShares | null, memberIds: string[]): SplitState {
  if (!e) return { mode: "equal", participants: new Set(memberIds), values: {} };
  const values: Record<string, string> = {};
  for (const s of e.expense_shares) {
    values[s.user_id] =
      e.split_mode === "exact" ? centsToInput(s.amount_cents) : s.weight !== null ? String(s.weight) : "";
  }
  return {
    mode: e.split_mode,
    participants: new Set(e.expense_shares.filter((s) => s.amount_cents > 0).map((s) => s.user_id)),
    values,
  };
}

function ExpenseForm({ existing, onDone }: { existing: ExpenseWithShares | null; onDone: () => void }) {
  const { me, members, expenses, group, refresh, name } = useApp();
  const router = useRouter();
  const memberIds = useMemo(() => members.map((m) => m.id), [members]);

  // Startverdier: tomt skjema med fornuftige standardvalg, eller eksisterende utlegg
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amount_cents) : "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [category, setCategory] = useState(existing?.category ?? "");
  const [categoryTouched, setCategoryTouched] = useState(Boolean(existing));
  const [paidBy, setPaidBy] = useState<string>(existing?.paid_by ?? me?.id ?? "");
  const [date, setDate] = useState(existing?.expense_date ?? todayISO());
  const [split, setSplit] = useState<SplitState>(() => initialSplit(existing, memberIds));
  const [details, setDetails] = useState(Boolean(existing));
  const [receiptPath, setReceiptPath] = useState<string | null>(existing?.receipt_path ?? null);
  const [receiptFile, setReceiptFile] = useState<Blob | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!existing?.receipt_path) return;
    let alive = true;
    api.receiptUrl(existing.receipt_path).then((u) => alive && setReceiptPreview(u));
    return () => {
      alive = false;
    };
  }, [existing?.receipt_path]);

  // Historikk for autoutfylling: beskrivelse -> kategori, og mest brukte beskrivelser
  const { catHistory, favorites } = useMemo(() => {
    const catHistory = new Map<string, string>();
    const counts = new Map<string, { label: string; n: number; category: string }>();
    for (const e of expenses) {
      const k = e.description.trim().toLowerCase();
      if (!catHistory.has(k)) catHistory.set(k, e.category);
      const c = counts.get(k);
      if (c) c.n++;
      else counts.set(k, { label: e.description.trim(), n: 1, category: e.category });
    }
    const favorites = [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 6);
    return { catHistory, favorites };
  }, [expenses]);

  const amountCents = parseKr(amount);
  const effectiveCategory = category || guessCategory(description, catHistory) || "Annet";
  const result = computeSplit(amountCents, memberIds, split);
  const defaultSplit = split.mode === "equal" && split.participants.size === memberIds.length;

  function onDescription(v: string) {
    setDescription(v);
    if (!categoryTouched) setCategory(guessCategory(v, catHistory) ?? "");
  }

  async function onReceipt(file: File | undefined) {
    if (!file) return;
    try {
      const blob = await compressImage(file);
      setReceiptFile(blob);
      setReceiptPreview(URL.createObjectURL(blob));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Kunne ikke lese bildet");
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!group || !me) return;
    if (!amountCents || amountCents <= 0) return setErr("Skriv inn et gyldig beløp");
    if (!description.trim()) return setErr("Skriv hva utlegget gjelder");
    if (result.error) {
      setDetails(true);
      return setErr(result.error);
    }
    setBusy(true);
    setErr(null);
    try {
      let path = receiptPath;
      if (receiptFile) path = await api.uploadReceipt(group.id, receiptFile);
      await api.saveExpense({
        id: existing?.id ?? null,
        groupId: group.id,
        description,
        amountCents,
        paidBy,
        date,
        category: effectiveCategory,
        splitMode: split.mode,
        shares: result.shares,
        receiptPath: path,
      });
      // Gammel kvittering slettes først når endringen er lagret
      if (existing?.receipt_path && existing.receipt_path !== path) {
        api.deleteReceipt(existing.receipt_path).catch(() => {});
      }
      await refresh();
      onDone();
      router.push(existing ? "/historikk" : "/");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Kunne ikke lagre");
      setBusy(false);
    }
  }

  async function remove() {
    if (!existing || !confirm(`Slette «${existing.description}»?`)) return;
    setBusy(true);
    try {
      await api.deleteExpense(existing.id);
      if (existing.receipt_path) api.deleteReceipt(existing.receipt_path).catch(() => {});
      await refresh();
      onDone();
      router.push("/historikk");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Kunne ikke slette");
      setBusy(false);
    }
  }

  const setMode = (mode: SplitMode) => {
    const values: Record<string, string> = {};
    if (mode === "percent") {
      const ids = memberIds.filter((m) => split.participants.has(m));
      ids.forEach((m) => (values[m] = String(+(100 / ids.length).toFixed(2))));
    } else if (mode === "shares") {
      memberIds.forEach((m) => (values[m] = split.participants.has(m) ? "1" : "0"));
    } else if (mode === "exact" && amountCents) {
      result.shares.forEach((s) => (values[s.user_id] = centsToInput(s.amount_cents)));
    }
    setSplit({ ...split, mode, values: mode === split.mode ? split.values : values });
  };

  const today = todayISO();
  const yesterday = (() => {
    const d = new Date(today + "T12:00:00");
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  })();

  return (
    <Shell title={existing ? "Rediger utlegg" : "Nytt utlegg"} back={existing ? "/historikk" : "/"} hideFab>
      <form onSubmit={save} className="space-y-4 pb-4">
        {/* Beløp */}
        <div className="card text-center">
          <div className="flex items-baseline justify-center gap-2">
            <input
              className="w-full bg-transparent text-center text-5xl font-bold tracking-tight outline-none placeholder:text-slate-300"
              inputMode="decimal"
              autoFocus={!existing}
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d,.\s]/g, ""))}
              aria-label="Beløp"
            />
            <span className="text-2xl font-semibold text-slate-400">kr</span>
          </div>
        </div>

        {/* Beskrivelse */}
        <div>
          <input
            className="input"
            placeholder="Hva gjelder det? (f.eks. Rema)"
            value={description}
            onChange={(e) => onDescription(e.target.value)}
            enterKeyHint="done"
            maxLength={120}
            aria-label="Beskrivelse"
          />
          {!existing && favorites.length > 0 && !description && (
            <div className="mt-2 flex flex-wrap gap-2">
              {favorites.map((f) => (
                <button
                  type="button"
                  key={f.label}
                  className="chip"
                  onClick={() => {
                    setDescription(f.label);
                    setCategory(f.category);
                    setCategoryTouched(true);
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Kategori */}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {CATEGORIES.map((c) => (
            <button
              type="button"
              key={c.name}
              className={`${effectiveCategory === c.name ? "chip-on" : "chip"} shrink-0`}
              onClick={() => {
                setCategory(c.name);
                setCategoryTouched(true);
              }}
            >
              {c.emoji} {c.name}
            </button>
          ))}
        </div>

        {/* Sammendrag / detaljer */}
        {!details ? (
          <button type="button" onClick={() => setDetails(true)} className="card flex w-full items-center text-left text-sm">
            <span className="flex-1 text-slate-600">
              Betalt av <b>{name(paidBy)}</b> · {defaultSplit ? "delt likt på alle" : "egen fordeling"} ·{" "}
              {formatDate(date).toLowerCase()}
            </span>
            <span className="font-medium text-emerald-700">Endre</span>
          </button>
        ) : (
          <div className="card space-y-5">
            <div>
              <span className="label">Betalt av</span>
              <div className="flex flex-wrap gap-2">
                {members.map((m) => (
                  <button
                    type="button"
                    key={m.id}
                    className={paidBy === m.id ? "chip-on" : "chip"}
                    onClick={() => setPaidBy(m.id)}
                  >
                    {name(m.id)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="label">Fordeling</span>
              <div className="mb-3 grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
                {MODES.map((m) => (
                  <button
                    type="button"
                    key={m.mode}
                    onClick={() => setMode(m.mode)}
                    className={`rounded-lg py-1.5 text-sm ${split.mode === m.mode ? "bg-white font-semibold shadow-sm" : "text-slate-600"}`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <ul className="space-y-2">
                {members.map((m) => {
                  const share = result.shares.find((s) => s.user_id === m.id)?.amount_cents ?? 0;
                  return (
                    <li key={m.id} className="flex items-center gap-3">
                      {split.mode === "equal" ? (
                        <label className="flex flex-1 items-center gap-3">
                          <input
                            type="checkbox"
                            className="h-5 w-5 accent-emerald-600"
                            checked={split.participants.has(m.id)}
                            onChange={(e) => {
                              const p = new Set(split.participants);
                              if (e.target.checked) p.add(m.id);
                              else p.delete(m.id);
                              setSplit({ ...split, participants: p });
                            }}
                          />
                          <span className="flex-1">{name(m.id)}</span>
                        </label>
                      ) : (
                        <>
                          <span className="flex-1">{name(m.id)}</span>
                          <input
                            className="input w-24! py-2! text-right"
                            inputMode="decimal"
                            value={split.values[m.id] ?? ""}
                            placeholder="0"
                            onChange={(e) =>
                              setSplit({ ...split, values: { ...split.values, [m.id]: e.target.value } })
                            }
                            aria-label={`Andel for ${m.display_name}`}
                          />
                          <span className="w-6 text-sm text-slate-400">
                            {split.mode === "exact" ? "kr" : split.mode === "percent" ? "%" : "×"}
                          </span>
                        </>
                      )}
                      <span className="w-24 text-right text-sm text-slate-500">
                        {result.error ? "" : formatKr(share)}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {result.error && amountCents ? <p className="mt-2 text-sm text-orange-600">{result.error}</p> : null}
            </div>

            <div>
              <span className="label">Dato</span>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={date === today ? "chip-on" : "chip"} onClick={() => setDate(today)}>
                  I dag
                </button>
                <button
                  type="button"
                  className={date === yesterday ? "chip-on" : "chip"}
                  onClick={() => setDate(yesterday)}
                >
                  I går
                </button>
                <input
                  type="date"
                  className="input w-auto! py-1.5!"
                  value={date}
                  max={today}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                  aria-label="Velg dato"
                />
              </div>
            </div>

            <div>
              <span className="label">Kvittering</span>
              {receiptPreview ? (
                <div className="flex items-start gap-3">
                  <a href={receiptPreview} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={receiptPreview} alt="Kvittering" className="h-24 w-24 rounded-xl object-cover ring-1 ring-slate-200" />
                  </a>
                  <button
                    type="button"
                    className="text-sm text-red-600"
                    onClick={() => {
                      setReceiptFile(null);
                      setReceiptPreview(null);
                      setReceiptPath(null);
                    }}
                  >
                    Fjern
                  </button>
                </div>
              ) : (
                <label className="btn-secondary inline-block cursor-pointer text-sm">
                  📷 Ta bilde / velg fil
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => onReceipt(e.target.files?.[0])}
                  />
                </label>
              )}
            </div>
          </div>
        )}

        {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}

        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] pt-2">
          <button className="btn-primary w-full py-4 text-lg" disabled={busy}>
            {busy ? "Lagrer …" : existing ? "Lagre endringer" : "Lagre utlegg"}
          </button>
        </div>

        {existing && (
          <>
            <p className="text-center text-xs text-slate-400">
              Registrert av {existing.created_by ? name(existing.created_by) : "ukjent"}
              {existing.updated_at && existing.updated_by && ` · sist endret av ${name(existing.updated_by)}`}
            </p>
            <button type="button" onClick={remove} className="btn-danger w-full" disabled={busy}>
              Slett utlegg
            </button>
          </>
        )}
      </form>
    </Shell>
  );
}
