import { brandConfig } from '@/brand/config';
import { requireAdminSession } from '@/core/auth/session';
import {
  extractVatFromGross,
  formatMoney,
  freezeTransactionAmount,
  toMinorUnits,
} from '@/core/money';
import { createExchangeRateService } from '@/modules/exchange-rate';
import {
  refreshExchangeRateAction,
  setManualExchangeRateAction,
  signOutAdminAction,
} from './actions';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const session = await requireAdminSession();
  const exchangeRateService = createExchangeRateService();
  const rateResult = await exchangeRateService.getActiveRate();

  const sampleGrossCrc = toMinorUnits('12500.00', 'CRC');
  const sampleVat = extractVatFromGross(
    sampleGrossCrc,
    'CRC',
    brandConfig.currency.defaultVatRateBps,
  );
  const sampleUsdFrozen = freezeTransactionAmount({
    currency: 'USD',
    amountOriginalMinor: toMinorUnits('25.00', 'USD'),
    exchangeRateUsed: rateResult.snapshot.sellRate,
  });

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <span className="font-display text-2xl font-semibold tracking-[0.2em] text-primary">
            {brandConfig.wordmark}
          </span>
          <p className="mt-1 text-xs text-muted">
            Consola Operativa Privada · Sesión: {session.user.email}
          </p>
        </div>

        <form action={signOutAdminAction}>
          <button type="submit" className="btn-island btn-island-soft">
            Cerrar sesión
          </button>
        </form>
      </header>

      <section className="mt-8 grid gap-4 md:grid-cols-3">
        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Tipo de Cambio USD / CRC
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            Compra ₡{rateResult.snapshot.buyRate} · Venta ₡{rateResult.snapshot.sellRate}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span
              className={`badge-semantic ${
                rateResult.isStaleFallback ? 'badge-warning' : 'badge-success'
              }`}
            >
              {rateResult.isStaleFallback ? 'Fallback caché' : rateResult.snapshot.source}
            </span>
            <span className="tabular-nums text-xs text-muted">
              Fecha indicador: {rateResult.snapshot.indicatorDate}
            </span>
          </div>
          {rateResult.syncError && (
            <p className="mt-2 text-xs text-warning-fg">
              Aviso API externa: {rateResult.syncError}
            </p>
          )}
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Desglose IVA 13% (CRC)
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {formatMoney(sampleVat.grossMinor, 'CRC')}
          </p>
          <p className="tabular-nums mt-2 text-xs text-muted">
            Neto: {formatMoney(sampleVat.netMinor, 'CRC')} + IVA:{' '}
            {formatMoney(sampleVat.vatMinor, 'CRC')}
          </p>
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Congelamiento USD → CRC
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {formatMoney(sampleUsdFrozen.amountOriginalMinor, 'USD')} →{' '}
            {formatMoney(sampleUsdFrozen.amountCrcMinor, 'CRC')}
          </p>
          <p className="tabular-nums mt-2 text-xs text-muted">
            TC congelado: ₡{sampleUsdFrozen.exchangeRateUsed}
          </p>
        </article>
      </section>

      <section className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-[var(--card-radius)] border border-border bg-surface p-6">
          <h2 className="text-base font-semibold text-ink">
            Sincronización Hacienda CR / Ajuste Manual Auditado
          </h2>
          <p className="mt-1 text-sm text-muted">
            Consulta el tipo de cambio oficial o registra un ajuste manual con nota de auditoría.
          </p>

          <form action={refreshExchangeRateAction} className="mt-4">
            <button type="submit" className="btn-island btn-island-primary">
              Sincronizar ahora con Hacienda CR
            </button>
          </form>

          <form action={setManualExchangeRateAction} className="mt-6 space-y-3 border-t border-border pt-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="buyRate" className="block text-xs font-semibold text-muted">
                  Compra (CRC)
                </label>
                <input
                  id="buyRate"
                  name="buyRate"
                  type="text"
                  required
                  defaultValue={rateResult.snapshot.buyRate}
                  className="input-precise tabular-nums mt-1"
                />
              </div>
              <div>
                <label htmlFor="sellRate" className="block text-xs font-semibold text-muted">
                  Venta (CRC)
                </label>
                <input
                  id="sellRate"
                  name="sellRate"
                  type="text"
                  required
                  defaultValue={rateResult.snapshot.sellRate}
                  className="input-precise tabular-nums mt-1"
                />
              </div>
            </div>
            <div>
              <label htmlFor="notes" className="block text-xs font-semibold text-muted">
                Nota de auditoría
              </label>
              <input
                id="notes"
                name="notes"
                type="text"
                required
                minLength={3}
                placeholder="Ej. Tipo de cambio bancario aplicado en compra del día"
                className="input-precise mt-1"
              />
            </div>
            <button type="submit" className="btn-island btn-island-soft">
              Guardar ajuste manual
            </button>
          </form>
        </div>

        <div className="rounded-[var(--card-radius)] border border-border bg-surface p-6">
          <h2 className="text-base font-semibold text-ink">
            Estado de Módulos y Feature Flags ({brandConfig.name})
          </h2>
          <p className="mt-1 text-sm text-muted">
            Arquitectura desacoplada por configuración de marca en{' '}
            <code className="tabular-nums">src/brand/config.ts</code>.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                  <th className="py-2 pr-4">Módulo / Regla</th>
                  <th className="py-2">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                <tr>
                  <td className="py-2.5 pr-4">core/money + exchange-rate (CR)</td>
                  <td className="py-2.5">
                    <span className="badge-semantic badge-success">Activo (Fase 1.1)</span>
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4">features.suppliers (Compras sin proveedores)</td>
                  <td className="py-2.5">
                    <span className="badge-semantic badge-botanical">
                      {brandConfig.features.suppliers ? 'Habilitado' : 'Desactivado'}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4">features.manufacturing (Producto terminado)</td>
                  <td className="py-2.5">
                    <span className="badge-semantic badge-botanical">
                      {brandConfig.features.manufacturing ? 'Habilitado' : 'Desactivado'}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4">catalog / inventory / purchases / sales / expenses</td>
                  <td className="py-2.5">
                    <span className="badge-semantic badge-warning">Fases 1.2 – 1.4</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </main>
  );
}
