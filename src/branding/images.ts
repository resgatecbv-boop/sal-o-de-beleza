import type { BrandImage } from "./types";

export type ImageSlot = "logo" | "icon" | "cover" | "gallery" | "product";

export interface ImageRule {
  label: string;
  formats: string[]; // MIME types aceitos
  formatsLabel: string;
  maxBytes: number;
  minWidth: number;
  minHeight: number;
  /** Faixa de proporção (largura / altura) considerada adequada. */
  idealRatio: [number, number];
  ratioHint: string;
  /** Maior lado após a otimização automática. */
  maxSide: number;
}

const MB = 1024 * 1024;

export const IMAGE_RULES: Record<ImageSlot, ImageRule> = {
  logo: {
    label: "Logo principal",
    formats: ["image/png", "image/jpeg", "image/webp", "image/svg+xml"],
    formatsLabel: "PNG, JPG, WEBP ou SVG",
    maxBytes: 2 * MB,
    minWidth: 200,
    minHeight: 80,
    idealRatio: [1, 4],
    ratioHint: "quadrada ou horizontal (até 4 vezes mais larga que alta)",
    maxSide: 800,
  },
  icon: {
    label: "Ícone do aplicativo",
    formats: ["image/png", "image/jpeg", "image/webp"],
    formatsLabel: "PNG, JPG ou WEBP",
    maxBytes: 1 * MB,
    minWidth: 192,
    minHeight: 192,
    idealRatio: [0.98, 1.02],
    ratioHint: "quadrada (mesma largura e altura), de preferência 512 × 512",
    maxSide: 512,
  },
  cover: {
    label: "Imagem de capa",
    formats: ["image/png", "image/jpeg", "image/webp"],
    formatsLabel: "PNG, JPG ou WEBP",
    maxBytes: 5 * MB,
    minWidth: 1000,
    minHeight: 300,
    idealRatio: [1.6, 4],
    ratioHint: "horizontal, como 1600 × 600 ou 1920 × 1080",
    maxSide: 1920,
  },
  gallery: {
    label: "Foto do estabelecimento",
    formats: ["image/png", "image/jpeg", "image/webp"],
    formatsLabel: "PNG, JPG ou WEBP",
    maxBytes: 5 * MB,
    minWidth: 600,
    minHeight: 400,
    idealRatio: [0.75, 1.8],
    ratioHint: "quadrada ou levemente horizontal",
    maxSide: 1600,
  },
  product: {
    label: "Foto do produto",
    formats: ["image/png", "image/jpeg", "image/webp"],
    formatsLabel: "PNG, JPG ou WEBP",
    maxBytes: 5 * MB,
    minWidth: 300,
    minHeight: 300,
    idealRatio: [0.75, 1.5],
    ratioHint: "quadrada ou levemente horizontal",
    maxSide: 1200,
  },
};

export const MAX_GALLERY_PHOTOS = 12;

export interface FileMeta {
  type: string;
  size: number;
  width?: number;
  height?: number;
}

export interface ImageCheck {
  /** Problemas que impedem o envio. */
  errors: string[];
  /** Avisos: a imagem pode ser usada, mas talvez não fique boa. */
  warnings: string[];
}

export function formatBytes(bytes: number): string {
  if (bytes >= MB) return `${(bytes / MB).toFixed(1).replace(".", ",")} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Valida formato e tamanho do arquivo (antes de abrir a imagem). */
export function checkFile(slot: ImageSlot, file: FileMeta): ImageCheck {
  const rule = IMAGE_RULES[slot];
  const errors: string[] = [];
  if (!rule.formats.includes(file.type)) {
    errors.push(`Formato não aceito. Use ${rule.formatsLabel}.`);
  }
  if (file.size > rule.maxBytes) {
    errors.push(`Arquivo muito grande (${formatBytes(file.size)}). O limite é ${formatBytes(rule.maxBytes)}.`);
  }
  return { errors, warnings: [] };
}

/** Valida dimensões e proporção (depois de abrir a imagem). */
export function checkDimensions(slot: ImageSlot, width: number, height: number, isVector = false): ImageCheck {
  const rule = IMAGE_RULES[slot];
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!width || !height) {
    errors.push("Não foi possível ler a imagem. O arquivo pode estar corrompido.");
    return { errors, warnings };
  }
  if (!isVector && (width < rule.minWidth || height < rule.minHeight)) {
    const msg = `Imagem pequena (${width} × ${height}). O mínimo recomendado é ${rule.minWidth} × ${rule.minHeight}; ela pode ficar borrada.`;
    // Ícones abaixo do mínimo quebram a instalação da PWA: aí é erro.
    if (slot === "icon") errors.push(msg);
    else warnings.push(msg);
  }
  const ratio = width / height;
  const [min, max] = rule.idealRatio;
  if (ratio < min || ratio > max) {
    warnings.push(`A proporção desta imagem não é a ideal. Prefira uma imagem ${rule.ratioHint}. Partes dela podem ser cortadas.`);
  }
  return { errors, warnings };
}

export function mergeChecks(...checks: ImageCheck[]): ImageCheck {
  return {
    errors: checks.flatMap((c) => c.errors),
    warnings: checks.flatMap((c) => c.warnings),
  };
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Não foi possível abrir a imagem. O arquivo pode estar corrompido."));
    img.src = src;
  });
}

export interface ProcessedImage {
  image?: BrandImage;
  check: ImageCheck;
}

/**
 * Valida o arquivo escolhido e, se estiver tudo certo, reduz a imagem para o
 * tamanho máximo do espaço (economiza armazenamento e deixa a página leve).
 */
export async function processImageFile(slot: ImageSlot, file: File): Promise<ProcessedImage> {
  const fileCheck = checkFile(slot, file);
  if (fileCheck.errors.length) return { check: fileCheck };

  const dataUrl = await readAsDataUrl(file);
  const img = await loadImage(dataUrl);
  const isVector = file.type === "image/svg+xml";
  const width = img.naturalWidth || (isVector ? 512 : 0);
  const height = img.naturalHeight || (isVector ? 512 : 0);
  const check = mergeChecks(fileCheck, checkDimensions(slot, width, height, isVector));
  if (check.errors.length) return { check };

  const rule = IMAGE_RULES[slot];
  if (isVector || Math.max(width, height) <= rule.maxSide) {
    return { image: { url: dataUrl, width, height }, check };
  }
  const scale = rule.maxSide / Math.max(width, height);
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { image: { url: dataUrl, width, height }, check };
  ctx.drawImage(img, 0, 0, w, h);
  const keepAlpha = file.type === "image/png" || file.type === "image/webp";
  const url = canvas.toDataURL(keepAlpha ? "image/webp" : "image/jpeg", 0.86);
  return { image: { url, width: w, height: h }, check };
}
