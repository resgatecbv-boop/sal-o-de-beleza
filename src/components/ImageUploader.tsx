import { AlertTriangle, ImagePlus, Loader2, RefreshCw, Trash2, XCircle } from "lucide-react";
import { useRef, useState } from "react";
import { IMAGE_RULES, MAX_GALLERY_PHOTOS, formatBytes, processImageFile, type ImageCheck, type ImageSlot } from "../branding/images";
import type { BrandImage } from "../branding/types";
import { Button } from "./ui";

function Messages({ check }: { check: ImageCheck | null }) {
  if (!check || (!check.errors.length && !check.warnings.length)) return null;
  return (
    <ul className="mt-2 space-y-1 text-sm">
      {check.errors.map((e) => (
        <li key={e} role="alert" className="flex gap-2 text-danger">
          <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {e}
        </li>
      ))}
      {check.warnings.map((w) => (
        <li key={w} className="flex gap-2 rounded-lg bg-amber-100 p-2 text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {w}
        </li>
      ))}
    </ul>
  );
}

function useImagePicker(slot: ImageSlot, onImage: (img: BrandImage) => void) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<ImageCheck | null>(null);
  const pick = () => inputRef.current?.click();
  const input = (
    <input
      ref={inputRef}
      type="file"
      accept={IMAGE_RULES[slot].formats.join(",")}
      className="sr-only"
      tabIndex={-1}
      aria-hidden
      onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setBusy(true);
        setCheck(null);
        try {
          const res = await processImageFile(slot, file);
          setCheck(res.check);
          if (res.image) onImage(res.image);
        } catch (err) {
          setCheck({ errors: [(err as Error).message], warnings: [] });
        } finally {
          setBusy(false);
        }
      }}
    />
  );
  return { pick, busy, check, setCheck, input };
}

interface Props {
  slot: Exclude<ImageSlot, "gallery">;
  value?: BrandImage;
  onChange: (img: BrandImage | undefined) => void;
  description: string;
}

/** Envio de uma imagem (logo, ícone ou capa) com trocar/remover e validação. */
export function ImageUploader({ slot, value, onChange, description }: Props) {
  const rule = IMAGE_RULES[slot];
  const { pick, busy, check, setCheck, input } = useImagePicker(slot, onChange);
  const previewCls = slot === "cover" ? "h-28 w-full sm:w-56 object-cover" : slot === "icon" ? "size-24 rounded-2xl object-cover" : "h-24 max-w-56 object-contain";

  return (
    <div className="rounded-2xl border-2 border-line p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="grid min-h-24 shrink-0 place-items-center rounded-xl bg-surface-alt p-2 sm:min-w-28">
          {busy ? (
            <Loader2 className="size-8 animate-spin text-brand-text" aria-label="Processando imagem" />
          ) : value ? (
            <img src={value.url} alt={`${rule.label} atual`} className={previewCls} />
          ) : (
            <ImagePlus className="size-10 text-muted" aria-hidden />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{rule.label}</p>
          <p className="text-sm text-muted">{description}</p>
          <p className="mt-1 text-xs text-muted">
            {rule.formatsLabel} · até {formatBytes(rule.maxBytes)} · ideal: {rule.ratioHint}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="outline" onClick={pick} disabled={busy} icon={value ? <RefreshCw className="size-5" /> : <ImagePlus className="size-5" />}>
              {value ? "Trocar" : "Enviar imagem"}
            </Button>
            {value && (
              <Button
                variant="danger"
                onClick={() => {
                  onChange(undefined);
                  setCheck(null);
                }}
                icon={<Trash2 className="size-5" />}
              >
                Remover
              </Button>
            )}
          </div>
        </div>
      </div>
      <Messages check={check} />
      {input}
    </div>
  );
}

/** Fotos do estabelecimento (várias). */
export function GalleryUploader({ value, onChange }: { value: BrandImage[]; onChange: (imgs: BrandImage[]) => void }) {
  const { pick, busy, check, input } = useImagePicker("gallery", (img) => onChange([...value, img]));
  const full = value.length >= MAX_GALLERY_PHOTOS;
  const rule = IMAGE_RULES.gallery;
  return (
    <div className="rounded-2xl border-2 border-line p-4">
      <p className="font-semibold">Fotos do estabelecimento</p>
      <p className="text-sm text-muted">
        Mostre o ambiente e trabalhos. Até {MAX_GALLERY_PHOTOS} fotos, {rule.formatsLabel}, até {formatBytes(rule.maxBytes)} cada.
      </p>
      <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {value.map((g, i) => (
          <li key={i} className="relative">
            <img src={g.url} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-xl object-cover" />
            <button
              onClick={() => onChange(value.filter((_, j) => j !== i))}
              className="absolute top-1 right-1 grid size-10 place-items-center rounded-full bg-black/70 text-white"
              aria-label={`Remover foto ${i + 1}`}
            >
              <Trash2 className="size-5" />
            </button>
          </li>
        ))}
        {!full && (
          <li>
            <button
              onClick={pick}
              disabled={busy}
              className="grid aspect-square w-full place-items-center rounded-xl border-2 border-dashed border-line text-muted hover:border-brand hover:text-brand-text"
            >
              {busy ? <Loader2 className="size-8 animate-spin" aria-label="Processando" /> : <span className="flex flex-col items-center gap-1 text-sm font-medium"><ImagePlus className="size-8" aria-hidden />Adicionar</span>}
            </button>
          </li>
        )}
      </ul>
      {full && <p className="mt-2 text-sm text-muted">Limite de {MAX_GALLERY_PHOTOS} fotos atingido. Remova uma para adicionar outra.</p>}
      <Messages check={check} />
      {input}
    </div>
  );
}
