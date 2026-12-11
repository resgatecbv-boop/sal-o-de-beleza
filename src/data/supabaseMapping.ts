import { defaultBranding } from "../branding/defaults";
import type { BrandImage, Branding, BusinessType, Establishment, SocialLinks, VisualTheme } from "../branding/types";

/** Colunas comuns à tabela identidade_visual e à visão identidade_publica. */
export interface PublicRow {
  slug: string;
  estabelecimento_id: string;
  nome_fantasia: string;
  responsavel_nome: string | null;
  tipo_negocio: BusinessType;
  descricao: string | null;
  endereco: string | null;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  redes_sociais: SocialLinks | null;
  tema_id: string;
  cor_principal: string;
  cor_secundaria: string;
  botao_formato: VisualTheme["buttonShape"];
  botao_estilo: VisualTheme["buttonFill"];
  cartao_estilo: VisualTheme["cardStyle"];
  fonte_estilo: VisualTheme["fontStyle"];
  modo_padrao: VisualTheme["defaultMode"];
  logo: BrandImage | null;
  icone: BrandImage | null;
  capa: BrandImage | null;
  fotos: BrandImage[] | null;
}

/** Linha completa, lida só pela equipe do estabelecimento. */
export interface FullRow extends Omit<PublicRow, "slug"> {
  razao_social: string | null;
  mostrar_responsavel: boolean;
  usando_tema_padrao: boolean;
  atualizado_em: string | null;
}

const opt = (v: string | null | undefined) => v ?? undefined;

function baseFromRow(r: Omit<PublicRow, "slug">): Branding {
  const base = defaultBranding(r.nome_fantasia, r.tipo_negocio);
  return {
    info: {
      ...base.info,
      tradeName: r.nome_fantasia,
      ownerName: opt(r.responsavel_nome),
      showOwnerPublicly: r.responsavel_nome != null,
      businessType: r.tipo_negocio,
      description: opt(r.descricao),
      address: opt(r.endereco),
      phone: opt(r.telefone),
      whatsapp: opt(r.whatsapp),
      email: opt(r.email),
      social: r.redes_sociais ?? {},
    },
    theme: {
      presetId: r.tema_id,
      primaryColor: r.cor_principal,
      secondaryColor: r.cor_secundaria,
      buttonShape: r.botao_formato,
      buttonFill: r.botao_estilo,
      cardStyle: r.cartao_estilo,
      fontStyle: r.fonte_estilo,
      defaultMode: r.modo_padrao,
    },
    assets: {
      logo: r.logo ?? undefined,
      icon: r.icone ?? undefined,
      cover: r.capa ?? undefined,
      gallery: r.fotos ?? [],
    },
    usingDefaultTheme: false,
  };
}

/** Visão pública: o responsável só vem preenchido quando a empresa autorizou. */
export function fromPublicRow(r: PublicRow): Establishment {
  const branding = baseFromRow(r);
  branding.usingDefaultTheme = r.tema_id === "padrao" && !r.logo && !r.icone && !r.capa && !(r.fotos ?? []).length;
  return { id: r.estabelecimento_id, slug: r.slug, branding };
}

export function fromFullRow(r: FullRow, slug: string): Establishment {
  const branding = baseFromRow(r);
  branding.info.legalName = opt(r.razao_social);
  branding.info.showOwnerPublicly = r.mostrar_responsavel;
  branding.usingDefaultTheme = r.usando_tema_padrao;
  branding.updatedAt = opt(r.atualizado_em);
  return { id: r.estabelecimento_id, slug, branding };
}

/** Converte a identidade para as colunas da tabela (sem id e sem atualizado_em). */
export function toRow(b: Branding): Omit<FullRow, "estabelecimento_id" | "atualizado_em"> {
  const { info, theme, assets } = b;
  return {
    nome_fantasia: info.tradeName,
    razao_social: info.legalName ?? null,
    responsavel_nome: info.ownerName ?? null,
    mostrar_responsavel: info.showOwnerPublicly,
    tipo_negocio: info.businessType,
    descricao: info.description ?? null,
    endereco: info.address ?? null,
    telefone: info.phone ?? null,
    whatsapp: info.whatsapp ?? null,
    email: info.email ?? null,
    redes_sociais: info.social,
    tema_id: theme.presetId,
    cor_principal: theme.primaryColor,
    cor_secundaria: theme.secondaryColor,
    botao_formato: theme.buttonShape,
    botao_estilo: theme.buttonFill,
    cartao_estilo: theme.cardStyle,
    fonte_estilo: theme.fontStyle,
    modo_padrao: theme.defaultMode,
    logo: assets.logo ?? null,
    icone: assets.icon ?? null,
    capa: assets.cover ?? null,
    fotos: assets.gallery,
    usando_tema_padrao: b.usingDefaultTheme,
  };
}

export const BUCKET = "identidade";

/** Caminho do arquivo no bucket a partir da URL pública, ou null se não for do bucket. */
export function storagePathFromUrl(url: string): string | null {
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const i = url.indexOf(marker);
  return i >= 0 ? decodeURIComponent(url.slice(i + marker.length)) : null;
}

export function allImageUrls(b: Branding): string[] {
  const { logo, icon, cover, gallery } = b.assets;
  return [logo, icon, cover, ...gallery].filter((x): x is BrandImage => !!x).map((x) => x.url);
}

export function extFromDataUrl(dataUrl: string): string {
  const mime = /^data:([^;,]+)/.exec(dataUrl)?.[1] ?? "image/png";
  return { "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg", "image/png": "png" }[mime] ?? "png";
}
