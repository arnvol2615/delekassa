import { supabase } from "../supabase";
import type { ExpenseWithShares, Group, Profile, RecurringExpense, Settlement } from "../types";
import type { Api } from "./types";

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

/** Postgres bigint kommer som tall fra PostgREST; numeric kan komme som streng. */
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export const supabaseApi: Api = {
  demo: false,

  async getUserId() {
    const { data } = await supabase().auth.getSession();
    return data.session?.user.id ?? null;
  },

  onAuthChange(cb) {
    const { data } = supabase().auth.onAuthStateChange((_e, session) => cb(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  },

  async sendCode(email) {
    const { error } = await supabase().auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: true, emailRedirectTo: `${window.location.origin}/` },
    });
    if (error) {
      if (/invitert|database error/i.test(error.message)) {
        throw new Error("Denne e-postadressen er ikke invitert.");
      }
      throw new Error(error.message);
    }
  },

  async verifyCode(email, code) {
    const { error } = await supabase().auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: "email",
    });
    if (error) throw new Error("Feil eller utløpt kode. Prøv igjen.");
  },

  async signOut() {
    await supabase().auth.signOut();
  },

  async getProfile(userId) {
    const res = await supabase().from("profiles").select("id,email,display_name").eq("id", userId).maybeSingle();
    return check(res) as Profile | null;
  },

  async updateDisplayName(userId, name) {
    check(await supabase().from("profiles").update({ display_name: name.trim() }).eq("id", userId));
  },

  async listGroups() {
    return check(await supabase().from("groups").select("id,name").order("created_at")) as Group[];
  },

  async listMembers(groupId) {
    const rows = check(
      await supabase()
        .from("group_members")
        .select("profiles(id,email,display_name)")
        .eq("group_id", groupId),
    ) as unknown as { profiles: Profile }[];
    return rows.map((r) => r.profiles).sort((a, b) => a.display_name.localeCompare(b.display_name, "nb"));
  },

  async knownPeople() {
    return check(await supabase().rpc("known_people")) as Profile[];
  },

  async createGroup(name, memberIds) {
    return check(await supabase().rpc("create_group", { p_name: name, p_member_ids: memberIds })) as string;
  },

  async addGroupMember(groupId, userId) {
    check(await supabase().rpc("add_group_member", { p_group: groupId, p_user: userId }));
  },

  async loadExpenses(groupId) {
    const rows = check(
      await supabase()
        .from("expenses")
        .select("*, expense_shares(user_id,amount_cents,weight)")
        .eq("group_id", groupId)
        .order("expense_date", { ascending: false })
        .order("created_at", { ascending: false }),
    ) as ExpenseWithShares[];
    return rows.map((e) => ({
      ...e,
      amount_cents: Number(e.amount_cents),
      expense_shares: e.expense_shares.map((s) => ({
        ...s,
        amount_cents: Number(s.amount_cents),
        weight: num(s.weight),
      })),
    }));
  },

  async loadSettlements(groupId) {
    const rows = check(
      await supabase()
        .from("settlements")
        .select("*")
        .eq("group_id", groupId)
        .order("settled_on", { ascending: false })
        .order("created_at", { ascending: false }),
    ) as Settlement[];
    return rows.map((s) => ({ ...s, amount_cents: Number(s.amount_cents) }));
  },

  async saveExpense(i) {
    return check(
      await supabase().rpc("save_expense", {
        p_id: i.id,
        p_group_id: i.groupId,
        p_description: i.description,
        p_amount_cents: i.amountCents,
        p_paid_by: i.paidBy,
        p_expense_date: i.date,
        p_category: i.category,
        p_split_mode: i.splitMode,
        p_shares: i.shares,
        p_receipt_path: i.receiptPath,
      }),
    ) as string;
  },

  async deleteExpense(id) {
    check(await supabase().from("expenses").delete().eq("id", id));
  },

  async addSettlement(s) {
    check(await supabase().from("settlements").insert(s));
  },

  async deleteSettlement(id) {
    check(await supabase().from("settlements").delete().eq("id", id));
  },

  async listRecurring(groupId) {
    const rows = check(
      await supabase().from("recurring_expenses").select("*").eq("group_id", groupId).order("day_of_month"),
    ) as RecurringExpense[];
    return rows.map((r) => ({ ...r, amount_cents: Number(r.amount_cents) }));
  },

  async addRecurring(r) {
    check(await supabase().from("recurring_expenses").insert(r));
  },

  async setRecurringActive(id, active) {
    check(await supabase().from("recurring_expenses").update({ active }).eq("id", id));
  },

  async deleteRecurring(id) {
    check(await supabase().from("recurring_expenses").delete().eq("id", id));
  },

  async runDueRecurring(groupId) {
    return Number(check(await supabase().rpc("run_due_recurring", { p_group: groupId })) ?? 0);
  },

  async uploadReceipt(groupId, file) {
    const path = `${groupId}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase().storage.from("receipts").upload(path, file, {
      contentType: "image/jpeg",
      upsert: false,
    });
    if (error) throw new Error(error.message);
    return path;
  },

  async receiptUrl(path) {
    const { data } = await supabase().storage.from("receipts").createSignedUrl(path, 300);
    return data?.signedUrl ?? null;
  },

  async deleteReceipt(path) {
    await supabase().storage.from("receipts").remove([path]);
  },
};
