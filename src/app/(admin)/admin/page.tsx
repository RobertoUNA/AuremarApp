import { brandConfig } from '@/brand/config';
import { requireAdminSession } from '@/core/auth/session';
import { createExchangeRateService } from '@/modules/exchange-rate';
import { signOutAdminAction } from './actions';
import { ExchangeRateCard } from './exchange-rate-card';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const session = await requireAdminSession();
  const exchangeRateService = createExchangeRateService();
  const rateResult = await exchangeRateService.getActiveRate();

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

      <section className="mt-8">
        <ExchangeRateCard
          buyRate={rateResult.snapshot.buyRate}
          sellRate={rateResult.snapshot.sellRate}
          indicatorDate={rateResult.snapshot.indicatorDate}
          isManualOverride={rateResult.snapshot.isManualOverride}
          isStaleFallback={rateResult.isStaleFallback}
          syncError={rateResult.syncError}
        />
      </section>

      <section className="mt-6">
        <div className="rounded-[var(--card-radius)] border border-border bg-surface p-6">
          <h2 className="text-base font-semibold text-ink">
            Estado de Módulos ({brandConfig.name})
          </h2>
          <p className="mt-1 text-sm text-muted">
            Configuración activa en{' '}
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
