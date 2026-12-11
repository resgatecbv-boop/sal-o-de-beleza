import type { CSSProperties } from "react";
import { buildPalette, withAlpha } from "./color";
import type { VisualTheme } from "./types";

const RADIUS = { arredondado: "14px", pilula: "999px", reto: "4px" } as const;
const CARD_RADIUS = { arredondado: "20px", pilula: "24px", reto: "6px" } as const;

const FONTS = {
  moderna: { heading: "'Inter', system-ui, sans-serif", body: "'Inter', system-ui, sans-serif" },
  elegante: { heading: "'Playfair Display', Georgia, serif", body: "'Inter', system-ui, sans-serif" },
  marcante: { heading: "'Oswald', 'Arial Narrow', sans-serif", body: "'Inter', system-ui, sans-serif" },
} as const;

/**
 * Converte o tema de UM estabelecimento em variáveis CSS. Elas são aplicadas
 * no elemento raiz daquele estabelecimento (não no documento inteiro), o que
 * mantém a identidade isolada: duas prévias lado a lado não se misturam.
 */
export function themeToCssVars(theme: VisualTheme, dark: boolean): CSSProperties {
  const pal = buildPalette(theme.primaryColor, theme.secondaryColor, dark);

  const btnBg =
    theme.buttonFill === "degrade"
      ? `linear-gradient(135deg, ${pal.primary}, ${mix(pal.primary, pal.secondary)})`
      : theme.buttonFill === "contorno"
        ? "transparent"
        : pal.primary;
  const btnFg = theme.buttonFill === "contorno" ? pal.primaryText : pal.onPrimary;
  const btnBorder = theme.buttonFill === "contorno" ? pal.primaryText : "transparent";

  const cardShadow =
    theme.cardStyle === "sombra"
      ? dark
        ? "0 6px 24px rgba(0,0,0,.45)"
        : `0 6px 24px ${withAlpha(pal.text, 0.08)}`
      : "none";
  const cardBorder = theme.cardStyle === "plano" ? "transparent" : pal.border;

  const fonts = FONTS[theme.fontStyle];

  return {
    "--b-primary": pal.primary,
    "--b-on-primary": pal.onPrimary,
    "--b-primary-text": pal.primaryText,
    "--b-primary-soft": withAlpha(pal.primary, dark ? 0.22 : 0.1),
    "--b-secondary": pal.secondary,
    "--b-on-secondary": pal.onSecondary,
    "--b-bg": pal.bg,
    "--b-surface": pal.surface,
    "--b-surface-alt": pal.surfaceAlt,
    "--b-text": pal.text,
    "--b-muted": pal.muted,
    "--b-border": pal.border,
    "--b-danger": pal.danger,
    "--b-success": pal.success,
    "--b-btn-bg": btnBg,
    "--b-btn-fg": btnFg,
    "--b-btn-border": btnBorder,
    "--b-radius": RADIUS[theme.buttonShape],
    "--b-card-radius": CARD_RADIUS[theme.buttonShape],
    "--b-card-shadow": cardShadow,
    "--b-card-border": cardBorder,
    "--b-font-heading": fonts.heading,
    "--b-font-body": fonts.body,
    "--b-heading-transform": theme.fontStyle === "marcante" ? "uppercase" : "none",
    colorScheme: dark ? "dark" : "light",
  } as CSSProperties;
}

function mix(a: string, b: string): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round((((pa >> shift) & 255) + ((pb >> shift) & 255)) / 2);
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("")}`;
}
