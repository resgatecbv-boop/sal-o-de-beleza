/** Tipos de negócio atendidos. Mudam vocabulário, ícones e sugestões de tema. */
export type BusinessType = "salao" | "barbearia" | "tatuagem" | "estetica" | "outro";

export type ButtonShape = "arredondado" | "pilula" | "reto";
export type ButtonFill = "solido" | "degrade" | "contorno";
export type CardStyle = "sombra" | "borda" | "plano";
export type FontStyle = "moderna" | "elegante" | "marcante";
export type ColorMode = "claro" | "escuro" | "automatico";

/** Imagem guardada pelo estabelecimento. `url` pode ser http(s) ou data URL. */
export interface BrandImage {
  url: string;
  width: number;
  height: number;
  /** Texto alternativo para acessibilidade. */
  alt?: string;
}

export interface SocialLinks {
  instagram?: string;
  facebook?: string;
  tiktok?: string;
  site?: string;
}

/** Dados cadastrais e de contato exibidos para os clientes. */
export interface BusinessInfo {
  tradeName: string; // nome fantasia
  legalName?: string; // razão social
  ownerName?: string; // proprietário ou responsável
  showOwnerPublicly: boolean;
  businessType: BusinessType;
  description?: string;
  address?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  social: SocialLinks;
}

/** Aparência visual. Sempre dentro de um tema predefinido + ajustes controlados. */
export interface VisualTheme {
  presetId: string;
  primaryColor: string; // #rrggbb
  secondaryColor: string; // #rrggbb
  buttonShape: ButtonShape;
  buttonFill: ButtonFill;
  cardStyle: CardStyle;
  fontStyle: FontStyle;
  defaultMode: ColorMode;
}

export interface BrandAssets {
  logo?: BrandImage;
  icon?: BrandImage;
  cover?: BrandImage;
  gallery: BrandImage[];
}

/** Tudo que forma a identidade de UM estabelecimento. */
export interface Branding {
  info: BusinessInfo;
  theme: VisualTheme;
  assets: BrandAssets;
  /** true enquanto o estabelecimento usa o tema padrão (nunca personalizou). */
  usingDefaultTheme: boolean;
  updatedAt?: string;
}

export interface Establishment {
  id: string;
  slug: string;
  branding: Branding;
}
