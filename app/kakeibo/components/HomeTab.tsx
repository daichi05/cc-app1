import type { Balance, Expense, Income } from "@/lib/kakeibo/types";
import {
  expensesUpToDate,
  incomesInMonth,
  sumAmount,
  totalBalance,
} from "@/lib/kakeibo/calculations";
import { currentMonthKey, formatFullDateLabelJP, formatMonthLabelJP, todayKey } from "@/lib/kakeibo/dateUtils";

type Props = {
  balance: Balance;
  expenses: Expense[];
  incomes: Income[];
};

function formatYen(amount: number): string {
  return `${amount.toLocaleString("ja-JP")}円`;
}

export default function HomeTab({ balance, expenses, incomes }: Props) {
  const monthKey = currentMonthKey();
  const today = todayKey();
  const monthIncome = sumAmount(incomesInMonth(incomes, monthKey));
  const monthExpenseToDate = sumAmount(expensesUpToDate(expenses, today));

  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold text-slate-500">{formatMonthLabelJP(monthKey)}</p>

      <div className="rounded-2xl bg-emerald-600 p-5 text-white shadow-sm">
        <p className="text-xs font-medium text-emerald-100">総残高</p>
        <p className="mt-1 text-3xl font-bold tracking-tight">{formatYen(totalBalance(balance))}</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-xs font-medium text-slate-400">収入(予定)</p>
        <p className="mt-1 text-xl font-bold text-slate-800">{formatYen(monthIncome)}</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-xs font-medium text-slate-400">支出({formatFullDateLabelJP(today)}時点)</p>
        <p className="mt-1 text-xl font-bold text-slate-800">{formatYen(monthExpenseToDate)}</p>
      </div>
    </div>
  );
}
