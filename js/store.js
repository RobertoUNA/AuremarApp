/* ==========================================================================
   AURAMAR — MOTOR DE ESTADO PERSISTENTE EN LOCALSTORAGE (store.js)
   Gestiona:
   1. Inventario de 12 productos para paginación y carrusel (auramar_inventory_v2)
   2. Bolsa de compras / Carrito (auramar_cart_v1)
   3. Tema de colores Hexadecimales + cálculo WCAG 2.1 (auramar_theme_v1)
   ========================================================================== */

(function (window) {
  const STORAGE_KEYS = {
    INVENTORY: 'auramar_inventory_v2',
    CART: 'auramar_cart_v1',
    THEME: 'auramar_theme_v1'
  };

  /* Paleta aprobada por defecto: Ruta 5 · Berry & Milkshake + Detalles Sage #829672 */
  const DEFAULT_THEME = {
    primary: '#420D19',   // Berry
    secondary: '#741E31', // Strawberry Smoothie (Hover / Acento secundario)
    ink: '#2F020C',       // Rotten Cherry (Tinta profunda)
    accent: '#F6BAD6',    // Milkshake (Destacado luminoso)
    soft: '#F1D3DF',      // Strawberry Sorbet (Chips / Superficie suave)
    botanical: '#829672', // Sage Green (Detalles botánicos, hojas, barra envío, sellos)
    canvas: '#FCF8FA',    // Snow Blush (Lienzo 60% limpio)
    surface: '#FFFFFF'    // Pure White (Tarjetas y tablas)
  };

  const THEME_PRESETS = {
    berry_milkshake: {
      label: 'Berry & Milkshake + Sage (Por defecto)',
      values: { ...DEFAULT_THEME }
    },
    evergreen_peony: {
      label: 'Evergreen & Peony',
      values: {
        primary: '#344C3D',
        secondary: '#556648',
        ink: '#1A241E',
        accent: '#F2D1D4',
        soft: '#E8ECE4',
        botanical: '#829672',
        canvas: '#F4F3F1',
        surface: '#FFFFFF'
      }
    },
    botanica_blush: {
      label: 'Botánica Blush',
      values: {
        primary: '#480F1B',
        secondary: '#626B35',
        ink: '#211518',
        accent: '#EAB9B3',
        soft: '#F6E6E4',
        botanical: '#829672',
        canvas: '#FAF6EE',
        surface: '#FFFFFF'
      }
    },
    boutique_dorada: {
      label: 'Boutique Dorada',
      values: {
        primary: '#480F1B',
        secondary: '#7D5F2D',
        ink: '#211518',
        accent: '#C5A36B',
        soft: '#F6EFE2',
        botanical: '#829672',
        canvas: '#FAF6EE',
        surface: '#FFFFFF'
      }
    }
  };

  const DEFAULT_PRODUCTS = [
    {
      id: 'prod-1',
      sku: 'AU-001',
      name: 'Esencia Botánica Cereza & Rosa',
      category: 'Aromas',
      desc: 'Extracto concentrado de frutos rojos, pétalos frescos y madera cálida · 100 ml.',
      price: 890,
      stock: 18,
      published: true,
      badge: 'Destacado',
      artType: 'perfume'
    },
    {
      id: 'prod-2',
      sku: 'AU-002',
      name: 'Vela Cerámica Berry Atelier',
      category: 'Hogar',
      desc: 'Cera vegetal de soya vertida a mano en vaso de gres esmaltado · 280 g.',
      price: 620,
      stock: 4,
      published: true,
      badge: 'Nuevo',
      artType: 'candle'
    },
    {
      id: 'prod-3',
      sku: 'AU-003',
      name: 'Sérum Iluminador Sorbet Antioxidante',
      category: 'Cuidado Personal',
      desc: 'Aceite de semilla de frambuesa y escualano botánico de rápida absorción · 30 ml.',
      price: 1150,
      stock: 12,
      published: true,
      badge: 'Más vendido',
      artType: 'serum'
    },
    {
      id: 'prod-4',
      sku: 'AU-004',
      name: 'Bolso Piel Artesanal Burdeos',
      category: 'Accesorios',
      desc: 'Marroquinería de corte limpio con herrajes discretos y forro suave.',
      price: 2450,
      stock: 6,
      published: true,
      badge: 'Edición limitada',
      artType: 'bag'
    },
    {
      id: 'prod-5',
      sku: 'AU-005',
      name: 'Difusor Mikado Higo & Frambuesa',
      category: 'Aromas',
      desc: 'Varillas de ratán natural con aromatización continua por 90 días · 200 ml.',
      price: 740,
      stock: 22,
      published: true,
      badge: 'Recargable',
      artType: 'diffuser'
    },
    {
      id: 'prod-6',
      sku: 'AU-006',
      name: 'Jarrón Escultórico Rosé Mate',
      category: 'Hogar',
      desc: 'Pieza torneada artesanalmente ideal para arreglos secos o tallos frescos.',
      price: 980,
      stock: 3,
      published: true,
      badge: '',
      artType: 'vase'
    },
    {
      id: 'prod-7',
      sku: 'AU-007',
      name: 'Bálsamo Nutritivo Milkshake',
      category: 'Cuidado Personal',
      desc: 'Manteca de karité orgánica con velo suave de color cereza translúcido · 15 g.',
      price: 380,
      stock: 0,
      published: true,
      badge: '',
      artType: 'balm'
    },
    {
      id: 'prod-8',
      sku: 'AU-008',
      name: 'Cofre Ritual Colección Auramar',
      category: 'Regalos',
      desc: 'Incluye vela cerámica, bruma textil de 50 ml y tarjeta caligrafiada a mano.',
      price: 1590,
      stock: 9,
      published: true,
      badge: 'Set Regalo',
      artType: 'gift'
    },
    {
      id: 'prod-9',
      sku: 'AU-009',
      name: 'Bruma de Lino & Almohada Peonía',
      category: 'Aromas',
      desc: 'Rocío botánico relajante para textiles de descanso con notas florales suaves · 120 ml.',
      price: 540,
      stock: 15,
      published: true,
      badge: 'Nuevo',
      artType: 'perfume'
    },
    {
      id: 'prod-10',
      sku: 'AU-010',
      name: 'Vela Doble Mecha Higo Nocturno',
      category: 'Hogar',
      desc: 'Recipiente ancho de cerámica reutilizable con 65 horas de combustión limpia.',
      price: 860,
      stock: 8,
      published: true,
      badge: 'Recargable',
      artType: 'candle'
    },
    {
      id: 'prod-11',
      sku: 'AU-011',
      name: 'Aceite Corporal Seda de Almendra',
      category: 'Cuidado Personal',
      desc: 'Macerado botánico nutritivo de acabado seco y aroma envolvente · 100 ml.',
      price: 920,
      stock: 11,
      published: true,
      badge: '',
      artType: 'serum'
    },
    {
      id: 'prod-12',
      sku: 'AU-012',
      name: 'Estuche Dúo Descubrimiento Regalo',
      category: 'Regalos',
      desc: 'Dos formatos de viaje en caja rígida con cinta de satén personalizada.',
      price: 680,
      stock: 5,
      published: true,
      badge: 'Set Regalo',
      artType: 'gift'
    }
  ];

  function normalizeHex(val) {
    if (typeof val !== 'string') return null;
    let clean = val.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(clean)) {
      clean = clean.split('').map(ch => ch + ch).join('');
    }
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
    return '#' + clean.toUpperCase();
  }

  function hexToRgb(hex) {
    const norm = normalizeHex(hex) || '#000000';
    return {
      r: parseInt(norm.slice(1, 3), 16),
      g: parseInt(norm.slice(3, 5), 16),
      b: parseInt(norm.slice(5, 7), 16)
    };
  }

  function relativeLuminance(hex) {
    const { r, g, b } = hexToRgb(hex);
    const [lr, lg, lb] = [r, g, b].map(c => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
  }

  function contrastRatio(hex1, hex2) {
    const l1 = relativeLuminance(hex1);
    const l2 = relativeLuminance(hex2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function pickBestForeground(bgHex, preferredDarkHex) {
    const dark = normalizeHex(preferredDarkHex) || '#2F020C';
    const cWhite = contrastRatio(bgHex, '#FFFFFF');
    const cDark = contrastRatio(bgHex, dark);
    return cWhite >= cDark ? '#FFFFFF' : dark;
  }

  function mixHex(hex1, hex2, weight) {
    const c1 = hexToRgb(hex1);
    const c2 = hexToRgb(hex2);
    const w = Math.max(0, Math.min(1, weight));
    const r = Math.round(c1.r * (1 - w) + c2.r * w);
    const g = Math.round(c1.g * (1 - w) + c2.g * w);
    const b = Math.round(c1.b * (1 - w) + c2.b * w);
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  }

  function loadJson(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return JSON.parse(JSON.stringify(fallback));
      return JSON.parse(raw);
    } catch (_) {
      return JSON.parse(JSON.stringify(fallback));
    }
  }

  function saveJson(key, data) {
    try {
      window.localStorage.setItem(key, JSON.stringify(data));
    } catch (_) {}
  }

  const Store = {
    DEFAULT_THEME,
    THEME_PRESETS,
    normalizeHex,
    contrastRatio,
    pickBestForeground,

    getProducts() {
      return loadJson(STORAGE_KEYS.INVENTORY, DEFAULT_PRODUCTS);
    },

    saveProducts(products) {
      saveJson(STORAGE_KEYS.INVENTORY, products);
    },

    resetProducts() {
      const fresh = JSON.parse(JSON.stringify(DEFAULT_PRODUCTS));
      saveJson(STORAGE_KEYS.INVENTORY, fresh);
      return fresh;
    },

    getCart() {
      return loadJson(STORAGE_KEYS.CART, [
        { productId: 'prod-1', qty: 1 },
        { productId: 'prod-2', qty: 1 }
      ]);
    },

    saveCart(cart) {
      saveJson(STORAGE_KEYS.CART, cart);
    },

    getTheme() {
      const saved = loadJson(STORAGE_KEYS.THEME, DEFAULT_THEME);
      const merged = { ...DEFAULT_THEME };
      Object.keys(DEFAULT_THEME).forEach(k => {
        const valid = normalizeHex(saved[k]);
        if (valid) merged[k] = valid;
      });
      return merged;
    },

    saveTheme(themeObj) {
      const clean = { ...DEFAULT_THEME };
      Object.keys(DEFAULT_THEME).forEach(k => {
        const valid = normalizeHex(themeObj[k]);
        if (valid) clean[k] = valid;
      });
      saveJson(STORAGE_KEYS.THEME, clean);
      this.applyThemeToDom(clean);
      return clean;
    },

    resetTheme() {
      return this.saveTheme(DEFAULT_THEME);
    },

    applyThemeToDom(themeObj) {
      const t = themeObj || this.getTheme();
      const root = document.documentElement;

      const primaryFg = pickBestForeground(t.primary, t.ink);
      const secondaryFg = pickBestForeground(t.secondary, t.ink);
      const accentFg = pickBestForeground(t.accent, t.ink);
      const softFg = contrastRatio(t.soft, t.primary) >= 4.5
        ? t.primary
        : pickBestForeground(t.soft, t.ink);
      const botanicalFg = pickBestForeground(t.botanical, t.ink);
      const botanicalSoft = mixHex('#FFFFFF', t.botanical, 0.16);
      const botanicalDeep = mixHex(t.botanical, '#162019', 0.54);

      const borderSubtle = mixHex(t.canvas, t.ink, 0.11);
      const borderStrong = mixHex(t.canvas, t.ink, 0.22);
      const mutedText = mixHex(t.canvas, t.ink, 0.66);
      const adminCanvas = mixHex('#FFFFFF', t.canvas, 0.45);

      root.style.setProperty('--color-primary', t.primary);
      root.style.setProperty('--color-primary-fg', primaryFg);
      root.style.setProperty('--color-secondary', t.secondary);
      root.style.setProperty('--color-secondary-fg', secondaryFg);
      root.style.setProperty('--color-ink', t.ink);
      root.style.setProperty('--color-accent', t.accent);
      root.style.setProperty('--color-accent-fg', accentFg);
      root.style.setProperty('--color-soft', t.soft);
      root.style.setProperty('--color-soft-fg', softFg);
      root.style.setProperty('--color-botanical', t.botanical);
      root.style.setProperty('--color-botanical-fg', botanicalFg);
      root.style.setProperty('--color-botanical-soft', botanicalSoft);
      root.style.setProperty('--color-botanical-deep', botanicalDeep);
      root.style.setProperty('--color-canvas', t.canvas);
      root.style.setProperty('--color-admin-bg', adminCanvas);
      root.style.setProperty('--color-surface', t.surface);
      root.style.setProperty('--color-muted', mutedText);
      root.style.setProperty('--color-border', borderSubtle);
      root.style.setProperty('--color-border-strong', borderStrong);
    }
  };

  window.AuramarStore = Store;
})(window);
