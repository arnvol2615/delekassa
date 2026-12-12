/**
 * Demomodus: brukes når Supabase ikke er konfigurert. Alt lagres kun i
 * nettleserens localStorage, slik at appen kan prøves uten backend.
 */
import { allocate } from "../money";
import { todayISO } from "../dates";
import type { ExpenseWithShares, Group, Profile, RecurringExpense, Settlement } from "../types";
import type { Api } from "./types";

type DB = {
  userId: string | null;
  profiles: Profile[];
  groups: Group[];
  members: { group_id: string; user_id: string }[];
  expenses: ExpenseWithShares[];
  settlements: Settlement[];
  recurring: RecurringExpense[];
  receipts: Record<string, string>;
};

const KEY = "delekassa-demo";
const G = "demo-group";

function seed(): DB {
  const p = [
    { id: "demo-a", email: "deg@demo.no", display_name: "Deg" },
    { id: "demo-b", email: "kari@demo.no", display_name: "Kari" },
    { id: "demo-c", email: "ola@demo.no", display_name: "Ola" },
  ];
  const now = new Date().toISOString();
  const d = (daysAgo: number) => {
    const t = new Date(todayISO() + "T12:00:00");
    t.setDate(t.getDate() - daysAgo);
    return t.toISOString().slice(0, 10);
  };
  const exp = (id: string, description: string, amount: number, paid_by: string, daysAgo: number, category: string): ExpenseWithShares => {
    const parts = allocate(amount, [1, 1, 1]);
    return {
      id, group_id: G, description, amount_cents: amount, paid_by, expense_date: d(daysAgo), category,
      split_mode: "equal", receipt_path: null, recurring_id: null, created_by: paid_by, created_at: now,
      updated_by: null, updated_at: null,
      expense_shares: p.map((x, i) => ({ user_id: x.id, amount_cents: parts[i], weight: null })),
    };
  };
  return {
    userId: null,
    profiles: p,
    groups: [{ id: G, name: "Husholdningen" }],
    members: p.map((x) => ({ group_id: G, user_id: x.id })),
    expenses: [
      exp("e1", "Rema 1000", 84250, "demo-b", 0, "Mat"),
      exp("e2", "Strøm november", 129900, "demo-a", 3, "Strøm"),
      exp("e3", "Pizza fredag", 45900, "demo-c", 5, "Restaurant"),
      exp("e4", "Kiwi", 31270, "demo-a", 8, "Mat"),
    ],
    settlements: [],
    recurring: [],
    receipts: {},
  };
}

function load(): DB {
  if (typeof window === "undefined") return seed();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as DB;
  } catch {}
  const db = seed();
  save(db);
  return db;
}

function save(db: DB) {
  localStorage.setItem(KEY, JSON.stringify(db));
}

function mutate<T>(fn: (db: DB) => T): T {
  const db = load();
  const r = fn(db);
  save(db);
  return r;
}

const listeners = new Set<(id: string | null) => void>();
const uid = () => crypto.randomUUID();

export const demoApi: Api = {
  demo: true,

  async getUserId() {
    return load().userId;
  },
  onAuthChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
  async sendCode() {},
  async verifyCode() {
    mutate((db) => (db.userId = "demo-a"));
    listeners.forEach((l) => l("demo-a"));
  },
  async signOut() {
    mutate((db) => (db.userId = null));
    listeners.forEach((l) => l(null));
  },

  async getProfile(userId) {
    return load().profiles.find((p) => p.id === userId) ?? null;
  },
  async updateDisplayName(userId, name) {
    mutate((db) => {
      const p = db.profiles.find((x) => x.id === userId);
      if (p) p.display_name = name.trim();
    });
  },
  async listGroups() {
    const db = load();
    return db.groups.filter((g) => db.members.some((m) => m.group_id === g.id && m.user_id === db.userId));
  },
  async listMembers(groupId) {
    const db = load();
    return db.profiles
      .filter((p) => db.members.some((m) => m.group_id === groupId && m.user_id === p.id))
      .sort((a, b) => a.display_name.localeCompare(b.display_name, "nb"));
  },
  async knownPeople() {
    return load().profiles;
  },
  async createGroup(name, memberIds) {
    return mutate((db) => {
      const id = uid();
      db.groups.push({ id, name });
      for (const u of new Set([db.userId!, ...memberIds])) db.members.push({ group_id: id, user_id: u });
      return id;
    });
  },
  async addGroupMember(groupId, userId) {
    mutate((db) => {
      if (!db.members.some((m) => m.group_id === groupId && m.user_id === userId))
        db.members.push({ group_id: groupId, user_id: userId });
    });
  },

  async loadExpenses(groupId) {
    return load()
      .expenses.filter((e) => e.group_id === groupId)
      .sort((a, b) => b.expense_date.localeCompare(a.expense_date) || b.created_at.localeCompare(a.created_at));
  },
  async loadSettlements(groupId) {
    return load()
      .settlements.filter((s) => s.group_id === groupId)
      .sort((a, b) => b.settled_on.localeCompare(a.settled_on) || b.created_at.localeCompare(a.created_at));
  },
  async saveExpense(i) {
    const sum = i.shares.reduce((a, s) => a + s.amount_cents, 0);
    if (sum !== i.amountCents) throw new Error("Fordelingen stemmer ikke med beløpet");
    return mutate((db) => {
      const now = new Date().toISOString();
      const base = {
        group_id: i.groupId, description: i.description.trim(), amount_cents: i.amountCents,
        paid_by: i.paidBy, expense_date: i.date, category: i.category || "Annet", split_mode: i.splitMode,
        receipt_path: i.receiptPath,
        expense_shares: i.shares.filter((s) => s.amount_cents > 0 || s.weight !== null),
      };
      if (i.id) {
        const e = db.expenses.find((x) => x.id === i.id);
        if (!e) throw new Error("Fant ikke utlegget");
        Object.assign(e, base, { updated_by: db.userId, updated_at: now });
        return e.id;
      }
      const id = uid();
      db.expenses.push({
        id, ...base, recurring_id: null, created_by: db.userId, created_at: now, updated_by: null, updated_at: null,
      });
      return id;
    });
  },
  async deleteExpense(id) {
    mutate((db) => (db.expenses = db.expenses.filter((e) => e.id !== id)));
  },
  async addSettlement(s) {
    mutate((db) =>
      db.settlements.push({ ...s, note: s.note ?? null, id: uid(), created_by: db.userId, created_at: new Date().toISOString() }),
    );
  },
  async deleteSettlement(id) {
    mutate((db) => (db.settlements = db.settlements.filter((s) => s.id !== id)));
  },

  async listRecurring(groupId) {
    return load().recurring.filter((r) => r.group_id === groupId).sort((a, b) => a.day_of_month - b.day_of_month);
  },
  async addRecurring(r) {
    mutate((db) => db.recurring.push({ ...r, id: uid(), active: true }));
  },
  async setRecurringActive(id, active) {
    mutate((db) => {
      const r = db.recurring.find((x) => x.id === id);
      if (r) r.active = active;
    });
  },
  async deleteRecurring(id) {
    mutate((db) => (db.recurring = db.recurring.filter((r) => r.id !== id)));
  },
  async runDueRecurring(groupId) {
    return mutate((db) => {
      let n = 0;
      const today = todayISO();
      for (const r of db.recurring) {
        if (r.group_id !== groupId || !r.active) continue;
        while (r.next_date <= today) {
          const parts = allocate(r.amount_cents, r.participants.map(() => 1));
          db.expenses.push({
            id: uid(), group_id: groupId, description: r.description, amount_cents: r.amount_cents,
            paid_by: r.paid_by, expense_date: r.next_date, category: r.category, split_mode: "equal",
            receipt_path: null, recurring_id: r.id, created_by: db.userId, created_at: new Date().toISOString(),
            updated_by: null, updated_at: null,
            expense_shares: r.participants.map((u, i) => ({ user_id: u, amount_cents: parts[i], weight: null })),
          });
          const d = new Date(r.next_date.slice(0, 7) + "-01T12:00:00");
          d.setMonth(d.getMonth() + 1);
          r.next_date = `${d.toISOString().slice(0, 7)}-${String(r.day_of_month).padStart(2, "0")}`;
          n++;
        }
      }
      return n;
    });
  },

  async uploadReceipt(_groupId, file) {
    const dataUrl = await new Promise<string>((res) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result as string);
      fr.readAsDataURL(file);
    });
    return mutate((db) => {
      const path = uid();
      db.receipts[path] = dataUrl;
      return path;
    });
  },
  async receiptUrl(path) {
    return load().receipts[path] ?? null;
  },
  async deleteReceipt(path) {
    mutate((db) => delete db.receipts[path]);
  },
};
