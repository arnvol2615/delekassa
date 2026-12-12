export type Profile = {
  id: string;
  email: string;
  display_name: string;
};

export type Group = {
  id: string;
  name: string;
};

export type SplitMode = "equal" | "exact" | "percent" | "shares";

export type ExpenseShare = {
  user_id: string;
  amount_cents: number;
  weight: number | null;
};

export type Expense = {
  id: string;
  group_id: string;
  description: string;
  amount_cents: number;
  paid_by: string;
  expense_date: string;
  category: string;
  split_mode: SplitMode;
  receipt_path: string | null;
  recurring_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_by: string | null;
  updated_at: string | null;
};

export type ExpenseWithShares = Expense & { expense_shares: ExpenseShare[] };

export type Settlement = {
  id: string;
  group_id: string;
  from_user: string;
  to_user: string;
  amount_cents: number;
  settled_on: string;
  note: string | null;
  created_by: string | null;
  created_at: string;
};

export type RecurringExpense = {
  id: string;
  group_id: string;
  description: string;
  amount_cents: number;
  paid_by: string;
  category: string;
  participants: string[];
  day_of_month: number;
  next_date: string;
  active: boolean;
};
