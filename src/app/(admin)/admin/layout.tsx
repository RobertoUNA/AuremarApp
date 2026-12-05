import type { ReactNode } from 'react';

export default function AdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="min-h-screen bg-admin-bg text-ink">{children}</div>;
}
