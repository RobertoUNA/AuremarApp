'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { brandConfig } from '@/brand/config';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { signOutAdminAction } from '../actions';

interface AdminSidebarProps {
  readonly userEmail: string;
}

const navItems = [
  {
    href: '/admin',
    label: 'Dashboard',
    exact: true,
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </svg>
    ),
  },
  {
    href: '/admin/catalogo',
    label: 'Catálogo e Inventario',
    exact: false,
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
        <path d="m3.3 7 8.7 5 8.7-5M12 22V12" />
      </svg>
    ),
  },
  {
    href: '/admin/compras',
    label: 'Compras',
    exact: false,
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
        <path d="M3 6h18M16 10a4 4 0 0 1-8 0" />
      </svg>
    ),
  },
  {
    href: '/admin/ventas',
    label: 'Ventas',
    exact: false,
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </svg>
    ),
  },
  {
    href: '/admin/gastos',
    label: 'Gastos',
    exact: false,
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
        <path d="M8 7h8M8 11h8M8 15h5" />
      </svg>
    ),
  },
  {
    href: '/admin/importaciones',
    label: 'Importaciones',
    exact: false,
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <path d="M7 10l5 5 5-5M12 15V3" />
      </svg>
    ),
  },
  {
    href: '/admin/conciliacion',
    label: 'Conciliación física',
    exact: false,
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
        <path d="M7 12h10" />
      </svg>
    ),
  },
  {
    href: '/admin/catalogos',
    label: 'Catálogos y Tipos',
    exact: false,
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <path d="M4 6h16M4 12h16M4 18h10" />
      </svg>
    ),
  },
] as const;

export function AdminSidebar({ userEmail }: AdminSidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  function isActive(href: string, exact: boolean): boolean {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-5">
      <div>
        <div className="border-b border-border pb-4">
          <Link
            href="/admin"
            onClick={() => setMobileOpen(false)}
            className="font-display text-2xl font-semibold tracking-[0.22em] text-primary"
          >
            {brandConfig.wordmark}
          </Link>
          <p className="mt-1 truncate text-xs text-muted" title={userEmail}>
            {userEmail}
          </p>
        </div>

        <nav aria-label="Navegación administrativa" className="mt-5 space-y-1.5">
          {navItems.map((item) => {
            const active = isActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-[var(--input-radius)] px-3.5 py-2.5 text-sm transition-colors ${
                  active
                    ? 'bg-soft font-semibold text-soft-fg'
                    : 'text-muted hover:bg-canvas hover:text-ink'
                }`}
              >
                <span className={active ? 'text-primary' : 'text-muted'}>{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-6 rounded-[var(--card-radius)] border border-border bg-admin-bg p-3.5 text-xs text-muted">
          <p className="font-semibold text-ink">Etapa 1 operativa</p>
          <p className="mt-1 leading-relaxed">
            Catálogo, Compras, Importaciones, Ventas (IVA 13%), Gastos y Utilidad activos.
          </p>
        </div>
      </div>

      <div className="space-y-2.5 border-t border-border pt-4">
        <ThemeToggle />

        <form action={signOutAdminAction}>
          <button type="submit" className="btn-island btn-island-soft w-full text-xs">
            Cerrar sesión
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <>
      {/* Barra superior móvil */}
      <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-3 lg:hidden">
        <Link
          href="/admin"
          className="font-display text-xl font-semibold tracking-[0.2em] text-primary"
        >
          {brandConfig.wordmark}
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          aria-label="Abrir menú de navegación"
          aria-expanded={mobileOpen}
          className="btn-island btn-island-soft px-3.5 py-1.5 text-xs"
        >
          {mobileOpen ? 'Cerrar' : 'Menú'}
        </button>
      </div>

      {/* Drawer móvil */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-ink/35 backdrop-blur-[2px]"
          />
          <aside className="relative z-10 h-full w-72 border-r border-border bg-surface">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Barra lateral fija en escritorio */}
      <aside className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:w-64 lg:shrink-0 lg:border-r lg:border-border lg:bg-surface">
        {sidebarContent}
      </aside>
    </>
  );
}
