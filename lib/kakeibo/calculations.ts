import type { Balance, Expense, Income } from "./types";

export type DailyEntry =
  | { kind: "expense"; data: Expense }
  | { kind: "income"; data: Income };

export function totalBalance(balance: Balance): number {
  return balance.cash + balance.paypay + balance.suica + balance.rakutenpay + balance.debit;
}

export function monthKeyOf(dateKey: string): string {
  return dateKey.slice(0, 7);
}

export function sumAmount(items: { amount: number }[]): number {
  return items.reduce((sum, item) => sum + item.amount, 0);
}

export function expensesInMonth(expenses: Expense[], monthKey: string): Expense[] {
  return expenses.filter((e) => monthKeyOf(e.date) === monthKey);
}

export function incomesInMonth(incomes: Income[], monthKey: string): Income[] {
  return incomes.filter((i) => monthKeyOf(i.date) === monthKey);
}

export function expensesUpToDate(expenses: Expense[], dateKey: string): Expense[] {
  const monthKey = monthKeyOf(dateKey);
  return expenses.filter((e) => monthKeyOf(e.date) === monthKey && e.date <= dateKey);
}

export function categoryTotalsFor(expenses: Expense[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const e of expenses) {
    totals[e.category] = (totals[e.category] ?? 0) + e.amount;
  }
  return totals;
}

export function groupByDateDesc(
  expenses: Expense[],
  incomes: Income[]
): Record<string, DailyEntry[]> {
  const map: Record<string, DailyEntry[]> = {};
  for (const e of expenses) {
    (map[e.date] ??= []).push({ kind: "expense", data: e });
  }
  for (const i of incomes) {
    (map[i.date] ??= []).push({ kind: "income", data: i });
  }
  return map;
}

/** Per-day-of-month totals (index 0 = day 1) for the given month, for the daily trend chart. */
export function dailyTotalsInMonth(
  expenses: Expense[],
  incomes: Income[],
  monthKey: string,
  totalDays: number
): { expensePerDay: number[]; incomePerDay: number[] } {
  const expensePerDay = new Array(totalDays).fill(0);
  const incomePerDay = new Array(totalDays).fill(0);

  expensesInMonth(expenses, monthKey).forEach((e) => {
    const day = Number(e.date.slice(8, 10));
    if (day >= 1 && day <= totalDays) expensePerDay[day - 1] += e.amount;
  });
  incomesInMonth(incomes, monthKey).forEach((i) => {
    const day = Number(i.date.slice(8, 10));
    if (day >= 1 && day <= totalDays) incomePerDay[day - 1] += i.amount;
  });

  return { expensePerDay, incomePerDay };
}

/** Per-day-of-month category breakdown (index 0 = day 1), for the daily expense chart. */
export function dailyCategoryTotalsInMonth(
  expenses: Expense[],
  monthKey: string,
  totalDays: number
): Record<string, number>[] {
  const perDay: Record<string, number>[] = Array.from({ length: totalDays }, () => ({}));
  expensesInMonth(expenses, monthKey).forEach((e) => {
    const day = Number(e.date.slice(8, 10));
    if (day >= 1 && day <= totalDays) {
      perDay[day - 1][e.category] = (perDay[day - 1][e.category] ?? 0) + e.amount;
    }
  });
  return perDay;
}

/** Per-month category breakdown for the given months, for the monthly expense chart. */
export function categoryTotalsForMonths(expenses: Expense[], monthKeys: string[]): Record<string, number>[] {
  return monthKeys.map((monthKey) => categoryTotalsFor(expensesInMonth(expenses, monthKey)));
}

export function monthlySummaries(expenses: Expense[], incomes: Income[]) {
  const months = new Set<string>([
    ...expenses.map((e) => monthKeyOf(e.date)),
    ...incomes.map((i) => monthKeyOf(i.date)),
  ]);
  return Array.from(months)
    .sort((a, b) => (a < b ? 1 : -1))
    .map((monthKey) => ({
      monthKey,
      incomeTotal: sumAmount(incomesInMonth(incomes, monthKey)),
      expenseTotal: sumAmount(expensesInMonth(expenses, monthKey)),
      categoryTotals: categoryTotalsFor(expensesInMonth(expenses, monthKey)),
    }));
}
