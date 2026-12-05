import { z } from 'zod';
import { getServerEnv } from '@/core/env';
import { normalizeExchangeRate } from '@/core/money';
import { fetchHaciendaExchangeRate, type FetchLike } from './hacienda-client';
import {
  DrizzleExchangeRateRepository,
  type ExchangeRateRepository,
  type ExchangeRateSnapshot,
} from './repository';

export interface ActiveExchangeRateResult {
  readonly snapshot: ExchangeRateSnapshot;
  readonly isStaleFallback: boolean;
  readonly syncError: string | null;
}

const manualRateSchema = z
  .object({
    buyRate: z.union([z.string(), z.number()]),
    sellRate: z.union([z.string(), z.number()]),
    notes: z.string().trim().min(3, 'Manual exchange rate override requires an audit note'),
    userId: z.string().trim().min(1).nullable().optional(),
    indicatorDate: z.string().trim().min(1).optional(),
  })
  .transform((input) => {
    const buy = normalizeExchangeRate(input.buyRate);
    const sell = normalizeExchangeRate(input.sellRate);
    return {
      buy,
      sell,
      notes: input.notes,
      userId: input.userId ?? null,
      indicatorDate: input.indicatorDate ?? new Date().toISOString().slice(0, 10),
    };
  })
  .refine((parsed) => parsed.sell.scaled >= parsed.buy.scaled, {
    message: 'Sell rate cannot be lower than buy rate',
  });

export interface ExchangeRateServiceDeps {
  readonly repository?: ExchangeRateRepository;
  readonly apiUrl?: string;
  readonly ttlMinutes?: number;
  readonly fetchImpl?: FetchLike;
  readonly now?: () => Date;
}

export class ExchangeRateService {
  private readonly repository: ExchangeRateRepository;
  private readonly apiUrl: string;
  private readonly ttlMs: number;
  private readonly fetchImpl?: FetchLike;
  private readonly now: () => Date;

  constructor(deps: ExchangeRateServiceDeps = {}) {
    const env = getServerEnv();
    this.repository = deps.repository ?? new DrizzleExchangeRateRepository();
    this.apiUrl = deps.apiUrl ?? env.HACIENDA_TC_API_URL;
    this.ttlMs = (deps.ttlMinutes ?? env.EXCHANGE_RATE_TTL_MINUTES) * 60_000;
    this.fetchImpl = deps.fetchImpl;
    this.now = deps.now ?? (() => new Date());
  }

  private isFresh(snapshot: ExchangeRateSnapshot): boolean {
    const ageMs = this.now().getTime() - snapshot.fetchedAt.getTime();
    return ageMs >= 0 && ageMs < this.ttlMs;
  }

  /**
   * Returns an active CRC/USD exchange rate. Uses cached DB snapshot within TTL,
   * syncs with Hacienda CR when stale/forced, and gracefully falls back to the
   * latest cached snapshot if the external API fails.
   */
  async getActiveRate(options?: { forceRefresh?: boolean }): Promise<ActiveExchangeRateResult> {
    const latest = await this.repository.getLatest('USD', 'CRC');

    if (latest && !options?.forceRefresh && this.isFresh(latest)) {
      return {
        snapshot: latest,
        isStaleFallback: false,
        syncError: null,
      };
    }

    try {
      const liveQuote = await fetchHaciendaExchangeRate({
        apiUrl: this.apiUrl,
        fetchImpl: this.fetchImpl,
      });

      const saved = await this.repository.save({
        buyRate: liveQuote.buyRate,
        sellRate: liveQuote.sellRate,
        source: 'hacienda_bccr',
        indicatorDate: liveQuote.indicatorDate,
        isManualOverride: false,
        rawPayload: liveQuote.rawPayload,
        fetchedAt: this.now(),
      });

      return {
        snapshot: saved,
        isStaleFallback: false,
        syncError: null,
      };
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown exchange rate sync error';
      if (latest) {
        return {
          snapshot: latest,
          isStaleFallback: true,
          syncError: reason,
        };
      }
      throw new Error(`Unable to obtain CRC/USD exchange rate and no cached fallback exists: ${reason}`);
    }
  }

  /**
   * Records an audited manual exchange rate override in PostgreSQL.
   */
  async setManualRate(input: {
    buyRate: string | number;
    sellRate: string | number;
    notes: string;
    userId?: string | null;
    indicatorDate?: string;
  }): Promise<ExchangeRateSnapshot> {
    const parsed = manualRateSchema.parse(input);

    return this.repository.save({
      buyRate: parsed.buy.formatted,
      sellRate: parsed.sell.formatted,
      source: 'manual_override',
      indicatorDate: parsed.indicatorDate,
      isManualOverride: true,
      notes: parsed.notes,
      createdByUserId: parsed.userId,
      fetchedAt: this.now(),
    });
  }
}

export function createExchangeRateService(deps?: ExchangeRateServiceDeps): ExchangeRateService {
  return new ExchangeRateService(deps);
}
