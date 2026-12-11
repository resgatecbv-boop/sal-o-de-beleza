import { CalendarPlus, Clock, AtSign, Globe, Share2, Mail, MapPin, MessageCircle, Phone, User } from "lucide-react";
import { BUSINESS_TYPES } from "../branding/defaults";
import type { Establishment } from "../branding/types";

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((w) => w.length > 2 || /^[A-Z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Logo da empresa; sem logo, mostra as iniciais nas cores da marca. */
export function BrandMark({ est, size = 48 }: { est: Establishment; size?: number }) {
  const { logo } = est.branding.assets;
  const name = est.branding.info.tradeName;
  if (logo)
    return (
      <img
        src={logo.url}
        alt={`Logo de ${name}`}
        style={{ height: size, maxWidth: size * 3.5 }}
        className="w-auto rounded-lg object-contain"
      />
    );
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className="brand-heading grid shrink-0 place-items-center rounded-btn bg-brand font-bold text-on-brand"
    >
      {initials(name) || "•"}
    </span>
  );
}

function whatsappLink(n: string) {
  const digits = n.replace(/\D/g, "");
  return `https://wa.me/${digits.startsWith("55") ? digits : `55${digits}`}`;
}

/**
 * Página pública do estabelecimento. Usa container queries (@container) em vez
 * de media queries para que a mesma tela funcione na prévia de celular e de
 * computador dentro do painel.
 */
export interface ServiceSummary {
  id: string;
  name: string;
  minutes: number;
  price: number;
}

/** `services` undefined = ainda carregando (ou prévia sem dados). */
export function EstablishmentHome({ est, onBook, services }: { est: Establishment; onBook?: () => void; services?: ServiceSummary[] }) {
  const { info, assets } = est.branding;
  const type = BUSINESS_TYPES[info.businessType];

  return (
    <div className="@container">
      {/* Capa */}
      <div className="relative">
        {assets.cover ? (
          <img src={assets.cover.url} alt={assets.cover.alt ?? `Capa de ${info.tradeName}`} className="h-44 w-full object-cover @2xl:h-72" />
        ) : (
          <div
            className="h-36 w-full @2xl:h-56"
            style={{ background: "linear-gradient(135deg, var(--b-primary), var(--b-secondary))" }}
            aria-hidden
          />
        )}
      </div>

      <div className="mx-auto max-w-5xl px-4 @2xl:px-8">
        <div className="brand-card relative -mt-12 flex flex-col gap-4 p-5 @2xl:-mt-16 @2xl:flex-row @2xl:items-center @2xl:p-8">
          <BrandMark est={est} size={64} />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted">
              {type.emoji} {type.label}
            </p>
            <h1 className="brand-heading text-2xl font-bold @2xl:text-3xl">{info.tradeName}</h1>
            {info.showOwnerPublicly && info.ownerName && (
              <p className="mt-1 flex items-center gap-1.5 text-muted">
                <User className="size-4" aria-hidden /> Responsável: {info.ownerName}
              </p>
            )}
            {info.description && <p className="mt-2 max-w-prose">{info.description}</p>}
          </div>
          <button onClick={onBook} className="brand-btn inline-flex min-h-14 items-center justify-center gap-2 px-6 text-lg font-semibold @2xl:self-center">
            <CalendarPlus className="size-5" aria-hidden /> Agendar horário
          </button>
        </div>

        <div className="mt-6 grid gap-6 pb-10 @2xl:grid-cols-[1fr_320px]">
          <section>
            <h2 className="brand-heading mb-3 text-xl font-semibold">Serviços</h2>
            {services === undefined ? (
              <p className="text-muted">Os {type.service}s cadastrados aparecem aqui.</p>
            ) : services.length ? (
              <ul className="grid gap-3 @lg:grid-cols-2">
                {services.slice(0, 6).map((s) => (
                  <li key={s.id} className="brand-card flex items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-semibold">{s.name}</p>
                      <p className="flex items-center gap-1 text-sm text-muted">
                        <Clock className="size-4" aria-hidden /> {s.minutes} min
                      </p>
                    </div>
                    <span className="font-semibold text-brand-text">{s.price ? brl(s.price) : "A combinar"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">Nenhum {type.service} cadastrado ainda.</p>
            )}

            {assets.gallery.length > 0 && (
              <>
                <h2 className="brand-heading mt-8 mb-3 text-xl font-semibold">Fotos</h2>
                <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-3">
                  {assets.gallery.map((g, i) => (
                    <img key={i} src={g.url} alt={g.alt ?? `Foto ${i + 1} de ${info.tradeName}`} className="aspect-[4/3] w-full rounded-card object-cover" loading="lazy" />
                  ))}
                </div>
              </>
            )}
          </section>

          <aside className="brand-card h-fit p-5">
            <h2 className="brand-heading mb-3 text-lg font-semibold">Contato</h2>
            <ul className="space-y-1">
              {info.address && (
                <li className="flex gap-3 py-2">
                  <MapPin className="mt-0.5 size-5 shrink-0 text-brand-text" aria-hidden /> {info.address}
                </li>
              )}
              {info.phone && (
                <li>
                  <a className="flex min-h-11 items-center gap-3" href={`tel:${info.phone.replace(/\D/g, "")}`}>
                    <Phone className="size-5 text-brand-text" aria-hidden /> {info.phone}
                  </a>
                </li>
              )}
              {info.whatsapp && (
                <li>
                  <a className="flex min-h-11 items-center gap-3" href={whatsappLink(info.whatsapp)} target="_blank" rel="noreferrer">
                    <MessageCircle className="size-5 text-brand-text" aria-hidden /> WhatsApp {info.whatsapp}
                  </a>
                </li>
              )}
              {info.email && (
                <li>
                  <a className="flex min-h-11 items-center gap-3 break-all" href={`mailto:${info.email}`}>
                    <Mail className="size-5 shrink-0 text-brand-text" aria-hidden /> {info.email}
                  </a>
                </li>
              )}
              {info.social.instagram && (
                <li>
                  <a
                    className="flex min-h-11 items-center gap-3"
                    href={`https://instagram.com/${info.social.instagram.replace(/^@/, "")}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <AtSign className="size-5 text-brand-text" aria-hidden /> {info.social.instagram}
                  </a>
                </li>
              )}
              {(
                [
                  ["facebook", "Facebook", (v: string) => (/^https?:/.test(v) ? v : `https://facebook.com/${v.replace(/^@/, "")}`)],
                  ["tiktok", "TikTok", (v: string) => (/^https?:/.test(v) ? v : `https://www.tiktok.com/@${v.replace(/^@/, "")}`)],
                  ["site", "Site", (v: string) => (/^https?:/.test(v) ? v : `https://${v}`)],
                ] as const
              ).map(([key, label, toUrl]) => {
                const value = info.social[key]?.trim();
                if (!value) return null;
                const Icon = key === "site" ? Globe : Share2;
                return (
                  <li key={key}>
                    <a className="flex min-h-11 items-center gap-3 break-all" href={toUrl(value)} target="_blank" rel="noreferrer">
                      <Icon className="size-5 shrink-0 text-brand-text" aria-hidden /> {key === "site" ? value.replace(/^https?:\/\//, "") : `${label}: ${value}`}
                    </a>
                  </li>
                );
              })}
            </ul>
            {!info.address && !info.phone && !info.whatsapp && !info.email && !Object.values(info.social).some((v) => v?.trim()) && (
              <p className="text-muted">Contatos ainda não informados.</p>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
