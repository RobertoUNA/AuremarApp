import { and, desc, eq } from 'drizzle-orm';
import { db, type DatabaseClient } from '@/core/db/client';
import { exchangeRates } from './schema';

export type ExchangeRateSource = 'hacienda_bccr' | 'manual_override' | 'seed_fallback';

export interface ExchangeRateSnapshot {
  readonly id: string;
  readonly baseCurrency: 'USD';
  readonly quoteCurrency: 'CRC';
  readonly buyRate: string;
  readonly sellRate: string;
  readonly source: ExchangeRateSource;
  readonly indicatorDate: string;
  readonly isManualOverride: boolean;
  readonly notes: string | null;
  readonly createdByUserId: string | null;
  readonly fetchedAt: Date;
}

export interface SaveExchangeRateInput {
  readonly buyRate: string;
  readonly sellRate: string;
  readonly source: ExchangeRateSource;
  readonly indicatorDate: string;
  readonly isManualOverride: boolean;
  readonly notes?: string | null;
  readonly createdByUserId?: string | null;
  readonly rawPayload?: unknown;
  readonly fetchedAt?: Date;
}

export interface ExchangeRateRepository {
  getLatest(baseCurrency?: 'USD', quoteCurrency?: 'CRC'): Promise<ExchangeRateSnapshot | null>;
  save(input: SaveExchangeRateInput): Promise<ExchangeRateSnapshot>;
}

function mapRowToSnapshot(row: typeof exchangeRates.$inferSelect): ExchangeRateSnapshot {
  return {
    id: row.id,
    baseCurrency: 'USD',
    quoteCurrency: 'CRC',
    buyRate: row.buyRate,
    sellRate: row.sellRate,
    source: row.source as ExchangeRateSource,
    indicatorDate: row.indicatorDate,
    isManualOverride: row.isManualOverride,
    notes: row.notes,
    createdByUserId: row.createdByUserId,
    fetchedAt: row.fetchedAt,
  };
}

export class DrizzleExchangeRateRepository implements ExchangeRateRepository {
  constructor(private readonly database: DatabaseClient = db) {}

  async getLatest(baseCurrency: 'USD' = 'USD', quoteCurrency: 'CRC' = 'CRC') {
    const [row] = await this.database
      .select()
      .from(exchangeRates)
      .where(
        and(
          eq(exchangeRates.baseCurrency, baseCurrency),
          eq(exchangeRates.quoteCurrency, quoteCurrency),
        ),
      )
      .orderBy(desc(exchangeRates.fetchedAt), desc(exchangeRates.createdAt))
      .limit(1);

    return row ? mapRowToSnapshot(row) : null;
  }

  async save(input: SaveExchangeRateInput): Promise<ExchangeRateSnapshot> {
    const [inserted] = await this.database
      .insert(exchangeRates)
      .values({
        baseCurrency: 'USD',
        quoteCurrency: 'CRC',
        buyRate: input.buyRate,
        sellRate: input.sellRate,
        source: input.source,
        indicatorDate: input.indicatorDate,
        isManualOverride: input.isManualOverride,
        notes: input.notes ?? null,
        createdByUserId: input.createdByUserId ?? null,
        rawPayload: input.rawPayload ?? null,
        fetchedAt: input.fetchedAt ?? new Date(),
      })
      .returning();

    if (!inserted) {
      throw new Error('Failed to persist exchange rate snapshot');
    }

    return mapRowToSnapshot(inserted);
  }
}

export class InMemoryExchangeRateRepository implements ExchangeRateRepository {
  private readonly records: ExchangeRateSnapshot[] = [];

  constructor(initial?: ExchangeRateSnapshot[]) {
    if (initial) {
      this.records.push(...initial);
    }
  }

  async getLatest(): Promise<ExchangeRateSnapshot | null> {
    if (this.records.length === 0) {
      return null;
    }
    const sorted = [...this.records].sort(
      (a, b) => b.fetchedAt.getTime() - a.fetchedAt.getTime(),
    );
    return sorted[0] ?? null;
  }

  async save(input: SaveExchangeRateInput): Promise<ExchangeRateSnapshot> {
    const snapshot: ExchangeRateSnapshot = {
      id: crypto.randomUUID(),
      baseCurrency: 'USD',
      quoteCurrency: 'CRC',
      buyRate: input.buyRate,
      sellRate: input.sellRate,
      source: input.source,
      indicatorDate: input.indicatorDate,
      isManualOverride: input.isManualOverride,
      notes: input.notes ?? null,
      createdByUserId: input.createdByUserId ?? null,
      fetchedAt: input.fetchedAt ?? new Date(),
    };
    this.records.push(snapshot);
    return snapshot;
  }
}
