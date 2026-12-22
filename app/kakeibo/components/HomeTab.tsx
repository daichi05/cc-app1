import type { Balance, Category, Expense, Income } from "@/lib/kakeibo/types";
import ReviewCard from "./ReviewCard";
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
  onConfirmCategory: (id: string, category: Category, remember: boolean) => void;
};

function formatYen(amount: number): string {
  return `${amount.toLocaleString("ja-JP")}円`;
}

export default function HomeTab({ balance, expenses, incomes, onConfirmCategory }: Props) {
  const pending = expenses.filter((e) => e.needsReview);
  const monthKey = currentMonthKey();
  const today = todayKey();
  const monthIncome = sumAmount(incomesInMonth(incomes, monthKey));
  const monthExpenseToDate = sumAmount(expensesUpToDate(expenses, today));

  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold text-slate-500">{formatMonthLabelJP(monthKey)}</p>

      <ReviewCard pending={pending} onConfirm={onConfirmCategory} />

      <div className="rounded-2xl bg-emerald-600 p-5 text-white shadow-sm">
        <p className="text-xs font-medium text-emerald-100">総残高</p>
        <p className="mt-1 text-3xl font-bold tracking-tight">{formatYen(totalBalance(balance))}</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-xs font-medium text-slate-400">預金額(銀行口座)</p>
        <p className="mt-1 text-xl font-bold text-slate-800">{formatYen(balance.debit)}</p>
        <p className="mt-1 text-[11px] text-slate-400">「残高」タブのデビットカードの金額を押すと変更できます</p>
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
