import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { brandConfig } from '@/brand/config';
import { brandFontVariablesClassName } from '@/brand/fonts';
import './globals.css';

export const metadata: Metadata = {
  title: `${brandConfig.name} · Plataforma Operativa & Tienda`,
  description: brandConfig.tagline,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="es" className={brandFontVariablesClassName}>
      <body className="min-h-screen bg-canvas text-ink antialiased">{children}</body>
    </html>
  );
}
