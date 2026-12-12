"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";
import { useApp } from "./AppProvider";

const NAV = [
  { href: "/", label: "Oversikt", icon: "🏠" },
  { href: "/historikk", label: "Historikk", icon: "🧾" },
  { href: "/oppgjor", label: "Oppgjør", icon: "🤝" },
  { href: "/mer", label: "Mer", icon: "⚙️" },
];

/** Felles ramme: venter på innlogging/data, viser bunnmeny og "+ Utlegg"-knapp. */
export function Shell({
  title,
  children,
  hideFab = false,
  back,
}: {
  title?: string;
  children: React.ReactNode;
  hideFab?: boolean;
  back?: string;
}) {
  const { status, error, group, groups } = useApp();
  const pathname = usePathname();

  if (status === "loading" || status === "signedOut") {
    return (
      <div className="flex flex-1 items-center justify-center text-slate-400">
        <span className="animate-pulse">Laster …</span>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="mx-auto max-w-md p-6">
        <p className="rounded-xl bg-red-50 p-4 text-red-700">Noe gikk galt: {error}</p>
        <button className="btn-secondary mt-4 w-full" onClick={() => location.reload()}>
          Prøv igjen
        </button>
      </div>
    );
  }

  if (status === "noGroup") {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <p className="mt-10 text-lg font-semibold">Du er ikke med i noen gruppe ennå</p>
        <p className="mt-2 text-slate-500">Be den som administrerer appen om å legge deg til i husholdningen.</p>
        <button className="btn-secondary mt-6" onClick={() => api.signOut()}>
          Logg ut
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col pb-28">
      {api.demo && (
        <div className="bg-amber-100 px-4 py-1.5 text-center text-xs text-amber-900">
          Demomodus – data lagres kun i denne nettleseren
        </div>
      )}
      <header className="sticky top-0 z-10 flex items-center gap-2 bg-slate-50/90 px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-3 backdrop-blur">
        {back && (
          <Link href={back} className="-ml-2 rounded-full px-2 py-1 text-2xl text-slate-500" aria-label="Tilbake">
            ‹
          </Link>
        )}
        <h1 className="flex-1 truncate text-xl font-bold">{title ?? group?.name}</h1>
        {groups.length > 1 && !back && (
          <Link href="/mer" className="rounded-full bg-white px-3 py-1 text-xs text-slate-600 shadow-sm">
            {group?.name} ▾
          </Link>
        )}
      </header>

      <main className="flex-1 px-4">{children}</main>

      {!hideFab && (
        <Link
          href="/utlegg"
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+5rem)] left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full bg-emerald-600 px-6 py-3.5 text-lg font-semibold text-white shadow-lg shadow-emerald-600/30 active:scale-95"
        >
          <span className="text-2xl leading-none">＋</span> Utlegg
        </Link>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-md">
          {NAV.map((n) => {
            const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`flex flex-1 flex-col items-center py-2 text-xs ${active ? "text-emerald-700 font-semibold" : "text-slate-500"}`}
              >
                <span className="text-xl">{n.icon}</span>
                {n.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
