export type CurrencyCode = 'CRC' | 'USD';

export interface BrandCollection {
  readonly code: string;
  readonly label: string;
  readonly description: string;
}

export interface BrandProductType {
  readonly code: string;
  readonly label: string;
  readonly description: string;
}

export interface BrandCatalogBrand {
  readonly code: string;
  readonly label: string;
  readonly description: string;
}

export interface BrandConfig {
  readonly name: string;
  readonly wordmark: string;
  readonly tagline: string;
  readonly locale: string;
  readonly timeZone: string;
  readonly currency: {
    readonly base: CurrencyCode;
    readonly supported: readonly CurrencyCode[];
    readonly defaultVatRateBps: number;
  };
  readonly features: {
    readonly suppliers: boolean;
    readonly manufacturing: boolean;
    readonly publicStorefront: boolean;
  };
  readonly collections: readonly BrandCollection[];
  readonly defaultProductTypes: readonly BrandProductType[];
  readonly defaultBrands: readonly BrandCatalogBrand[];
}

export const brandConfig: BrandConfig = {
  name: 'Auremar',
  wordmark: 'AUREMAR',
  tagline: 'Casa unisex de cuidado personal, fragancias y bienestar en Costa Rica',
  locale: 'es-CR',
  timeZone: 'America/Costa_Rica',
  currency: {
    base: 'CRC',
    supported: ['CRC', 'USD'],
    defaultVatRateBps: 1300, // 13.00% IVA Costa Rica
  },
  features: {
    suppliers: false, // Regla CR: Compras sin módulo de proveedores (producto terminado)
    manufacturing: false,
    publicStorefront: false, // Etapa 1 privada; Etapa 2 habilita /(shop) completo
  },
  collections: [
    {
      code: 'BODY',
      label: 'AUREMAR · BODY',
      description: 'Cuidado corporal, cremas y colonias unisex',
    },
    {
      code: 'HOME',
      label: 'AUREMAR · HOME',
      description: 'Velas aromáticas y difusores de bienestar',
    },
    {
      code: 'MEN',
      label: 'AUREMAR · MEN',
      description: 'Cuidado personal y aroma masculino',
    },
    {
      code: 'ACCESORIOS',
      label: 'AUREMAR · ACCESORIOS',
      description: 'Collares y anteojos unisex de estilo de vida',
    },
  ],
  defaultProductTypes: [
    {
      code: 'COLONIA',
      label: 'Colonia / Fragancia',
      description: 'Colonias, brumas y fragancias de uso diario',
    },
    {
      code: 'CREMA',
      label: 'Crema & Cuidado Corporal',
      description: 'Cremas hidratantes, bálsamos y lociones',
    },
    {
      code: 'VELA',
      label: 'Vela Aromática',
      description: 'Velas artesanales y de bienestar para el hogar',
    },
    {
      code: 'DIFUSOR',
      label: 'Difusor de Hogar',
      description: 'Difusores de varillas y esencias ambientales',
    },
    {
      code: 'ACCESORIO',
      label: 'Accesorio',
      description: 'Collares, anteojos y complementos unisex',
    },
  ],
  defaultBrands: [
    {
      code: 'VASELINE',
      label: 'Vaseline',
      description: 'Cuidado labial y corporal',
    },
    {
      code: 'EOS',
      label: 'EOS',
      description: 'Evolution of Smooth · bálsamos y cremas',
    },
    {
      code: 'FRUIT_FUSION',
      label: 'Fruit Fusion',
      description: 'Fragancias y cuidado corporal',
    },
  ],
} as const;
