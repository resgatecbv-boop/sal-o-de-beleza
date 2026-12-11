import { Mail, MessageCircle, Monitor, Moon, Smartphone, Sun, Globe } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { bookingConfirmation } from "../branding/messages";
import { DEFAULT_ICON } from "../branding/pwa";
import type { Establishment } from "../branding/types";
import { BrandScope } from "./BrandScope";
import { BrandMark, EstablishmentHome } from "./EstablishmentView";

type Device = "computador" | "celular";
type View = "pagina" | "email" | "whatsapp" | "icone";

const DEVICE_SIZE: Record<Device, { w: number; h: number }> = {
  computador: { w: 1280, h: 800 },
  celular: { w: 390, h: 760 },
};

function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { v: T; label: string; icon: ReactNode }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl bg-surface-alt p-1">
      {options.map((o) => (
        <button
          key={o.v}
          role="radio"
          aria-checked={value === o.v}
          onClick={() => onChange(o.v)}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium ${value === o.v ? "bg-surface shadow text-ink" : "text-muted"}`}
        >
          {o.icon}
          <span className="hidden sm:inline">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Mostra a tela em tamanho real, reduzida para caber no espaço disponível. */
function ScaledFrame({ width, height, children, rounded }: { width: number; height: number; children: ReactNode; rounded: boolean }) {
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const update = () => setScale(Math.min(1, el.clientWidth / width));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={outer} className="w-full">
      <div
        className={`mx-auto overflow-hidden border-[6px] border-neutral-800 bg-neutral-800 shadow-xl ${rounded ? "rounded-[36px]" : "rounded-xl"}`}
        style={{ width: width * scale + 12, height: height * scale + 12 }}
      >
        <div style={{ width, height, transform: `scale(${scale})`, transformOrigin: "top left" }} className="overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Prévia das alterações ANTES de salvar. Recebe o rascunho, não o que está no
 * banco, e aplica a identidade só dentro da moldura (sem afetar o painel).
 */
export function BrandPreview({ draft }: { draft: Establishment }) {
  const [device, setDevice] = useState<Device>("celular");
  const [dark, setDark] = useState(draft.branding.theme.defaultMode === "escuro");
  const [view, setView] = useState<View>("pagina");
  useEffect(() => setDark(draft.branding.theme.defaultMode === "escuro"), [draft.branding.theme.defaultMode]);

  const size = DEVICE_SIZE[device];
  const msg = bookingConfirmation(draft.branding, {
    clientName: "Ana",
    service: "Corte",
    when: "sexta-feira, 12 de dezembro às 10:00",
    link: `${location.origin}/${draft.slug}/perfil`,
  });

  return (
    <section aria-label="Prévia" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Tela"
          value={view}
          onChange={setView}
          options={[
            { v: "pagina", label: "Página", icon: <Globe className="size-4" /> },
            { v: "email", label: "E-mail", icon: <Mail className="size-4" /> },
            { v: "whatsapp", label: "WhatsApp", icon: <MessageCircle className="size-4" /> },
            { v: "icone", label: "Ícone", icon: <Smartphone className="size-4" /> },
          ]}
        />
        {view === "pagina" && (
          <>
            <Segmented
              label="Dispositivo"
              value={device}
              onChange={setDevice}
              options={[
                { v: "celular", label: "Celular", icon: <Smartphone className="size-4" /> },
                { v: "computador", label: "Computador", icon: <Monitor className="size-4" /> },
              ]}
            />
            <Segmented
              label="Modo"
              value={dark ? "escuro" : "claro"}
              onChange={(v) => setDark(v === "escuro")}
              options={[
                { v: "claro", label: "Claro", icon: <Sun className="size-4" /> },
                { v: "escuro", label: "Escuro", icon: <Moon className="size-4" /> },
              ]}
            />
          </>
        )}
      </div>

      {view === "pagina" && (
        <ScaledFrame width={size.w} height={size.h} rounded={device === "celular"}>
          <BrandScope theme={draft.branding.theme} dark={dark} className="min-h-full">
            <div className="flex h-14 items-center gap-3 border-b border-line bg-surface px-4">
              <BrandMark est={draft} size={34} />
              <span className="brand-heading truncate font-semibold">{draft.branding.info.tradeName}</span>
            </div>
            <EstablishmentHome est={draft} />
          </BrandScope>
        </ScaledFrame>
      )}

      {view === "email" && (
        <div>
          <iframe title="Prévia do e-mail" srcDoc={msg.email} className="h-[620px] w-full rounded-xl border border-line bg-white" />
          <p className="mt-2 text-sm text-muted">
            Alguns programas de e-mail bloqueiam imagens enviadas pelo painel. Nesses casos, o nome da empresa aparece no lugar da logo.
          </p>
        </div>
      )}

      {view === "whatsapp" && (
        <div className="rounded-xl p-4" style={{ background: "#e5ddd5" }}>
          <div className="ml-auto max-w-xs rounded-lg rounded-tr-none bg-[#dcf8c6] p-3 text-sm whitespace-pre-wrap text-neutral-900 shadow">
            {msg.text.split(/(\*[^*]+\*)/).map((part, i) => (part.startsWith("*") ? <strong key={i}>{part.slice(1, -1)}</strong> : part))}
          </div>
          <p className="mt-3 text-sm text-neutral-700">Mensagens de WhatsApp não têm cores, mas levam o nome e os contatos da empresa.</p>
        </div>
      )}

      {view === "icone" && <HomeScreenPreview draft={draft} />}
    </section>
  );
}

/** Como o app aparece na tela inicial do celular depois de instalado. */
function HomeScreenPreview({ draft }: { draft: Establishment }) {
  const { icon, logo } = draft.branding.assets;
  const src = icon?.url ?? logo?.url ?? DEFAULT_ICON;
  const name = draft.branding.info.tradeName;
  return (
    <div>
      <div className="mx-auto grid w-72 grid-cols-4 gap-4 rounded-[32px] bg-gradient-to-b from-sky-700 to-indigo-900 p-6">
        {["#f59e0b", "#10b981", "#3b82f6"].map((c) => (
          <div key={c} className="flex flex-col items-center gap-1">
            <div className="size-12 rounded-2xl opacity-70" style={{ background: c }} />
            <div className="h-2 w-10 rounded bg-white/40" />
          </div>
        ))}
        <div className="flex flex-col items-center gap-1">
          <img src={src} alt="" className="size-12 rounded-2xl bg-white object-cover shadow-lg" />
          <span className="w-16 truncate text-center text-[11px] text-white">{name}</span>
        </div>
      </div>
      <p className="mt-3 text-center text-sm text-muted">
        {icon ? "Ícone do aplicativo enviado por você." : logo ? "Sem ícone: usamos a logo. Envie um ícone quadrado para ficar melhor." : "Sem ícone nem logo: usamos o ícone padrão."}
      </p>
    </div>
  );
}
