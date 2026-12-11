import { applyPreset, THEME_PRESETS } from "../branding/defaults";
import { LocalBrandingRepository, sanitizeBranding, type StorageLike } from "../data/repository";

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    key: (i) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
}

describe("repositório de identidade visual", () => {
  it("cria os estabelecimentos de exemplo", async () => {
    const repo = new LocalBrandingRepository(memoryStorage(), 0);
    expect((await repo.list()).length).toBe(3);
  });

  it("alterar um estabelecimento não altera os outros", async () => {
    const repo = new LocalBrandingRepository(memoryStorage(), 0);
    const [a, b] = await repo.list();
    const before = JSON.stringify(b);
    await repo.saveBranding(a.id, {
      ...a.branding,
      theme: { ...applyPreset(a.branding.theme, THEME_PRESETS[3]), primaryColor: "#123456" },
      assets: { ...a.branding.assets, logo: { url: "data:x", width: 1, height: 1 } },
    });
    const after = await repo.getBySlug(b.slug);
    expect(JSON.stringify(after)).toBe(before);
    expect((await repo.getBySlug(a.slug))!.branding.theme.primaryColor).toBe("#123456");
  });

  it("restaurar o padrão afeta só aquele estabelecimento e mantém os dados", async () => {
    const repo = new LocalBrandingRepository(memoryStorage(), 0);
    const bella = (await repo.getBySlug("studio-bella"))!;
    const dom = (await repo.getBySlug("dom-bigode"))!;
    const restored = await repo.restoreDefault(bella.id);
    expect(restored.branding.usingDefaultTheme).toBe(true);
    expect(restored.branding.theme.presetId).toBe("padrao");
    expect(restored.branding.info.ownerName).toBe("Mariana Souza");
    expect((await repo.getBySlug("dom-bigode"))!.branding).toEqual(dom.branding);
  });

  it("mostra erro amigável quando falta espaço", async () => {
    const s = memoryStorage();
    const repo = new LocalBrandingRepository(s, 0);
    const [a] = await repo.list();
    s.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    await expect(repo.saveBranding(a.id, a.branding)).rejects.toThrow(/espaço/);
  });

  it("valida nome, cores e e-mail", () => {
    const base = { info: { tradeName: "X", showOwnerPublicly: false, businessType: "salao", social: {} }, theme: { primaryColor: "#000000", secondaryColor: "#ffffff" }, assets: { gallery: [] }, usingDefaultTheme: false } as never;
    expect(() => sanitizeBranding({ ...(base as object), info: { ...(base as any).info, tradeName: "  " } } as never)).toThrow(/nome fantasia/);
    expect(() => sanitizeBranding({ ...(base as object), theme: { primaryColor: "azul", secondaryColor: "#fff" } } as never)).toThrow(/cores/);
    expect(() => sanitizeBranding({ ...(base as object), info: { ...(base as any).info, email: "a@" } } as never)).toThrow(/e-mail/);
    expect(sanitizeBranding({ ...(base as object), theme: { primaryColor: "#ABC", secondaryColor: "fff" } } as never).theme.primaryColor).toBe("#aabbcc");
  });
});
