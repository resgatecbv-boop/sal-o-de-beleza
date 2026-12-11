/** Utilitários de cor: conversão, contraste (WCAG) e geração das paletas clara/escura. */

export interface Hsl {
  h: number; // 0-360
  s: number; // 0-100
  l: number; // 0-100
}

const HEX_RE = /^#([0-9a-f]{6})$/i;

export function isValidHex(value: string): boolean {
  return HEX_RE.test(value.trim());
}

/** Aceita "#abc", "abc", "#aabbcc" e devolve "#aabbcc" minúsculo, ou null se inválido. */
export function normalizeHex(value: string): string | null {
  let v = value.trim().toLowerCase();
  if (!v.startsWith("#")) v = `#${v}`;
  if (/^#[0-9a-f]{3}$/.test(v)) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return isValidHex(v) ? v : null;
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (x: number) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function hexToHsl(hex: string): Hsl {
  const [r, g, b] = hexToRgb(hex).map((x) => x / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

export function hslToHex({ h, s, l }: Hsl): string {
  const sn = s / 100;
  const ln = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Razão de contraste WCAG entre duas cores (1 a 21). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Texto (branco ou quase preto) mais legível sobre a cor informada. */
export function readableTextOn(bg: string): string {
  const white = "#ffffff";
  const dark = "#14110f";
  return contrastRatio(bg, white) >= contrastRatio(bg, dark) ? white : dark;
}

/**
 * Ajusta só a luminosidade da cor (mantendo matiz e saturação) até atingir o
 * contraste mínimo com o fundo. Assim a cor escolhida pela empresa é preservada
 * o máximo possível e continua legível.
 */
export function ensureContrast(color: string, background: string, minRatio: number): string {
  if (contrastRatio(color, background) >= minRatio) return color;
  const hsl = hexToHsl(color);
  const lighten = luminance(background) < 0.5;
  for (let step = 1; step <= 100; step++) {
    const l = lighten ? Math.min(100, hsl.l + step) : Math.max(0, hsl.l - step);
    const candidate = hslToHex({ ...hsl, l });
    if (contrastRatio(candidate, background) >= minRatio) return candidate;
    if (l === 0 || l === 100) return candidate;
  }
  return color;
}

export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface Palette {
  primary: string;
  onPrimary: string;
  primaryText: string; // primária usada como cor de texto/link sobre o fundo
  secondary: string;
  onSecondary: string;
  bg: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  muted: string;
  border: string;
  danger: string;
  success: string;
}

/**
 * Gera a paleta completa a partir das duas cores da empresa.
 * No modo escuro, fundos e textos são invertidos, mas a primária e a secundária
 * mantêm o mesmo matiz; só clareamos o necessário para a legibilidade.
 */
export function buildPalette(primary: string, secondary: string, dark: boolean): Palette {
  const p = hexToHsl(primary);
  const tint = (s: number, l: number) => hslToHex({ h: p.h, s: Math.min(s, p.s), l });

  const bg = dark ? tint(18, 8) : tint(30, 98);
  const surface = dark ? tint(16, 12) : "#ffffff";
  const surfaceAlt = dark ? tint(14, 17) : tint(28, 95);
  const text = dark ? tint(10, 94) : tint(20, 12);
  const muted = ensureContrast(dark ? tint(10, 68) : tint(10, 40), surface, 4.5);
  const border = dark ? tint(12, 24) : tint(20, 88);

  // Botões: a cor de fundo precisa se destacar da página (3:1, componente gráfico).
  const primaryBtn = dark ? ensureContrast(primary, bg, 3) : primary;
  const secondaryBtn = ensureContrast(secondary, bg, 1.4);

  return {
    primary: primaryBtn,
    onPrimary: readableTextOn(primaryBtn),
    primaryText: ensureContrast(primary, surface, 4.5),
    secondary: secondaryBtn,
    onSecondary: readableTextOn(secondaryBtn),
    bg,
    surface,
    surfaceAlt,
    text,
    muted,
    border,
    danger: dark ? "#f87171" : "#b91c1c",
    success: dark ? "#4ade80" : "#15803d",
  };
}
