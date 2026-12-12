import type {
  ExpenseWithShares,
  Group,
  Profile,
  RecurringExpense,
  Settlement,
  SplitMode,
} from "../types";

export type SaveExpenseInput = {
  id: string | null;
  groupId: string;
  description: string;
  amountCents: number;
  paidBy: string;
  date: string;
  category: string;
  splitMode: SplitMode;
  shares: { user_id: string; amount_cents: number; weight: number | null }[];
  receiptPath: string | null;
};

export type NewRecurringInput = Omit<RecurringExpense, "id" | "active" | "next_date"> & {
  next_date: string;
};

export interface Api {
  readonly demo: boolean;

  // Innlogging
  getUserId(): Promise<string | null>;
  onAuthChange(cb: (userId: string | null) => void): () => void;
  sendCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<void>;
  signOut(): Promise<void>;

  // Profil og grupper
  getProfile(userId: string): Promise<Profile | null>;
  updateDisplayName(userId: string, name: string): Promise<void>;
  listGroups(): Promise<Group[]>;
  listMembers(groupId: string): Promise<Profile[]>;
  knownPeople(): Promise<Profile[]>;
  createGroup(name: string, memberIds: string[]): Promise<string>;
  addGroupMember(groupId: string, userId: string): Promise<void>;

  // Utlegg og oppgjør
  loadExpenses(groupId: string): Promise<ExpenseWithShares[]>;
  loadSettlements(groupId: string): Promise<Settlement[]>;
  saveExpense(input: SaveExpenseInput): Promise<string>;
  deleteExpense(id: string): Promise<void>;
  addSettlement(s: Omit<Settlement, "id" | "created_at" | "created_by" | "note"> & { note?: string | null }): Promise<void>;
  deleteSettlement(id: string): Promise<void>;

  // Faste utlegg
  listRecurring(groupId: string): Promise<RecurringExpense[]>;
  addRecurring(r: NewRecurringInput): Promise<void>;
  setRecurringActive(id: string, active: boolean): Promise<void>;
  deleteRecurring(id: string): Promise<void>;
  runDueRecurring(groupId: string): Promise<number>;

  // Kvitteringer
  uploadReceipt(groupId: string, file: Blob): Promise<string>;
  receiptUrl(path: string): Promise<string | null>;
  deleteReceipt(path: string): Promise<void>;
}
