import { brandConfig } from '@/brand/config';
import { formatMoney, type CurrencyCode } from '@/core/money';
import type {
  PaymentMethod,
  SaleChannel,
  SaleRecord,
  SalesSummary,
} from '@/modules/sales/types';

export interface SaleItemAdminDto {
  readonly id: string;
  readonly productSku: string;
  readonly productName: string;
  readonly quantity: number;
  readonly unitPriceGrossFormatted: string;
  readonly lineGrossFormatted: string;
}

export interface SaleAdminDto {
  readonly id: string;
  readonly saleDateFormatted: string;
  readonly channel: SaleChannel;
  readonly channelLabel: string;
  readonly paymentMethod: PaymentMethod;
  readonly paymentMethodLabel: string;
  readonly paymentReference: string;
  readonly customerName: string;
  readonly currency: CurrencyCode;
  readonly exchangeRateUsed: string;
  readonly subtotalNetOriginalFormatted: string;
  readonly vatOriginalFormatted: string;
  readonly totalGrossOriginalFormatted: string;
  readonly totalGrossCrcFormatted: string;
  readonly totalUnits: number;
  readonly notes: string;
  readonly items: readonly SaleItemAdminDto[];
}

export interface SalesSummaryDto {
  readonly totalSales: number;
  readonly totalUnitsSold: number;
  readonly totalGrossCrcFormatted: string;
  readonly subtotalNetCrcFormatted: string;
  readonly vatCollectedCrcFormatted: string;
}

const channelLabels: Record<SaleChannel, string> = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  in_person: 'Entrega personal',
  fair: 'Feria / Evento',
  web: 'Tienda web',
};

const paymentLabels: Record<PaymentMethod, string> = {
  sinpe_movil: 'SINPE Móvil',
  bank_transfer: 'Transferencia',
  cash: 'Efectivo',
  card: 'Tarjeta',
};

const dateFormatter = new Intl.DateTimeFormat(brandConfig.locale, {
  dateStyle: 'medium',
  timeZone: brandConfig.timeZone,
});

export function toSaleAdminDto(sale: SaleRecord): SaleAdminDto {
  const totalUnits = sale.items.reduce((acc, item) => acc + item.quantity, 0);

  return {
    id: sale.id,
    saleDateFormatted: dateFormatter.format(sale.saleDate),
    channel: sale.channel,
    channelLabel: channelLabels[sale.channel] ?? sale.channel,
    paymentMethod: sale.paymentMethod,
    paymentMethodLabel: paymentLabels[sale.paymentMethod] ?? sale.paymentMethod,
    paymentReference: sale.paymentReference ?? '',
    customerName: sale.customerName ?? '',
    currency: sale.currency,
    exchangeRateUsed: sale.exchangeRateUsed,
    subtotalNetOriginalFormatted: formatMoney(sale.subtotalNetOriginalMinor, sale.currency),
    vatOriginalFormatted: formatMoney(sale.vatOriginalMinor, sale.currency),
    totalGrossOriginalFormatted: formatMoney(sale.totalGrossOriginalMinor, sale.currency),
    totalGrossCrcFormatted: formatMoney(sale.totalGrossCrcMinor, 'CRC'),
    totalUnits,
    notes: sale.notes ?? '',
    items: sale.items.map((item) => ({
      id: item.id,
      productSku: item.productSku,
      productName: item.productName,
      quantity: item.quantity,
      unitPriceGrossFormatted: formatMoney(item.unitPriceGrossOriginalMinor, sale.currency),
      lineGrossFormatted: formatMoney(item.lineGrossOriginalMinor, sale.currency),
    })),
  };
}

export function toSalesSummaryDto(summary: SalesSummary): SalesSummaryDto {
  return {
    totalSales: summary.totalSales,
    totalUnitsSold: summary.totalUnitsSold,
    totalGrossCrcFormatted: formatMoney(summary.totalGrossCrcMinor, 'CRC'),
    subtotalNetCrcFormatted: formatMoney(summary.subtotalNetCrcMinor, 'CRC'),
    vatCollectedCrcFormatted: formatMoney(summary.vatCollectedCrcMinor, 'CRC'),
  };
}
