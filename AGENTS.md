# AGENTS.md — Reglas Maestras del Proyecto (`AuremarApp`)

## TL;DR (Lectura Obligatoria en Cada Sesión)

1. **Qué construimos y Prioridad Actual:**
   - Aplicativo web para **Auremar** (casa unisex de cuidado personal, colonias, cremas, velas y accesorios en **Costa Rica**), dividido en **2 etapas**:
     - **Etapa 1 (PRIORIDAD ACTUAL):** Consola web privada de gestión operativa (**Compras sin proveedores, Inventario de producto terminado, Ventas y Gastos/Utilidad**), ejecutable en local y desplegable con acceso privado (Auth) para pruebas y operación inicial.
     - **Etapa 2 (Futura):** Landing page editorial inmersiva + E-commerce D2C público conectado al mismo inventario en vivo.
2. **Doble Propósito ("Semilla Motor PyME"):**
   - Este código es también la base reutilizable de un futuro negocio de sistemas para PyMEs/emprendedores. **Prohibido acoplar el nombre `"Auremar"`, textos de cosmética o colores en la lógica de negocio (`src/modules/*`)**; toda identidad y activación de funciones (`features.suppliers = false`) entra por configuración (`src/brand/*`).
3. **Reglas de Negocio y Fiscales (Costa Rica):**
   - **Producto terminado** listo para vender (sin recetas de manufactura). En **Compras se omite todo módulo de proveedores**; importa el **costo final pagado** (guardando opcionalmente impuesto soportado ej. `7%` para futura lectura de XML Hacienda / Excel / OCR).
   - **Bimoneda viva e inmutable:** **Colones (`CRC` / `₡`)** y **Dólares (`USD` / `$`)** con tipo de cambio actualizado automáticamente (API Hacienda CR / BCCR + caché local). Cada transacción congela su `exchangeRate` histórico; dinero siempre en enteros (céntimos) o `numeric(12,2)`, **nunca `float`**.
   - **Ventas:** Calculan y visualizan explícitamente el **13% de IVA** en precios de venta y resúmenes.
4. **Diseño y Guía de Estilos (Fuente Única de Verdad):**
   - Manda **`docs/style-guide.md`** (**Ruta 5 · Berry & Milkshake + Detalle Sage `#829672`**). La **tipografía está sujeta a cambios**: prohibido declarar fuentes o colores HEX fuera de los tokens CSS semánticos (`--font-display`, `--font-sans`, `--font-mono`, `--color-*`).
5. **Stack 100% Open Source, Costo $0 y DevSecOps:**
   - **Next.js (TypeScript estricto, `standalone`) + Tailwind/CSS Tokens + PostgreSQL (`Drizzle ORM`) + `Better Auth` + `Zod`**. Cero *vendor lock-in* y política **Zero-Bloat** (mínimas dependencias, auditadas con `npm audit`/Snyk, pruebas BDD con Vitest + Playwright).
6. **Flujo Git y Cierre en Obsidian:**
   - Trabajo exclusivo en ramas `feat/...` desde `main` (**cero commits directos a `main`**).
   - Al cerrar cada feature/sesión relevante, documentar avances y patrones reutilizables en `C:\Users\campo\OneDrive\Documents\Obsidian Vault` respetando su propio `AGENTS.md` y la frontera con `Obsidian Personal`.

---

## Progressive Disclosure (Documentación Bajo Demanda)

No cargues todos los documentos en contexto si la tarea no lo requiere. Consulta según el alcance de la sesión:

- **Estilos, paleta oficial Ruta 5 y tokens de 3 capas:** [`docs/style-guide.md`](docs/style-guide.md) y referencia viva en [`prototype/css/tokens.css`](prototype/css/tokens.css).
- **Voz de marca, líneas de producto Auremar y exclusiones de catálogo:** [`docs/brand-context.md`](docs/brand-context.md).
- **Arquitectura modular PyME, modelo multimoneda CR, seguridad DevSecOps y protocolo Obsidian:** [`docs/architecture-and-rules.md`](docs/architecture-and-rules.md).
- **Plan Maestro, entregables por etapa y criterios de avance:** [`docs/roadmap.md`](docs/roadmap.md).
- **Maqueta interactiva de referencia visual (Etapa 1 + Etapa 2):** [`prototype/index.html`](prototype/index.html) *(preservada como referencia; no desarrollar el sistema productivo dentro de `prototype/`)*.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
