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
    globalForDb.postgresClient = postgres(env.DATABASE_URL, {
      max: 10,
      idle_timeout: 20,
      connect_timeout: 10,
    });
  }
  return globalForDb.postgresClient;
}

export const db = drizzle(getPostgresClient(), { schema });
export type DatabaseClient = typeof db;
