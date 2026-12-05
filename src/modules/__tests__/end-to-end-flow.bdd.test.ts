import { describe, expect, it } from 'vitest';
import {
  CatalogService,
  createInMemoryCatalogStore,
  formatPresentation,
  InMemoryCatalogRepository,
} from '@/modules/catalog';
import {
  calculatePeriodProfitSummary,
  ExpenseService,
  InMemoryExpenseRepository,
} from '@/modules/expenses';
import { InMemoryInventoryRepository, InventoryService } from '@/modules/inventory';
import { InMemoryPurchaseRepository, PurchaseService } from '@/modules/purchases';
import { InMemorySaleRepository, SaleService } from '@/modules/sales';

describe('Integration Feature: End-to-End Stage 1 Business Lifecycle (Catalog -> Purchase -> Sale -> Expense -> Profit)', () => {
  it('Given a finished good purchased in USD, sold in CRC with 13% VAT, and accompanied by operating expenses, When computing executive profit, Then stock, costs, VAT, and net profit reconcile to the exact céntimo', async () => {
    const store = createInMemoryCatalogStore();
    const catalog = new CatalogService(new InMemoryCatalogRepository(store));
    const inventory = new InventoryService(new InMemoryInventoryRepository(store));
    const purchases = new PurchaseService(new InMemoryPurchaseRepository(store));
    const sales = new SaleService(new InMemorySaleRepository(store));
    const expenses = new ExpenseService(new InMemoryExpenseRepository());

    // 1. Create product with brand + ml/oz presentation and 0 initial stock
    const product = await catalog.createProduct({
      sku: 'INT-E2E-001',
      name: 'Body Mist Floral',
      brand: 'Atelier Prueba',
      categoryCode: 'BODY',
      productTypeCode: 'COLONIA',
      presentation: formatPresentation({ mode: 'both', mlValue: '236', ozValue: '8' }),
      currency: 'CRC',
      priceMajor: '11300.00', // ₡10,000 net + ₡1,300 IVA 13%
      initialStock: 0,
      minStockAlert: 5,
    });

    // 2. Record USD purchase of 10 units @ $10.00 USD with frozen rate ₡500/USD = ₡5,000/unit
    await purchases.recordPurchase({
      currency: 'USD',
      exchangeRateUsed: '500.00',
      items: [{ productId: product.id, quantity: 10, finalUnitCostMajor: '10.00' }],
      taxRateInformativeBps: 700,
      sourceDocumentRef: 'IMP-2026-01',
    });

    // 3. Record 1 sample gift (-1 unit -> 9 units left)
    await inventory.recordManualAdjustment({
      productId: product.id,
      mode: 'sample_gift',
      quantity: 1,
      reason: 'Muestra promocional',
    });

    // 4. Record CRC sale of 4 units @ ₡11,300 each (Total gross ₡45,200; Net ₡40,000; IVA ₡5,200; COGS ₡20,000)
    await sales.recordSale({
      channel: 'whatsapp',
      paymentMethod: 'sinpe_movil',
      paymentReference: 'SINPE-501',
      currency: 'CRC',
      exchangeRateUsed: '500.00',
      items: [{ productId: product.id, quantity: 4, unitPriceGrossMajor: '11300.00' }],
    });

    // 5. Record operating expenses (packaging ₡3,000 + shipping ₡2,000 = ₡5,000)
    await expenses.recordExpense({
      category: 'packaging',
      description: 'Cajas de envío',
      currency: 'CRC',
      exchangeRateUsed: '500.00',
      amountMajor: '3000.00',
    });
    await expenses.recordExpense({
      category: 'shipping',
      description: 'Mensajería GAM',
      currency: 'CRC',
      exchangeRateUsed: '500.00',
      amountMajor: '2000.00',
    });

    // Verify final inventory state & kardex audit trail
    const finalProduct = await catalog.getProductById(product.id);
    expect(finalProduct?.stockQuantity).toBe(5); // 10 - 1 - 4 = 5 (low_stock)
    expect(finalProduct?.avgUnitCostCrcMinor).toBe(500_000n); // ₡5,000.00

    const movements = await inventory.listProductMovements(product.id);
    expect(movements).toHaveLength(3); // purchase_in, sample_gift, sale_out

    // Verify executive profit summary:
    // Net sales ₡40,000 - COGS ₡20,000 = Gross profit ₡20,000
    // Gross profit ₡20,000 - Expenses ₡5,000 = Net profit ₡15,000 ($30.00 USD)
    const profit = calculatePeriodProfitSummary({
      sales: await sales.getSummary(),
      expenses: await expenses.getSummary(),
      referenceSellRate: '500.00',
    });

    expect(profit.grossSalesCrcMinor).toBe(4_520_000n);
    expect(profit.netSalesCrcMinor).toBe(4_000_000n);
    expect(profit.vatCollectedCrcMinor).toBe(520_000n);
    expect(profit.cogsCrcMinor).toBe(2_000_000n);
    expect(profit.grossProfitCrcMinor).toBe(2_000_000n);
    expect(profit.operatingExpensesCrcMinor).toBe(500_000n);
    expect(profit.netProfitCrcMinor).toBe(1_500_000n);
    expect(profit.netProfitUsdMinor).toBe(3_000n);
  });
});
