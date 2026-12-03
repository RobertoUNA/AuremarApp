/* ==========================================================================
   AURAMAR — LÓGICA DE INTERFAZ Y FLUJOS INTERACTIVOS (app.js)
   Incluye:
   - Ocultamiento del Header en primera vista del Hero (IntersectionObserver)
   - Catálogo 100dvh con Carrusel deslizable + Paginación numerada sincronizada
   - Sección interactiva de Servicios & Atelier Auramar (100dvh)
   - Suscripción y Footer completo (100dvh)
   - Carrito Drawer Opción C + Alertas/Notificaciones Opción A
   - Consola Admin con Inventario CRUD + Editor de Colores HEX en localStorage
   ========================================================================== */

(function () {
  const Store = window.AuramarStore;

  const ITEMS_PER_PAGE = 4;
  const FREE_SHIPPING_GOAL = 1200;

  const uiState = {
    view: 'storefront',          // 'storefront' | 'admin'
    adminTab: 'inventory',       // 'inventory' | 'colors'
    catalogMode: 'carousel',     // 'carousel' | 'grid'
    currentPage: 1,
    autoplayCarousel: false,
    searchQuery: '',
    selectedCategory: 'Todos',
    sortBy: 'featured',
    activeServiceIndex: 0,
    adminSearch: '',
    adminFilter: 'all',
    editingProductId: null
  };

  let autoplayTimer = null;

  const ATELIER_SERVICES = [
    {
      num: '01',
      tag: 'Personalización & Obsequios',
      title: 'Atelier de Regalos & Caligrafía Manual',
      short: 'Cajas rígidas enteladas, lacre de la casa y dedicatorias escritas a mano.',
      detail: 'Preparamos cada obsequio personal o corporativo con cinta de satén en el tono de temporada, sello de lacre fundido en taller y tarjeta de algodón caligrafiada sin cargo adicional.',
      metrics: [
        { label: 'Costo de empaque', val: 'Incluido' },
        { label: 'Preparación', val: 'Mismo día' },
        { label: 'Lotes corporativos', val: 'Desde 10 u.' }
      ],
      ctaText: 'Ver sets de regalo en catálogo',
      ctaAction: 'filter:Regalos',
      artType: 'service_gift'
    },
    {
      num: '02',
      tag: 'Sustentabilidad Circular',
      title: 'Programa Refill & Cerámica Viva (−20%)',
      short: 'Recarga tus vasos de gres esmaltado y frascos botánicos de por vida.',
      detail: 'Nuestras piezas cerámicas están torneadas para acompañarte años. Devuelve tu envase limpio en taller o solicita recolección y recibe un 20% de beneficio permanente en cada recarga.',
      metrics: [
        { label: 'Beneficio fijo', val: '−20% Refill' },
        { label: 'Envases aptos', val: 'Gres y Vidrio' },
        { label: 'Residuo generado', val: '0% Plástico' }
      ],
      ctaText: 'Explorar piezas recargables',
      ctaAction: 'search:Recargable',
      artType: 'service_refill'
    },
    {
      num: '03',
      tag: 'Arquitectura Sensorial',
      title: 'Curaduría Olfativa para Espacios & Eventos',
      short: 'Identidad aromática para estudios, hoteles boutique y celebraciones íntimas.',
      detail: 'Diseñamos recorridos olfativos según la iluminación, ventilación y materiales de tu espacio residencial o comercial, incluyendo muestras previas y recuerdos personalizados para invitados.',
      metrics: [
        { label: 'Diagnóstico inicial', val: 'Sin costo' },
        { label: 'Muestras incluidas', val: '3 acordes' },
        { label: 'Cobertura', val: 'Nacional' }
      ],
      ctaText: 'Solicitar diagnóstico olfativo',
      ctaAction: 'consult',
      artType: 'service_space'
    },
    {
      num: '04',
      tag: 'Confianza Total',
      title: 'Despacho Blindado & Garantía de Taller',
      short: 'Protección biodegradable anti-impacto y reposición inmediata en ruta.',
      detail: 'Cada frasco y pieza cerámica viaja suspendida en alveolos de cartón moldeado reciclable. Si una pieza sufre cualquier percance en tránsito, enviamos su reposición el mismo día sin trámites.',
      metrics: [
        { label: 'Envío gratis', val: '+$1,200 MXN' },
        { label: 'Despacho express', val: '24 a 48 h' },
        { label: 'Garantía rotura', val: '100% Cubierta' }
      ],
      ctaText: 'Revisar políticas de envío',
      ctaAction: 'shipping_info',
      artType: 'service_shield'
    }
  ];

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(amount) {
    return '$' + Number(amount || 0).toLocaleString('es-MX', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    });
  }

  /* Ilustraciones vectoriales con detalles botánicos en verde Sage (--color-botanical #829672) */
  function renderArtworkSvg(type) {
    switch (type) {
      case 'perfume':
        return `<svg viewBox="0 0 160 160" class="product-artwork" aria-hidden="true">
          <circle cx="80" cy="82" r="54" style="fill: var(--color-soft);" opacity="0.72"/>
          <path d="M108 48 C122 38, 134 44, 128 58 C118 62, 110 56, 108 48 Z" style="fill: var(--color-botanical);"/>
          <path d="M52 60 C38 50, 30 58, 38 70 C46 72, 50 66, 52 60 Z" style="fill: var(--color-botanical);" opacity="0.88"/>
          <ellipse cx="80" cy="132" rx="38" ry="6" style="fill: var(--color-border-strong);" opacity="0.55"/>
          <rect x="52" y="52" width="56" height="74" rx="16" style="fill: var(--color-secondary);"/>
          <rect x="67" y="32" width="26" height="20" rx="4" style="fill: var(--color-primary);"/>
          <rect x="65" y="49" width="30" height="4" rx="2" style="fill: var(--color-botanical);"/>
          <rect x="73" y="24" width="14" height="9" rx="2" style="fill: var(--color-accent);"/>
          <rect x="61" y="70" width="38" height="36" rx="4" style="fill: var(--color-canvas);"/>
          <circle cx="80" cy="82" r="4" style="fill: var(--color-botanical);"/>
          <line x1="69" y1="93" x2="91" y2="93" style="stroke: var(--color-primary);" stroke-width="1.8"/>
        </svg>`;
      case 'candle':
        return `<svg viewBox="0 0 160 160" class="product-artwork" aria-hidden="true">
          <circle cx="80" cy="78" r="52" style="fill: var(--color-accent);" opacity="0.38"/>
          <ellipse cx="80" cy="130" rx="36" ry="6" style="fill: var(--color-border-strong);" opacity="0.5"/>
          <path d="M50 62 H110 L104 126 Q80 132 56 126 Z" style="fill: var(--color-primary);"/>
          <ellipse cx="80" cy="62" rx="30" ry="7" style="fill: var(--color-soft);"/>
          <path d="M80 40 C85 48, 84 55, 80 58 C76 55, 75 48, 80 40 Z" style="fill: var(--color-secondary);"/>
          <rect x="63" y="80" width="34" height="28" rx="3" style="fill: var(--color-canvas);"/>
          <path d="M74 98 C74 88, 84 86, 86 92 C82 98, 77 99, 74 98 Z" style="fill: var(--color-botanical);"/>
        </svg>`;
      case 'serum':
        return `<svg viewBox="0 0 160 160" class="product-artwork" aria-hidden="true">
          <circle cx="80" cy="84" r="50" style="fill: var(--color-soft);" opacity="0.8"/>
          <path d="M97 66 C114 56, 124 64, 116 78 C107 81, 100 74, 97 66 Z" style="fill: var(--color-botanical);"/>
          <rect x="63" y="58" width="34" height="70" rx="12" style="fill: var(--color-primary);"/>
          <rect x="70" y="42" width="20" height="17" rx="3" style="fill: var(--color-botanical);"/>
          <path d="M75 42 V28 A5 5 0 0 1 85 28 V42" style="fill: var(--color-ink);"/>
          <rect x="68" y="76" width="24" height="34" rx="3" style="fill: var(--color-surface);"/>
          <circle cx="80" cy="93" r="5" style="fill: var(--color-botanical);"/>
        </svg>`;
      case 'bag':
        return `<svg viewBox="0 0 160 160" class="product-artwork" aria-hidden="true">
          <circle cx="80" cy="84" r="54" style="fill: var(--color-soft);" opacity="0.65"/>
          <path d="M60 58 V44 A20 20 0 0 1 100 44 V58" fill="none" style="stroke: var(--color-ink);" stroke-width="5.5"/>
          <rect x="38" y="56" width="84" height="66" rx="12" style="fill: var(--color-primary);"/>
          <path d="M38 68 Q80 92 122 68" fill="none" style="stroke: var(--color-accent);" stroke-width="2.5"/>
          <circle cx="80" cy="82" r="7" style="fill: var(--color-botanical);"/>
          <path d="M104 56 L114 76 L102 79 Z" style="fill: var(--color-botanical);"/>
        </svg>`;
      case 'diffuser':
        return `<svg viewBox="0 0 160 160" class="product-artwork" aria-hidden="true">
          <circle cx="80" cy="88" r="48" style="fill: var(--color-soft);" opacity="0.7"/>
          <line x1="66" y1="24" x2="78" y2="70" style="stroke: var(--color-ink);" stroke-width="2.2"/>
          <line x1="94" y1="22" x2="82" y2="70" style="stroke: var(--color-botanical);" stroke-width="2.6"/>
          <line x1="80" y1="18" x2="80" y2="70" style="stroke: var(--color-secondary);" stroke-width="2.2"/>
          <path d="M90 36 C104 28, 114 34, 106 45 C98 46, 93 41, 90 36 Z" style="fill: var(--color-botanical);"/>
          <path d="M58 76 L68 62 H92 L102 76 L98 128 H62 Z" style="fill: var(--color-secondary);"/>
          <rect x="68" y="60" width="24" height="5" rx="2" style="fill: var(--color-botanical);"/>
          <rect x="67" y="88" width="26" height="24" rx="3" style="fill: var(--color-canvas);"/>
        </svg>`;
      case 'vase':
        return `<svg viewBox="0 0 160 160" class="product-artwork" aria-hidden="true">
          <circle cx="80" cy="82" r="52" style="fill: var(--color-soft);" opacity="0.6"/>
          <path d="M80 48 V18" style="stroke: var(--color-botanical);" stroke-width="2.5"/>
          <path d="M80 28 C90 16, 108 18, 108 32 C95 38, 86 40, 80 36 Z" style="fill: var(--color-botanical);"/>
          <path d="M80 38 C70 24, 52 26, 54 38 C65 43, 74 42, 80 38 Z" style="fill: var(--color-botanical);" opacity="0.85"/>
          <circle cx="80" cy="18" r="5" style="fill: var(--color-accent);"/>
          <path d="M58 128 C50 96, 56 64, 72 48 H88 C104 64, 110 96, 102 128 Z" style="fill: var(--color-primary);"/>
        </svg>`;
      case 'balm':
        return `<svg viewBox="0 0 160 160" class="product-artwork" aria-hidden="true">
          <circle cx="80" cy="84" r="48" style="fill: var(--color-soft);" opacity="0.75"/>
          <ellipse cx="80" cy="96" rx="40" ry="22" style="fill: var(--color-primary);"/>
          <ellipse cx="80" cy="82" rx="40" ry="18" style="fill: var(--color-accent);"/>
          <ellipse cx="80" cy="80" rx="28" ry="10" style="fill: var(--color-surface);"/>
          <circle cx="80" cy="80" r="6" style="fill: var(--color-botanical);"/>
        </svg>`;
      case 'service_refill':
        return `<svg viewBox="0 0 220 150" style="width:185px;height:135px;" aria-hidden="true">
          <circle cx="110" cy="75" r="62" style="fill: var(--color-botanical-soft);"/>
          <path d="M68 72 H122 L117 124 Q95 130 73 124 Z" style="fill: var(--color-primary);"/>
          <path d="M128 32 L156 48 L142 74 L114 58 Z" style="fill: var(--color-botanical);"/>
          <path d="M114 58 Q102 68 98 82" fill="none" style="stroke: var(--color-botanical);" stroke-width="5" stroke-linecap="round"/>
          <circle cx="95" cy="98" r="11" style="fill: var(--color-botanical);"/>
        </svg>`;
      case 'service_space':
        return `<svg viewBox="0 0 220 150" style="width:185px;height:135px;" aria-hidden="true">
          <circle cx="110" cy="76" r="60" style="fill: var(--color-soft);" opacity="0.65"/>
          <path d="M65 125 V68 A45 45 0 0 1 155 68 V125 Z" style="fill: var(--color-primary);"/>
          <path d="M84 125 V78 A26 26 0 0 1 136 78 V125 Z" style="fill: var(--color-canvas);"/>
          <circle cx="110" cy="54" r="9" style="fill: var(--color-botanical);"/>
          <path d="M98 108 C98 90, 116 86, 122 98 C114 108, 104 109, 98 108 Z" style="fill: var(--color-botanical);"/>
        </svg>`;
      case 'service_shield':
        return `<svg viewBox="0 0 220 150" style="width:185px;height:135px;" aria-hidden="true">
          <circle cx="110" cy="75" r="60" style="fill: var(--color-botanical-soft);"/>
          <path d="M110 24 L158 42 V78 C158 106 136 124 110 134 C84 124 62 106 62 78 V42 Z" style="fill: var(--color-primary);"/>
          <path d="M92 78 L105 91 L130 64" fill="none" style="stroke: var(--color-botanical);" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`;
      default:
        return `<svg viewBox="0 0 160 160" class="product-artwork" aria-hidden="true">
          <circle cx="80" cy="82" r="52" style="fill: var(--color-soft);" opacity="0.72"/>
          <rect x="42" y="64" width="76" height="60" rx="8" style="fill: var(--color-primary);"/>
          <rect x="38" y="52" width="84" height="16" rx="5" style="fill: var(--color-secondary);"/>
          <rect x="74" y="52" width="12" height="72" style="fill: var(--color-botanical);"/>
          <path d="M80 52 C66 34, 54 42, 66 52 Z" style="fill: var(--color-botanical);"/>
          <path d="M80 52 C94 34, 106 42, 94 52 Z" style="fill: var(--color-botanical);"/>
        </svg>`;
    }
  }

  /* Feedback Opción A: Banner y notificación de borde completo 1px tintado */
  function notifyBannerA(title, message, tone = 'brand') {
    const stack = document.getElementById('notification-stack');
    if (!stack) return;

    const toneClass = tone === 'success' ? 'is-success'
      : tone === 'warning' ? 'is-warning'
      : tone === 'danger' ? 'is-danger'
      : '';

    const iconSymbol = tone === 'success' ? '✓'
      : tone === 'warning' ? '◷'
      : tone === 'danger' ? '✕'
      : '★';

    const el = document.createElement('div');
    el.className = `alert-banner-a ${toneClass}`;
    el.setAttribute('role', 'status');
    el.innerHTML = `
      <div style="display:flex;gap:0.65rem;align-items:flex-start;">
        <span style="font-weight:700;line-height:1.3;">${iconSymbol}</span>
        <div>
          <div style="font-weight:700;">${escapeHtml(title)}</div>
          ${message ? `<div style="opacity:0.9;margin-top:0.15rem;">${escapeHtml(message)}</div>` : ''}
        </div>
      </div>
      <button type="button" aria-label="Cerrar aviso" style="border:none;background:transparent;color:inherit;cursor:pointer;font-weight:700;padding:0 0.2rem;">✕</button>
    `;

    el.querySelector('button').addEventListener('click', () => el.remove());
    stack.appendChild(el);

    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 3800);
  }

  /* ========================================================================
     HEADER SENSIBLE AL SCROLL (Oculto en la 1ª vista del Hero, visible después)
     ======================================================================== */
  function setupHeroHeaderObserver() {
    const headerShell = document.getElementById('public-header-shell');
    const sentinel = document.getElementById('hero-scroll-sentinel');
    if (!headerShell || !sentinel) return;

    const updateVisibility = isHeroInPrimaryView => {
      if (uiState.view !== 'storefront') {
        headerShell.classList.remove('is-visible');
        return;
      }
      headerShell.classList.toggle('is-visible', !isHeroInPrimaryView);
    };

    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(
        entries => {
          entries.forEach(entry => {
            updateVisibility(entry.isIntersecting);
          });
        },
        { threshold: 0.15 }
      );
      observer.observe(sentinel);
    } else {
      window.addEventListener('scroll', () => {
        updateVisibility(window.scrollY < window.innerHeight * 0.65);
      }, { passive: true });
    }
  }

  /* ========================================================================
     CAMBIO ENTRE TIENDA PÚBLICA Y CONSOLA ADMIN
     ======================================================================== */
  function setView(viewName, subTab) {
    uiState.view = viewName;
    if (subTab) uiState.adminTab = subTab;
    document.body.setAttribute('data-view', viewName);

    document.getElementById('view-storefront').style.display = viewName === 'storefront' ? '' : 'none';
    document.getElementById('view-admin').style.display = viewName === 'admin' ? '' : 'none';

    const headerShell = document.getElementById('public-header-shell');
    if (viewName === 'admin' && headerShell) {
      headerShell.classList.remove('is-visible');
    }

    document.querySelectorAll('[data-switch-view]').forEach(btn => {
      const target = btn.getAttribute('data-switch-view');
      const btnSub = btn.getAttribute('data-subtab');
      const active = target === viewName && (!btnSub || btnSub === uiState.adminTab);
      btn.classList.toggle('is-active', active);
    });

    if (viewName === 'storefront') {
      renderStorefront();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      stopCarouselAutoplay();
      renderAdmin();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  /* ========================================================================
     TARJETA DE PRODUCTO OPCIÓN A (Reutilizada en Carrusel y Cuadrícula)
     ======================================================================== */
  function renderProductCardHtml(p) {
    let badgeHtml = '';
    if (p.stock <= 0) {
      badgeHtml = `<span class="badge-a badge-danger product-badge-pos">✕ Agotado</span>`;
    } else if (p.stock <= 5) {
      badgeHtml = `<span class="badge-a badge-warning product-badge-pos">◷ Últimas ${p.stock} u.</span>`;
    } else if (p.badge) {
      const isBotanicalTag = /recargable|nuevo|org/i.test(p.badge);
      badgeHtml = `<span class="badge-a ${isBotanicalTag ? 'badge-botanical' : 'badge-brand'} product-badge-pos">${isBotanicalTag ? '✦' : '★'} ${escapeHtml(p.badge)}</span>`;
    }

    return `
      <article class="product-card-a">
        <div class="product-media-box">
          ${badgeHtml}
          ${renderArtworkSvg(p.artType)}
          <div class="product-quick-action">
            <button type="button" class="btn-island btn-primary" data-add-cart="${escapeHtml(p.id)}" ${p.stock <= 0 ? 'disabled' : ''}>
              <span>${p.stock > 0 ? 'Agregar' : 'Sin stock'}</span>
              <span class="btn-island-icon">${p.stock > 0 ? '+' : '✕'}</span>
            </button>
          </div>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.73rem;color:var(--color-muted);margin-bottom:0.18rem;">
            <span>${escapeHtml(p.category)}</span>
            <span class="font-mono-num" style="display:inline-flex;align-items:center;gap:0.3rem;">
              ${p.stock > 0 ? '<span class="botanical-dot" aria-hidden="true"></span>' : ''}
              ${escapeHtml(p.sku)} · ${p.stock} disp.
            </span>
          </div>
          <div class="product-meta-row">
            <h3 class="product-title">${escapeHtml(p.name)}</h3>
            <span class="product-price">${formatMoney(p.price)}</span>
          </div>
          <p class="product-desc">${escapeHtml(p.desc)}</p>
        </div>
      </article>
    `;
  }

  /* ========================================================================
     TIENDA PÚBLICA: HERO + CATÁLOGO (CARRUSEL Y PAGINACIÓN) + SERVICIOS
     ======================================================================== */
  function getFilteredProducts() {
    const allProducts = Store.getProducts().filter(p => p.published);
    const q = uiState.searchQuery.trim().toLowerCase();
    let filtered = allProducts.filter(p => {
      const matchCat = uiState.selectedCategory === 'Todos' || p.category === uiState.selectedCategory;
      const matchQ = !q
        || p.name.toLowerCase().includes(q)
        || p.desc.toLowerCase().includes(q)
        || p.sku.toLowerCase().includes(q)
        || (p.badge && p.badge.toLowerCase().includes(q));
      return matchCat && matchQ;
    });

    if (uiState.sortBy === 'price-asc') {
      filtered.sort((a, b) => a.price - b.price);
    } else if (uiState.sortBy === 'price-desc') {
      filtered.sort((a, b) => b.price - a.price);
    }
    return { allProducts, filtered };
  }

  function renderStorefront() {
    const { allProducts, filtered } = getFilteredProducts();
    const categories = ['Todos', ...Array.from(new Set(allProducts.map(p => p.category)))];

    if (!categories.includes(uiState.selectedCategory)) {
      uiState.selectedCategory = 'Todos';
    }

    // Hero Featured Slot
    const heroProd = allProducts.find(p => p.stock > 0) || allProducts[0];
    const heroBox = document.getElementById('hero-featured-slot');
    if (heroBox && heroProd) {
      heroBox.innerHTML = `
        <div class="hero-art-stage">
          ${renderArtworkSvg(heroProd.artType)}
        </div>
        <div class="hero-featured-bar">
          <div>
            <span style="font-size:0.74rem;opacity:0.8;display:block;">Pieza insignia de temporada</span>
            <strong class="font-display" style="font-size:1.25rem;">${escapeHtml(heroProd.name)}</strong>
          </div>
          <button type="button" class="btn-island btn-accent" data-add-cart="${escapeHtml(heroProd.id)}" ${heroProd.stock <= 0 ? 'disabled' : ''}>
            <span>${heroProd.stock > 0 ? formatMoney(heroProd.price) + ' · Agregar' : 'Agotado'}</span>
            <span class="btn-island-icon">+</span>
          </button>
        </div>
      `;
    }

    // Chips de categoría
    document.getElementById('catalog-category-chips').innerHTML = categories.map(cat => `
      <button type="button" class="chip-filter ${uiState.selectedCategory === cat ? 'is-active' : ''}" data-cat="${escapeHtml(cat)}">
        ${escapeHtml(cat)}
      </button>
    `).join('');

    // Botones de modo Carrusel vs Cuadrícula
    document.querySelectorAll('[data-catalog-mode]').forEach(btn => {
      btn.classList.toggle('is-active', btn.getAttribute('data-catalog-mode') === uiState.catalogMode);
    });

    // Cálculo de paginación
    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
    if (uiState.currentPage > totalPages) uiState.currentPage = totalPages;
    if (uiState.currentPage < 1) uiState.currentPage = 1;

    const startIdx = (uiState.currentPage - 1) * ITEMS_PER_PAGE;
    const endIdx = Math.min(startIdx + ITEMS_PER_PAGE, totalItems);

    document.getElementById('catalog-count-label').textContent = totalItems > 0
      ? `Mostrando ${startIdx + 1}–${endIdx} de ${totalItems} piezas · Página ${uiState.currentPage} de ${totalPages}`
      : '0 piezas encontradas';

    const stageEl = document.getElementById('catalog-stage-container');
    const paginationEl = document.getElementById('catalog-pagination-bar');

    if (totalItems === 0) {
      stageEl.innerHTML = `
        <div class="alert-banner-a">
          <div>
            <strong>Sin coincidencias en esta vista</strong>
            <div style="margin-top:0.2rem;">Prueba limpiando el filtro activo o buscando otro aroma/categoría.</div>
          </div>
          <button type="button" class="btn-pill" id="reset-catalog-filters">Restablecer catálogo</button>
        </div>
      `;
      paginationEl.style.display = 'none';
      const resetBtn = document.getElementById('reset-catalog-filters');
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          uiState.searchQuery = '';
          uiState.selectedCategory = 'Todos';
          uiState.currentPage = 1;
          document.getElementById('catalog-search-input').value = '';
          renderStorefront();
        });
      }
    } else if (uiState.catalogMode === 'carousel') {
      // Construir slides agrupados de 4 tarjetas con pista animada
      const slidesHtml = [];
      for (let page = 0; page < totalPages; page++) {
        const group = filtered.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE);
        slidesHtml.push(`
          <div class="carousel-page-slide" aria-hidden="${page + 1 !== uiState.currentPage}">
            ${group.map(renderProductCardHtml).join('')}
          </div>
        `);
      }

      const offsetPct = (uiState.currentPage - 1) * 100;
      stageEl.innerHTML = `
        <div class="catalog-carousel-shell" id="catalog-carousel-touch">
          <div class="carousel-viewport">
            <div class="carousel-track" id="catalog-carousel-track" style="transform: translateX(-${offsetPct}%);">
              ${slidesHtml.join('')}
            </div>
          </div>
        </div>
      `;
      paginationEl.style.display = '';
      bindCarouselSwipe();
    } else {
      // Modo Cuadrícula Paginada
      const pageSlice = filtered.slice(startIdx, endIdx);
      stageEl.innerHTML = `
        <div class="product-grid-paginated">
          ${pageSlice.map(renderProductCardHtml).join('')}
        </div>
      `;
      paginationEl.style.display = '';
    }

    // Renderizar controles de Paginación + Carrusel
    if (totalItems > 0) {
      const pageButtons = Array.from({ length: totalPages }, (_, idx) => {
        const pNum = idx + 1;
        return `<button type="button" class="page-num-btn ${pNum === uiState.currentPage ? 'is-active' : ''}" data-goto-page="${pNum}" aria-label="Ir a página ${pNum}">${pNum}</button>`;
      }).join('');

      paginationEl.innerHTML = `
        <div style="display:flex;align-items:center;gap:0.55rem;">
          <button type="button" class="btn-pill" data-page-step="-1" ${uiState.currentPage <= 1 && uiState.catalogMode === 'grid' ? 'disabled' : ''}>
            ← Anterior
          </button>
          <div class="pagination-pages" role="navigation" aria-label="Paginación de catálogo">
            ${pageButtons}
          </div>
          <button type="button" class="btn-pill" data-page-step="1" ${uiState.currentPage >= totalPages && uiState.catalogMode === 'grid' ? 'disabled' : ''}>
            Siguiente →
          </button>
        </div>

        <div style="display:flex;align-items:center;gap:0.65rem;">
          ${uiState.catalogMode === 'carousel' ? `
            <button type="button" class="btn-pill" id="toggle-carousel-autoplay">
              ${uiState.autoplayCarousel ? '❚❚ Pausar auto-avance' : '▶ Auto-avance carrusel'}
            </button>
          ` : ''}
          <span class="font-mono-num" style="font-size:0.77rem;color:var(--color-muted);">
            ${uiState.catalogMode === 'carousel' ? 'Carrusel deslizable activo' : 'Vista cuadrícula paginada'}
          </span>
        </div>
      `;

      const autoBtn = document.getElementById('toggle-carousel-autoplay');
      if (autoBtn) {
        autoBtn.addEventListener('click', toggleCarouselAutoplay);
      }
    }

    renderServicesSection();
    updateCartBadgeAndDrawer();
  }

  function goToCatalogPage(targetPage) {
    const { filtered } = getFilteredProducts();
    const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));

    let next = targetPage;
    if (uiState.catalogMode === 'carousel') {
      // En carrusel permite ciclo continuo al pulsar flechas en los extremos
      if (next < 1) next = totalPages;
      if (next > totalPages) next = 1;
    } else {
      next = Math.max(1, Math.min(totalPages, next));
    }

    uiState.currentPage = next;
    const track = document.getElementById('catalog-carousel-track');
    if (uiState.catalogMode === 'carousel' && track) {
      track.style.transform = `translateX(-${(next - 1) * 100}%)`;
      renderStorefront();
    } else {
      renderStorefront();
    }
  }

  function bindCarouselSwipe() {
    const shell = document.getElementById('catalog-carousel-touch');
    if (!shell) return;
    let startX = 0;
    shell.addEventListener('touchstart', e => {
      startX = e.changedTouches[0].screenX;
    }, { passive: true });
    shell.addEventListener('touchend', e => {
      const diff = e.changedTouches[0].screenX - startX;
      if (Math.abs(diff) > 45) {
        goToCatalogPage(uiState.currentPage + (diff < 0 ? 1 : -1));
      }
    }, { passive: true });
  }

  function stopCarouselAutoplay() {
    uiState.autoplayCarousel = false;
    if (autoplayTimer) {
      clearInterval(autoplayTimer);
      autoplayTimer = null;
    }
  }

  function toggleCarouselAutoplay() {
    if (uiState.autoplayCarousel) {
      stopCarouselAutoplay();
    } else {
      uiState.autoplayCarousel = true;
      autoplayTimer = setInterval(() => {
        if (uiState.view === 'storefront' && uiState.catalogMode === 'carousel') {
          goToCatalogPage(uiState.currentPage + 1);
        }
      }, 4200);
    }
    renderStorefront();
  }

  /* ========================================================================
     SECCIÓN 3: SERVICIOS & ATELIER INTERACTIVO (100dvh)
     ======================================================================== */
  function renderServicesSection() {
    const listEl = document.getElementById('services-interactive-list');
    const stageEl = document.getElementById('services-stage-panel');
    if (!listEl || !stageEl) return;

    const current = ATELIER_SERVICES[uiState.activeServiceIndex] || ATELIER_SERVICES[0];

    listEl.innerHTML = ATELIER_SERVICES.map((srv, idx) => {
      const active = idx === uiState.activeServiceIndex;
      return `
        <button type="button" class="service-item-btn ${active ? 'is-active' : ''}" data-service-idx="${idx}">
          <span class="font-mono-num" style="font-size:0.82rem;font-weight:700;color:var(--color-primary);padding-top:0.15rem;">${srv.num}</span>
          <div>
            <div style="font-weight:700;font-size:0.98rem;">${escapeHtml(srv.title)}</div>
            <div style="font-size:0.82rem;color:var(--color-muted);margin-top:0.2rem;">${escapeHtml(srv.short)}</div>
          </div>
          <span style="font-size:0.9rem;color:var(--color-botanical);padding-top:0.15rem;">${active ? '●' : '→'}</span>
        </button>
      `;
    }).join('');

    stageEl.innerHTML = `
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;margin-bottom:1.1rem;">
          <span class="badge-a badge-botanical">✦ ${escapeHtml(current.tag)}</span>
          <span class="font-mono-num" style="font-size:0.76rem;color:var(--color-muted);">Servicio ${current.num} / 04</span>
        </div>

        <div class="service-visual-frame">
          ${renderArtworkSvg(current.artType)}
        </div>

        <h3 class="font-display" style="font-size:1.65rem;margin:1.25rem 0 0.5rem;">${escapeHtml(current.title)}</h3>
        <p style="font-size:0.88rem;color:var(--color-muted);margin:0;line-height:1.65;">${escapeHtml(current.detail)}</p>
      </div>

      <div>
        <div class="service-metrics-row" style="margin-bottom:1.25rem;">
          ${current.metrics.map(m => `
            <div>
              <div style="font-size:0.73rem;color:var(--color-muted);">${escapeHtml(m.label)}</div>
              <div class="font-mono-num" style="font-weight:700;font-size:0.92rem;margin-top:0.15rem;">${escapeHtml(m.val)}</div>
            </div>
          `).join('')}
        </div>

        <button type="button" class="btn-island btn-primary" data-service-cta="${escapeHtml(current.ctaAction)}">
          <span>${escapeHtml(current.ctaText)}</span>
          <span class="btn-island-icon">↗</span>
        </button>
      </div>
    `;
  }

  /* ========================================================================
     CARRITO LATERAL DESLIZANTE (FEEDBACK OPCIÓN C)
     ======================================================================== */
  function openCartDrawer() {
    updateCartBadgeAndDrawer();
    document.getElementById('cart-backdrop').classList.add('is-open');
    document.getElementById('cart-drawer').classList.add('is-open');
  }

  function closeCartDrawer() {
    document.getElementById('cart-backdrop').classList.remove('is-open');
    document.getElementById('cart-drawer').classList.remove('is-open');
  }

  function addToCart(productId) {
    const products = Store.getProducts();
    const product = products.find(p => p.id === productId);
    if (!product || product.stock <= 0) {
      notifyBannerA('Producto agotado', 'No hay unidades disponibles en inventario.', 'danger');
      return;
    }

    const cart = Store.getCart();
    const existing = cart.find(item => item.productId === productId);
    const currentQty = existing ? existing.qty : 0;

    if (currentQty + 1 > product.stock) {
      notifyBannerA('Límite de stock alcanzado', `Solo quedan ${product.stock} unidades de "${product.name}".`, 'warning');
      return;
    }

    if (existing) existing.qty += 1;
    else cart.push({ productId, qty: 1 });

    Store.saveCart(cart);
    updateCartBadgeAndDrawer();
    notifyBannerA('Añadido a tu bolsa', `${product.name} (${formatMoney(product.price)})`, 'success');
  }

  function changeCartQty(productId, delta) {
    const products = Store.getProducts();
    const product = products.find(p => p.id === productId);
    let cart = Store.getCart();
    const item = cart.find(i => i.productId === productId);
    if (!item) return;

    const nextQty = item.qty + delta;
    if (nextQty <= 0) {
      cart = cart.filter(i => i.productId !== productId);
    } else if (product && nextQty > product.stock) {
      notifyBannerA('Stock máximo disponible', `Solo contamos con ${product.stock} unidades en almacén.`, 'warning');
      return;
    } else {
      item.qty = nextQty;
    }

    Store.saveCart(cart);
    updateCartBadgeAndDrawer();
  }

  function simulateCheckout() {
    const products = Store.getProducts();
    const cart = Store.getCart();
    if (cart.length === 0) return;

    let totalItems = 0;
    cart.forEach(item => {
      const prod = products.find(p => p.id === item.productId);
      if (prod && prod.stock >= item.qty) {
        prod.stock -= item.qty;
        totalItems += item.qty;
      }
    });

    Store.saveProducts(products);
    Store.saveCart([]);
    closeCartDrawer();
    renderStorefront();
    notifyBannerA(
      'Pedido simulado confirmado',
      `Se descontaron ${totalItems} unidades del inventario en localStorage.`,
      'success'
    );
  }

  function updateCartBadgeAndDrawer() {
    const products = Store.getProducts();
    const rawCart = Store.getCart();

    const validItems = [];
    rawCart.forEach(item => {
      const p = products.find(prod => prod.id === item.productId && prod.published);
      if (p && p.stock > 0) {
        validItems.push({ product: p, qty: Math.min(item.qty, p.stock) });
      }
    });

    const totalCount = validItems.reduce((acc, i) => acc + i.qty, 0);
    const subtotal = validItems.reduce((acc, i) => acc + i.qty * i.product.price, 0);

    document.querySelectorAll('[data-cart-count]').forEach(el => {
      el.textContent = totalCount;
    });

    const shippingMsg = document.getElementById('drawer-shipping-msg');
    const shippingFill = document.getElementById('drawer-shipping-fill');
    if (shippingMsg && shippingFill) {
      const pct = Math.min(100, Math.round((subtotal / FREE_SHIPPING_GOAL) * 100));
      shippingFill.style.width = pct + '%';
      shippingMsg.innerHTML = subtotal >= FREE_SHIPPING_GOAL
        ? `<strong>✓ ¡Tienes envío sin costo en esta orden!</strong>`
        : `Te faltan <strong class="font-mono-num">${formatMoney(FREE_SHIPPING_GOAL - subtotal)}</strong> para envío sin costo.`;
    }

    const body = document.getElementById('drawer-items-list');
    const subtotalEl = document.getElementById('drawer-subtotal');
    const checkoutBtn = document.getElementById('drawer-checkout-btn');

    if (subtotalEl) subtotalEl.textContent = formatMoney(subtotal);
    if (checkoutBtn) checkoutBtn.disabled = validItems.length === 0;
    if (!body) return;

    if (validItems.length === 0) {
      body.innerHTML = `
        <div class="alert-banner-a" style="margin-top:0.5rem;">
          <div>
            <strong>Tu bolsa está vacía</strong>
            <div style="margin-top:0.2rem;">Explora el catálogo para agregar piezas disponibles.</div>
          </div>
        </div>
      `;
      return;
    }

    body.innerHTML = validItems.map(({ product, qty }) => `
      <div class="cart-item">
        <div class="cart-thumb">${renderArtworkSvg(product.artType)}</div>
        <div>
          <div style="font-weight:600;font-size:0.88rem;">${escapeHtml(product.name)}</div>
          <div class="font-mono-num" style="font-size:0.76rem;color:var(--color-muted);margin:0.15rem 0 0.45rem;">
            ${formatMoney(product.price)} c/u · Stock: ${product.stock}
          </div>
          <div class="qty-stepper">
            <button type="button" class="qty-btn" data-cart-delta="-1" data-id="${escapeHtml(product.id)}" aria-label="Disminuir">−</button>
            <span class="font-mono-num" style="padding:0 0.55rem;font-size:0.8rem;font-weight:600;">${qty}</span>
            <button type="button" class="qty-btn" data-cart-delta="1" data-id="${escapeHtml(product.id)}" aria-label="Aumentar">+</button>
          </div>
        </div>
        <div style="text-align:right;">
          <div class="font-mono-num" style="font-weight:700;font-size:0.9rem;">${formatMoney(product.price * qty)}</div>
          <button type="button" data-cart-remove="${escapeHtml(product.id)}" style="border:none;background:transparent;color:var(--color-muted);font-size:0.74rem;text-decoration:underline;cursor:pointer;margin-top:0.4rem;">Quitar</button>
        </div>
      </div>
    `).join('');
  }

  /* ========================================================================
     CONSOLA ADMINISTRATIVA (INVENTARIO + ESTUDIO HEX)
     ======================================================================== */
  function renderAdmin() {
    document.querySelectorAll('[data-admin-tab]').forEach(btn => {
      btn.classList.toggle('is-active', btn.getAttribute('data-admin-tab') === uiState.adminTab);
    });

    document.getElementById('admin-panel-inventory').style.display = uiState.adminTab === 'inventory' ? '' : 'none';
    document.getElementById('admin-panel-colors').style.display = uiState.adminTab === 'colors' ? '' : 'none';

    if (uiState.adminTab === 'inventory') renderAdminInventory();
    else renderAdminColorStudio();
  }

  function renderAdminInventory() {
    const products = Store.getProducts();
    const publishedCount = products.filter(p => p.published).length;
    const totalUnits = products.reduce((sum, p) => sum + Number(p.stock || 0), 0);
    const lowStockItems = products.filter(p => p.stock <= 5);
    const totalValue = products.reduce((sum, p) => sum + Number(p.price || 0) * Number(p.stock || 0), 0);

    document.getElementById('admin-kpi-grid').innerHTML = `
      <div class="kpi-card-a">
        <div class="kpi-label">Productos Publicados</div>
        <div class="kpi-value">${publishedCount} <span style="font-size:0.8rem;font-weight:500;color:var(--color-muted);">/ ${products.length}</span></div>
      </div>
      <div class="kpi-card-a">
        <div class="kpi-label">Unidades en Almacén</div>
        <div class="kpi-value">${totalUnits} u.</div>
      </div>
      <div class="kpi-card-a">
        <div class="kpi-label">Alertas de Stock (≤ 5 u.)</div>
        <div class="kpi-value" style="color:${lowStockItems.length > 0 ? 'var(--sys-warning-fg)' : 'var(--color-ink)'};">${lowStockItems.length}</div>
      </div>
      <div class="kpi-card-a">
        <div class="kpi-label">Valor de Inventario</div>
        <div class="kpi-value">${formatMoney(totalValue)}</div>
      </div>
    `;

    const alertSlot = document.getElementById('admin-stock-alert-slot');
    const outOfStock = products.filter(p => p.stock === 0);
    if (outOfStock.length > 0 || lowStockItems.length > 0) {
      alertSlot.innerHTML = `
        <div class="alert-banner-a ${outOfStock.length > 0 ? 'is-warning' : ''}" style="margin-bottom:1.25rem;">
          <div>
            <strong>◷ Atención de inventario requerida</strong>
            <div style="margin-top:0.15rem;">
              Tienes <strong>${outOfStock.length}</strong> producto(s) agotado(s) y <strong>${lowStockItems.length - outOfStock.length}</strong> con pocas unidades.
            </div>
          </div>
          <button type="button" class="btn-pill" id="btn-filter-low-stock">Filtrar críticos</button>
        </div>
      `;
      document.getElementById('btn-filter-low-stock').addEventListener('click', () => {
        uiState.adminFilter = 'low';
        document.getElementById('admin-filter-select').value = 'low';
        renderAdminInventory();
      });
    } else {
      alertSlot.innerHTML = `
        <div class="alert-banner-a is-success" style="margin-bottom:1.25rem;">
          <div><strong>✓ Niveles de inventario saludables</strong> — Todos los SKUs superan el mínimo de seguridad.</div>
        </div>
      `;
    }

    const q = uiState.adminSearch.trim().toLowerCase();
    const rows = products.filter(p => {
      const matchQ = !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
      const matchF = uiState.adminFilter === 'all'
        || (uiState.adminFilter === 'published' && p.published)
        || (uiState.adminFilter === 'low' && p.stock <= 5)
        || (uiState.adminFilter === 'hidden' && !p.published);
      return matchQ && matchF;
    });

    const tbody = document.getElementById('admin-inventory-tbody');
    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:2rem;color:var(--color-muted);">No hay productos que coincidan con el filtro actual.</td></tr>`;
      return;
    }

    tbody.innerHTML = rows.map(p => {
      const statusBadge = !p.published ? `<span class="badge-a badge-brand">Oculto</span>`
        : p.stock <= 0 ? `<span class="badge-a badge-danger">✕ Agotado</span>`
        : p.stock <= 5 ? `<span class="badge-a badge-warning">◷ Reponer (${p.stock})</span>`
        : `<span class="badge-a badge-success">✓ Publicado</span>`;

      return `
        <tr>
          <td>
            <div style="font-weight:600;color:var(--color-ink);">${escapeHtml(p.name)}</div>
            <div style="font-size:0.75rem;color:var(--color-muted);">${escapeHtml(p.badge ? 'Etiqueta: ' + p.badge : 'Estándar')}</div>
          </td>
          <td class="font-mono-num" style="color:var(--color-muted);">${escapeHtml(p.sku)}</td>
          <td>${escapeHtml(p.category)}</td>
          <td>${statusBadge}</td>
          <td>
            <div style="display:inline-flex;align-items:center;gap:0.4rem;">
              <button type="button" class="btn-pill" style="padding:0.2rem 0.55rem;" data-stock-step="-1" data-id="${escapeHtml(p.id)}">−</button>
              <span class="font-mono-num" style="min-width:2.4rem;text-align:center;font-weight:700;">${p.stock}</span>
              <button type="button" class="btn-pill" style="padding:0.2rem 0.55rem;" data-stock-step="1" data-id="${escapeHtml(p.id)}">+</button>
            </div>
          </td>
          <td class="font-mono-num" style="text-align:right;font-weight:600;">${formatMoney(p.price)}</td>
          <td style="text-align:right;white-space:nowrap;">
            <button type="button" class="btn-pill" style="padding:0.32rem 0.75rem;font-size:0.76rem;" data-edit-prod="${escapeHtml(p.id)}">Editar</button>
            <button type="button" class="btn-pill" style="padding:0.32rem 0.75rem;font-size:0.76rem;" data-toggle-pub="${escapeHtml(p.id)}">${p.published ? 'Ocultar' : 'Publicar'}</button>
            <button type="button" class="btn-pill" style="padding:0.32rem 0.75rem;font-size:0.76rem;color:var(--sys-danger-fg);" data-del-prod="${escapeHtml(p.id)}">Eliminar</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  function openProductModal(productId) {
    const products = Store.getProducts();
    const existing = productId ? products.find(p => p.id === productId) : null;
    uiState.editingProductId = existing ? existing.id : null;

    document.getElementById('modal-form-title').textContent = existing ? 'Editar producto' : 'Nuevo producto en catálogo';
    document.getElementById('prod-name').value = existing ? existing.name : '';
    document.getElementById('prod-sku').value = existing ? existing.sku : `AU-0${products.length + 1}`;
    document.getElementById('prod-category').value = existing ? existing.category : 'Aromas';
    document.getElementById('prod-price').value = existing ? existing.price : 650;
    document.getElementById('prod-stock').value = existing ? existing.stock : 10;
    document.getElementById('prod-badge').value = existing ? existing.badge : '';
    document.getElementById('prod-art').value = existing ? existing.artType : 'perfume';
    document.getElementById('prod-desc').value = existing ? existing.desc : '';
    document.getElementById('prod-published').checked = existing ? existing.published : true;

    document.getElementById('product-modal').classList.add('is-open');
  }

  function closeProductModal() {
    document.getElementById('product-modal').classList.remove('is-open');
    uiState.editingProductId = null;
  }

  function handleSaveProduct(e) {
    e.preventDefault();
    const name = document.getElementById('prod-name').value.trim();
    const sku = document.getElementById('prod-sku').value.trim().toUpperCase();
    const category = document.getElementById('prod-category').value.trim() || 'General';
    const price = Math.max(0, Number(document.getElementById('prod-price').value || 0));
    const stock = Math.max(0, Math.floor(Number(document.getElementById('prod-stock').value || 0)));
    const badge = document.getElementById('prod-badge').value.trim();
    const artType = document.getElementById('prod-art').value;
    const desc = document.getElementById('prod-desc').value.trim();
    const published = document.getElementById('prod-published').checked;

    if (!name || !sku) {
      notifyBannerA('Campos obligatorios', 'Ingresa al menos el nombre y el código SKU.', 'danger');
      return;
    }

    const products = Store.getProducts();
    if (uiState.editingProductId) {
      const idx = products.findIndex(p => p.id === uiState.editingProductId);
      if (idx !== -1) {
        products[idx] = { ...products[idx], name, sku, category, price, stock, badge, artType, desc, published };
      }
      notifyBannerA('Producto actualizado', `"${name}" se guardó en localStorage.`, 'success');
    } else {
      products.unshift({
        id: 'prod-' + Date.now(),
        name, sku, category, price, stock, badge, artType, desc, published
      });
      notifyBannerA('Producto creado', `"${name}" ya aparece en el catálogo público.`, 'success');
    }

    Store.saveProducts(products);
    closeProductModal();
    renderAdminInventory();
  }

  const COLOR_TOKEN_SPECS = [
    { key: 'primary', title: 'Color Primario (Berry)', desc: 'Hero inmersivo, botones principales, cinta superior y foco.', compareWith: 'canvas' },
    { key: 'secondary', title: 'Hover / Acento Secundario (Smoothie)', desc: 'Estado hover de botones e ilustraciones secundarias.', compareWith: 'surface' },
    { key: 'ink', title: 'Tinta Principal (Rotten Cherry)', desc: 'Titulares, textos de lectura, precios y tablas.', compareWith: 'canvas' },
    { key: 'accent', title: 'Acento Luminoso (Milkshake)', desc: 'Píldoras destacadas y botones sobre fondos oscuros.', compareWith: 'primary' },
    { key: 'soft', title: 'Superficie Suave (Strawberry Sorbet)', desc: 'Fondos de chips, etiquetas de marca y banners suaves.', compareWith: 'ink' },
    { key: 'botanical', title: 'Detalle Botánico (Sage #829672)', desc: 'Hojas e ilustraciones, insignias sustentables, barra de envío y acentos vivos.', compareWith: 'ink' },
    { key: 'canvas', title: 'Lienzo de Página (Snow Blush)', desc: 'Fondo general (60%) de la tienda pública.', compareWith: 'ink' },
    { key: 'surface', title: 'Superficie de Tarjetas y Tablas', desc: 'Tarjetas de catálogo, cabecera, carrito y tabla de inventario.', compareWith: 'ink' }
  ];

  function renderAdminColorStudio() {
    const theme = Store.getTheme();

    document.getElementById('hex-presets-bar').innerHTML = Object.entries(Store.THEME_PRESETS).map(([key, preset]) => `
      <button type="button" class="btn-pill" data-apply-preset="${escapeHtml(key)}">
        <span style="width:0.75rem;height:0.75rem;border-radius:9999px;background:${preset.values.primary};border:1px solid rgba(0,0,0,0.15);display:inline-block;"></span>
        <span style="width:0.75rem;height:0.75rem;border-radius:9999px;background:${preset.values.accent};border:1px solid rgba(0,0,0,0.15);display:inline-block;margin-left:-0.3rem;"></span>
        <span>${escapeHtml(preset.label)}</span>
      </button>
    `).join('');

    document.getElementById('hex-tokens-grid').innerHTML = COLOR_TOKEN_SPECS.map(spec => {
      const hex = theme[spec.key];
      const fg = Store.pickBestForeground(hex, theme.ink);
      const refHex = theme[spec.compareWith];
      const ratio = Store.contrastRatio(hex, refHex).toFixed(2);
      const grade = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA UI' : 'Bajo contraste';
      const badgeTone = ratio >= 4.5 ? 'badge-success' : ratio >= 3 ? 'badge-warning' : 'badge-danger';

      return `
        <div class="hex-token-card">
          <div class="hex-swatch-preview" id="swatch-${spec.key}" style="background:${hex};color:${fg};">
            <span id="swatch-label-${spec.key}">${hex}</span>
            <span class="badge-a ${badgeTone}" id="swatch-wcag-${spec.key}">${ratio}:1 · ${grade}</span>
          </div>
          <div class="hex-card-body">
            <div>
              <div style="font-weight:700;font-size:0.86rem;">${escapeHtml(spec.title)}</div>
              <div style="font-size:0.76rem;color:var(--color-muted);margin-top:0.15rem;">${escapeHtml(spec.desc)}</div>
            </div>
            <div class="hex-input-row">
              <input type="color" class="color-native-picker" value="${hex}" data-color-picker="${spec.key}" aria-label="Selector visual ${escapeHtml(spec.title)}" />
              <input type="text" class="input-precise font-mono-num" value="${hex}" maxlength="7" spellcheck="false" data-hex-input="${spec.key}" placeholder="#420D19" aria-label="Código hexadecimal ${escapeHtml(spec.title)}" />
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  function updateSingleThemeToken(key, rawValue) {
    const cleanHex = Store.normalizeHex(rawValue);
    if (!cleanHex) return false;

    const current = Store.getTheme();
    current[key] = cleanHex;
    Store.saveTheme(current);

    const updated = Store.getTheme();
    COLOR_TOKEN_SPECS.forEach(spec => {
      const h = updated[spec.key];
      const fg = Store.pickBestForeground(h, updated.ink);
      const ratio = Store.contrastRatio(h, updated[spec.compareWith]).toFixed(2);
      const grade = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA UI' : 'Bajo contraste';
      const badgeTone = ratio >= 4.5 ? 'badge-success' : ratio >= 3 ? 'badge-warning' : 'badge-danger';

      const swatch = document.getElementById(`swatch-${spec.key}`);
      const lbl = document.getElementById(`swatch-label-${spec.key}`);
      const wcag = document.getElementById(`swatch-wcag-${spec.key}`);
      const picker = document.querySelector(`[data-color-picker="${spec.key}"]`);
      const txt = document.querySelector(`[data-hex-input="${spec.key}"]`);

      if (swatch) { swatch.style.background = h; swatch.style.color = fg; }
      if (lbl) lbl.textContent = h;
      if (wcag) { wcag.className = `badge-a ${badgeTone}`; wcag.textContent = `${ratio}:1 · ${grade}`; }
      if (picker && picker.value.toUpperCase() !== h) picker.value = h;
      if (txt && document.activeElement !== txt) txt.value = h;
    });

    return true;
  }

  /* ========================================================================
     EVENTOS GLOBALES
     ======================================================================== */
  function bindEvents() {
    document.body.addEventListener('click', e => {
      const viewBtn = e.target.closest('[data-switch-view]');
      if (viewBtn) {
        setView(viewBtn.getAttribute('data-switch-view'), viewBtn.getAttribute('data-subtab') || undefined);
        return;
      }

      const openCartTrigger = e.target.closest('[data-open-cart]');
      if (openCartTrigger) {
        openCartDrawer();
        return;
      }

      const modeBtn = e.target.closest('[data-catalog-mode]');
      if (modeBtn) {
        uiState.catalogMode = modeBtn.getAttribute('data-catalog-mode');
        if (uiState.catalogMode === 'grid') stopCarouselAutoplay();
        renderStorefront();
        return;
      }

      const gotoBtn = e.target.closest('[data-goto-page]');
      if (gotoBtn) {
        goToCatalogPage(Number(gotoBtn.getAttribute('data-goto-page')));
        return;
      }

      const stepPageBtn = e.target.closest('[data-page-step]');
      if (stepPageBtn) {
        goToCatalogPage(uiState.currentPage + Number(stepPageBtn.getAttribute('data-page-step')));
        return;
      }

      const srvBtn = e.target.closest('[data-service-idx]');
      if (srvBtn) {
        uiState.activeServiceIndex = Number(srvBtn.getAttribute('data-service-idx'));
        renderServicesSection();
        return;
      }

      const srvCta = e.target.closest('[data-service-cta]');
      if (srvCta) {
        const action = srvCta.getAttribute('data-service-cta');
        if (action.startsWith('filter:')) {
          uiState.selectedCategory = action.split(':')[1];
          uiState.searchQuery = '';
          uiState.currentPage = 1;
          document.getElementById('catalog-search-input').value = '';
          renderStorefront();
          document.getElementById('catalogo').scrollIntoView({ behavior: 'smooth' });
        } else if (action.startsWith('search:')) {
          uiState.selectedCategory = 'Todos';
          uiState.searchQuery = action.split(':')[1];
          uiState.currentPage = 1;
          document.getElementById('catalog-search-input').value = uiState.searchQuery;
          renderStorefront();
          document.getElementById('catalogo').scrollIntoView({ behavior: 'smooth' });
        } else if (action === 'consult') {
          notifyBannerA('Solicitud de diagnóstico registrada', 'Un especialista del atelier se pondrá en contacto contigo en menos de 24 h.', 'success');
        } else {
          notifyBannerA('Garantía de envío Auramar', 'Envío gratis desde $1,200 MXN y cobertura del 100% ante daños en tránsito.', 'brand');
        }
        return;
      }

      const footerCatBtn = e.target.closest('[data-footer-cat]');
      if (footerCatBtn) {
        uiState.selectedCategory = footerCatBtn.getAttribute('data-footer-cat');
        uiState.searchQuery = '';
        uiState.currentPage = 1;
        document.getElementById('catalog-search-input').value = '';
        renderStorefront();
        document.getElementById('catalogo').scrollIntoView({ behavior: 'smooth' });
        return;
      }

      const tabBtn = e.target.closest('[data-admin-tab]');
      if (tabBtn) {
        uiState.adminTab = tabBtn.getAttribute('data-admin-tab');
        renderAdmin();
        return;
      }

      const catBtn = e.target.closest('[data-cat]');
      if (catBtn) {
        uiState.selectedCategory = catBtn.getAttribute('data-cat');
        uiState.currentPage = 1;
        renderStorefront();
        return;
      }

      const addBtn = e.target.closest('[data-add-cart]');
      if (addBtn) {
        addToCart(addBtn.getAttribute('data-add-cart'));
        return;
      }

      const deltaBtn = e.target.closest('[data-cart-delta]');
      if (deltaBtn) {
        changeCartQty(deltaBtn.getAttribute('data-id'), Number(deltaBtn.getAttribute('data-cart-delta')));
        return;
      }

      const remBtn = e.target.closest('[data-cart-remove]');
      if (remBtn) {
        const id = remBtn.getAttribute('data-cart-remove');
        Store.saveCart(Store.getCart().filter(i => i.productId !== id));
        updateCartBadgeAndDrawer();
        return;
      }

      const stepBtn = e.target.closest('[data-stock-step]');
      if (stepBtn) {
        const id = stepBtn.getAttribute('data-id');
        const step = Number(stepBtn.getAttribute('data-stock-step'));
        const products = Store.getProducts();
        const prod = products.find(p => p.id === id);
        if (prod) {
          prod.stock = Math.max(0, prod.stock + step);
          Store.saveProducts(products);
          renderAdminInventory();
          updateCartBadgeAndDrawer();
        }
        return;
      }

      const editBtn = e.target.closest('[data-edit-prod]');
      if (editBtn) {
        openProductModal(editBtn.getAttribute('data-edit-prod'));
        return;
      }

      const pubBtn = e.target.closest('[data-toggle-pub]');
      if (pubBtn) {
        const id = pubBtn.getAttribute('data-toggle-pub');
        const products = Store.getProducts();
        const prod = products.find(p => p.id === id);
        if (prod) {
          prod.published = !prod.published;
          Store.saveProducts(products);
          renderAdminInventory();
          notifyBannerA(prod.published ? 'Producto publicado' : 'Producto oculto', `"${prod.name}" actualizado.`, 'brand');
        }
        return;
      }

      const delBtn = e.target.closest('[data-del-prod]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-del-prod');
        const products = Store.getProducts();
        const target = products.find(p => p.id === id);
        if (target) {
          Store.saveProducts(products.filter(p => p.id !== id));
          renderAdminInventory();
          updateCartBadgeAndDrawer();
          notifyBannerA('Producto eliminado', `"${target.name}" retirado del inventario.`, 'warning');
        }
        return;
      }

      const presetBtn = e.target.closest('[data-apply-preset]');
      if (presetBtn) {
        const preset = Store.THEME_PRESETS[presetBtn.getAttribute('data-apply-preset')];
        if (preset) {
          Store.saveTheme(preset.values);
          renderAdminColorStudio();
          notifyBannerA('Paleta aplicada y guardada', `Tema "${preset.label}" persistido en localStorage.`, 'success');
        }
      }
    });

    document.getElementById('close-cart-btn').addEventListener('click', closeCartDrawer);
    document.getElementById('cart-backdrop').addEventListener('click', closeCartDrawer);
    document.getElementById('drawer-checkout-btn').addEventListener('click', simulateCheckout);

    document.getElementById('header-search-btn').addEventListener('click', () => {
      const input = document.getElementById('catalog-search-input');
      if (input) {
        document.getElementById('catalogo').scrollIntoView({ behavior: 'smooth' });
        setTimeout(() => input.focus(), 320);
      }
    });

    document.getElementById('catalog-search-input').addEventListener('input', e => {
      uiState.searchQuery = e.target.value;
      uiState.currentPage = 1;
      renderStorefront();
    });

    document.getElementById('catalog-sort-select').addEventListener('change', e => {
      uiState.sortBy = e.target.value;
      uiState.currentPage = 1;
      renderStorefront();
    });

    // Newsletter Footer form
    document.getElementById('newsletter-form').addEventListener('submit', e => {
      e.preventDefault();
      const emailInput = document.getElementById('newsletter-email');
      if (emailInput && emailInput.value.trim()) {
        notifyBannerA('Suscripción confirmada', `Enviamos acceso anticipado a "${emailInput.value.trim()}".`, 'success');
        emailInput.value = '';
      }
    });

    // Admin controles
    document.getElementById('admin-search-input').addEventListener('input', e => {
      uiState.adminSearch = e.target.value;
      renderAdminInventory();
    });

    document.getElementById('admin-filter-select').addEventListener('change', e => {
      uiState.adminFilter = e.target.value;
      renderAdminInventory();
    });

    document.getElementById('btn-new-product').addEventListener('click', () => openProductModal(null));
    document.getElementById('close-product-modal').addEventListener('click', closeProductModal);
    document.getElementById('cancel-product-modal').addEventListener('click', closeProductModal);
    document.getElementById('product-form').addEventListener('submit', handleSaveProduct);

    document.getElementById('btn-reset-inventory').addEventListener('click', () => {
      Store.resetProducts();
      renderAdminInventory();
      updateCartBadgeAndDrawer();
      notifyBannerA('Inventario restaurado', 'Se restablecieron los 12 productos de demostración.', 'success');
    });

    document.getElementById('hex-tokens-grid').addEventListener('input', e => {
      const pickerKey = e.target.getAttribute('data-color-picker');
      if (pickerKey) {
        updateSingleThemeToken(pickerKey, e.target.value);
        return;
      }
      const hexKey = e.target.getAttribute('data-hex-input');
      if (hexKey) {
        const val = e.target.value.trim();
        const normalized = Store.normalizeHex(val);
        e.target.classList.toggle('is-error', val.length >= 4 && !normalized);
        if (normalized && val.replace(/^#/, '').length === 6) {
          updateSingleThemeToken(hexKey, normalized);
        }
      }
    });

    document.getElementById('hex-tokens-grid').addEventListener('change', e => {
      const hexKey = e.target.getAttribute('data-hex-input');
      if (hexKey) {
        const ok = updateSingleThemeToken(hexKey, e.target.value);
        e.target.value = Store.getTheme()[hexKey];
        e.target.classList.remove('is-error');
        if (ok) notifyBannerA('Color hexadecimal guardado', `Token actualizado a ${e.target.value} en localStorage.`, 'success');
        else notifyBannerA('Formato HEX inválido', 'Usa el formato #RRGGBB (por ejemplo #420D19).', 'danger');
      }
    });

    document.getElementById('btn-reset-theme').addEventListener('click', () => {
      Store.resetTheme();
      renderAdminColorStudio();
      notifyBannerA('Paleta original restaurada', 'Se restableció Ruta 5 · Berry & Milkshake.', 'success');
    });

    document.getElementById('btn-copy-hex-json').addEventListener('click', () => {
      const t = Store.getTheme();
      const cssSnippet = `:root {\n  --color-primary: ${t.primary};\n  --color-secondary: ${t.secondary};\n  --color-ink: ${t.ink};\n  --color-accent: ${t.accent};\n  --color-soft: ${t.soft};\n  --color-botanical: ${t.botanical};\n  --color-canvas: ${t.canvas};\n  --color-surface: ${t.surface};\n}`;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(cssSnippet);
      notifyBannerA('Variables CSS copiadas', 'Los códigos HEX actuales están en tu portapapeles.', 'success');
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        closeCartDrawer();
        closeProductModal();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    Store.applyThemeToDom(Store.getTheme());
    bindEvents();
    setupHeroHeaderObserver();
    renderStorefront();
  });
})();
