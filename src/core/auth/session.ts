import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { count } from 'drizzle-orm';
import { db } from '@/core/db/client';
import { user } from '@/core/db/schema/auth';
import { auth } from './index';

export interface BootstrapStatus {
  readonly dbAvailable: boolean;
  readonly hasAdmin: boolean;
  readonly errorHint?: string;
}

export async function getServerSession() {
  try {
    const requestHeaders = await headers();
    return await auth.api.getSession({
      headers: requestHeaders,
    });
  } catch {
    return null;
  }
}

export async function requireAdminSession() {
  const session = await getServerSession();
  if (!session) {
    redirect('/admin/login');
  }
  return session;
}

export async function hasAnyRegisteredAdmin(): Promise<boolean> {
  const [row] = await db.select({ total: count() }).from(user);
  return (row?.total ?? 0) > 0;
}

export async function getBootstrapStatus(): Promise<BootstrapStatus> {
  try {
    const hasAdmin = await hasAnyRegisteredAdmin();
    return {
      dbAvailable: true,
      hasAdmin,
    };
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : 'Unable to connect to PostgreSQL';
    return {
      dbAvailable: false,
      hasAdmin: false,
      errorHint: reason,
    };
  }
}
