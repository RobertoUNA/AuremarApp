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

### Fase 1.2 · Catálogo e Inventario de Producto Terminado
- [x] Módulo `modules/catalog`: CRUD de productos terminados (SKUs, líneas `BODY`/`HOME`/`MEN`/`ACCESORIOS`, precios en `CRC`/`USD` con IVA 13%, estado activo/borrador y visibilidad futura para tienda).
- [x] Módulo `modules/inventory`:
  - Vista editorial limpia de existencias en vivo (inspirada en Opción A de la guía de estilos).
  - Ajustes manuales auditados (mermas, regalos/muestras, conteo físico) y alertas de stock bajo.

### Fase 1.3 · Compras Ágiles (Sin Proveedores)
- [ ] Módulo `modules/purchases` con `features.suppliers = false`:
  - Registro directo de entradas de mercadería enfocadas en el **costo final pagado** (`CRC` o `USD` convertido y congelado al tipo de cambio del día) + actualización automática de stock y último costo / costo promedio.
  - Campos opcionales preparados para escalabilidad: impuesto informativo (ej. `7%` o `13%`), número de comprobante y `raw_metadata` pensado para conectar después carga de Excel, XML Hacienda CR o lectura OCR.

### Fase 1.4 · Ventas Operativas, Gastos y Tablero de Utilidad
- [ ] Módulo `modules/sales`:
  - Registro rápido de ventas cerradas por canales directos (Instagram, WhatsApp, entregas personales, ferias).
  - Descuento automático de inventario, visualización transparente de subtotal + **IVA 13%** + total en `₡` y `$`, y registro de método de pago (SINPE Móvil, transferencia, efectivo, tarjeta).
- [ ] Módulo `modules/expenses` + Dashboard Administrativo:
  - Registro de gastos operativos (cajas/papelería de *unboxing*, envíos Correos de CR / mensajería, pauta).
  - Resumen ejecutivo por período: ventas brutas, IVA 13% recaudado, costo de mercadería vendida, gastos y utilidad real en colones y dólares.
- [ ] Suite de pruebas de integración y E2E (`Playwright`) + despliegue privado protegido para validación real.

---

## Etapa 2 — Landing Editorial y E-commerce Público *(POSTERIOR A ETAPA 1)*

**Objetivo:** Abrir el canal público de venta directa al consumidor (D2C) sobre la misma base de datos e inventario ya probados en la Etapa 1, sin migrar datos ni duplicar sistemas.

### Fase 2.1 · Landing Page Editorial Inmersiva (`/(shop)`)
- [ ] Implementar la experiencia pública aprobada en la maqueta (`Hero Color-Drenched`, `Navbar Editorial Centrada`, secciones de marca y rituales Auremar) con tipografía final confirmada vía tokens CSS.
- [ ] Catálogo vivo alimentado únicamente por productos marcados como `published = true` y con stock disponible en `modules/inventory`.

### Fase 2.2 · Bolsa Deslizante, Checkout CR y Gestión de Pedidos Web
- [ ] Carrito en *Drawer* lateral (`Opción C`) con precios en `₡` / `$` e IVA 13% transparente.
- [ ] Checkout adaptado a Costa Rica (cálculo de envío por GAM / fuera de GAM, pago asistido vía SINPE Móvil con comprobante o pasarela local/internacional cuando el volumen lo justifique) + notificaciones por correo.

---

## Etapa 3 — Extensiones Inteligentes y Extracción "Motor PyME" *(EVOLUTIVA)*

- [ ] **Ingesta Automática de Compras (`modules/ingestion`):**
  - Importador de **XML de Factura Electrónica Hacienda CR (v4.3 / v4.4)** y plantillas **Excel/CSV** (reconociendo automáticamente el 7% / 13% de impuesto y líneas de productos).
  - Lectura asistida / OCR para recibos físicos o facturas internacionales.
- [ ] **Empaquetado Base Multi-PyME:**
  - Extraer plantilla limpia (*starter kit*) donde un nuevo emprendimiento pueda iniciar en minutos cambiando `src/brand/` y activando módulos opcionales (como `modules/suppliers` o `modules/appointments`).
