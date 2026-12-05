import type { ReactNode } from 'react';
import { requireAdminSession } from '@/core/auth/session';
import { AdminSidebar } from './admin-sidebar';

export default async function AdminShellLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const session = await requireAdminSession();

  return (
    <div className="min-h-screen bg-admin-bg text-ink lg:flex">
      <AdminSidebar userEmail={session.user.email} />
      <div className="min-w-0 flex-1">
        <main className="mx-auto max-w-6xl px-5 py-7 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
