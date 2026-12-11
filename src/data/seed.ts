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

export interface Service {
  id: string;
  name: string;
  minutes: number;
  price: number;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
}

export const CATALOG: Record<string, { services: Service[]; products: Product[] }> = {
  "est-bella": {
    services: [
      { id: "s1", name: "Corte feminino", minutes: 60, price: 90 },
      { id: "s2", name: "Escova", minutes: 45, price: 60 },
      { id: "s3", name: "Coloração", minutes: 120, price: 220 },
      { id: "s4", name: "Manicure", minutes: 40, price: 35 },
    ],
    products: [
      { id: "p1", name: "Máscara de hidratação 250 g", price: 79.9, stock: 8 },
      { id: "p2", name: "Óleo reparador 60 ml", price: 54.9, stock: 0 },
      { id: "p3", name: "Shampoo sem sulfato", price: 49.9, stock: 12 },
    ],
  },
  "est-dom": {
    services: [
      { id: "s1", name: "Corte masculino", minutes: 40, price: 50 },
      { id: "s2", name: "Barba com toalha quente", minutes: 30, price: 40 },
      { id: "s3", name: "Corte + barba", minutes: 70, price: 80 },
    ],
    products: [{ id: "p1", name: "Pomada modeladora", price: 39.9, stock: 15 }],
  },
  "est-tinta": {
    services: [
      { id: "s1", name: "Orçamento e avaliação", minutes: 30, price: 0 },
      { id: "s2", name: "Sessão de tatuagem (até 3 h)", minutes: 180, price: 600 },
    ],
    // Sem produtos: a vitrine mostra o estado "nenhum produto".
    products: [],
  },
};
