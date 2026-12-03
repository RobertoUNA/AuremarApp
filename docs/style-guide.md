# Guía de Estilos Definitiva — Auramar (Maqueta v1)

## Combinación Aprobada

| Categoría | Variante Elegida | Detalle Técnico |
| :--- | :--- | :--- |
| **Paleta Base** | **Ruta 5 · Berry & Milkshake + Detalle Sage** | `#2F020C` Rotten Cherry · `#420D19` Berry · `#741E31` Strawberry Smoothie · `#F6BAD6` Milkshake · `#F1D3DF` Strawberry Sorbet · **`#829672` Sage Botanical** + Lienzo `#FCF8FA` / `#FFFFFF` |
| **Tipografía** | **Opción A · Editorial Cálida** | `Cormorant Garamond` (Display Storefront) + `Plus Jakarta Sans` (Cuerpo y Admin) + `JetBrains Mono` (Precios/SKUs/HEX) |
| **Botones** | **Opción B · Cápsula Island** | `border-radius: 9999px` con contenedor circular interior de icono y respuesta táctil `scale(0.98)` |
| **Navbar** | **Opción A · Editorial Centrada** | Cinta superior de campaña + enlaces izquierda + wordmark central + buscador y bolsa derecha |
| **Hero** | **Opción B · Inmersivo Color-Drenched** | Superficie primaria `#420D19` con acento luminoso `#F6BAD6` (`9.91:1` AAA) y vitrina destacada |
| **Tarjeta de Producto** | **Opción A · Galería Limpia** | Imagen `4:4.35` limpia sin caja exterior pesada, etiqueta superior y precio tabular |
| **Inputs y Filtros** | **Opción A · Contorno Preciso** | Borde `1px` y doble anillo de foco (`box-shadow` concéntrico) |
| **Badges y Estados** | **Opción A · Pastel Semántico AA** | Fondos suaves con texto de alto contraste e icono de estado |
| **Panel Admin** | **Opción A · Tabla Editorial Limpia** | KPIs sobrios + tabla con divisores horizontales finos y edición rápida de stock |
| **Feedback y Superficies** | **Opción A + Opción C** | **Opción A** (Banner borde completo `1px` tintado) para alertas y notificaciones; **Opción C** (Drawer lateral deslizante) para el carrito |

## Persistencia en `localStorage`
- `auramar_inventory_v1`: Catálogo completo de productos, existencias, precios y visibilidad.
- `auramar_cart_v1`: Ítems activos en la bolsa lateral deslizante.
- `auramar_theme_v1`: Personalización en vivo mediante códigos hexadecimales (`#RRGGBB`) con recálculo automático de contraste WCAG 2.1.
