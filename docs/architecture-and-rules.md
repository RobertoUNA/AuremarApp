# Arquitectura Modular, Reglas de Negocio CR, Seguridad y Flujo Obsidian

Este documento detalla las reglas técnicas obligatorias resumidas en [`AGENTS.md`](../AGENTS.md).

---

## 1. Arquitectura Reutilizable ("Core PyME" vs. "Capa Auremar")

El sistema debe servir hoy a **Auremar** sin sobre-ingeniería multi-tenant compleja, pero permitiendo extraer sus bloques para futuros clientes PyME:

```text
src/
├── brand/                 # Único lugar con identidad Auremar: tokens CSS, textos, moneda base, feature flags
├── core/                  # Utilidades transversales agnósticas: dinero (CRC/USD), impuestos, auth, db, validación
├── modules/               # Módulos de dominio 100% agnósticos (reutilizables en otras PyMEs)
│   ├── catalog/           # Productos terminados, categorías, variantes simples, imágenes, visibilidad pública
│   ├── inventory/         # Existencias actuales, kardex de entradas/salidas/ajustes, alertas de stock mínimo
│   ├── purchases/         # Registro de compras (costo final, fecha, impuesto informativo; proveedor desacoplado)
│   ├── sales/             # Órdenes/ventas manuales (Etapa 1) y checkout web (Etapa 2), cálculo IVA 13%
│   ├── expenses/          # Gastos operativos (empaques, envíos, pauta, varios) y resumen de utilidad bruta/neta
│   ├── exchange-rate/     # Sincronización y caché del tipo de cambio CRC/USD
│   └── ingestion/         # (Futuro) Puerto extensible para importar Excel/CSV, XML Hacienda CR y OCR de facturas
└── app/                   # Rutas Next.js separadas por grupo: /(admin) [Privado Etapa 1] y /(shop) [Público Etapa 2]
```

### Reglas de Desacoplamiento
1. **Cero referencias de marca en `src/modules/` y `src/core/`:** Ningún módulo puede importar logos, colores hexadecimales ni strings `"Auremar"`. Todo se lee desde `src/brand/config.ts` y variables CSS semánticas.
2. **Módulos Opcionales por Feature Flags:**
   - En Auremar: `features.suppliers = false` y `features.manufacturing = false` (opera con producto terminado).
   - La tabla `purchases` puede contemplar una columna nullable `supplier_id` o metadato desacoplado para no romper compatibilidad futura cuando otro proyecto PyME active `modules/suppliers`, pero **en la UI y flujos de Auremar no se solicita ni gestiona catálogo de proveedores**.

---

## 2. Modelo Monetario, Tipo de Cambio e Impuestos (Costa Rica)

1. **Precisión Numérica Estricta:**
   - **Prohibido** operar montos de dinero con aritmética `float` nativa sin redondeo bancario/entero.
   - Almacenar montos en base de datos como enteros en unidades mínimas (céntimos/centavos, ej. `1250000` = `₡12,500.00`) o `numeric(12, 2)` manejado en código mediante funciones centralizadas en `src/core/money/`.
2. **Bimoneda (`CRC` y `USD`) y Tipo de Cambio Siempre Actualizado:**
   - Moneda funcional base del negocio: **Colón (`CRC`, `₡`)**, con soporte nativo en captura y visualización en **Dólares (`USD`, `$`)**.
   - **Sincronización Automática:** Servicio server-side que consulta la API pública de Hacienda CR / BCCR (`https://api.hacienda.go.cr/indicadores/tc`), almacena el último valor válido (compra y venta) en PostgreSQL con timestamp y revalida periódicamente. Si la API externa falla, el sistema opera sin caerse usando el último tipo de cambio cacheado y permite ajuste manual auditado.
   - **Congelamiento Histórico Obligatorio:** Toda compra, venta o gasto guarda:
     - `currency` (`'CRC' | 'USD'`),
     - `amount_original`,
     - `exchange_rate_used` (tipo de cambio exacto vigente en ese momento),
     - `amount_crc` (equivalente consolidado en colones para reportes de margen y utilidad consistentes).
3. **Impuestos en Ventas vs. Compras:**
   - **Ventas (13% IVA):** Todo producto y línea de venta gestiona claramente su precio neto, el monto correspondiente al **13% de IVA** (estándar Costa Rica) y el precio final al consumidor (permitiendo definir precios con IVA incluido y desglosarlo automáticamente).
   - **Compras (Foco en Costo Final + Preparación para Ingesta Automática):** En Auremar la métrica reina de compra es el **`final_unit_cost` / `total_paid`** real desembolsado. Adicionalmente, el esquema incluye campos opcionales no bloqueantes (`tax_rate_informative`, ej. `7%` o `13%`, `tax_amount_informative`, `source_document_ref`, `raw_metadata JSONB`) listos para conectar en el futuro cargas masivas de **Excel**, **XML de Factura Electrónica de Hacienda CR (v4.3/v4.4)** o **OCR**.

---

## 3. Stack Open Source, Viabilidad Económica ($0) y Anti-Lock-in

| Capa | Tecnología Elegida (Licencia Abierta) | Por qué protege costos y evita *Vendor Lock-in* |
| :--- | :--- | :--- |
| **Framework Full-Stack** | **Next.js (App Router) + TypeScript (`strict: true`)** con `output: 'standalone'` | 100% MIT. Corre local, en serverless gratuito o en cualquier VPS Docker de $4/mes sin atarse a Vercel Pro ($20/mes en uso comercial). |
| **UI & Estilos** | **Tailwind CSS + CSS Custom Properties (`tokens.css` 3 capas)** + primitivas accesibles ligeras | Cero pago de plantillas cerradas; tipografía (`--font-*`) y paleta intercambiables en un solo archivo. |
| **Base de Datos & ORM** | **PostgreSQL estándar + `Drizzle ORM`** | SQL estándar portable. Funciona gratis en Docker local, Neon Free (permite uso comercial y escala a cero) o Supabase Free en etapa de pruebas, y permite alojar decenas de PyMEs en un mismo PostgreSQL propio a futuro. |
| **Autenticación** | **`Better Auth`** (persistido en el mismo PostgreSQL) | 100% MIT, costo $0 perpetuo sin límites de usuarios activos (MAU) ni dependencia de SaaS externos de Auth. |
| **Validación** | **`Zod`** | Esquemas compartidos entre formularios cliente, Server Actions y futuros importadores Excel/XML. |

---

## 4. Seguridad, Dependencias (DevSecOps) y Pirámide de Testing (BDD)

1. **Política "Zero-Bloat" de Dependencias:**
   - No instalar paquetes npm para utilidades triviales que el runtime ya provee (`fetch` nativo, `Intl.NumberFormat('es-CR')`, `Intl.DateTimeFormat`, `crypto.randomUUID()`).
   - Toda nueva dependencia externa debe ser de código abierto mantenido activamente, sin vulnerabilidades críticas/altas (`npm audit`) y quedar bloqueada en `package-lock.json` / `pnpm-lock.yaml`.
2. **Seguridad por Defecto:**
   - **Autenticación en Servidor:** Toda ruta o acción bajo `/(admin)` valida sesión activa en el servidor (nunca confiar solo en ocultar botones en UI o solo en middleware).
   - **Secretos:** Variables sensibles (`DATABASE_URL`, `BETTER_AUTH_SECRET`) viven únicamente en `.env.local` (ignorado en Git, documentado en `.env.example` sin valores reales) y jamás llevan prefijo `NEXT_PUBLIC_`.
   - **Protección de Superficie:** Cabeceras HTTP de seguridad (CSP base, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`), sanitización con `Zod` y consultas parametrizadas vía `Drizzle ORM` (cero SQL concatenado a mano).
3. **Estrategia de Pruebas (Estilo BDD):**
   - **Unitarias (`Vitest`):** Obligatorias para conversiones `CRC ↔ USD`, redondeos, cálculo de IVA 13%, costo promedio/último costo y reglas de inventario.
   - **Integración (`Vitest`):** Flujos de módulos (`registrar compra → incrementa stock`, `registrar venta → descuenta stock y congela tipo de cambio + IVA`).
   - **End-to-End (`Playwright`):** Flujos críticos en navegador antes de cerrar hitos mayores.

---

## 5. Protocolo de Documentación Continua en Obsidian

Este workspace tiene permiso explícito para documentar aprendizajes en las bóvedas locales de Obsidian siguiendo estrictamente sus propias reglas internas:

1. **Momento de Disparo:** Al concluir cada sesión de desarrollo relevante o antes de fusionar una rama `feat/...` a `main` cuando existan decisiones arquitectónicas, bugs no obvios resueltos o patrones reutilizables.
2. **Frontera Estricta de Dos Bóvedas:**
   - **Bóveda de Ingeniería (`C:\Users\campo\OneDrive\Documents\Obsidian Vault`):**
     - Leer su `AGENTS.md` antes de escribir.
     - Avances, bitácora y decisiones específicas de Auremar → `01 - Proyectos/AuremarApp/AuremarApp.md` (usando `Plantilla - Proyecto Tecnico.md`).
     - Patrones técnicos reutilizables para cualquier proyecto/PyME → `03 - Conocimiento/<Nombre del Patron>.md` (usando `Plantilla - Aprendizaje Tecnico.md` y enlazando al `MOC` correspondiente en `02 - Areas/`).
   - **Bóveda Personal / Negocios (`C:\Users\campo\OneDrive\Documents\Obsidian Personal`):**
     - **Solo** si el usuario pide documentar ideas comerciales, pricing SaaS para PyMEs o modelo de negocio no técnico (respetando su `AGENTS.md`). Nunca mezclar apuntes de código aquí ni modelos comerciales en la bóveda técnica.
3. **Mejora Continua del Propio Repo:** Si en una sesión se descubre una regla o restricción nueva propia de `AuremarApp`, actualizar [`AGENTS.md`](../AGENTS.md) manteniendo el TL;DR conciso.
