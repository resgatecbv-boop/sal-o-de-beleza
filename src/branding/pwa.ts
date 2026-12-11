import { buildPalette } from "./color";
import type { Establishment } from "./types";

export const DEFAULT_ICON = "/icone-padrao.svg";

export interface WebManifest {
  id: string;
  name: string;
  short_name: string;
  description?: string;
  start_url: string;
  scope: string;
  display: "standalone";
  lang: "pt-BR";
  background_color: string;
  theme_color: string;
  icons: { src: string; sizes: string; type: string; purpose: string }[];
}

function mimeFromUrl(url: string): string {
  const m = /^data:([^;,]+)/.exec(url);
  if (m) return m[1];
  if (url.endsWith(".svg")) return "image/svg+xml";
  if (url.endsWith(".webp")) return "image/webp";
  if (url.endsWith(".jpg") || url.endsWith(".jpeg")) return "image/jpeg";
  return "image/png";
}

/**
 * Manifesto da PWA de UM estabelecimento: nome, cores e ícone dele.
 * `origin` torna os endereços absolutos (necessário quando o manifesto é
 * servido como data URL ou por outro domínio).
 */
export function buildManifest(est: Establishment, origin: string): WebManifest {
  const { info, theme, assets } = est.branding;
  const pal = buildPalette(theme.primaryColor, theme.secondaryColor, false);
  const abs = (u: string) => (u.startsWith("data:") || /^https?:/.test(u) ? u : `${origin}${u}`);
  const iconUrl = assets.icon?.url ?? assets.logo?.url ?? DEFAULT_ICON;
  const isSvg = mimeFromUrl(iconUrl) === "image/svg+xml";
  const size = assets.icon ? `${assets.icon.width}x${assets.icon.height}` : isSvg ? "any" : "512x512";
  const scope = `${origin}/${est.slug}/`;
  return {
    id: scope,
    name: info.tradeName,
    short_name: info.tradeName.length > 12 ? info.tradeName.slice(0, 12).trim() : info.tradeName,
    description: info.description,
    start_url: scope,
    scope,
    display: "standalone",
    lang: "pt-BR",
    background_color: pal.bg,
    theme_color: pal.primary,
    icons: [
      { src: abs(iconUrl), sizes: size, type: mimeFromUrl(iconUrl), purpose: "any" },
      { src: abs(iconUrl), sizes: size, type: mimeFromUrl(iconUrl), purpose: "maskable" },
    ],
  };
}

function setLink(rel: string, href: string): () => void {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  const created = !el;
  if (!el) {
    el = document.createElement("link");
    el.rel = rel;
    document.head.appendChild(el);
  }
  const prev = el.href;
  el.href = href;
  return () => {
    if (created) el!.remove();
    else el!.href = prev;
  };
}

function setMeta(name: string, content: string): () => void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  const created = !el;
  if (!el) {
    el = document.createElement("meta");
    el.name = name;
    document.head.appendChild(el);
  }
  const prev = el.content;
  el.content = content;
  return () => {
    if (created) el!.remove();
    else el!.content = prev;
  };
}

/**
 * Aplica no documento o título, favicon, cor da barra do navegador, ícone da
 * tela inicial (iOS/Android) e o manifesto da PWA do estabelecimento aberto.
 * Devolve uma função que desfaz tudo ao sair da página.
 */
export function applyPwaBranding(est: Establishment, themeColor: string): () => void {
  const origin = window.location.origin;
  const manifest = buildManifest(est, origin);
  const manifestUrl = `data:application/manifest+json;charset=utf-8,${encodeURIComponent(JSON.stringify(manifest))}`;
  const icon = est.branding.assets.icon?.url ?? est.branding.assets.logo?.url ?? DEFAULT_ICON;
  const prevTitle = document.title;
  document.title = est.branding.info.tradeName;
  const undo = [
    setLink("manifest", manifestUrl),
    setLink("icon", icon),
    setLink("apple-touch-icon", icon),
    setMeta("theme-color", themeColor),
    setMeta("apple-mobile-web-app-title", manifest.short_name),
  ];
  return () => {
    document.title = prevTitle;
    undo.reverse().forEach((fn) => fn());
  };
}
