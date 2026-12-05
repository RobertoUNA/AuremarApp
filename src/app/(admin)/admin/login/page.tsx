import Link from 'next/link';
import { redirect } from 'next/navigation';
import { brandConfig } from '@/brand/config';
import { getBootstrapStatus, getServerSession } from '@/core/auth/session';
import { LoginForm } from './login-form';

export const dynamic = 'force-dynamic';

export default async function AdminLoginPage() {
  const bootstrapStatus = await getBootstrapStatus();

  if (bootstrapStatus.dbAvailable) {
    const session = await getServerSession();
    if (session) {
      redirect('/admin');
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <div className="rounded-[var(--panel-radius)] border border-border bg-surface p-8">
        <div className="flex items-center justify-between">
          <span className="font-display text-2xl font-semibold tracking-[0.2em] text-primary">
            {brandConfig.wordmark}
          </span>
          <span className="badge-semantic badge-botanical">Etapa 1</span>
        </div>

        {!bootstrapStatus.dbAvailable ? (
          <section className="mt-5 space-y-4">
            <h1 className="font-display text-3xl font-semibold text-ink">
              Base de datos desconectada
            </h1>
            <div
              role="alert"
              className="rounded-[var(--input-radius)] border border-warning-border bg-warning-bg px-4 py-3 text-sm leading-relaxed text-warning-fg"
            >
              PostgreSQL no responde en el puerto configurado. Inicia Docker Desktop y ejecuta el
              contenedor de desarrollo para continuar:
            </div>
            <pre className="tabular-nums overflow-x-auto rounded-[var(--input-radius)] border border-border bg-admin-bg p-3 text-xs text-ink">
              docker compose up -d --wait
            </pre>
            <Link href="/admin/login" className="btn-island btn-island-primary w-full">
              Reintentar conexión
            </Link>
          </section>
        ) : (
          <>
            <h1 className="mt-5 font-display text-3xl font-semibold text-ink">
              {bootstrapStatus.hasAdmin ? 'Acceso Consola Privada' : 'Configuración Inicial'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {bootstrapStatus.hasAdmin
                ? 'Ingresa con tu cuenta autorizada para gestionar tipo de cambio, compras, inventario y ventas.'
                : 'No hay usuarios registrados todavía. Crea el primer administrador para habilitar el acceso privado.'}
            </p>

            <LoginForm isBootstrapMode={!bootstrapStatus.hasAdmin} />
          </>
        )}

        <div className="mt-6 border-t border-border pt-4 text-center">
          <Link href="/" className="text-xs font-medium text-muted hover:text-primary">
            Volver a vista base
          </Link>
        </div>
      </div>
    </main>
  );
}
