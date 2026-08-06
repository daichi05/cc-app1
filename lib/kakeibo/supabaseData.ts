import type { SupabaseClient } from "@supabase/supabase-js";
import type { AssetPaymentMethod, Balance, Category, Expense, Income, PaymentMethod } from "./types";

type ExpenseRow = {
  id: string;
  date: string;
  category: string;
  amount: number;
  payment_method: string;
  billing_date: string | null;
  receipt_image: string | null;
  memo: string | null;
};

type IncomeRow = {
  id: string;
  date: string;
  amount: number;
  payment_method: string;
  memo: string | null;
};

type BalanceRow = {
  cash: number;
  paypay: number;
  suica: number;
  rakutenpay: number;
  debit: number;
};

export const DEFAULT_BALANCE: Balance = { cash: 0, paypay: 0, suica: 0, rakutenpay: 0, debit: 0 };

function toExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    date: row.date,
    category: row.category as Category,
    amount: row.amount,
    paymentMethod: row.payment_method as PaymentMethod,
    billingDate: row.billing_date ?? undefined,
    receiptImage: row.receipt_image ?? undefined,
    memo: row.memo ?? undefined,
  };
}

function toIncome(row: IncomeRow): Income {
  return {
    id: row.id,
    date: row.date,
    amount: row.amount,
    paymentMethod: row.payment_method as AssetPaymentMethod,
    memo: row.memo ?? undefined,
  };
}

export async function fetchBalance(supabase: SupabaseClient, userId: string): Promise<Balance> {
  const { data, error } = await supabase
    .from("balances")
    .select("cash, paypay, suica, rakutenpay, debit")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    await supabase.from("balances").insert({ user_id: userId, ...DEFAULT_BALANCE });
    return DEFAULT_BALANCE;
  }
  return data as BalanceRow;
}

export async function fetchExpenses(supabase: SupabaseClient, userId: string): Promise<Expense[]> {
  const { data, error } = await supabase
    .from("expenses")
    .select("id, date, category, amount, payment_method, billing_date, receipt_image, memo")
    .eq("user_id", userId)
    .order("date", { ascending: false });
  if (error) throw error;
  return (data as ExpenseRow[]).map(toExpense);
}

export async function fetchIncomes(supabase: SupabaseClient, userId: string): Promise<Income[]> {
  const { data, error } = await supabase
    .from("incomes")
    .select("id, date, amount, payment_method, memo")
    .eq("user_id", userId)
    .order("date", { ascending: false });
  if (error) throw error;
  return (data as IncomeRow[]).map(toIncome);
}

export async function insertExpense(supabase: SupabaseClient, userId: string, expense: Expense): Promise<void> {
  const { error } = await supabase.from("expenses").insert({
    id: expense.id,
    user_id: userId,
    date: expense.date,
    category: expense.category,
    amount: expense.amount,
    payment_method: expense.paymentMethod,
    billing_date: expense.billingDate ?? null,
    receipt_image: expense.receiptImage ?? null,
    memo: expense.memo ?? null,
  });
  if (error) throw error;
}

export async function insertIncome(supabase: SupabaseClient, userId: string, income: Income): Promise<void> {
  const { error } = await supabase.from("incomes").insert({
    id: income.id,
    user_id: userId,
    date: income.date,
    amount: income.amount,
    payment_method: income.paymentMethod,
    memo: income.memo ?? null,
  });
  if (error) throw error;
}

export async function updateExpenseRow(
  supabase: SupabaseClient,
  userId: string,
  id: string,
  patch: Omit<Expense, "id">
): Promise<void> {
  const { error } = await supabase
    .from("expenses")
    .update({
      date: patch.date,
      category: patch.category,
      amount: patch.amount,
      payment_method: patch.paymentMethod,
      billing_date: patch.billingDate ?? null,
      receipt_image: patch.receiptImage ?? null,
      memo: patch.memo ?? null,
    })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) throw error;
}

export async function updateIncomeRow(
  supabase: SupabaseClient,
  userId: string,
  id: string,
  patch: Omit<Income, "id">
): Promise<void> {
  const { error } = await supabase
    .from("incomes")
    .update({
      date: patch.date,
      amount: patch.amount,
      payment_method: patch.paymentMethod,
      memo: patch.memo ?? null,
    })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) throw error;
}

export async function deleteExpenseRow(supabase: SupabaseClient, userId: string, id: string): Promise<void> {
  const { error } = await supabase.from("expenses").delete().eq("id", id).eq("user_id", userId);
  if (error) throw error;
}

export async function deleteIncomeRow(supabase: SupabaseClient, userId: string, id: string): Promise<void> {
  const { error } = await supabase.from("incomes").delete().eq("id", id).eq("user_id", userId);
  if (error) throw error;
}

export async function upsertBalance(supabase: SupabaseClient, userId: string, balance: Balance): Promise<void> {
  const { error } = await supabase.from("balances").upsert({ user_id: userId, ...balance });
  if (error) throw error;
}
