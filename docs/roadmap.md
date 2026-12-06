# Ruta del Proyecto (Roadmap Maestro) — AuremarApp

Este plan ordena la construcción incremental de **AuremarApp** asegurando costo operativo mínimo ($0 en fase inicial), seguridad desde el diseño y reutilización modular para futuros proyectos PyME.

---

## Etapa 1 — Consola Privada de Gestión y Administración *(PRIORIDAD ACTUAL)*

**Objetivo:** Poner en manos de Auremar una aplicación web privada (usable en local y desplegada con login privado para pruebas reales desde PC o móvil) que controle de punta a punta sus compras de producto terminado, existencias, ventas y utilidad en Costa Rica (`CRC ₡` / `USD $`).

### Fase 1.1 · Cimientos, Base de Datos y Motor Monetario CR
- [x] Inicializar aplicación **Next.js (App Router, TypeScript estricto, `standalone`)** + Tailwind conectado al sistema de tokens en 3 capas (**Ruta 5 · Berry & Milkshake + Sage**).
- [x] Configurar **PostgreSQL + `Drizzle ORM`** (ejecutable en Docker local y en nube gratuita Neon/Supabase) y autenticación privada con **`Better Auth`**.
- [x] Construir `core/money` + `modules/exchange-rate`:
  - Sincronización automática con API Hacienda CR / BCCR (`CRC` ↔ `USD`) + caché en BD + fallback manual.
  - Utilidades con pruebas unitarias BDD (`Vitest`) para conversión exacta, congelamiento de tipo de cambio por transacción y desglose del **13% de IVA**.

### Fase 1.2 · Catálogo, Clasificación e Inventario de Producto Terminado
- [x] Módulo `modules/catalog`:
  - CRUD de productos terminados (SKUs, líneas, **categoría / tipo de producto**, precios en `CRC`/`USD` con IVA 13%, estado activo/borrador y visibilidad futura para tienda).
  - **Sistema Dinámico de Catálogos Maestros (`catalog_taxonomies`):** gestión de líneas/colecciones y categorías/tipos de producto extensibles desde consola sin modificar código.
- [x] Módulo `modules/inventory` y **Dashboard Administrativo con Barra Lateral**:
  - **Dashboard Administrativo Ejecutivo** con barra lateral (`Sidebar`), tipo de cambio CRC/USD, alertas y resumen de existencias.
  - Vista editorial limpia de existencias en vivo (Opción A), **Droplists personalizados (`CustomSelect`)**, **Modo Oscuro** gobernado por tokens CSS y ajustes manuales auditados.

### Fase 1.3 · Compras Ágiles (Sin Proveedores)
- [x] Módulo `modules/purchases` con `features.suppliers = false`:
  - Registro directo de entradas de mercadería enfocadas en el **costo final pagado** (`CRC` o `USD` convertido y congelado al tipo de cambio del día) + actualización automática de stock y último costo / costo promedio.
  - Campos opcionales preparados para escalabilidad: impuesto informativo (ej. `7%` o `13%`), número de comprobante y `raw_metadata` pensado para conectar después carga de Excel, XML Hacienda CR o lectura OCR.

### Fase 1.4 · Ventas Operativas, Gastos y Tablero de Utilidad
- [x] Módulo `modules/sales`:
  - Registro rápido de ventas cerradas por canales directos (Instagram, WhatsApp, entregas personales, ferias).
  - Descuento automático de inventario, visualización transparente de subtotal + **IVA 13%** + total en `₡` y `$`, y registro de método de pago (SINPE Móvil, transferencia, efectivo, tarjeta).
- [x] Módulo `modules/expenses` + Dashboard Administrativo:
  - Registro de gastos operativos (cajas/papelería de *unboxing*, envíos Correos de CR / mensajería, pauta).
  - Resumen ejecutivo por período: ventas brutas, IVA 13% recaudado, costo de mercadería vendida, gastos y utilidad real en colones y dólares.
- [x] Suite de pruebas de integración y E2E (`Playwright`) + kit de despliegue privado protegido (`Dockerfile` standalone y `docs/deployment.md`) para validación real.

---

## Etapa 2 — Landing Editorial y E-commerce Público *(POSTERIOR A ETAPA 1)*

**Objetivo:** Abrir el canal público de venta directa al consumidor (D2C) sobre la misma base de datos e inventario ya probados en la Etapa 1, sin migrar datos ni duplicar sistemas.

### Fase 2.1 · Landing Page Editorial Inmersiva (`/(shop)`)
- [ ] Implementar la experiencia pública aprobada en la maqueta (`Hero Color-Drenched`, `Navbar Editorial Centrada`, secciones de marca y rituales Auremar) con tipografía final confirmada vía tokens CSS y soporte de **Modo Oscuro** en tienda.
- [ ] Catálogo vivo alimentado únicamente por productos marcados como `published = true` y con stock disponible en `modules/inventory`.
- [ ] **Sistema de Etiquetas / Tags Dinámicos (`tags` y `product_tags`):** clasificación transversal de productos (*Nuevo*, *Edición limitada*, *Regalo*, *Recargable*, notas aromáticas) para potenciar filtros, badges y colecciones curadas en tienda.

### Fase 2.2 · Bolsa Deslizante, Checkout CR y Gestión de Pedidos Web
- [ ] Carrito en *Drawer* lateral (`Opción C`) con precios en `₡` / `$` e IVA 13% transparente.
- [ ] Checkout adaptado a Costa Rica (cálculo de envío por GAM / fuera de GAM, pago asistido vía SINPE Móvil con comprobante o pasarela local/internacional cuando el volumen lo justifique) + notificaciones por correo.

---

## Etapa 3 — Extensiones Inteligentes y Extracción "Motor PyME" *(EVOLUTIVA)*

- [ ] **Ingesta Automática de Compras (`modules/ingestion`):**
  - [x] Importador por lotes de **Excel/CSV** (plantilla oficial y libros con múltiples hojas de factura, staging con revisión, alerta de precio, bloqueo de duplicados, destinos `inventario`/`personal`/`gasto_operativo`, SKU automático con barcode y confirmación atómica).
  - [ ] Importador de **XML de Factura Electrónica Hacienda CR (v4.3 / v4.4)** hacia el mismo staging.
  - [x] **Conciliación física v2 (`modules/receiving`):** conteo por compra individual o lote de facturas en `/admin/conciliacion` con escáner de cámara móvil (`BarcodeDetector`), entrada manual/USB, detección de faltantes/sobrantes y cierre atómico con ajustes de stock auditados.
  - [ ] Lectura asistida / OCR para recibos físicos o facturas internacionales (v3).
- [ ] **Empaquetado Base Multi-PyME:**
  - Extraer plantilla limpia (*starter kit*) donde un nuevo emprendimiento pueda iniciar en minutos cambiando `src/brand/` y activando módulos opcionales (como `modules/suppliers` o `modules/appointments`).
