import { normalizeHex } from "../branding/color";
import { defaultBranding, restoreDefaultAppearance } from "../branding/defaults";
import type { Branding, BusinessType, Establishment } from "../branding/types";
import { seedEstablishments } from "./seed";

/**
 * Acesso aos dados de identidade visual. A interface não depende de onde os
 * dados ficam: hoje usamos o armazenamento do navegador; em produção, troque
 * por uma implementação com o banco (veja supabase/migrations).
 *
 * Toda escrita recebe o id do estabelecimento e só mexe nele: a identidade
 * de um estabelecimento nunca altera a de outro.
 */
export interface BrandingRepository {
  list(): Promise<Establishment[]>;
  /** Dados públicos (o que o cliente vê). */
  getBySlug(slug: string): Promise<Establishment | null>;
  /** Dados completos para a equipe editar; null se não existir ou sem permissão. */
  getForEditing(slug: string): Promise<Establishment | null>;
  /** Estabelecimentos dos quais o usuário atual faz parte. */
  listMine(): Promise<Establishment[]>;
  createEstablishment(slug: string, name: string, type: BusinessType): Promise<Establishment>;
  saveBranding(establishmentId: string, branding: Branding): Promise<Establishment>;
  restoreDefault(establishmentId: string): Promise<Establishment>;
}

export class BrandingError extends Error {}

/** Endereços usados pelo próprio sistema; não podem virar página de estabelecimento. */
export const RESERVED_SLUGS = ["painel", "api", "admin", "assets", "login", "entrar", "sair", "novo", "sw", "manifest"];

export function validateSlug(slug: string) {
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) throw new BrandingError("Use só letras minúsculas, números e hífen no endereço (mínimo 3).");
  if (RESERVED_SLUGS.includes(slug)) throw new BrandingError("Esse endereço é reservado pelo sistema. Escolha outro.");
}

/** Confere os dados antes de salvar e devolve uma cópia limpa. */
export function sanitizeBranding(b: Branding): Branding {
  const tradeName = b.info.tradeName.trim();
  if (!tradeName) throw new BrandingError("Informe o nome fantasia do estabelecimento.");
  if (tradeName.length > 60) throw new BrandingError("O nome fantasia pode ter no máximo 60 caracteres.");
  const primary = normalizeHex(b.theme.primaryColor);
  const secondary = normalizeHex(b.theme.secondaryColor);
  if (!primary || !secondary) throw new BrandingError("Escolha cores válidas (formato #RRGGBB).");
  const email = b.info.email?.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BrandingError("O e-mail informado não parece válido.");
  const trim = (s?: string) => (s?.trim() ? s.trim() : undefined);
  return {
    ...b,
    info: {
      ...b.info,
      tradeName,
      legalName: trim(b.info.legalName),
      ownerName: trim(b.info.ownerName),
      description: trim(b.info.description),
      address: trim(b.info.address),
      phone: trim(b.info.phone),
      whatsapp: trim(b.info.whatsapp),
      email,
      social: Object.fromEntries(Object.entries(b.info.social).filter(([, v]) => v?.trim())),
    },
    theme: { ...b.theme, primaryColor: primary, secondaryColor: secondary },
    updatedAt: new Date().toISOString(),
  };
}

const PREFIX = "salao:v1:estabelecimento:";

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  key(i: number): string | null;
  readonly length: number;
}

export class LocalBrandingRepository implements BrandingRepository {
  constructor(
    private storage: StorageLike,
    private delayMs = 350,
  ) {
    if (!this.keys().length) seedEstablishments().forEach((e) => this.write(e));
  }

  private keys(): string[] {
    const out: string[] = [];
    for (let i = 0; i < this.storage.length; i++) {
      const k = this.storage.key(i);
      if (k?.startsWith(PREFIX)) out.push(k);
    }
    return out;
  }

  private write(e: Establishment) {
    try {
      this.storage.setItem(PREFIX + e.id, JSON.stringify(e));
    } catch {
      throw new BrandingError(
        "Não há espaço suficiente para salvar. Use imagens menores ou remova algumas fotos e tente de novo.",
      );
    }
  }

  private read(id: string): Establishment | null {
    const raw = this.storage.getItem(PREFIX + id);
    if (!raw) return null;
    const e = JSON.parse(raw) as Establishment;
    // Completa campos que versões antigas podem não ter.
    const base = defaultBranding(e.branding.info.tradeName, e.branding.info.businessType);
    e.branding = {
      ...base,
      ...e.branding,
      info: { ...base.info, ...e.branding.info },
      theme: { ...base.theme, ...e.branding.theme },
      assets: { ...base.assets, ...e.branding.assets },
    };
    return e;
  }

  private wait() {
    return new Promise((r) => setTimeout(r, this.delayMs));
  }

  async list() {
    await this.wait();
    return this.keys()
      .map((k) => this.read(k.slice(PREFIX.length)))
      .filter((e): e is Establishment => !!e)
      .sort((a, b) => a.branding.info.tradeName.localeCompare(b.branding.info.tradeName, "pt-BR"));
  }

  async getBySlug(slug: string) {
    const all = await this.list();
    return all.find((e) => e.slug === slug) ?? null;
  }

  getForEditing(slug: string) {
    return this.getBySlug(slug);
  }

  listMine() {
    return this.list();
  }

  async createEstablishment(slug: string, name: string, type: BusinessType) {
    await this.wait();
    validateSlug(slug);
    if (this.storage.getItem(PREFIX + slug) || (await this.getBySlug(slug))) throw new BrandingError("Esse endereço já está em uso. Escolha outro.");
    const est: Establishment = { id: slug, slug, branding: sanitizeBranding(defaultBranding(name, type)) };
    est.branding.usingDefaultTheme = true;
    this.write(est);
    return est;
  }

  async saveBranding(establishmentId: string, branding: Branding) {
    await this.wait();
    const current = this.read(establishmentId);
    if (!current) throw new BrandingError("Estabelecimento não encontrado.");
    const updated: Establishment = { ...current, branding: sanitizeBranding(branding) };
    this.write(updated);
    return updated;
  }

  async restoreDefault(establishmentId: string) {
    await this.wait();
    const current = this.read(establishmentId);
    if (!current) throw new BrandingError("Estabelecimento não encontrado.");
    const updated: Establishment = {
      ...current,
      branding: { ...restoreDefaultAppearance(current.branding), updatedAt: new Date().toISOString() },
    };
    this.write(updated);
    return updated;
  }
}
