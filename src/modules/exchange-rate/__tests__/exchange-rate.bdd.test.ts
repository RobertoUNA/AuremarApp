import { describe, expect, it, vi } from 'vitest';
import {
  ExchangeRateService,
  InMemoryExchangeRateRepository,
  type ExchangeRateSnapshot,
} from '@/modules/exchange-rate';

describe('Feature: Costa Rica Exchange Rate Sync, Caching & Resilience', () => {
  it('Given an empty cache and a valid Hacienda CR response, When requesting the active rate, Then it syncs and persists the official rate', async () => {
    const repo = new InMemoryExchangeRateRepository();
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          dolar: {
            compra: { fecha: '2026-12-05', valor: 438.12 },
            venta: { fecha: '2026-12-05', valor: 445.26 },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const service = new ExchangeRateService({
      repository: repo,
      fetchImpl: fetchMock as typeof fetch,
      ttlMinutes: 360,
    });

    const result = await service.getActiveRate();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.isStaleFallback).toBe(false);
    expect(result.syncError).toBeNull();
    expect(result.snapshot.buyRate).toBe('438.1200');
    expect(result.snapshot.sellRate).toBe('445.2600');
    expect(result.snapshot.source).toBe('hacienda_bccr');
    expect(result.snapshot.indicatorDate).toBe('2026-12-05');
  });

  it('Given a cached rate within TTL, When requesting the active rate without forceRefresh, Then no external HTTP request is made', async () => {
    const now = new Date('2026-12-05T12:00:00Z');
    const cached: ExchangeRateSnapshot = {
      id: 'cached-1',
      baseCurrency: 'USD',
      quoteCurrency: 'CRC',
      buyRate: '438.1200',
      sellRate: '445.2600',
      source: 'hacienda_bccr',
      indicatorDate: '2026-12-05',
      isManualOverride: false,
      notes: null,
      createdByUserId: null,
      fetchedAt: new Date('2026-12-05T10:30:00Z'), // 90 min old < 360 min TTL
    };

    const repo = new InMemoryExchangeRateRepository([cached]);
    const fetchMock = vi.fn();

    const service = new ExchangeRateService({
      repository: repo,
      fetchImpl: fetchMock as unknown as typeof fetch,
      ttlMinutes: 360,
      now: () => now,
    });

    const result = await service.getActiveRate();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.snapshot.id).toBe('cached-1');
    expect(result.isStaleFallback).toBe(false);
  });

  it('Given an expired cache and Hacienda CR API returning 503, When requesting the active rate, Then it gracefully falls back to the last cached rate', async () => {
    const now = new Date('2026-12-05T18:00:00Z');
    const staleCached: ExchangeRateSnapshot = {
      id: 'stale-1',
      baseCurrency: 'USD',
      quoteCurrency: 'CRC',
      buyRate: '437.5000',
      sellRate: '444.8000',
      source: 'hacienda_bccr',
      indicatorDate: '2026-12-04',
      isManualOverride: false,
      notes: null,
      createdByUserId: null,
      fetchedAt: new Date('2026-12-04T12:00:00Z'),
    };

    const repo = new InMemoryExchangeRateRepository([staleCached]);
    const fetchMock = vi.fn(async () => new Response('Service Unavailable', { status: 503 }));

    const service = new ExchangeRateService({
      repository: repo,
      fetchImpl: fetchMock as typeof fetch,
      ttlMinutes: 360,
      now: () => now,
    });

    const result = await service.getActiveRate();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.isStaleFallback).toBe(true);
    expect(result.syncError).toContain('503');
    expect(result.snapshot.buyRate).toBe('437.5000');
    expect(result.snapshot.sellRate).toBe('444.8000');
  });

  it('Given a corrupted Hacienda CR payload where sell < buy, When syncing without cache, Then Zod validation rejects it', async () => {
    const repo = new InMemoryExchangeRateRepository();
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          dolar: {
            compra: { fecha: '2026-12-05', valor: 500 },
            venta: { fecha: '2026-12-05', valor: 400 },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const service = new ExchangeRateService({
      repository: repo,
      fetchImpl: fetchMock as typeof fetch,
    });

    await expect(service.getActiveRate()).rejects.toThrow(/Sell rate cannot be lower than buy rate/);
  });

  it('Given an administrator setting a manual override, When saved with audit notes, Then manual_override snapshot is persisted', async () => {
    const repo = new InMemoryExchangeRateRepository();
    const service = new ExchangeRateService({ repository: repo });

    const saved = await service.setManualRate({
      buyRate: '439.00',
      sellRate: '446.50',
      notes: 'Tipo de cambio aplicado en transferencia bancaria BAC',
      userId: 'admin-user-1',
    });

    expect(saved.isManualOverride).toBe(true);
    expect(saved.source).toBe('manual_override');
    expect(saved.buyRate).toBe('439.0000');
    expect(saved.sellRate).toBe('446.5000');
    expect(saved.createdByUserId).toBe('admin-user-1');

    await expect(
      service.setManualRate({
        buyRate: '439.00',
        sellRate: '446.50',
        notes: 'ok',
      }),
    ).rejects.toThrow();
  });
});
