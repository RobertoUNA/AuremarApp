# Guía de Despliegue Privado — Etapa 1 (Costo $0 / Anti-Lock-in)

Esta aplicación está configurada con `output: 'standalone'` y PostgreSQL estándar (`Drizzle ORM` + `Better Auth`), lo que permite desplegarla sin atarse a ningún proveedor.

---

## Variables de Entorno Obligatorias en Producción

> **Regla de seguridad:** Nunca antepongas `NEXT_PUBLIC_` a secretos.

| Variable | Descripción |
| :--- | :--- |
| `DATABASE_URL` | Cadena PostgreSQL estándar (`postgresql://user:pass@host:5432/db?sslmode=require`) |
| `BETTER_AUTH_SECRET` | Secreto aleatorio de mínimo 32 bytes (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |
| `BETTER_AUTH_URL` | URL pública HTTPS de la app (ej. `https://admin.auremar.cr`) |
| `HACIENDA_TC_API_URL` | `https://api.hacienda.go.cr/indicadores/tc` |
| `EXCHANGE_RATE_TTL_MINUTES` | `360` (6 horas de caché en PostgreSQL) |

---

## Opción 1 — Despliegue Gratuito ($0/mes) con Neon + Vercel / Render / Koyeb

1. **Base de datos PostgreSQL (Neon Free Tier):**
   - Crea un proyecto en Neon (PostgreSQL 17, sin pausa por inactividad de 7 días).
   - Copia `DATABASE_URL` y ejecuta las migraciones una vez desde tu máquina:
     ```powershell
     $env:DATABASE_URL="postgresql://..."
     npm run db:migrate
     ```
2. **Aplicación web:**
   - Conecta el repositorio en **Vercel** (o despliega el `Dockerfile` en **Render** / **Koyeb**).
   - Configura las 5 variables de entorno anteriores y despliega la rama `main`.
   - Abre `https://<tu-dominio>/admin/login` para crear el usuario administrador inicial (el formulario de *bootstrap* se bloquea automáticamente en cuanto existe el primer administrador).

---

## Opción 2 — VPS Propio con Docker ($4–$6/mes para múltiples PyMEs)

1. Construye la imagen standalone:
   ```bash
   docker build -t auremar-app:latest .
   ```
2. Ejecuta migraciones (`npm run db:migrate`) contra tu PostgreSQL gestionado o contenedorizado.
3. Levanta el contenedor en el puerto `3000` detrás de Nginx / Caddy / Coolify con HTTPS automático:
   ```bash
   docker run -d --name auremar-app -p 3000:3000 --env-file .env.production auremar-app:latest
   ```
