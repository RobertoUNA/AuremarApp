'use client';

import { useState } from 'react';
import type {
  BreakdownSliceDto,
  DashboardChartsDto,
  ProfitBreakdownBarDto,
  TimelineBucketDto,
} from './dashboard-analytics';

const SERIES_COLORS = [
  'var(--color-primary)',
  'var(--color-botanical)',
  'var(--color-secondary)',
  'var(--color-warning-fg)',
  'var(--color-botanical-deep)',
  'var(--color-muted)',
] as const;

function formatCompactCrc(value: number): string {
  if (value >= 1_000_000) return `₡${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1_000) return `₡${Math.round(value / 1_000)}k`;
  return `₡${Math.round(value)}`;
}

// ---------------------------------------------------------------------------
// 1. Flujo financiero (Barras agrupadas SVG · Ventas vs Compras vs Gastos)
// ---------------------------------------------------------------------------

function FinancialFlowChart({ timeline }: { readonly timeline: readonly TimelineBucketDto[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxVal = Math.max(
    1,
    ...timeline.flatMap((b) => [b.salesCrc, b.purchasesCrc, b.expensesCrc]),
  );
  const hasAnyData = timeline.some(
    (b) => b.salesCrc > 0 || b.purchasesCrc > 0 || b.expensesCrc > 0,
  );

  const chartHeight = 180;
  const topPad = 14;
  const bottomPad = 28;
  const leftPad = 52;
  const plotHeight = chartHeight - topPad - bottomPad;
  const groupWidth = 76;
  const svgWidth = leftPad + timeline.length * groupWidth + 12;

  const activeBucket = hoveredIdx !== null ? timeline[hoveredIdx] : null;

  return (
    <article className="flex flex-col rounded-[var(--card-radius)] border border-border bg-surface p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Flujo financiero (6 meses)</h2>
          <p className="mt-0.5 text-xs text-muted">
            Comparativa mensual de ventas, compras de mercadería y gastos operativos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: 'var(--color-primary)' }}
            />
            Ventas
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: 'var(--color-botanical)' }}
            />
            Compras
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: 'var(--color-warning-fg)' }}
            />
            Gastos
          </span>
        </div>
      </div>

      {!hasAnyData ? (
        <div className="flex flex-1 items-center justify-center py-12 text-center text-xs text-muted">
          Registra ventas, compras o gastos para visualizar la evolución mensual aquí.
        </div>
      ) : (
        <div className="mt-4 flex-1">
          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgWidth} ${chartHeight}`}
              role="img"
              aria-label="Gráfico de barras de flujo financiero mensual"
              className="h-48 w-full min-w-[420px]"
            >
              {/* Líneas guía horizontales */}
              {[0, 0.5, 1].map((ratio) => {
                const y = topPad + plotHeight * (1 - ratio);
                return (
                  <g key={ratio}>
                    <line
                      x1={leftPad}
                      x2={svgWidth - 8}
                      y1={y}
                      y2={y}
                      stroke="var(--color-border)"
                      strokeDasharray={ratio === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={leftPad - 8}
                      y={y + 4}
                      textAnchor="end"
                      fill="var(--color-muted)"
                      fontSize="10"
                      className="tabular-nums"
                    >
                      {formatCompactCrc(maxVal * ratio)}
                    </text>
                  </g>
                );
              })}

              {timeline.map((bucket, idx) => {
                const baseX = leftPad + idx * groupWidth + 10;
                const barW = 14;
                const gap = 4;
                const isHovered = hoveredIdx === idx;

                const bars = [
                  { value: bucket.salesCrc, color: 'var(--color-primary)' },
                  { value: bucket.purchasesCrc, color: 'var(--color-botanical)' },
                  { value: bucket.expensesCrc, color: 'var(--color-warning-fg)' },
                ];

                return (
                  <g
                    key={bucket.key}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={baseX - 6}
                      y={topPad}
                      width={barW * 3 + gap * 2 + 12}
                      height={plotHeight}
                      rx={6}
                      fill="var(--color-admin-bg)"
                      opacity={isHovered ? 0.9 : 0}
                    />
                    {bars.map((bar, bIdx) => {
                      const height =
                        bar.value > 0 ? Math.max(3, (bar.value / maxVal) * plotHeight) : 0;
                      const x = baseX + bIdx * (barW + gap);
                      const y = topPad + plotHeight - height;
                      return (
                        <rect
                          key={bIdx}
                          x={x}
                          y={y}
                          width={barW}
                          height={height}
                          rx={3}
                          fill={bar.color}
                          opacity={hoveredIdx === null || isHovered ? 1 : 0.45}
                        />
                      );
                    })}
                    <text
                      x={baseX + (barW * 3 + gap * 2) / 2}
                      y={chartHeight - 8}
                      textAnchor="middle"
                      fill={isHovered ? 'var(--color-ink)' : 'var(--color-muted)'}
                      fontWeight={isHovered ? '600' : '400'}
                      fontSize="10.5"
                    >
                      {bucket.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="mt-2 flex min-h-[34px] flex-wrap items-center justify-between gap-2 rounded-[var(--input-radius)] border border-border bg-admin-bg px-3 py-1.5 text-xs">
            {activeBucket ? (
              <>
                <span className="font-semibold text-ink">{activeBucket.label}</span>
                <div className="flex flex-wrap gap-3 tabular-nums">
                  <span className="text-ink">
                    Ventas: <strong>{activeBucket.salesFormatted}</strong>
                  </span>
                  <span className="text-ink">
                    Compras: <strong>{activeBucket.purchasesFormatted}</strong>
                  </span>
                  <span className="text-ink">
                    Gastos: <strong>{activeBucket.expensesFormatted}</strong>
                  </span>
                </div>
              </>
            ) : (
              <span className="text-muted">
                Pasa el cursor sobre un mes para ver el detalle exacto en colones.
              </span>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

// ---------------------------------------------------------------------------
// 2. Distribución del inventario (Donut SVG interactivo · Marca / Línea)
// ---------------------------------------------------------------------------

function InventoryDonutChart({
  byBrand,
  byLine,
  totalValueFormatted,
  totalUnits,
}: {
  readonly byBrand: readonly BreakdownSliceDto[];
  readonly byLine: readonly BreakdownSliceDto[];
  readonly totalValueFormatted: string;
  readonly totalUnits: number;
}) {
  const [mode, setMode] = useState<'brand' | 'line'>('brand');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const slices = mode === 'brand' ? byBrand : byLine;
  const activeSlice = slices.find((s) => s.key === hoveredKey) ?? null;

  const radius = 62;
  const circumference = 2 * Math.PI * radius;

  const segments = slices.reduce<
    Array<{ slice: BreakdownSliceDto; color: string; dash: number; offset: number }>
  >((acc, slice, idx) => {
    const prevUsed = acc.reduce((sum, item) => sum + item.dash, 0);
    const dash = (slice.percent / 100) * circumference;
    acc.push({
      slice,
      color: SERIES_COLORS[idx % SERIES_COLORS.length]!,
      dash,
      offset: -prevUsed,
    });
    return acc;
  }, []);

  return (
    <article className="flex flex-col rounded-[var(--card-radius)] border border-border bg-surface p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Distribución del inventario</h2>
          <p className="mt-0.5 text-xs text-muted">
            Valor de venta en existencias ({totalUnits} uds. disponibles).
          </p>
        </div>

        <div className="inline-flex rounded-[var(--btn-radius)] border border-border bg-admin-bg p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => {
              setMode('brand');
              setHoveredKey(null);
            }}
            className={`rounded-[var(--btn-radius)] px-2.5 py-1 font-semibold transition-colors ${
              mode === 'brand' ? 'bg-primary text-primary-fg' : 'text-muted hover:text-ink'
            }`}
          >
            Por marca
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('line');
              setHoveredKey(null);
            }}
            className={`rounded-[var(--btn-radius)] px-2.5 py-1 font-semibold transition-colors ${
              mode === 'line' ? 'bg-primary text-primary-fg' : 'text-muted hover:text-ink'
            }`}
          >
            Por línea
          </button>
        </div>
      </div>

      {slices.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-12 text-center text-xs text-muted">
          Sin productos con existencias y precio para graficar todavía.
        </div>
      ) : (
        <div className="mt-5 grid flex-1 items-center gap-5 sm:grid-cols-[160px_minmax(0,1fr)]">
          <div className="relative mx-auto flex h-40 w-40 shrink-0 items-center justify-center">
            <svg
              viewBox="0 0 156 156"
              role="img"
              aria-label={`Distribución del inventario ${mode === 'brand' ? 'por marca' : 'por línea'}`}
              className="h-full w-full -rotate-90"
            >
              <circle
                cx="78"
                cy="78"
                r={radius}
                fill="none"
                stroke="var(--color-border)"
                strokeWidth="14"
              />
              {segments.map(({ slice, color, dash, offset }) => {
                const isActive = hoveredKey === slice.key;
                return (
                  <circle
                    key={slice.key}
                    cx="78"
                    cy="78"
                    r={radius}
                    fill="none"
                    stroke={color}
                    strokeWidth={isActive ? 17 : 14}
                    strokeDasharray={`${Math.max(0, dash - 1.5)} ${circumference}`}
                    strokeDashoffset={offset}
                    opacity={hoveredKey === null || isActive ? 1 : 0.35}
                    onMouseEnter={() => setHoveredKey(slice.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    className="cursor-pointer transition-all"
                  />
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
              <span className="w-full truncate text-[9.5px] font-semibold uppercase tracking-wider text-muted">
                {activeSlice ? activeSlice.label : 'Valor total'}
              </span>
              <span className="tabular-nums mt-0.5 text-xs font-semibold text-ink">
                {activeSlice ? activeSlice.valueFormatted : totalValueFormatted}
              </span>
              {activeSlice && (
                <span className="tabular-nums text-[10px] text-muted">{activeSlice.percent}%</span>
              )}
            </div>
          </div>

          <ul className="min-w-0 space-y-1.5 text-xs">
            {segments.slice(0, 6).map(({ slice, color }) => {
              const isActive = hoveredKey === slice.key;
              return (
                <li
                  key={slice.key}
                  onMouseEnter={() => setHoveredKey(slice.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  className={`flex min-w-0 cursor-pointer items-center justify-between gap-3 rounded-[var(--input-radius)] px-2.5 py-2 transition-colors ${
                    isActive ? 'bg-admin-bg' : 'hover:bg-admin-bg/60'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink" title={slice.label}>
                        {slice.label}
                      </p>
                      {slice.secondaryLabel && (
                        <p className="tabular-nums whitespace-nowrap text-[11px] text-muted">
                          {slice.secondaryLabel}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 whitespace-nowrap text-right tabular-nums">
                    <p className="font-semibold text-ink">{slice.valueFormatted}</p>
                    <p className="text-[11px] text-muted">{slice.percent}%</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </article>
  );
}

// ---------------------------------------------------------------------------
// 3. Estructura de utilidad (Barras proporcionales del período)
// ---------------------------------------------------------------------------

const PROFIT_BAR_COLOR: Record<ProfitBreakdownBarDto['key'], string> = {
  sales: 'var(--color-primary)',
  vat: 'var(--color-secondary)',
  cogs: 'var(--color-botanical)',
  expenses: 'var(--color-warning-fg)',
  net: 'var(--color-success-fg)',
};

function ProfitStructureChart({
  bars,
  netMarginPercent,
}: {
  readonly bars: readonly ProfitBreakdownBarDto[];
  readonly netMarginPercent: number | null;
}) {
  const maxAbs = Math.max(1, ...bars.map((b) => Math.abs(b.value)));
  const hasAny = bars.some((b) => b.value !== 0);

  return (
    <article className="flex flex-col rounded-[var(--card-radius)] border border-border bg-surface p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-ink">Composición de utilidad</h2>
          <p className="mt-0.5 text-xs text-muted">
            Desglose visual de ingresos, impuestos, costos y utilidad neta.
          </p>
        </div>

        {netMarginPercent !== null && (
          <span
            className={`badge-semantic tabular-nums ${
              netMarginPercent < 0 ? 'badge-danger' : 'badge-success'
            }`}
          >
            Margen neto {netMarginPercent}%
          </span>
        )}
      </div>

      {!hasAny ? (
        <div className="flex flex-1 items-center justify-center py-10 text-center text-xs text-muted">
          Aún no hay movimientos financieros en este período.
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {bars.map((bar) => {
            const widthPct = Math.min(100, Math.round((Math.abs(bar.value) / maxAbs) * 100));
            const color = bar.isNegative ? 'var(--color-danger-fg)' : PROFIT_BAR_COLOR[bar.key];
            return (
              <li key={bar.key} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-ink">{bar.label}</span>
                  <span
                    className={`tabular-nums font-semibold ${
                      bar.isNegative ? 'text-danger-fg' : 'text-ink'
                    }`}
                  >
                    {bar.valueFormatted}
                    {bar.key !== 'sales' && bar.percentOfSales > 0 && (
                      <span className="ml-1.5 font-normal text-muted">
                        ({bar.percentOfSales}%)
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-admin-bg">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${bar.value === 0 ? 0 : Math.max(3, widthPct)}%`,
                      backgroundColor: color,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}

// ---------------------------------------------------------------------------
// 4. Desglose operativo (Ventas por canal / Gastos por categoría)
// ---------------------------------------------------------------------------

function OperationalBreakdownChart({
  salesByChannel,
  expensesByCategory,
}: {
  readonly salesByChannel: readonly BreakdownSliceDto[];
  readonly expensesByCategory: readonly BreakdownSliceDto[];
}) {
  const [tab, setTab] = useState<'expenses' | 'channels'>(
    salesByChannel.length > 0 ? 'channels' : 'expenses',
  );

  const items = tab === 'channels' ? salesByChannel : expensesByCategory;

  return (
    <article className="flex flex-col rounded-[var(--card-radius)] border border-border bg-surface p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Desglose operativo</h2>
          <p className="mt-0.5 text-xs text-muted">
            {tab === 'channels'
              ? 'Ingresos por canal directo de venta.'
              : 'Distribución de gastos operativos por categoría.'}
          </p>
        </div>

        <div className="inline-flex rounded-[var(--btn-radius)] border border-border bg-admin-bg p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setTab('channels')}
            className={`rounded-[var(--btn-radius)] px-2.5 py-1 font-semibold transition-colors ${
              tab === 'channels' ? 'bg-primary text-primary-fg' : 'text-muted hover:text-ink'
            }`}
          >
            Canales de venta
          </button>
          <button
            type="button"
            onClick={() => setTab('expenses')}
            className={`rounded-[var(--btn-radius)] px-2.5 py-1 font-semibold transition-colors ${
              tab === 'expenses' ? 'bg-primary text-primary-fg' : 'text-muted hover:text-ink'
            }`}
          >
            Gastos
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-10 text-center text-xs text-muted">
          {tab === 'channels'
            ? 'Aún no hay ventas registradas en este período.'
            : 'Aún no hay gastos registrados en este período.'}
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {items.map((item, idx) => (
            <li key={item.key} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-ink">
                  {item.label}
                  {item.secondaryLabel && (
                    <span className="ml-1.5 text-muted">· {item.secondaryLabel}</span>
                  )}
                </span>
                <span className="tabular-nums font-semibold text-ink">
                  {item.valueFormatted}{' '}
                  <span className="font-normal text-muted">({item.percent}%)</span>
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-admin-bg">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.max(4, item.percent)}%`,
                    backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length],
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

// ---------------------------------------------------------------------------
// Contenedor principal de gráficos del Dashboard
// ---------------------------------------------------------------------------

export function DashboardCharts({ data }: { readonly data: DashboardChartsDto }) {
  return (
    <section aria-label="Gráficos del dashboard" className="grid gap-6 lg:grid-cols-2">
      <FinancialFlowChart timeline={data.timeline} />
      <InventoryDonutChart
        byBrand={data.inventoryByBrand}
        byLine={data.inventoryByLine}
        totalValueFormatted={data.totalInventoryValueFormatted}
        totalUnits={data.totalInventoryUnits}
      />
      <ProfitStructureChart
        bars={data.profitBreakdown}
        netMarginPercent={data.netMarginPercent}
      />
      <OperationalBreakdownChart
        salesByChannel={data.salesByChannel}
        expensesByCategory={data.expensesByCategory}
      />
    </section>
  );
}
