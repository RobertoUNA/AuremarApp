# Guía de Estilos Oficial — Auremar

> **Fuente Única de Verdad Visual (`Single Source of Truth`):** Esta guía y el sistema de tokens de 3 capas ([tokens.css](../prototype/css/tokens.css)) prevalecen sobre cualquier exploración cromática previa en carpetas externas de marca.
> **Nota de Evolución:** La paleta y arquitectura de componentes son estables; la **tipografía está sujeta a ajustes**, por lo que queda estrictamente prohibido declarar familias tipográficas fuera de los tokens `--font-display`, `--font-sans` y `--font-mono`.

## Combinación Aprobada (Ruta 5 · Berry & Milkshake + Detalle Sage)

| Categoría | Variante Elegida | Detalle Técnico |
| :--- | :--- | :--- |
| **Paleta Base** | **Ruta 5 · Berry & Milkshake + Detalle Sage** | `#2F020C` Rotten Cherry · `#420D19` Berry · `#741E31` Strawberry Smoothie · `#F6BAD6` Milkshake · `#F1D3DF` Strawberry Sorbet · **`#829672` Sage Botanical** + Lienzo `#FCF8FA` / `#FFFFFF` y Lienzo Admin `#FCFBFC` |
| **Tipografía *(sujeta a cambios)*** | **Opción A · Editorial Cálida (Provisional)** | `--font-display`: `Cormorant Garamond` (Display Storefront) · `--font-sans`: `Plus Jakarta Sans` (Cuerpo y Consola Admin) · `--font-mono`: `JetBrains Mono` (Precios, `₡`/`$`, SKUs, códigos) |
| **Botones** | **Opción B · Cápsula Island** | `border-radius: 9999px` (`--btn-radius`) con contenedor circular interior de icono y respuesta táctil `scale(0.98)` |
| **Navbar (Etapa 2)** | **Opción A · Editorial Centrada** | Cinta superior de campaña + enlaces izquierda + wordmark central **`AUREMAR`** + buscador y bolsa derecha |
| **Hero (Etapa 2)** | **Opción B · Inmersivo Color-Drenched** | Superficie primaria `#420D19` con acento luminoso `#F6BAD6` (`9.91:1` AAA) y vitrina destacada |
| **Tarjeta de Producto** | **Opción A · Galería Limpia** | Imagen `4:4.35` limpia sin caja exterior pesada, etiqueta superior y precio tabular |
| **Inputs y Filtros** | **Opción A · Contorno Preciso** | Borde `1px` (`--color-border`) y doble anillo de foco (`box-shadow` concéntrico) |
| **Droplists / Selectores** | **Opción A · Popover Preciso Personalizado** | Reemplaza al `<select>` nativo del SO mediante `role="listbox"` estilizado con superficie `--color-surface`, borde `--color-border-strong`, radio `--radius-card`, doble anillo de foco y estados hover/seleccionado en `--color-soft` / `--color-primary` |
| **Badges y Estados** | **Opción A · Pastel Semántico AA** | Fondos suaves con texto de alto contraste WCAG AA e icono de estado |
| **Panel Admin (Etapa 1)** | **Opción A · Barra Lateral + Tabla Editorial Limpia** | **Barra Lateral Operativa (`Sidebar`)** + lienzo `#FCFBFC`, KPIs sobrios + tablas con divisores horizontales finos, tipografía numérica tabular (`font-variant-numeric: tabular-nums`) y edición rápida en Drawers |
| **Modo Oscuro** | **Ruta 5 · Berry Nocturne + Sage** | Activado vía `[data-theme="dark"]` reasignando únicamente tokens semánticos de Capa 2 (`#14090D` lienzo admin, `#231017` superficie, `#FAF0F4` texto, `#F6BAD6` acción primaria con texto `#2F020C` AAA y acentos Sage `#829672`) |
| **Feedback y Superficies** | **Opción A + Opción C** | **Opción A** (Banner borde completo `1px` tintado) para alertas y notificaciones; **Opción C** (Drawer lateral deslizante) para paneles de detalle y carrito |

## Reglas de Implementación de Tokens (3 Capas)

1. **Capa 1 — Primitivos (`--raw-*`):** Valores hexadecimales puros y definiciones base de familias tipográficas, radios y curvas de animación.
2. **Capa 2 — Semánticos (`--color-*`, `--sys-*`):** Roles de interfaz (`--color-primary`, `--color-accent`, `--color-botanical`, `--color-admin-bg`, `--color-border`, etc.). **Los componentes consumen exclusivamente esta capa o la Capa 3.**
3. **Capa 3 — Componentes (`--btn-radius`, `--input-radius`, `--drawer-width`, `--header-height`):** Ajustes estructurales reutilizables por familia de UI.
4. **Reutilización Multi-PyME:** Al extraer módulos para otro negocio/cliente, basta con sustituir el archivo de tokens (Capas 1 y 2) sin tocar la lógica ni el marcado de los módulos operativos.
