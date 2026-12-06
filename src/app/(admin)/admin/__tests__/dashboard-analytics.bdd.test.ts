import { describe, expect, it } from 'vitest';
import type { ProductRecord } from '@/modules/catalog/types';
import type {
  ExpenseRecord,
  ExpensesSummary,
  PeriodProfitSummary,
} from '@/modules/expenses';
import type { PurchaseRecord } from '@/modules/purchases/types';
import type { SaleRecord } from '@/modules/sales/types';
import { buildDashboardChartsData } from '../dashboard-analytics';

function makeProduct(overrides: Partial<ProductRecord>): ProductRecord {
  const now = new Date('2026-12-01T12:00:00Z');
  return {
    id: crypto.randomUUID(),
    sku: 'SKU-1',
    name: 'Producto',
    barcode: null,
    brand: 'Vaseline',
    description: null,
    categoryCode: 'BODY',
    productTypeCode: 'CREMA',
    presentation: null,
    imageUrl: null,
    currency: 'CRC',
    priceNetMinor: 885_000n,
    vatRateBps: 1300,
    priceVatMinor: 115_000n,
    priceGrossMinor: 1_000_000n,
    lastUnitCostCrcMinor: 500_000n,
    avgUnitCostCrcMinor: 500_000n,
    stockQuantity: 10,
    minStockAlert: 5,
    status: 'active',
    published: false,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('Feature: Agregaciones de gráficos del Dashboard', () => {
  it('agrupa 6 meses de flujo financiero, inventario por marca/línea, canales, gastos y margen neto', () => {
    const now = new Date('2026-12-06T12:00:00Z');
    const products: ProductRecord[] = [
      makeProduct({ brand: 'Vaseline', categoryCode: 'BODY', stockQuantity: 4, priceGrossMinor: 500_000n }), // ₡20,000
      makeProduct({ brand: 'EOS', categoryCode: 'BODY', stockQuantity: 2, priceGrossMinor: 1_000_000n }), // ₡20,000
      makeProduct({ brand: 'Fruit Fusion', categoryCode: 'HOME', stockQuantity: 5, priceGrossMinor: 800_000n }), // ₡40,000
      makeProduct({ brand: 'Archivado', categoryCode: 'HOME', stockQuantity: 99, status: 'archived' }),
    ];

    const sales: SaleRecord[] = [
      {
        id: 's1',
        saleDate: new Date('2026-12-02T12:00:00Z'),
        channel: 'whatsapp',
        paymentMethod: 'sinpe_movil',
        paymentReference: null,
        customerName: null,
        currency: 'CRC',
        exchangeRateUsed: '510.0000',
        subtotalNetOriginalMinor: 8_850_000n,
        vatOriginalMinor: 1_150_000n,
        totalGrossOriginalMinor: 10_000_000n,
        subtotalNetCrcMinor: 8_850_000n,
        vatCrcMinor: 1_150_000n,
        totalGrossCrcMinor: 10_000_000n,
        totalCogsCrcMinor: 4_000_000n,
        notes: null,
        createdByUserId: null,
        createdAt: now,
        items: [],
      },
    ];

    const purchases: PurchaseRecord[] = [
      {
        id: 'p1',
        purchaseDate: new Date('2026-11-15T12:00:00Z'),
        currency: 'CRC',
        exchangeRateUsed: '510.0000',
        totalPaidOriginalMinor: 3_000_000n,
        totalPaidCrcMinor: 3_000_000n,
        taxRateInformativeBps: null,
        taxAmountInformativeMinor: null,
        sourceDocumentRef: 'F-1',
        sourceChannel: 'excel',
        supplierId: null,
        notes: null,
        rawMetadata: null,
        createdByUserId: null,
        createdAt: now,
        items: [],
      },
    ];

    const expenses: ExpenseRecord[] = [
      {
        id: 'e1',
        expenseDate: new Date('2026-12-03T12:00:00Z'),
        category: 'packaging',
        description: 'Cajas',
        currency: 'CRC',
        exchangeRateUsed: '510.0000',
        amountOriginalMinor: 1_000_000n,
        amountCrcMinor: 1_000_000n,
        paymentMethod: 'sinpe_movil',
        receiptRef: null,
        notes: null,
        createdByUserId: null,
        createdAt: now,
      },
    ];

    const expensesSummary: ExpensesSummary = {
      totalExpenses: 1,
      totalAmountCrcMinor: 1_000_000n,
      byCategoryCrcMinor: {
        packaging: 1_000_000n,
        shipping: 0n,
        marketing: 0n,
        platform: 0n,
        royalties: 0n,
        other: 0n,
      },
    };

    const profit: PeriodProfitSummary = {
      grossSalesCrcMinor: 10_000_000n,
      grossSalesUsdMinor: 19_608n,
      netSalesCrcMinor: 8_850_000n,
      vatCollectedCrcMinor: 1_150_000n,
      cogsCrcMinor: 4_000_000n,
      grossProfitCrcMinor: 4_850_000n,
      operatingExpensesCrcMinor: 1_000_000n,
      netProfitCrcMinor: 3_850_000n,
      netProfitUsdMinor: 7_549n,
    };

    const result = buildDashboardChartsData({
      products,
      sales,
      purchases,
      expenses,
      expensesSummary,
      profit,
      exchangeSellRate: '510.0000',
      now,
    });

    expect(result.timeline).toHaveLength(6);
    expect(result.timeline[4]).toMatchObject({ key: '2026-11', purchasesCrc: 30_000 });
    expect(result.timeline[5]).toMatchObject({ key: '2026-12', salesCrc: 100_000, expensesCrc: 10_000 });

    expect(result.totalInventoryUnits).toBe(11);
    expect(result.inventoryByLine.map((s) => `${s.label}:${s.percent}`)).toEqual([
      'BODY:50',
      'HOME:50',
    ]);
    expect(result.inventoryByBrand[0]).toMatchObject({ label: 'Fruit Fusion', percent: 50 });

    expect(result.salesByChannel).toHaveLength(1);
    expect(result.salesByChannel[0]).toMatchObject({ label: 'WhatsApp', percent: 100 });
    expect(result.expensesByCategory[0]).toMatchObject({ label: 'Empaques / Unboxing', percent: 100 });
    expect(result.netMarginPercent).toBe(43.5);
  });
});
