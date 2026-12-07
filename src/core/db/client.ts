import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { getServerEnv } from '@/core/env';
import * as schema from './schema';

const globalForDb = globalThis as unknown as {
  postgresClient?: ReturnType<typeof postgres>;
};

function getPostgresClient() {
  if (!globalForDb.postgresClient) {
    const env = getServerEnv();
    const isTransactionPooler =
      env.DATABASE_URL.includes(':6543') || env.DATABASE_URL.includes('pgbouncer=true');
    const isServerless = Boolean(process.env.VERCEL);

    globalForDb.postgresClient = postgres(env.DATABASE_URL, {
      // Transaction pooler (Supabase :6543 / PgBouncer) no soporta prepared statements.
      prepare: !isTransactionPooler,
      max: isServerless ? 3 : 10,
      idle_timeout: isServerless ? 10 : 20,
      connect_timeout: 10,
    });
  }
  return globalForDb.postgresClient;
}

export const db = drizzle(getPostgresClient(), { schema });
export type DatabaseClient = typeof db;
