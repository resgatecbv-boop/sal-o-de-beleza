import { CalendarPlus, Home, Moon, ShoppingBag, Sun, User } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useOutletContext, useParams } from "react-router-dom";
import { buildPalette } from "../../branding/color";
import { applyPwaBranding } from "../../branding/pwa";
import type { Establishment } from "../../branding/types";
import { BrandScope, useResolvedDark, useVisitorColorMode } from "../../components/BrandScope";
import { BrandMark } from "../../components/EstablishmentView";
import { Button, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import { repository } from "../../data";
import { defaultTheme } from "../../branding/defaults";
import { ClienteProvider } from "./clienteContext";

export function useEstablishment() {
  return useOutletContext<{ est: Establishment }>();
}

type State = { status: "carregando" } | { status: "erro"; message: string } | { status: "nao-encontrado" } | { status: "ok"; est: Establishment };

export function useEstablishmentBySlug(slug: string | undefined, forEditing = false) {
  const [state, setState] = useState<State>({ status: "carregando" });
  const load = useCallback(() => {
    if (!slug) return;
    setState({ status: "carregando" });
    (forEditing ? repository.getForEditing(slug) : repository.getBySlug(slug))
      .then((est) => setState(est ? { status: "ok", est } : { status: "nao-encontrado" }))
      .catch((e) => setState({ status: "erro", message: e instanceof Error && e.message ? e.message : "Não conseguimos carregar esta página. Verifique sua internet." }));
  }, [slug, forEditing]);
  useEffect(load, [load]);
  return [state, load, setState] as const;
}

/** Moldura das páginas do cliente: aplica a identidade e a PWA do estabelecimento. */
export function PublicLayout() {
  const { slug } = useParams();
  const [state, reload] = useEstablishmentBySlug(slug);

  if (state.status !== "ok") {
    return (
      <BrandScope theme={defaultTheme()} dark={false} className="min-h-dvh p-4">
        {state.status === "carregando" && <LoadingState label="Carregando estabelecimento..." />}
        {state.status === "erro" && <ErrorState message={state.message} onRetry={reload} />}
        {state.status === "nao-encontrado" && (
          <div className="mx-auto mt-16 max-w-md">
            <EmptyState
              title="Estabelecimento não encontrado"
              message="Confira se o endereço está correto."
              action={
                <Link to="/">
                  <Button variant="outline">Ver estabelecimentos</Button>
                </Link>
              }
            />
          </div>
        )}
      </BrandScope>
    );
  }
  return <BrandedShell est={state.est} />;
}

function BrandedShell({ est }: { est: Establishment }) {
  const [mode, setMode] = useVisitorColorMode(est.id, est.branding.theme.defaultMode);
  const dark = useResolvedDark(mode);

  useEffect(() => {
    const pal = buildPalette(est.branding.theme.primaryColor, est.branding.theme.secondaryColor, dark);
    return applyPwaBranding(est, pal.primary);
  }, [est, dark]);

  const base = `/${est.slug}`;
  const tabs = [
    { to: base, label: "Início", icon: Home, end: true },
    { to: `${base}/agendar`, label: "Agendar", icon: CalendarPlus },
    { to: `${base}/loja`, label: "Loja", icon: ShoppingBag },
    { to: `${base}/perfil`, label: "Meu perfil", icon: User },
  ];

  return (
    <BrandScope theme={est.branding.theme} dark={dark} className="min-h-dvh pb-24 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4">
          <Link to={base} className="flex min-w-0 items-center gap-3">
            <BrandMark est={est} size={40} />
            <span className="brand-heading truncate text-lg font-semibold">{est.branding.info.tradeName}</span>
          </Link>
          <nav className="ml-auto hidden gap-1 md:flex" aria-label="Menu principal">
            {tabs.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  `inline-flex min-h-11 items-center rounded-btn px-4 font-medium ${isActive ? "bg-brand-soft text-brand-text" : "hover:bg-surface-alt"}`
                }
              >
                {t.label}
              </NavLink>
            ))}
          </nav>
          <button
            onClick={() => setMode(dark ? "claro" : "escuro")}
            className="ml-auto grid size-12 place-items-center rounded-full hover:bg-surface-alt md:ml-2"
            aria-label={dark ? "Usar modo claro" : "Usar modo escuro"}
            title={dark ? "Modo claro" : "Modo escuro"}
          >
            {dark ? <Sun className="size-6" /> : <Moon className="size-6" />}
          </button>
        </div>
      </header>

      <ClienteProvider est={est}>
        <Outlet context={{ est }} />
        <footer className="mx-auto max-w-5xl px-4 pt-4 pb-8 text-center text-sm text-muted">
          <Link to={`${base}/termos`} className="underline">Termos de uso e privacidade</Link>
        </footer>
      </ClienteProvider>

      {/* Navegação inferior com botões grandes no celular */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-surface md:hidden" aria-label="Menu principal">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) =>
              `flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${isActive ? "text-brand-text" : "text-muted"}`
            }
          >
            <t.icon className="size-6" aria-hidden />
            {t.label}
          </NavLink>
        ))}
      </nav>
    </BrandScope>
  );
}
