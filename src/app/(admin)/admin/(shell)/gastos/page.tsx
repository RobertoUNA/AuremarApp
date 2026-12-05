import { createExchangeRateService } from '@/modules/exchange-rate';
import { createExpenseService } from '@/modules/expenses';
import { toExpenseAdminDto, toExpensesSummaryDto } from '../../expenses-dto';
import { ExpensesWorkspace } from './expenses-workspace';

export const dynamic = 'force-dynamic';

export default async function AdminExpensesPage() {
  const exchangeRateService = createExchangeRateService();
  const expenseService = createExpenseService();

  const [rateResult, expenses, summary] = await Promise.all([
    exchangeRateService.getActiveRate(),
    expenseService.listExpenses(50),
    expenseService.getSummary(),
  ]);

  return (
    <ExpensesWorkspace
      expenses={expenses.map(toExpenseAdminDto)}
      summary={toExpensesSummaryDto(summary, rateResult.snapshot.sellRate)}
      exchangeSellRate={rateResult.snapshot.sellRate}
    />
  );
}
