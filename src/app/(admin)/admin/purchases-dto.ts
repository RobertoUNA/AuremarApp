import { brandConfig } from '@/brand/config';
import { formatMoney, type CurrencyCode } from '@/core/money';
import type { PurchaseRecord, PurchasesSummary } from '@/modules/purchases/types';

export interface PurchaseItemAdminDto {
  readonly id: string;
  readonly productId: string;
  readonly productSku: string;
  readonly productName: string;
  readonly quantity: number;
  readonly finalUnitCostOriginalFormatted: string;
  readonly finalUnitCostCrcFormatted: string;
  readonly lineTotalOriginalFormatted: string;
  readonly lineTotalCrcFormatted: string;
}

export interface PurchaseAdminDto {
  readonly id: string;
  readonly purchaseDateFormatted: string;
  readonly currency: CurrencyCode;
  readonly exchangeRateUsed: string;
  readonly totalPaidOriginalFormatted: string;
  readonly totalPaidCrcFormatted: string;
  readonly taxInformativeLabel: string | null;
  readonly sourceDocumentRef: string;
  readonly notes: string;
  readonly totalUnits: number;
  readonly items: readonly PurchaseItemAdminDto[];
}

export interface PurchasesSummaryDto {
  readonly totalPurchases: number;
  readonly totalUnitsPurchased: number;
  readonly totalInvestedCrcFormatted: string;
}

const dateFormatter = new Intl.DateTimeFormat(brandConfig.locale, {
  dateStyle: 'medium',
  timeZone: brandConfig.timeZone,
});

export function toPurchaseAdminDto(purchase: PurchaseRecord): PurchaseAdminDto {
  const totalUnits = purchase.items.reduce((acc, item) => acc + item.quantity, 0);

  let taxInformativeLabel: string | null = null;
  if (
    purchase.taxRateInformativeBps !== null &&
    purchase.taxRateInformativeBps > 0 &&
    purchase.taxAmountInformativeMinor !== null
  ) {
    const pct = (purchase.taxRateInformativeBps / 100).toFixed(0);
    taxInformativeLabel = `Imp. ${pct}%: ${formatMoney(
      purchase.taxAmountInformativeMinor,
      purchase.currency,
    )}`;
  }

  return {
    id: purchase.id,
    purchaseDateFormatted: dateFormatter.format(purchase.purchaseDate),
    currency: purchase.currency,
    exchangeRateUsed: purchase.exchangeRateUsed,
    totalPaidOriginalFormatted: formatMoney(
      purchase.totalPaidOriginalMinor,
      purchase.currency,
    ),
    totalPaidCrcFormatted: formatMoney(purchase.totalPaidCrcMinor, 'CRC'),
    taxInformativeLabel,
    sourceDocumentRef: purchase.sourceDocumentRef ?? '',
    notes: purchase.notes ?? '',
    totalUnits,
    items: purchase.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productSku: item.productSku,
      productName: item.productName,
      quantity: item.quantity,
      finalUnitCostOriginalFormatted: formatMoney(
        item.finalUnitCostOriginalMinor,
        purchase.currency,
      ),
      finalUnitCostCrcFormatted: formatMoney(item.finalUnitCostCrcMinor, 'CRC'),
      lineTotalOriginalFormatted: formatMoney(
        item.lineTotalOriginalMinor,
        purchase.currency,
      ),
      lineTotalCrcFormatted: formatMoney(item.lineTotalCrcMinor, 'CRC'),
    })),
  };
}

export function toPurchasesSummaryDto(summary: PurchasesSummary): PurchasesSummaryDto {
  return {
    totalPurchases: summary.totalPurchases,
    totalUnitsPurchased: summary.totalUnitsPurchased,
    totalInvestedCrcFormatted: formatMoney(summary.totalInvestedCrcMinor, 'CRC'),
  };
}
