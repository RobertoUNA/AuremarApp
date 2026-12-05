import { z } from 'zod';
import { normalizeExchangeRate } from '@/core/money';

const indicatorQuoteSchema = z.object({
  fecha: z.string().min(1),
  valor: z.coerce.number().finite().positive(),
});

const haciendaPayloadSchema = z
  .object({
    dolar: z.object({
      compra: indicatorQuoteSchema,
      venta: indicatorQuoteSchema,
    }),
  })
  .refine((data) => data.dolar.venta.valor >= data.dolar.compra.valor, {
    message: 'Sell rate cannot be lower than buy rate',
  });

export interface HaciendaExchangeRateQuote {
  readonly buyRate: string;
  readonly sellRate: string;
  readonly indicatorDate: string;
  readonly rawPayload: unknown;
}

export type FetchLike = typeof fetch;

/**
 * Fetches official Costa Rica USD/CRC buy and sell rates from Ministerio de Hacienda / BCCR API.
 */
export async function fetchHaciendaExchangeRate(options?: {
  apiUrl?: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}): Promise<HaciendaExchangeRateQuote> {
  const apiUrl = options?.apiUrl ?? 'https://api.hacienda.go.cr/indicadores/tc';
  const timeoutMs = options?.timeoutMs ?? 6000;
  const fetchFn = options?.fetchImpl ?? fetch;

  const response = await fetchFn(apiUrl, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Hacienda exchange rate API returned HTTP ${response.status}`);
  }

  const rawJson: unknown = await response.json();
  const parsed = haciendaPayloadSchema.safeParse(rawJson);

  if (!parsed.success) {
    throw new Error(`Invalid Hacienda exchange rate payload: ${parsed.error.message}`);
  }

  const buyRate = normalizeExchangeRate(parsed.data.dolar.compra.valor).formatted;
  const sellRate = normalizeExchangeRate(parsed.data.dolar.venta.valor).formatted;

  return {
    buyRate,
    sellRate,
    indicatorDate: parsed.data.dolar.venta.fecha,
    rawPayload: rawJson,
  };
}
