import { convertMoney, formatMoney, type MinorUnits } from '@/core/money';
import type { ProductRecord } from '@/modules/catalog/types';
import type {
  ExpenseCategory,
  ExpenseRecord,
  ExpensesSummary,
  PeriodProfitSummary,
} from '@/modules/expenses';
import type { PurchaseRecord } from '@/modules/purchases/types';
import type { SaleChannel, SaleRecord } from '@/modules/sales/types';

export interface TimelineBucketDto {
  readonly key: string;
  readonly label: string;
  readonly salesCrc: number;
  readonly purchasesCrc: number;
  readonly expensesCrc: number;
  readonly salesFormatted: string;
  readonly purchasesFormatted: string;
  readonly expensesFormatted: string;
}

export interface BreakdownSliceDto {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly valueFormatted: string;
  readonly secondaryLabel: string;
  readonly percent: number;
}

export interface ProfitBreakdownBarDto {
  readonly key: 'sales' | 'vat' | 'cogs' | 'expenses' | 'net';
  readonly label: string;
  readonly value: number;
  readonly valueFormatted: string;
  readonly percentOfSales: number;
  readonly isNegative?: boolean;
}

export interface DashboardChartsDto {
  readonly timeline: readonly TimelineBucketDto[];
  readonly inventoryByLine: readonly BreakdownSliceDto[];
  readonly inventoryByBrand: readonly BreakdownSliceDto[];
  readonly totalInventoryValueFormatted: string;
  readonly totalInventoryUnits: number;
  readonly expensesByCategory: readonly BreakdownSliceDto[];
  readonly salesByChannel: readonly BreakdownSliceDto[];
  readonly profitBreakdown: readonly ProfitBreakdownBarDto[];
  readonly netMarginPercent: number | null;
}

const EXPENSE_LABELS: Record<ExpenseCategory, string> = {
  packaging: 'Empaques / Unboxing',
  shipping: 'Envíos / Mensajería',
  marketing: 'Pauta / Marketing',
  platform: 'Plataforma / Herramientas',
  royalties: 'Regalías',
  other: 'Otros gastos',
};

const CHANNEL_LABELS: Record<SaleChannel, string> = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  in_person: 'Entrega personal',
  fair: 'Feria / Evento',
  web: 'Tienda web',
};

const MONTH_SHORT_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

function minorToNumber(minor: MinorUnits): number {
  return Number(minor) / 100;
}

function monthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function monthLabel(date: Date): string {
  return `${MONTH_SHORT_ES[date.getMonth()] ?? ''} ${String(date.getFullYear()).slice(-2)}`;
}

function toSlices(
  entries: Array<{ key: string; label: string; valueMinor: MinorUnits; secondaryLabel: string }>,
): BreakdownSliceDto[] {
  const nonZero = entries
    .filter((entry) => entry.valueMinor > 0n)
    .sort((a, b) => (b.valueMinor > a.valueMinor ? 1 : b.valueMinor < a.valueMinor ? -1 : 0));

  const totalMinor = nonZero.reduce((sum, entry) => sum + entry.valueMinor, 0n);
  if (totalMinor <= 0n) return [];

  return nonZero.map((entry) => ({
    key: entry.key,
    label: entry.label,
    value: minorToNumber(entry.valueMinor),
    valueFormatted: formatMoney(entry.valueMinor, 'CRC'),
    secondaryLabel: entry.secondaryLabel,
    percent: Math.round((Number(entry.valueMinor) / Number(totalMinor)) * 1000) / 10,
  }));
}

export function buildDashboardChartsData(params: {
  readonly products: readonly ProductRecord[];
  readonly sales: readonly SaleRecord[];
  readonly purchases: readonly PurchaseRecord[];
  readonly expenses: readonly ExpenseRecord[];
  readonly expensesSummary: ExpensesSummary;
  readonly profit: PeriodProfitSummary;
  readonly exchangeSellRate: string;
  readonly from?: Date;
  readonly now?: Date;
}): DashboardChartsDto {
  const now = params.now ?? new Date();
  const fromMs = params.from?.getTime() ?? null;

  const salesInPeriod =
    fromMs === null
      ? params.sales
      : params.sales.filter((sale) => sale.saleDate.getTime() >= fromMs);
  const purchasesInPeriod =
    fromMs === null
      ? params.purchases
      : params.purchases.filter((purchase) => purchase.purchaseDate.getTime() >= fromMs);
  const expensesInPeriod =
    fromMs === null
      ? params.expenses
      : params.expenses.filter((expense) => expense.expenseDate.getTime() >= fromMs);

  // 1. Serie temporal de los últimos 6 meses (Ventas vs Compras vs Gastos)
  const buckets = new Map<
    string,
    { label: string; sales: MinorUnits; purchases: MinorUnits; expenses: MinorUnits }
  >();
  for (let offset = 5; offset >= 0; offset -= 1) {
    const ref = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    buckets.set(monthKey(ref), {
      label: monthLabel(ref),
      sales: 0n,
      purchases: 0n,
      expenses: 0n,
    });
  }

  for (const sale of salesInPeriod) {
    const bucket = buckets.get(monthKey(sale.saleDate));
    if (bucket) bucket.sales += sale.totalGrossCrcMinor;
  }
  for (const purchase of purchasesInPeriod) {
    const bucket = buckets.get(monthKey(purchase.purchaseDate));
    if (bucket) bucket.purchases += purchase.totalPaidCrcMinor;
  }
  for (const expense of expensesInPeriod) {
    const bucket = buckets.get(monthKey(expense.expenseDate));
    if (bucket) bucket.expenses += expense.amountCrcMinor;
  }

  const timeline: TimelineBucketDto[] = [...buckets.entries()].map(([key, item]) => ({
    key,
    label: item.label,
    salesCrc: minorToNumber(item.sales),
    purchasesCrc: minorToNumber(item.purchases),
    expensesCrc: minorToNumber(item.expenses),
    salesFormatted: formatMoney(item.sales, 'CRC'),
    purchasesFormatted: formatMoney(item.purchases, 'CRC'),
    expensesFormatted: formatMoney(item.expenses, 'CRC'),
  }));

  // 2. Inventario por Línea y por Marca (valor de venta en CRC + unidades)
  const byLine = new Map<string, { valueMinor: MinorUnits; units: number }>();
  const byBrand = new Map<string, { valueMinor: MinorUnits; units: number }>();
  let totalInventoryValueMinor = 0n;
  let totalInventoryUnits = 0;

  for (const product of params.products) {
    if (product.status === 'archived' || product.stockQuantity <= 0) continue;
    const lineValueOriginal = product.priceGrossMinor * BigInt(product.stockQuantity);
    const valueCrcMinor = convertMoney(
      lineValueOriginal,
      product.currency,
      'CRC',
      params.exchangeSellRate,
    );
    totalInventoryValueMinor += valueCrcMinor;
    totalInventoryUnits += product.stockQuantity;

    const lineKey = product.categoryCode || 'SIN_LINEA';
    const currentLine = byLine.get(lineKey) ?? { valueMinor: 0n, units: 0 };
    byLine.set(lineKey, {
      valueMinor: currentLine.valueMinor + valueCrcMinor,
      units: currentLine.units + product.stockQuantity,
    });

    const brandLabel = product.brand?.trim() || 'Sin marca';
    const currentBrand = byBrand.get(brandLabel) ?? { valueMinor: 0n, units: 0 };
    byBrand.set(brandLabel, {
      valueMinor: currentBrand.valueMinor + valueCrcMinor,
      units: currentBrand.units + product.stockQuantity,
    });
  }

  const inventoryByLine = toSlices(
    [...byLine.entries()].map(([code, data]) => ({
      key: code,
      label: code,
      valueMinor: data.valueMinor,
      secondaryLabel: data.units === 1 ? '1 ud.' : `${data.units} uds.`,
    })),
  );

  const inventoryByBrand = toSlices(
    [...byBrand.entries()].map(([brand, data]) => ({
      key: brand,
      label: brand,
      valueMinor: data.valueMinor,
      secondaryLabel: data.units === 1 ? '1 ud.' : `${data.units} uds.`,
    })),
  );

  // 3. Gastos por categoría
  const expensesByCategory = toSlices(
    (Object.entries(params.expensesSummary.byCategoryCrcMinor) as Array<[ExpenseCategory, MinorUnits]>).map(
      ([category, amount]) => ({
        key: category,
        label: EXPENSE_LABELS[category] ?? category,
        valueMinor: amount,
        secondaryLabel: '',
      }),
    ),
  );

  // 4. Ventas por canal
  const byChannel = new Map<SaleChannel, { valueMinor: MinorUnits; count: number }>();
  for (const sale of salesInPeriod) {
    const current = byChannel.get(sale.channel) ?? { valueMinor: 0n, count: 0 };
    byChannel.set(sale.channel, {
      valueMinor: current.valueMinor + sale.totalGrossCrcMinor,
      count: current.count + 1,
    });
  }

  const salesByChannel = toSlices(
    [...byChannel.entries()].map(([channel, data]) => ({
      key: channel,
      label: CHANNEL_LABELS[channel] ?? channel,
      valueMinor: data.valueMinor,
      secondaryLabel: `${data.count} orden(es)`,
    })),
  );

  // 5. Desglose de utilidad del período
  const grossSales = params.profit.grossSalesCrcMinor;
  const pct = (part: MinorUnits): number =>
    grossSales > 0n ? Math.round((Math.abs(Number(part)) / Number(grossSales)) * 1000) / 10 : 0;

  const profitBreakdown: ProfitBreakdownBarDto[] = [
    {
      key: 'sales',
      label: 'Ventas brutas',
      value: minorToNumber(grossSales),
      valueFormatted: formatMoney(grossSales, 'CRC'),
      percentOfSales: grossSales > 0n ? 100 : 0,
    },
    {
      key: 'vat',
      label: 'IVA 13% recaudado',
      value: minorToNumber(params.profit.vatCollectedCrcMinor),
      valueFormatted: formatMoney(params.profit.vatCollectedCrcMinor, 'CRC'),
      percentOfSales: pct(params.profit.vatCollectedCrcMinor),
    },
    {
      key: 'cogs',
      label: 'Costo mercadería',
      value: minorToNumber(params.profit.cogsCrcMinor),
      valueFormatted: formatMoney(params.profit.cogsCrcMinor, 'CRC'),
      percentOfSales: pct(params.profit.cogsCrcMinor),
    },
    {
      key: 'expenses',
      label: 'Gastos operativos',
      value: minorToNumber(params.profit.operatingExpensesCrcMinor),
      valueFormatted: formatMoney(params.profit.operatingExpensesCrcMinor, 'CRC'),
      percentOfSales: pct(params.profit.operatingExpensesCrcMinor),
    },
    {
      key: 'net',
      label: 'Utilidad neta real',
      value: minorToNumber(params.profit.netProfitCrcMinor),
      valueFormatted: formatMoney(params.profit.netProfitCrcMinor, 'CRC'),
      percentOfSales: pct(params.profit.netProfitCrcMinor),
      isNegative: params.profit.netProfitCrcMinor < 0n,
    },
  ];

  const netMarginPercent =
    params.profit.netSalesCrcMinor > 0n
      ? Math.round(
          (Number(params.profit.netProfitCrcMinor) / Number(params.profit.netSalesCrcMinor)) *
            1000,
        ) / 10
      : null;

  return {
    timeline,
    inventoryByLine,
    inventoryByBrand,
    totalInventoryValueFormatted: formatMoney(totalInventoryValueMinor, 'CRC'),
    totalInventoryUnits,
    expensesByCategory,
    salesByChannel,
    profitBreakdown,
    netMarginPercent,
  };
}
