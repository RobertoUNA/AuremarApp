import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { count } from 'drizzle-orm';
import { db } from '@/core/db/client';
import { user } from '@/core/db/schema/auth';
import { auth } from './index';

export async function getServerSession() {
  const requestHeaders = await headers();
  return auth.api.getSession({
    headers: requestHeaders,
  });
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
