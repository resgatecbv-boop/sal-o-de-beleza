import { buildPalette, contrastRatio, ensureContrast, hexToHsl, normalizeHex } from "../branding/color";
import { applyPreset, defaultBranding, restoreDefaultAppearance, THEME_PRESETS } from "../branding/defaults";
import { checkDimensions, checkFile } from "../branding/images";
import { bookingConfirmation, renderBrandedEmail } from "../branding/messages";
import { buildManifest } from "../branding/pwa";
import { themeToCssVars } from "../branding/cssVars";

describe("cores", () => {
  it("normaliza hexadecimais", () => {
    expect(normalizeHex("ABC")).toBe("#aabbcc");
    expect(normalizeHex("#7C3A5C")).toBe("#7c3a5c");
    expect(normalizeHex("vermelho")).toBeNull();
  });

  it("garante contraste mantendo o matiz", () => {
    const fixed = ensureContrast("#ffe066", "#ffffff", 4.5);
    expect(contrastRatio(fixed, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(Math.abs(hexToHsl(fixed).h - hexToHsl("#ffe066").h)).toBeLessThan(3);
  });

  it.each(THEME_PRESETS.map((p) => [p.name, p.theme.primaryColor, p.theme.secondaryColor]))(
    "tema %s é legível no claro e no escuro",
    (_n, primary, secondary) => {
      for (const dark of [false, true]) {
        const p = buildPalette(primary, secondary, dark);
        expect(contrastRatio(p.text, p.bg)).toBeGreaterThanOrEqual(7);
        expect(contrastRatio(p.muted, p.surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(p.primaryText, p.surface)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it("mantém a cor escolhida no modo claro", () => {
    expect(buildPalette("#c2185b", "#f4a6b8", false).primary).toBe("#c2185b");
  });

  it("modo escuro clareia só o necessário e preserva o matiz", () => {
    const dark = buildPalette("#1f2937", "#8b5a2b", true);
    expect(contrastRatio(dark.primary, dark.bg)).toBeGreaterThanOrEqual(3);
    expect(Math.abs(hexToHsl(dark.primary).h - hexToHsl("#1f2937").h)).toBeLessThan(5);
  });

  it("gera variáveis CSS por tema", () => {
    const vars = themeToCssVars({ ...defaultBranding().theme, buttonShape: "pilula" }, false) as Record<string, string>;
    expect(vars["--b-radius"]).toBe("999px");
    expect(vars["--b-primary"]).toBe("#7c3a5c");
  });
});

describe("validação de imagens", () => {
  it("recusa formato e tamanho inválidos", () => {
    const r = checkFile("icon", { type: "image/svg+xml", size: 3 * 1024 * 1024 });
    expect(r.errors).toHaveLength(2);
    expect(r.errors[0]).toMatch(/Formato não aceito/);
    expect(r.errors[1]).toMatch(/muito grande/);
  });

  it("aceita logo em SVG", () => {
    expect(checkFile("logo", { type: "image/svg+xml", size: 2000 }).errors).toEqual([]);
  });

  it("avisa sobre proporção inadequada sem bloquear", () => {
    const r = checkDimensions("cover", 1200, 1200);
    expect(r.errors).toEqual([]);
    expect(r.warnings[0]).toMatch(/proporção/);
  });

  it("ícone pequeno é erro, ícone não quadrado é aviso", () => {
    expect(checkDimensions("icon", 100, 100).errors).toHaveLength(1);
    const r = checkDimensions("icon", 600, 512);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toHaveLength(1);
  });

  it("imagem boa passa sem avisos", () => {
    expect(checkDimensions("cover", 1600, 600)).toEqual({ errors: [], warnings: [] });
  });
});

describe("tema padrão", () => {
  it("restaurar mantém dados e apaga aparência", () => {
    const b = defaultBranding("Studio X");
    b.info.ownerName = "Maria";
    b.theme = applyPreset(b.theme, THEME_PRESETS[2]);
    b.assets.logo = { url: "x", width: 1, height: 1 };
    b.usingDefaultTheme = false;
    const r = restoreDefaultAppearance(b);
    expect(r.info.ownerName).toBe("Maria");
    expect(r.theme.presetId).toBe("padrao");
    expect(r.assets.logo).toBeUndefined();
    expect(r.usingDefaultTheme).toBe(true);
  });
});

describe("PWA", () => {
  it("manifesto usa nome, cores e ícone do estabelecimento", () => {
    const b = defaultBranding("Barbearia Dom Bigode", "barbearia");
    b.assets.icon = { url: "/icones/dom.png", width: 512, height: 512 };
    const m = buildManifest({ id: "1", slug: "dom", branding: b }, "https://app.exemplo.com");
    expect(m.name).toBe("Barbearia Dom Bigode");
    expect(m.short_name.length).toBeLessThanOrEqual(12);
    expect(m.start_url).toBe("https://app.exemplo.com/dom/");
    expect(m.icons[0]).toMatchObject({ src: "https://app.exemplo.com/icones/dom.png", sizes: "512x512", type: "image/png" });
    expect(m.theme_color).toBe(b.theme.primaryColor);
  });

  it("sem ícone usa o ícone padrão", () => {
    const m = buildManifest({ id: "1", slug: "x", branding: defaultBranding() }, "https://a.b");
    expect(m.icons[0].src).toBe("https://a.b/icone-padrao.svg");
  });
});

describe("e-mails e mensagens", () => {
  it("e-mail leva cor e nome da empresa e escapa HTML", () => {
    const b = defaultBranding("Bella <Studio>");
    const html = renderBrandedEmail(b, { subject: "Oi", heading: "Olá", paragraphs: ["Teste"] });
    expect(html).toContain("Bella &lt;Studio&gt;");
    expect(html).not.toContain("<Studio>");
    expect(html).toContain(b.theme.primaryColor);
  });

  it("troca logo embutida por texto quando o serviço não permite", () => {
    const b = defaultBranding("Bella");
    b.assets.logo = { url: "data:image/png;base64,AAA", width: 10, height: 10 };
    expect(renderBrandedEmail(b, { subject: "", heading: "", paragraphs: [] })).not.toContain("<img");
    expect(renderBrandedEmail(b, { subject: "", heading: "", paragraphs: [] }, { allowEmbeddedImages: true })).toContain("<img");
    b.assets.logo = { url: "https://cdn.exemplo.com/logo.png", width: 10, height: 10 };
    expect(renderBrandedEmail(b, { subject: "", heading: "", paragraphs: [] })).toContain("https://cdn.exemplo.com/logo.png");
  });

  it("mensagem de texto traz o nome da empresa", () => {
    const { text } = bookingConfirmation(defaultBranding("Bella"), { clientName: "Ana", service: "Corte", when: "amanhã", link: "https://x" });
    expect(text.startsWith("*Bella*")).toBe(true);
  });
});
