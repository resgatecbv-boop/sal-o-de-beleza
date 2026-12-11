import { applyPreset, defaultBranding, THEME_PRESETS } from "../branding/defaults";
import { fromFullRow, fromPublicRow, storagePathFromUrl, toRow, type FullRow } from "../data/supabaseMapping";
import { SupabaseBrandingRepository } from "../data/supabaseRepository";

const ID = "9fe1f9dc-7af0-4155-8208-5e14730d511a";
const BASE = "https://proj.supabase.co/storage/v1/object/public/identidade/";

function sample() {
  const b = defaultBranding("Studio A", "barbearia");
  b.info = { ...b.info, legalName: "A Ltda", ownerName: "Maria", showOwnerPublicly: false, social: { tiktok: "@a" } };
  b.theme = applyPreset(b.theme, THEME_PRESETS[2]);
  b.assets.logo = { url: `${BASE}${ID}/logo-1.png`, width: 400, height: 100 };
  b.usingDefaultTheme = false;
  return b;
}

describe("conversão Supabase", () => {
  it("ida e volta preserva a identidade", () => {
    const b = sample();
    const row = { ...toRow(b), estabelecimento_id: ID, atualizado_em: null } as FullRow;
    expect(fromFullRow(row, "studio-a").branding).toEqual(b);
  });

  it("visão pública: responsável oculto vira showOwnerPublicly=false", () => {
    const row = { ...toRow(sample()), estabelecimento_id: ID, slug: "studio-a", responsavel_nome: null };
    const est = fromPublicRow(row as never);
    expect(est.branding.info.ownerName).toBeUndefined();
    expect(est.branding.info.showOwnerPublicly).toBe(false);
    expect(est.branding.info.legalName).toBeUndefined();
  });

  it("extrai o caminho do arquivo da URL pública", () => {
    expect(storagePathFromUrl(`${BASE}${ID}/logo-1.png`)).toBe(`${ID}/logo-1.png`);
    expect(storagePathFromUrl("/icone-padrao.svg")).toBeNull();
  });
});

/** Cliente falso com só o necessário para o repositório. */
function fakeDb(initial: FullRow) {
  let row = initial;
  const uploads: string[] = [];
  const removed: string[] = [];
  const q = (table: string) => {
    let patch: Partial<FullRow> | null = null;
    const api = {
      select: () => api,
      eq: () => api,
      update: (p: Partial<FullRow>) => ((patch = p), api),
      maybeSingle: async () => {
        if (table === "estabelecimentos") return { data: { id: ID, slug: "studio-a" }, error: null };
        if (patch) row = { ...row, ...patch } as FullRow;
        return { data: row, error: null };
      },
    };
    return api;
  };
  const db = {
    from: q,
    storage: {
      from: () => ({
        upload: async (path: string) => (uploads.push(path), { error: null }),
        getPublicUrl: (path: string) => ({ data: { publicUrl: BASE + path } }),
        remove: async (paths: string[]) => (removed.push(...paths), { error: null }),
      }),
    },
  };
  return { db, uploads, removed, get row() { return row; } };
}

describe("SupabaseBrandingRepository", () => {
  it("envia imagens novas, grava a URL pública e apaga as que saíram", async () => {
    const before = sample();
    const fake = fakeDb({ ...toRow(before), estabelecimento_id: ID, atualizado_em: null } as FullRow);
    const repo = new SupabaseBrandingRepository(fake.db as never);
    const next = { ...before, assets: { ...before.assets, logo: { url: "data:image/png;base64,iVBORw0KGgo=", width: 400, height: 100 } } };
    const saved = await repo.saveBranding(ID, next);
    expect(fake.uploads).toHaveLength(1);
    expect(fake.uploads[0]).toMatch(new RegExp(`^${ID}/logo-.+\\.png$`));
    expect(saved.branding.assets.logo!.url.startsWith(BASE)).toBe(true);
    expect(fake.removed).toEqual([`${ID}/logo-1.png`]);
  });

  it("restaurar o padrão remove as imagens do armazenamento e mantém os dados", async () => {
    const fake = fakeDb({ ...toRow(sample()), estabelecimento_id: ID, atualizado_em: null } as FullRow);
    const repo = new SupabaseBrandingRepository(fake.db as never);
    const r = await repo.restoreDefault(ID);
    expect(r.branding.theme.presetId).toBe("padrao");
    expect(r.branding.info.legalName).toBe("A Ltda");
    expect(fake.removed).toEqual([`${ID}/logo-1.png`]);
  });
});

describe("proteções", () => {
  it("recusa salvar um rascunho antigo e não apaga imagens", async () => {
    const before = sample();
    const fake = fakeDb({ ...toRow(before), estabelecimento_id: ID, atualizado_em: "2026-12-11T10:00:00.000001+00:00" } as FullRow);
    const repo = new SupabaseBrandingRepository(fake.db as never);
    const stale = { ...before, updatedAt: "2026-12-11T09:00:00+00:00", assets: { ...before.assets, logo: undefined } };
    await expect(repo.saveBranding(ID, stale)).rejects.toThrow(/outra tela/);
    expect(fake.removed).toEqual([]);
    expect(fake.uploads).toEqual([]);
  });

  it("recusa endereços reservados", async () => {
    const repo = new SupabaseBrandingRepository({} as never);
    await expect(repo.createEstablishment("painel", "X", "salao")).rejects.toThrow(/reservado/);
  });
});

describe("mensagens de erro do Supabase", () => {
  it("função ausente no banco vira aviso de configuração", async () => {
    const db = { rpc: async () => ({ data: null, error: { code: "PGRST202", message: "Could not find the function" } }) };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const repo = new SupabaseBrandingRepository(db as never);
    await expect(repo.createEstablishment("nexo", "Nexo", "salao")).rejects.toThrow(/configurar\.sql/);
    spy.mockRestore();
  });
});
