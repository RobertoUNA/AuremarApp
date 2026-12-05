import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://app:app_dev_local@localhost:5433/app_dev'),
  BETTER_AUTH_SECRET: z
    .string()
    .min(32)
    .default('dev-only-fallback-secret-do-not-use-in-production-32chars'),
  BETTER_AUTH_URL: z.string().url().default('http://localhost:3000'),
  HACIENDA_TC_API_URL: z
    .string()
    .url()
    .default('https://api.hacienda.go.cr/indicadores/tc'),
  EXCHANGE_RATE_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(360),
});

export type ServerEnv = z.infer<typeof envSchema>;

let cachedEnv: ServerEnv | null = null;

/**
 * Parses and caches server environment variables with safe defaults for unit tests
 * and build-time module evaluation. Throws on invalid explicit configuration.
 */
export function getServerEnv(): ServerEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL || undefined,
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET || undefined,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL || undefined,
    HACIENDA_TC_API_URL: process.env.HACIENDA_TC_API_URL || undefined,
    EXCHANGE_RATE_TTL_MINUTES: process.env.EXCHANGE_RATE_TTL_MINUTES || undefined,
  });

  if (!parsed.success) {
    throw new Error(`Invalid server environment configuration: ${parsed.error.message}`);
  }

  if (
    process.env.NODE_ENV === 'production' &&
    !process.env.NEXT_PHASE &&
    (!process.env.BETTER_AUTH_SECRET || !process.env.DATABASE_URL)
  ) {
    throw new Error('DATABASE_URL and BETTER_AUTH_SECRET must be explicitly set in production');
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}
