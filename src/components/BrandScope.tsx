import { useEffect, useMemo, useState, type ReactNode } from "react";
import { themeToCssVars } from "../branding/cssVars";
import type { ColorMode, VisualTheme } from "../branding/types";

function usePrefersDark(): boolean {
  const query = "(prefers-color-scheme: dark)";
  const [dark, setDark] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const fn = (e: MediaQueryListEvent) => setDark(e.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);
  return dark;
}

export function useResolvedDark(mode: ColorMode): boolean {
  const prefersDark = usePrefersDark();
  return mode === "escuro" || (mode === "automatico" && prefersDark);
}

/**
 * Preferência de modo claro/escuro do visitante, guardada por estabelecimento.
 * Se o visitante nunca escolheu, vale o padrão definido pela empresa.
 */
export function useVisitorColorMode(establishmentId: string, companyDefault: ColorMode) {
  const key = `salao:v1:modo:${establishmentId}`;
  const [mode, setMode] = useState<ColorMode>(() => (localStorage.getItem(key) as ColorMode) || companyDefault);
  useEffect(() => {
    setMode((localStorage.getItem(key) as ColorMode) || companyDefault);
  }, [key, companyDefault]);
  const update = (m: ColorMode) => {
    localStorage.setItem(key, m);
    setMode(m);
  };
  return [mode, update] as const;
}

interface Props {
  theme: VisualTheme;
  dark: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Aplica a identidade de UM estabelecimento somente dentro deste elemento.
 * Nada é escrito no documento global, então identidades diferentes podem
 * aparecer lado a lado (ex.: prévia) sem interferir uma na outra.
 */
export function BrandScope({ theme, dark, children, className = "" }: Props) {
  const style = useMemo(() => themeToCssVars(theme, dark), [theme, dark]);
  return (
    <div className={`brand-scope ${className}`} style={style} data-mode={dark ? "escuro" : "claro"}>
      {children}
    </div>
  );
}
