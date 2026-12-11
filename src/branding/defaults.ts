import type { Branding, BusinessType, VisualTheme } from "./types";

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  suggestedFor: BusinessType[];
  theme: Omit<VisualTheme, "presetId" | "defaultMode">;
}

/** Temas predefinidos. A empresa escolhe um e pode trocar as cores principal/secundária. */
export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "padrao",
    name: "Padrão profissional",
    description: "Neutro e elegante. Usado por quem ainda não personalizou.",
    suggestedFor: ["salao", "estetica", "outro"],
    theme: {
      primaryColor: "#7c3a5c",
      secondaryColor: "#c9a27e",
      buttonShape: "arredondado",
      buttonFill: "solido",
      cardStyle: "sombra",
      fontStyle: "moderna",
    },
  },
  {
    id: "rose",
    name: "Rosé delicado",
    description: "Suave e acolhedor, ótimo para salões e esmalterias.",
    suggestedFor: ["salao", "estetica"],
    theme: {
      primaryColor: "#c2185b",
      secondaryColor: "#f4a6b8",
      buttonShape: "pilula",
      buttonFill: "degrade",
      cardStyle: "sombra",
      fontStyle: "elegante",
    },
  },
  {
    id: "barbearia",
    name: "Barbearia clássica",
    description: "Tons fortes e acabamento reto, estilo tradicional.",
    suggestedFor: ["barbearia"],
    theme: {
      primaryColor: "#8b5a2b",
      secondaryColor: "#1f2937",
      buttonShape: "reto",
      buttonFill: "solido",
      cardStyle: "borda",
      fontStyle: "marcante",
    },
  },
  {
    id: "tattoo",
    name: "Estúdio noturno",
    description: "Contraste alto e visual marcante para estúdios de tatuagem.",
    suggestedFor: ["tatuagem"],
    theme: {
      primaryColor: "#dc2626",
      secondaryColor: "#111827",
      buttonShape: "reto",
      buttonFill: "contorno",
      cardStyle: "borda",
      fontStyle: "marcante",
    },
  },
  {
    id: "serena",
    name: "Clínica serena",
    description: "Verde calmo e limpo, transmite cuidado e confiança.",
    suggestedFor: ["estetica"],
    theme: {
      primaryColor: "#0f766e",
      secondaryColor: "#99d5c9",
      buttonShape: "arredondado",
      buttonFill: "solido",
      cardStyle: "plano",
      fontStyle: "moderna",
    },
  },
  {
    id: "dourado",
    name: "Luxo dourado",
    description: "Preto e dourado, sofisticado e exclusivo.",
    suggestedFor: ["salao", "barbearia", "estetica"],
    theme: {
      primaryColor: "#b8860b",
      secondaryColor: "#2b2b2b",
      buttonShape: "pilula",
      buttonFill: "solido",
      cardStyle: "borda",
      fontStyle: "elegante",
    },
  },
];

export const DEFAULT_PRESET = THEME_PRESETS[0];

export const BUSINESS_TYPES: Record<
  BusinessType,
  { label: string; professional: string; service: string; emoji: string }
> = {
  salao: { label: "Salão de beleza", professional: "profissional", service: "serviço", emoji: "💇‍♀️" },
  barbearia: { label: "Barbearia", professional: "barbeiro", service: "serviço", emoji: "💈" },
  tatuagem: { label: "Estúdio de tatuagem", professional: "tatuador", service: "sessão", emoji: "🖋️" },
  estetica: { label: "Clínica de estética", professional: "especialista", service: "procedimento", emoji: "✨" },
  outro: { label: "Outro tipo de negócio", professional: "profissional", service: "serviço", emoji: "📅" },
};

export function defaultTheme(): VisualTheme {
  return { presetId: DEFAULT_PRESET.id, defaultMode: "automatico", ...DEFAULT_PRESET.theme };
}

/** Identidade usada por quem ainda não personalizou nada. */
export function defaultBranding(tradeName = "Meu estabelecimento", businessType: BusinessType = "salao"): Branding {
  return {
    info: {
      tradeName,
      showOwnerPublicly: false,
      businessType,
      social: {},
    },
    theme: defaultTheme(),
    assets: { gallery: [] },
    usingDefaultTheme: true,
  };
}

/** Restaura só a aparência (tema, cores, imagens). Os dados cadastrais são mantidos. */
export function restoreDefaultAppearance(branding: Branding): Branding {
  return {
    ...branding,
    theme: defaultTheme(),
    assets: { gallery: [] },
    usingDefaultTheme: true,
  };
}

export function applyPreset(theme: VisualTheme, preset: ThemePreset): VisualTheme {
  return { ...theme, ...preset.theme, presetId: preset.id };
}
