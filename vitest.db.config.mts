import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/** Pruebas de integración contra PostgreSQL real (docker compose). Ejecutar con `npm run test:db`. */
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.db.test.ts'],
    testTimeout: 30_000,
  },
});
