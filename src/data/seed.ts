import { applyPreset, defaultBranding, THEME_PRESETS } from "../branding/defaults";
import type { Establishment } from "../branding/types";

const preset = (id: string) => THEME_PRESETS.find((p) => p.id === id)!;

/** Estabelecimentos de exemplo, cada um com a sua própria identidade. */
export function seedEstablishments(): Establishment[] {
  const bella = defaultBranding("Studio Bella", "salao");
  bella.info = {
    ...bella.info,
    legalName: "Bella Cabelo e Estética Ltda.",
    ownerName: "Mariana Souza",
    showOwnerPublicly: true,
    description: "Cortes, coloração e cuidados com carinho, no coração da cidade.",
    address: "Rua das Flores, 120 — Centro, Campinas/SP",
    phone: "(19) 3232-1010",
    whatsapp: "(19) 99876-5432",
    email: "contato@studiobella.com.br",
    social: { instagram: "@studiobella" },
  };
  bella.theme = applyPreset(bella.theme, preset("rose"));
  bella.usingDefaultTheme = false;

  const dom = defaultBranding("Barbearia Dom Bigode", "barbearia");
  dom.info = {
    ...dom.info,
    ownerName: "Carlos Lima",
    showOwnerPublicly: false,
    description: "Corte, barba e aquele café. Tradição desde 2009.",
    address: "Av. Brasil, 845 — Vila Nova, Belo Horizonte/MG",
    phone: "(31) 3344-5566",
    whatsapp: "(31) 98877-6655",
    social: { instagram: "@dombigode" },
  };
  dom.theme = { ...applyPreset(dom.theme, preset("barbearia")), defaultMode: "escuro" };
  dom.usingDefaultTheme = false;

  // Este ainda não personalizou: usa o tema padrão profissional.
  const tinta = defaultBranding("Estúdio Tinta Viva", "tatuagem");
  tinta.info = {
    ...tinta.info,
    description: "Tatuagens autorais e coberturas. Atendimento com hora marcada.",
    address: "Rua Augusta, 1500 — São Paulo/SP",
    whatsapp: "(11) 97777-1234",
  };

  return [
    { id: "est-bella", slug: "studio-bella", branding: bella },
    { id: "est-dom", slug: "dom-bigode", branding: dom },
    { id: "est-tinta", slug: "tinta-viva", branding: tinta },
  ];
}
