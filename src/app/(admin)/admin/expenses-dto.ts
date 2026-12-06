import { brandConfig } from '@/brand/config';
import { convertMoney, formatMoney, type CurrencyCode } from '@/core/money';
import type {
  ExpenseCategory,
  ExpensePaymentMethod,
  ExpenseRecord,
  ExpensesSummary,
} from '@/modules/expenses/types';

export interface ExpenseAdminDto {
  readonly id: string;
  readonly expenseDateFormatted: string;
  readonly category: ExpenseCategory;
  readonly categoryLabel: string;
  readonly description: string;
  readonly currency: CurrencyCode;
  readonly exchangeRateUsed: string;
  readonly amountOriginalFormatted: string;
  readonly amountCrcFormatted: string;
  readonly paymentMethodLabel: string;
  readonly receiptRef: string;
  readonly notes: string;
}

export interface ExpensesSummaryDto {
  readonly totalExpenses: number;
  readonly totalAmountCrcFormatted: string;
  readonly totalAmountUsdFormatted: string;
}

const categoryLabels: Record<ExpenseCategory, string> = {
  packaging: 'Empaques / Unboxing',
  shipping: 'Envíos / Mensajería',
  marketing: 'Pauta / Marketing',
  platform: 'Plataforma / Herramientas',
  royalties: 'Regalías',
  other: 'Otros gastos',
};

const paymentLabels: Record<ExpensePaymentMethod, string> = {
  other: 'Otro',
  sinpe_movil: 'SINPE Móvil',
  bank_transfer: 'Transferencia',
  cash: 'Efectivo',
  card: 'Tarjeta',
};

const dateFormatter = new Intl.DateTimeFormat(brandConfig.locale, {
  dateStyle: 'medium',
  timeZone: brandConfig.timeZone,
});

export function toExpenseAdminDto(expense: ExpenseRecord): ExpenseAdminDto {
  return {
    id: expense.id,
    expenseDateFormatted: dateFormatter.format(expense.expenseDate),
    category: expense.category,
    categoryLabel: categoryLabels[expense.category] ?? expense.category,
    description: expense.description,
    currency: expense.currency,
    exchangeRateUsed: expense.exchangeRateUsed,
    amountOriginalFormatted: formatMoney(expense.amountOriginalMinor, expense.currency),
    amountCrcFormatted: formatMoney(expense.amountCrcMinor, 'CRC'),
    paymentMethodLabel: paymentLabels[expense.paymentMethod] ?? expense.paymentMethod,
    receiptRef: expense.receiptRef ?? '',
    notes: expense.notes ?? '',
  };
}

export function toExpensesSummaryDto(
  summary: ExpensesSummary,
  exchangeSellRate: string,
): ExpensesSummaryDto {
  const usdMinor = convertMoney(
    summary.totalAmountCrcMinor,
    'CRC',
    'USD',
    exchangeSellRate,
  );

  return {
    totalExpenses: summary.totalExpenses,
    totalAmountCrcFormatted: formatMoney(summary.totalAmountCrcMinor, 'CRC'),
    totalAmountUsdFormatted: formatMoney(usdMinor, 'USD'),
  };
}
