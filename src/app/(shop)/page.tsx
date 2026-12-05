import Link from 'next/link';
import { brandConfig } from '@/brand/config';

export default function ShopLandingPlaceholderPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-between px-6 py-10">
      <header className="flex items-center justify-between border-b border-border pb-5">
        <span className="font-display text-2xl font-semibold tracking-[0.22em] text-primary">
          {brandConfig.wordmark}
        </span>
        <Link href="/admin" className="btn-island btn-island-soft">
          Consola Operativa
        </Link>
      </header>

      <section className="my-12 rounded-[var(--panel-radius)] bg-primary px-8 py-14 text-primary-fg">
        <span className="badge-semantic badge-botanical mb-5">
          Etapa 1 en construcción · Costa Rica (CRC / USD)
        </span>
        <h1 className="font-display text-4xl font-semibold tracking-tight text-accent sm:text-5xl">
          {brandConfig.name}
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-primary-fg/90">
          {brandConfig.tagline}. El storefront público (Etapa 2) se habilitará sobre el catálogo e
          inventario en vivo una vez validada la consola privada de operación.
        </p>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {brandConfig.collections.map((collection) => (
            <div
              key={collection.code}
              className="rounded-[var(--card-radius)] border border-primary-fg/20 bg-secondary/40 p-4"
            >
              <p className="tabular-nums text-xs font-semibold tracking-wider text-accent">
                {collection.label}
              </p>
              <p className="mt-1.5 text-sm text-primary-fg/85">{collection.description}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/admin"
            className="btn-island bg-accent text-accent-fg hover:bg-soft"
          >
            Ingresar a Consola Privada
          </Link>
        </div>
      </section>

      <footer className="border-t border-border pt-5 text-xs text-muted">
        {brandConfig.wordmark} · Base modular PyME · Moneda funcional {brandConfig.currency.base} + IVA 13%
      </footer>
    </main>
  );
}
