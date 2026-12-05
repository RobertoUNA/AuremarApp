import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { brandConfig } from '@/brand/config';
import { brandFontVariablesClassName } from '@/brand/fonts';
import './globals.css';

export const metadata: Metadata = {
  title: `${brandConfig.name} · Plataforma Operativa & Tienda`,
  description: brandConfig.tagline,
};

const themeInitScript = `
(function () {
  try {
    var saved = localStorage.getItem('ui-theme');
    if (saved === 'dark') {
      document.documentElement.dataset.theme = 'dark';
    } else if (!saved && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.dataset.theme = 'dark';
    }
  } catch (e) {}
})();
`.trim();

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="es" className={brandFontVariablesClassName} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-canvas text-ink antialiased">{children}</body>
    </html>
  );
}
