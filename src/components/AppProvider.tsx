"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { ExpenseWithShares, Group, Profile, Settlement } from "@/lib/types";

type Status = "loading" | "signedOut" | "noGroup" | "ready" | "error";

type Ctx = {
  status: Status;
  error: string | null;
  me: Profile | null;
  groups: Group[];
  group: Group | null;
  members: Profile[];
  expenses: ExpenseWithShares[];
  settlements: Settlement[];
  /** Henter utlegg/oppgjør for aktiv gruppe på nytt. */
  refresh: () => Promise<void>;
  /** Henter profil, grupper og medlemmer på nytt (etter endringer i innstillinger). */
  reloadAll: () => Promise<void>;
  selectGroup: (id: string) => void;
  name: (userId: string) => string;
};

const AppCtx = createContext<Ctx | null>(null);
const GROUP_KEY = "delekassa-group";

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp må brukes inne i AppProvider");
  return c;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const userIdRef = useRef<string | null | undefined>(undefined);
  const [me, setMe] = useState<Profile | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [members, setMembers] = useState<Profile[]>([]);
  const [expenses, setExpenses] = useState<ExpenseWithShares[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const recurringRan = useRef(new Set<string>());

  const pathname = usePathname();
  const router = useRouter();

  const loadGroupData = useCallback(async (gid: string) => {
    if (!recurringRan.current.has(gid)) {
      recurringRan.current.add(gid);
      await api.runDueRecurring(gid).catch(() => 0);
    }
    const [m, e, s] = await Promise.all([api.listMembers(gid), api.loadExpenses(gid), api.loadSettlements(gid)]);
    setMembers(m);
    setExpenses(e);
    setSettlements(s);
  }, []);

  const reloadAll = useCallback(async () => {
    const userId = userIdRef.current;
    if (!userId) return;
    try {
      const [profile, gs] = await Promise.all([api.getProfile(userId), api.listGroups()]);
      setMe(profile);
      setGroups(gs);
      if (gs.length === 0) {
        setStatus("noGroup");
        return;
      }
      const saved = typeof window !== "undefined" ? localStorage.getItem(GROUP_KEY) : null;
      const gid = gs.find((g) => g.id === saved)?.id ?? gs[0].id;
      setGroupId(gid);
      await loadGroupData(gid);
      setStatus("ready");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus("error");
    }
  }, [loadGroupData]);

  // Følg innloggingsstatus (tilstand oppdateres kun i callbacks)
  useEffect(() => {
    let alive = true;
    const handleUser = (id: string | null) => {
      if (!alive || id === userIdRef.current) return; // f.eks. token-fornyelse for samme bruker
      userIdRef.current = id;
      if (id === null) {
        recurringRan.current.clear();
        setMe(null);
        setGroups([]);
        setMembers([]);
        setExpenses([]);
        setSettlements([]);
        setStatus("signedOut");
        return;
      }
      setStatus("loading");
      reloadAll();
    };
    api.getUserId().then(handleUser);
    const off = api.onAuthChange(handleUser);
    return () => {
      alive = false;
      off();
    };
  }, [reloadAll]);

  // Ruting: send utloggede til /login, og innloggede bort fra /login
  useEffect(() => {
    if (status === "signedOut" && pathname !== "/login") router.replace("/login");
    if ((status === "ready" || status === "noGroup") && pathname === "/login") router.replace("/");
  }, [status, pathname, router]);

  // Oppdater data når appen kommer i forgrunnen igjen (andre kan ha lagt inn utlegg)
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible" && groupId && status === "ready") loadGroupData(groupId);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [groupId, status, loadGroupData]);

  const refresh = useCallback(async () => {
    if (groupId) await loadGroupData(groupId);
  }, [groupId, loadGroupData]);

  const selectGroup = useCallback(
    (id: string) => {
      localStorage.setItem(GROUP_KEY, id);
      setGroupId(id);
      loadGroupData(id);
    },
    [loadGroupData],
  );

  const value = useMemo<Ctx>(() => {
    const names = new Map(members.map((m) => [m.id, m.display_name]));
    return {
      status,
      error,
      me,
      groups,
      group: groups.find((g) => g.id === groupId) ?? null,
      members,
      expenses,
      settlements,
      refresh,
      reloadAll,
      selectGroup,
      name: (id) => (id === me?.id ? "Deg" : names.get(id) ?? "Ukjent"),
    };
  }, [status, error, me, groups, groupId, members, expenses, settlements, refresh, reloadAll, selectGroup]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
