import { ArrowLeft, Check, ExternalLink, Eye, Pencil, RotateCcw, Save, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useBlocker, useParams } from "react-router-dom";
import { buildPalette, contrastRatio, normalizeHex } from "../../branding/color";
import { applyPreset, BUSINESS_TYPES, THEME_PRESETS } from "../../branding/defaults";
import type { Branding, BusinessType, ButtonFill, ButtonShape, CardStyle, ColorMode, Establishment, FontStyle } from "../../branding/types";
import { BrandPreview } from "../../components/BrandPreview";
import { BrandScope } from "../../components/BrandScope";
import { ImageUploader, GalleryUploader } from "../../components/ImageUploader";
import { Button, EmptyState, ErrorState, Field, LoadingState, Switch, Toast, type ToastData } from "../../components/ui";
import { BrandingError } from "../../data/repository";
import { repository } from "../../data";
import { useEstablishmentBySlug } from "../public/PublicLayout";
import { defaultTheme } from "../../branding/defaults";

type Section = "dados" | "imagens" | "aparencia" | "contato";

const SECTIONS: { id: Section; label: string }[] = [
  { id: "dados", label: "Dados" },
  { id: "imagens", label: "Logo e fotos" },
  { id: "aparencia", label: "Cores e tema" },
  { id: "contato", label: "Contato" },
];

export function BrandingSettingsPage() {
  const { slug } = useParams();
  const [state, reload, setState] = useEstablishmentBySlug(slug, true);

  if (state.status === "carregando")
    return (
      <BrandScope theme={defaultTheme()} dark={false} className="min-h-dvh">
        <LoadingState label="Carregando configurações..." />
      </BrandScope>
    );
  if (state.status === "erro")
    return (
      <BrandScope theme={defaultTheme()} dark={false} className="min-h-dvh p-4">
        <ErrorState message={state.message} onRetry={reload} />
      </BrandScope>
    );
  if (state.status === "nao-encontrado")
    return (
      <BrandScope theme={defaultTheme()} dark={false} className="min-h-dvh p-4">
        <EmptyState
          title="Estabelecimento não encontrado"
          message="Ele não existe ou sua conta não faz parte da equipe dele."
          action={<Link to="/painel"><Button variant="outline">Ver meus estabelecimentos</Button></Link>}
        />
      </BrandScope>
    );
  return <Editor key={state.est.id} saved={state.est} onSaved={(est) => setState({ status: "ok", est })} />;
}

function Editor({ saved, onSaved }: { saved: Establishment; onSaved: (e: Establishment) => void }) {
  const [draft, setDraft] = useState<Branding>(saved.branding);
  const [section, setSection] = useState<Section>("dados");
  const [mobileTab, setMobileTab] = useState<"editar" | "previa">("editar");
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const closeToast = useCallback(() => setToast(null), []);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved.branding), [draft, saved.branding]);
  const draftEst: Establishment = useMemo(() => ({ ...saved, branding: draft }), [saved, draft]);

  // Avisa antes de sair da página com alterações não salvas.
  useEffect(() => {
    if (!dirty) return;
    const fn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", fn);
    return () => window.removeEventListener("beforeunload", fn);
  }, [dirty]);

  // E também ao navegar dentro do sistema (botão voltar do painel, histórico).
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !saving && currentLocation.pathname !== nextLocation.pathname);

  const setInfo = (patch: Partial<Branding["info"]>) => setDraft((d) => ({ ...d, info: { ...d.info, ...patch } }));
  const setTheme = (patch: Partial<Branding["theme"]>) => setDraft((d) => ({ ...d, theme: { ...d.theme, ...patch }, usingDefaultTheme: false }));
  const setAssets = (patch: Partial<Branding["assets"]>) => setDraft((d) => ({ ...d, assets: { ...d.assets, ...patch }, usingDefaultTheme: false }));

  const save = async () => {
    setSaving(true);
    try {
      const est = await repository.saveBranding(saved.id, draft);
      onSaved(est);
      setDraft(est.branding);
      setToast({ kind: "sucesso", message: "Alterações salvas! Seus clientes já veem a nova identidade." });
    } catch (e) {
      setToast({ kind: "erro", message: e instanceof BrandingError ? e.message : "Não foi possível salvar. Tente de novo em instantes." });
    } finally {
      setSaving(false);
    }
  };

  const restore = async () => {
    setRestoring(true);
    try {
      const est = await repository.restoreDefault(saved.id);
      onSaved(est);
      setDraft(est.branding);
      setConfirmRestore(false);
      setToast({ kind: "sucesso", message: "Tema padrão restaurado. Seus dados de cadastro foram mantidos." });
    } catch {
      setToast({ kind: "erro", message: "Não foi possível restaurar o tema padrão. Tente de novo." });
    } finally {
      setRestoring(false);
    }
  };

  return (
    // O painel usa a identidade JÁ SALVA; o rascunho aparece só na prévia.
    <BrandScope theme={saved.branding.theme} dark={false} className="min-h-dvh pb-28">
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4">
          <Link to="/painel" className="grid size-12 place-items-center rounded-full hover:bg-surface-alt" aria-label="Voltar">
            <ArrowLeft className="size-6" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-semibold">Identidade visual</h1>
            <p className="truncate text-sm text-muted">{saved.branding.info.tradeName}</p>
          </div>
          <Link to={`/${saved.slug}`} target="_blank" className="hidden sm:block">
            <Button variant="ghost" icon={<ExternalLink className="size-5" />}>
              Ver página
            </Button>
          </Link>
        </div>
        {/* No celular, alterna entre editar e ver a prévia */}
        <div className="grid grid-cols-2 border-t border-line lg:hidden">
          {(["editar", "previa"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setMobileTab(t)}
              aria-pressed={mobileTab === t}
              className={`flex min-h-12 items-center justify-center gap-2 font-semibold ${mobileTab === t ? "border-b-4 border-brand text-brand-text" : "text-muted"}`}
            >
              {t === "editar" ? <Pencil className="size-5" /> : <Eye className="size-5" />}
              {t === "editar" ? "Editar" : "Prévia"}
            </button>
          ))}
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className={mobileTab === "editar" ? "" : "hidden lg:block"}>
          {draft.usingDefaultTheme && (
            <div className="mb-4 rounded-2xl bg-brand-soft p-4">
              <p className="font-semibold">Você está usando o tema padrão</p>
              <p className="text-sm">Envie sua logo e escolha suas cores para deixar a página com a cara do seu negócio.</p>
            </div>
          )}

          <nav className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4" aria-label="Seções">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                onClick={() => setSection(s.id)}
                aria-current={section === s.id ? "page" : undefined}
                className={`min-h-12 shrink-0 rounded-full px-5 font-medium ${section === s.id ? "bg-brand text-on-brand" : "bg-surface-alt"}`}
              >
                {s.label}
              </button>
            ))}
          </nav>

          <div className="brand-card space-y-5 p-5">
            {section === "dados" && <DataSection draft={draft} setInfo={setInfo} />}
            {section === "imagens" && (
              <>
                <ImageUploader slot="logo" value={draft.assets.logo} onChange={(logo) => setAssets({ logo })} description="Aparece no topo da página, no agendamento e nos e-mails." />
                <ImageUploader slot="icon" value={draft.assets.icon} onChange={(icon) => setAssets({ icon })} description="Ícone do app na tela inicial do celular." />
                <ImageUploader slot="cover" value={draft.assets.cover} onChange={(cover) => setAssets({ cover })} description="Imagem grande no topo da página pública." />
                <GalleryUploader value={draft.assets.gallery} onChange={(gallery) => setAssets({ gallery })} />
              </>
            )}
            {section === "aparencia" && <AppearanceSection draft={draft} setTheme={setTheme} setDraft={setDraft} />}
            {section === "contato" && <ContactSection draft={draft} setInfo={setInfo} />}
          </div>

          <div className="mt-6 rounded-2xl border-2 border-dashed border-line p-5">
            <p className="font-semibold">Voltar ao tema padrão</p>
            <p className="mb-3 text-sm text-muted">Remove logo, ícone, capa, fotos e cores personalizadas. Nome, contatos e demais dados continuam como estão.</p>
            {confirmRestore ? (
              <div role="alertdialog" aria-label="Confirmar restauração" className="flex flex-col gap-2 sm:flex-row">
                <Button variant="danger" loading={restoring} onClick={restore} icon={<Check className="size-5" />}>
                  Sim, restaurar
                </Button>
                <Button variant="outline" onClick={() => setConfirmRestore(false)} disabled={restoring}>
                  Cancelar
                </Button>
              </div>
            ) : (
              <Button variant="outline" onClick={() => setConfirmRestore(true)} icon={<RotateCcw className="size-5" />}>
                Restaurar tema padrão
              </Button>
            )}
          </div>
        </div>

        <div className={`${mobileTab === "previa" ? "" : "hidden lg:block"} lg:sticky lg:top-24 lg:self-start`}>
          <BrandPreview draft={draftEst} />
        </div>
      </div>

      {/* Barra de salvar sempre visível, com botões grandes */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
          <p className="flex-1 text-sm text-muted" aria-live="polite">
            {dirty ? "Você tem alterações não salvas. Confira a prévia antes de salvar." : "Tudo salvo."}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button variant="outline" disabled={!dirty || saving} onClick={() => setDraft(saved.branding)} icon={<Undo2 className="size-5" />}>
              Descartar
            </Button>
            <Button disabled={!dirty} loading={saving} onClick={save} icon={<Save className="size-5" />}>
              {saving ? "Salvando..." : <><span className="sm:hidden">Salvar</span><span className="hidden sm:inline">Salvar alterações</span></>}
            </Button>
          </div>
        </div>
      </div>

      {blocker.state === "blocked" && (
        <div className="fixed inset-0 z-50 grid place-items-end bg-black/50 p-3 sm:place-items-center">
          <div role="alertdialog" aria-modal="true" aria-labelledby="sair-titulo" className="brand-card w-full max-w-md p-6">
            <p id="sair-titulo" className="text-lg font-semibold">Sair sem salvar?</p>
            <p className="mt-1 text-muted">Suas alterações ainda não foram salvas e serão perdidas.</p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <Button variant="outline" onClick={() => blocker.reset()} autoFocus>
                Continuar editando
              </Button>
              <Button variant="danger" onClick={() => blocker.proceed()}>
                Sair sem salvar
              </Button>
            </div>
          </div>
        </div>
      )}

      <Toast toast={toast} onClose={closeToast} />
    </BrandScope>
  );
}

type SetInfo = (p: Partial<Branding["info"]>) => void;

function DataSection({ draft, setInfo }: { draft: Branding; setInfo: SetInfo }) {
  const { info } = draft;
  return (
    <>
      <Field
        label="Nome fantasia *"
        value={info.tradeName}
        maxLength={60}
        onChange={(e) => setInfo({ tradeName: e.target.value })}
        error={!info.tradeName.trim() ? "O nome fantasia é obrigatório." : undefined}
        hint="É o nome que seus clientes conhecem."
      />
      <Field label="Razão social" value={info.legalName ?? ""} onChange={(e) => setInfo({ legalName: e.target.value })} hint="Opcional. Aparece só para você." />
      <div>
        <label htmlFor="tipo" className="mb-1.5 block font-medium">
          Tipo de negócio
        </label>
        <select
          id="tipo"
          value={info.businessType}
          onChange={(e) => setInfo({ businessType: e.target.value as BusinessType })}
          className="min-h-12 w-full rounded-xl border-2 border-line bg-surface px-4 text-base"
        >
          {Object.entries(BUSINESS_TYPES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.emoji} {v.label}
            </option>
          ))}
        </select>
      </div>
      <Field label="Nome do proprietário ou responsável" value={info.ownerName ?? ""} onChange={(e) => setInfo({ ownerName: e.target.value })} />
      <Switch
        checked={info.showOwnerPublicly}
        onChange={(v) => setInfo({ showOwnerPublicly: v })}
        label="Mostrar o nome do responsável na página pública"
        hint={info.ownerName ? undefined : "Preencha o nome acima para ele aparecer."}
      />
      <Field
        label="Descrição"
        multiline
        maxLength={280}
        value={info.description ?? ""}
        onChange={(e) => setInfo({ description: e.target.value })}
        placeholder="Ex.: Cortes, coloração e cuidados com carinho."
      />
    </>
  );
}

function ContactSection({ draft, setInfo }: { draft: Branding; setInfo: SetInfo }) {
  const { info } = draft;
  const emailInvalid = !!info.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(info.email.trim());
  return (
    <>
      <Field label="Endereço" value={info.address ?? ""} onChange={(e) => setInfo({ address: e.target.value })} placeholder="Rua, número, bairro, cidade" />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Telefone" type="tel" inputMode="tel" value={info.phone ?? ""} onChange={(e) => setInfo({ phone: e.target.value })} placeholder="(11) 3333-4444" />
        <Field label="WhatsApp" type="tel" inputMode="tel" value={info.whatsapp ?? ""} onChange={(e) => setInfo({ whatsapp: e.target.value })} placeholder="(11) 99999-8888" />
      </div>
      <Field label="E-mail" type="email" value={info.email ?? ""} onChange={(e) => setInfo({ email: e.target.value })} error={emailInvalid ? "Confira o e-mail digitado." : undefined} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Instagram" value={info.social.instagram ?? ""} onChange={(e) => setInfo({ social: { ...info.social, instagram: e.target.value } })} placeholder="@seuperfil" />
        <Field label="Facebook" value={info.social.facebook ?? ""} onChange={(e) => setInfo({ social: { ...info.social, facebook: e.target.value } })} />
        <Field label="TikTok" value={info.social.tiktok ?? ""} onChange={(e) => setInfo({ social: { ...info.social, tiktok: e.target.value } })} />
        <Field label="Site" type="url" value={info.social.site ?? ""} onChange={(e) => setInfo({ social: { ...info.social, site: e.target.value } })} placeholder="https://" />
      </div>
    </>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, l]) => (
          <button
            key={v}
            type="button"
            onClick={() => onChange(v)}
            aria-pressed={value === v}
            className={`min-h-12 rounded-xl border-2 px-4 font-medium ${value === v ? "border-brand bg-brand-soft text-brand-text" : "border-line"}`}
          >
            {l}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const id = `cor-${label}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-12 w-16 cursor-pointer rounded-xl border-2 border-line bg-surface p-1"
          aria-label={`${label} (seletor)`}
        />
        <input
          id={id}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const hex = normalizeHex(e.target.value);
            if (hex) onChange(hex);
          }}
          className="min-h-12 w-32 rounded-xl border-2 border-line bg-surface px-3 font-mono uppercase"
          maxLength={7}
        />
      </div>
    </div>
  );
}

function AppearanceSection({
  draft,
  setTheme,
  setDraft,
}: {
  draft: Branding;
  setTheme: (p: Partial<Branding["theme"]>) => void;
  setDraft: React.Dispatch<React.SetStateAction<Branding>>;
}) {
  const t = draft.theme;
  const type = draft.info.businessType;
  const presets = [...THEME_PRESETS].sort((a, b) => Number(b.suggestedFor.includes(type)) - Number(a.suggestedFor.includes(type)));
  const light = buildPalette(t.primaryColor, t.secondaryColor, false);
  const lowContrast = contrastRatio(t.primaryColor, light.bg) < 3;

  return (
    <>
      <div>
        <p className="mb-2 font-medium">Tema</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {presets.map((p) => {
            const active = t.presetId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setDraft((d) => ({ ...d, theme: applyPreset(d.theme, p), usingDefaultTheme: p.id === "padrao" && !d.assets.logo && !d.assets.cover && !d.assets.icon && !d.assets.gallery.length }))}
                aria-pressed={active}
                className={`flex min-h-16 items-center gap-3 rounded-xl border-2 p-3 text-left ${active ? "border-brand bg-brand-soft" : "border-line"}`}
              >
                <span className="flex shrink-0 -space-x-2" aria-hidden>
                  <span className="size-8 rounded-full border-2 border-white" style={{ background: p.theme.primaryColor }} />
                  <span className="size-8 rounded-full border-2 border-white" style={{ background: p.theme.secondaryColor }} />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">
                    {p.name}
                    {p.suggestedFor.includes(type) && p.id !== "padrao" && <span className="ml-1 text-xs font-normal text-brand-text">· sugerido</span>}
                  </span>
                  <span className="block text-sm text-muted">{p.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <ColorInput label="Cor principal" value={t.primaryColor} onChange={(primaryColor) => setTheme({ primaryColor })} />
        <ColorInput label="Cor secundária" value={t.secondaryColor} onChange={(secondaryColor) => setTheme({ secondaryColor })} />
      </div>
      {lowContrast && (
        <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">
          A cor principal está muito clara e pode ficar difícil de ver sobre o fundo. Os textos serão ajustados automaticamente, mas uma cor mais forte fica melhor.
        </p>
      )}

      <Choice<ButtonShape> label="Formato dos botões" value={t.buttonShape} onChange={(buttonShape) => setTheme({ buttonShape })} options={[["arredondado", "Arredondado"], ["pilula", "Pílula"], ["reto", "Reto"]]} />
      <Choice<ButtonFill> label="Estilo dos botões" value={t.buttonFill} onChange={(buttonFill) => setTheme({ buttonFill })} options={[["solido", "Cor sólida"], ["degrade", "Degradê"], ["contorno", "Contorno"]]} />
      <Choice<CardStyle> label="Cartões" value={t.cardStyle} onChange={(cardStyle) => setTheme({ cardStyle })} options={[["sombra", "Com sombra"], ["borda", "Com borda"], ["plano", "Plano"]]} />
      <Choice<FontStyle> label="Letras dos títulos" value={t.fontStyle} onChange={(fontStyle) => setTheme({ fontStyle })} options={[["moderna", "Moderna"], ["elegante", "Elegante"], ["marcante", "Marcante"]]} />
      <Choice<ColorMode>
        label="Modo inicial para os clientes"
        value={t.defaultMode}
        onChange={(defaultMode) => setTheme({ defaultMode })}
        options={[["automatico", "Igual ao celular"], ["claro", "Claro"], ["escuro", "Escuro"]]}
      />
      <p className="text-sm text-muted">O cliente sempre pode trocar entre claro e escuro. Suas cores são mantidas nos dois modos.</p>
    </>
  );
}
