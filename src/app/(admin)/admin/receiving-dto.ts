import { brandConfig } from '@/brand/config';
import type { PurchaseRecord } from '@/modules/purchases';
import type {
  DiscrepancyKind,
  ReceivingCountLineView,
  ReceivingCountStatus,
  ReceivingCountSummary,
  ReceivingCountView,
  ReceivingLineResolution,
} from '@/modules/receiving';

export interface ReceivingLineDto {
  readonly id: string;
  readonly productId: string | null;
  readonly barcode: string | null;
  readonly productName: string;
  readonly productSku: string | null;
  readonly expectedQty: number;
  readonly receivedQty: number;
  readonly delta: number;
  readonly kind: DiscrepancyKind;
  readonly resolution: ReceivingLineResolution;
  readonly resolutionNotes: string | null;
}

export interface ReceivingCountDto {
  readonly id: string;
  readonly title: string;
  readonly status: ReceivingCountStatus;
  readonly purchaseCount: number;
  readonly notes: string | null;
  readonly createdAtFormatted: string;
  readonly closedAtFormatted: string | null;
  readonly totalExpected: number;
  readonly totalReceived: number;
  readonly unresolvedDiscrepancies: number;
  readonly summary: ReceivingCountSummary | null;
  readonly lines: readonly ReceivingLineDto[];
}

export interface PurchaseScopeOptionDto {
  readonly id: string;
  readonly label: string;
  readonly dateFormatted: string;
  readonly totalUnits: number;
  readonly itemCount: number;
}

const dateFormatter = new Intl.DateTimeFormat(brandConfig.locale, {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: brandConfig.timeZone,
});

const shortDateFormatter = new Intl.DateTimeFormat(brandConfig.locale, {
  dateStyle: 'medium',
  timeZone: brandConfig.timeZone,
});

function toLineDto(line: ReceivingCountLineView): ReceivingLineDto {
  return {
    id: line.id,
    productId: line.productId,
    barcode: line.productBarcode ?? line.barcodeScanned,
    productName: line.productNameSnapshot,
    productSku: line.productSkuSnapshot,
    expectedQty: line.expectedQty,
    receivedQty: line.receivedQty,
    delta: line.delta,
    kind: line.kind,
    resolution: line.resolution,
    resolutionNotes: line.resolutionNotes,
  };
}

export function toReceivingCountDto(count: ReceivingCountView): ReceivingCountDto {
  const totalExpected = count.lines.reduce((sum, l) => sum + l.expectedQty, 0);
  const totalReceived = count.lines.reduce((sum, l) => sum + l.receivedQty, 0);
  const unresolvedDiscrepancies = count.lines.filter(
    (l) => l.delta !== 0 && l.resolution === 'pending',
  ).length;

  return {
    id: count.id,
    title: count.title,
    status: count.status,
    purchaseCount: count.purchaseIds.length,
    notes: count.notes,
    createdAtFormatted: dateFormatter.format(count.createdAt),
    closedAtFormatted: count.closedAt ? dateFormatter.format(count.closedAt) : null,
    totalExpected,
    totalReceived,
    unresolvedDiscrepancies,
    summary: count.summary,
    lines: count.lines.map(toLineDto),
  };
}

export function toPurchaseScopeOptionDto(purchase: PurchaseRecord): PurchaseScopeOptionDto {
  const totalUnits = purchase.items.reduce((sum, item) => sum + item.quantity, 0);
  return {
    id: purchase.id,
    label: purchase.sourceDocumentRef || 'Compra sin comprobante',
    dateFormatted: shortDateFormatter.format(purchase.purchaseDate),
    totalUnits,
    itemCount: purchase.items.length,
  };
}
