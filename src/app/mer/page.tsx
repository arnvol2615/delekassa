"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";
import type { Profile } from "@/lib/types";

export default function MorePage() {
  const { me, groups, group, members, selectGroup, reloadAll, expenses, settlements, name } = useApp();
  const [nameDraft, setDisplayName] = useState<string | null>(null);
  const displayName = nameDraft ?? me?.display_name ?? "";
  const [saved, setSaved] = useState(false);
  const [people, setPeople] = useState<Profile[]>([]);
  const [newGroup, setNewGroup] = useState("");
  const [newMembers, setNewMembers] = useState<Set<string>>(new Set());
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api.knownPeople().then(setPeople).catch(() => {});
  }, [groups]);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    if (!me || !displayName.trim()) return;
    await api.updateDisplayName(me.id, displayName);
    await reloadAll();
    setDisplayName(null);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  async function createGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!newGroup.trim()) return;
    try {
      const id = await api.createGroup(newGroup.trim(), [...newMembers]);
      localStorage.setItem("delekassa-group", id);
      setNewGroup("");
      setNewMembers(new Set());
      await reloadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Kunne ikke opprette gruppe");
    }
  }

  async function addMember(userId: string) {
    if (!group) return;
    await api.addGroupMember(group.id, userId);
    await reloadAll();
  }

  function exportCsv() {
    const rows: string[][] = [["Type", "Dato", "Beskrivelse", "Kategori", "Beløp", "Betalt av", ...members.map((m) => `Andel ${m.display_name}`)]];
    const kr = (c: number) => (c / 100).toFixed(2).replace(".", ",");
    for (const e of expenses) {
      rows.push([
        "Utlegg",
        e.expense_date,
        e.description,
        e.category,
        kr(e.amount_cents),
        name(e.paid_by),
        ...members.map((m) => kr(e.expense_shares.find((s) => s.user_id === m.id)?.amount_cents ?? 0)),
      ]);
    }
    for (const s of settlements) {
      rows.push(["Oppgjør", s.settled_on, `${name(s.from_user)} → ${name(s.to_user)}`, "", kr(s.amount_cents), name(s.from_user), ...members.map(() => "")]);
    }
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `delekassa-${group?.name ?? "eksport"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const notInGroup = people.filter((p) => !members.some((m) => m.id === p.id));
  const others = people.filter((p) => p.id !== me?.id);

  return (
    <Shell title="Mer">
      <div className="space-y-4">
        <nav className="card divide-y divide-slate-100 py-0!">
          <Link href="/faste" className="flex items-center justify-between py-3.5">
            <span>↻ Faste utlegg</span>
            <span className="text-slate-400">›</span>
          </Link>
          <Link href="/statistikk" className="flex items-center justify-between py-3.5">
            <span>📊 Statistikk</span>
            <span className="text-slate-400">›</span>
          </Link>
        </nav>

        <form onSubmit={saveName} className="card">
          <label className="label" htmlFor="dn">
            Ditt navn
          </label>
          <div className="flex gap-2">
            <input id="dn" className="input" value={displayName} maxLength={40} onChange={(e) => setDisplayName(e.target.value)} />
            <button className="btn-primary shrink-0">{saved ? "✓" : "Lagre"}</button>
          </div>
          <p className="mt-2 text-xs text-slate-400">Innlogget som {me?.email}</p>
        </form>

        <section className="card space-y-3">
          <h2 className="text-sm font-semibold text-slate-500">Grupper</h2>
          <div className="flex flex-wrap gap-2">
            {groups.map((g) => (
              <button key={g.id} className={g.id === group?.id ? "chip-on" : "chip"} onClick={() => selectGroup(g.id)}>
                {g.name}
              </button>
            ))}
          </div>
          <div className="text-sm text-slate-600">
            Medlemmer i {group?.name}: {members.map((m) => m.display_name).join(", ")}
          </div>
          {notInGroup.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-500">Legg til:</span>
              {notInGroup.map((p) => (
                <button key={p.id} className="chip" onClick={() => addMember(p.id)}>
                  ＋ {p.display_name}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={createGroup} className="space-y-2 border-t border-slate-100 pt-3">
            <span className="label">Ny gruppe (f.eks. «Ferie 2027»)</span>
            <input className="input" placeholder="Navn på gruppe" value={newGroup} onChange={(e) => setNewGroup(e.target.value)} />
            {others.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {others.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    className={newMembers.has(p.id) ? "chip-on" : "chip"}
                    onClick={() => {
                      const s = new Set(newMembers);
                      if (s.has(p.id)) s.delete(p.id);
                      else s.add(p.id);
                      setNewMembers(s);
                    }}
                  >
                    {p.display_name}
                  </button>
                ))}
              </div>
            )}
            <button className="btn-secondary w-full" disabled={!newGroup.trim()}>
              Opprett gruppe
            </button>
          </form>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <p className="text-xs text-slate-400">
            Nye personer må først inviteres av administrator (se README), og logge inn én gang.
          </p>
        </section>

        <section className="card space-y-2">
          <h2 className="text-sm font-semibold text-slate-500">Installer på telefonen</h2>
          <p className="text-sm text-slate-600">
            <b>iPhone:</b> Åpne i Safari → Del-knappen → «Legg til på Hjem-skjerm».
            <br />
            <b>Android:</b> Åpne i Chrome → ⋮-menyen → «Installer app».
          </p>
        </section>

        <button className="btn-secondary w-full" onClick={exportCsv}>
          Eksporter {group?.name} til CSV
        </button>
        <button className="btn-danger w-full" onClick={() => api.signOut()}>
          Logg ut
        </button>
      </div>
    </Shell>
  );
}
