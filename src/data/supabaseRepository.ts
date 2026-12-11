import type { SupabaseClient } from "@supabase/supabase-js";
import { restoreDefaultAppearance } from "../branding/defaults";
import type { BrandImage, Branding, BusinessType, Establishment } from "../branding/types";
import { BrandingError, sanitizeBranding, validateSlug, type BrandingRepository } from "./repository";
import {
  allImageUrls,
  BUCKET,
  extFromDataUrl,
  fromFullRow,
  fromPublicRow,
  storagePathFromUrl,
  toRow,
  type FullRow,
  type PublicRow,
} from "./supabaseMapping";

function friendly(error: { message?: string; code?: string } | null, fallback: string): BrandingError {
  // Mostra o erro original no console do navegador, para facilitar o diagnóstico.
  if (error) console.error("[supabase]", error.code ?? "", error.message ?? error);
  if (error?.code === "PGRST202" || error?.code === "PGRST205" || error?.code === "42883" || error?.code === "42P01")
    return new BrandingError("O banco de dados ainda não está totalmente configurado. Rode o arquivo supabase/configurar.sql no SQL Editor do Supabase e tente de novo.");
  if (error?.code === "23505") return new BrandingError("Esse endereço já está em uso. Escolha outro.");
  if (error?.code === "22023") return new BrandingError("Esse endereço é reservado pelo sistema. Escolha outro.");
  if (error?.code === "23514") return new BrandingError("Algum dado está fora do formato aceito. Confira os campos e tente de novo.");
  if (error?.code === "42501" || /row-level security/i.test(error?.message ?? ""))
    return new BrandingError("Você não tem permissão para alterar este estabelecimento.");
  if (/fetch|network/i.test(error?.message ?? "")) return new BrandingError("Sem conexão com o servidor. Verifique sua internet.");
  return new BrandingError(fallback);
}

export class StaleDraftError extends BrandingError {
  constructor() {
    super("Este estabelecimento foi alterado em outra tela ou por outra pessoa. Suas alterações não foram salvas: recarregue a página para ver a versão mais recente.");
  }
}

/**
 * Dados no Supabase. Leitura pública pela visão identidade_publica; leitura
 * completa e gravação só pela equipe (garantido pelas políticas de RLS).
 */
export class SupabaseBrandingRepository implements BrandingRepository {
  constructor(private db: SupabaseClient) {}

  async list() {
    const { data, error } = await this.db.from("identidade_publica").select("*").order("nome_fantasia");
    if (error) throw friendly(error, "Não foi possível carregar os estabelecimentos.");
    return (data as PublicRow[]).map(fromPublicRow);
  }

  async getBySlug(slug: string) {
    const { data, error } = await this.db.from("identidade_publica").select("*").eq("slug", slug).maybeSingle();
    if (error) throw friendly(error, "Não foi possível carregar o estabelecimento.");
    return data ? fromPublicRow(data as PublicRow) : null;
  }

  async getForEditing(slug: string) {
    const { data: est, error: e1 } = await this.db.from("estabelecimentos").select("id, slug").eq("slug", slug).maybeSingle();
    if (e1) throw friendly(e1, "Não foi possível carregar o estabelecimento.");
    if (!est) return null; // não existe ou o usuário não faz parte da equipe
    const { data, error } = await this.db.from("identidade_visual").select("*").eq("estabelecimento_id", est.id).maybeSingle();
    if (error) throw friendly(error, "Não foi possível carregar o estabelecimento.");
    return data ? fromFullRow(data as FullRow, est.slug) : null;
  }

  async listMine() {
    const { data, error } = await this.db.from("estabelecimentos").select("id, slug, identidade_visual(*)").order("criado_em");
    if (error) throw friendly(error, "Não foi possível carregar seus estabelecimentos.");
    return (data as unknown as { slug: string; identidade_visual: FullRow | FullRow[] | null }[])
      .map((r) => {
        const row = Array.isArray(r.identidade_visual) ? r.identidade_visual[0] : r.identidade_visual;
        return row ? fromFullRow(row, r.slug) : null;
      })
      .filter((e): e is Establishment => !!e);
  }

  async createEstablishment(slug: string, name: string, type: BusinessType) {
    validateSlug(slug);
    const { error } = await this.db.rpc("criar_estabelecimento", { p_slug: slug, p_nome: name, p_tipo: type });
    if (error) throw friendly(error, "Não foi possível criar o estabelecimento.");
    const est = await this.getForEditing(slug);
    if (!est) throw new BrandingError("O estabelecimento foi criado, mas não conseguimos abri-lo. Recarregue a página.");
    return est;
  }

  /** Envia para o armazenamento as imagens novas (que ainda estão como data URL). */
  private async uploadNew(estId: string, b: Branding): Promise<Branding> {
    const up = async (img: BrandImage | undefined, slot: string): Promise<BrandImage | undefined> => {
      if (!img || !img.url.startsWith("data:")) return img;
      const blob = await (await fetch(img.url)).blob();
      const path = `${estId}/${slot}-${crypto.randomUUID()}.${extFromDataUrl(img.url)}`;
      const { error } = await this.db.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
      if (error) throw friendly(error, "Não foi possível enviar uma das imagens. Tente de novo.");
      const { data } = this.db.storage.from(BUCKET).getPublicUrl(path);
      return { ...img, url: data.publicUrl };
    };
    const { logo, icon, cover, gallery } = b.assets;
    return {
      ...b,
      assets: {
        logo: await up(logo, "logo"),
        icon: await up(icon, "icone"),
        cover: await up(cover, "capa"),
        gallery: await Promise.all(gallery.map((g) => up(g, "foto") as Promise<BrandImage>)),
      },
    };
  }

  /** Apaga do armazenamento as imagens que deixaram de ser usadas (melhor esforço). */
  private async removeUnused(before: Branding, after: Branding) {
    const keep = new Set(allImageUrls(after));
    const paths = allImageUrls(before)
      .filter((u) => !keep.has(u))
      .map(storagePathFromUrl)
      .filter((p): p is string => !!p);
    if (paths.length) await this.db.storage.from(BUCKET).remove(paths);
  }

  private async current(estId: string): Promise<FullRow> {
    const { data, error } = await this.db.from("identidade_visual").select("*").eq("estabelecimento_id", estId).maybeSingle();
    if (error) throw friendly(error, "Não foi possível carregar o estabelecimento.");
    if (!data) throw new BrandingError("Estabelecimento não encontrado ou sem permissão.");
    return data as FullRow;
  }

  /**
   * Grava só se ninguém alterou o estabelecimento desde a leitura (`before`).
   * Assim um rascunho antigo, aberto em outra aba ou por outra pessoa, não
   * desfaz alterações recentes nem apaga imagens que ainda estão em uso.
   */
  private async write(estId: string, slug: string, before: FullRow, branding: Branding) {
    let query = this.db.from("identidade_visual").update(toRow(branding)).eq("estabelecimento_id", estId);
    if (before.atualizado_em) query = query.eq("atualizado_em", before.atualizado_em);
    const { data, error } = await query.select("*").maybeSingle();
    if (error) throw friendly(error, "Não foi possível salvar. Tente de novo em instantes.");
    if (!data) {
      const still = await this.current(estId); // lança erro de permissão se não for da equipe
      if (still.atualizado_em !== before.atualizado_em) throw new StaleDraftError();
      throw new BrandingError("Você não tem permissão para alterar este estabelecimento.");
    }
    const saved = fromFullRow(data as FullRow, slug);
    await this.removeUnused(fromFullRow(before, slug).branding, saved.branding).catch(() => {});
    return saved;
  }

  private async slugOf(estId: string) {
    const { data } = await this.db.from("estabelecimentos").select("slug").eq("id", estId).maybeSingle();
    return (data?.slug as string | undefined) ?? "";
  }

  async saveBranding(establishmentId: string, branding: Branding) {
    const clean = sanitizeBranding(branding);
    const before = await this.current(establishmentId);
    // O rascunho foi aberto antes da última gravação: não sobrescreve.
    if (branding.updatedAt && before.atualizado_em && branding.updatedAt !== before.atualizado_em) {
      throw new StaleDraftError();
    }
    const withUploads = await this.uploadNew(establishmentId, clean);
    return this.write(establishmentId, await this.slugOf(establishmentId), before, withUploads);
  }

  async restoreDefault(establishmentId: string) {
    const before = await this.current(establishmentId);
    const slug = await this.slugOf(establishmentId);
    const restored = restoreDefaultAppearance(fromFullRow(before, slug).branding);
    return this.write(establishmentId, slug, before, restored);
  }
}
