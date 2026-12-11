import { ArrowLeft, Bell, CalendarDays, ExternalLink, LayoutDashboard, MessageSquare, Package, Palette, Settings, ShoppingCart, Star, Users } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useOutletContext, useParams } from "react-router-dom";
import { defaultTheme } from "../../../branding/defaults";
import type { Establishment } from "../../../branding/types";
import { BrandScope } from "../../../components/BrandScope";
import { BrandMark } from "../../../components/EstablishmentView";
import { Button, EmptyState, ErrorState, LoadingState } from "../../../components/ui";
import { errorMessage, rpc, select, db } from "../../../data/api";
import { SignOutButton } from "../../../data/auth";
import { supabase } from "../../../data/supabase";
import type { Notificacao, ResumoPainel } from "../../../data/types";
import { fmtDateTime } from "../../../lib/format";
import { useEstablishmentBySlug } from "../../public/PublicLayout";

interface GestaoCtx {
  est: Establishment;
  resumo: ResumoPainel | null;
  reloadResumo: () => void;
}

export function useGestao() {
  return useOutletContext<GestaoCtx>();
}

/** Painel de gestão de um estabelecimento (somente a equipe dele). */
export function GestaoLayout() {
  const { slug } = useParams();
  const [state, reload] = useEstablishmentBySlug(slug, true);

  if (state.status === "carregando")
    return (
      <BrandScope theme={defaultTheme()} dark={false} className="min-h-dvh">
        <LoadingState label="Carregando painel..." />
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
  return <Shell est={state.est} />;
}

function Shell({ est }: { est: Establishment }) {
  const [resumo, setResumo] = useState<ResumoPainel | null>(null);
  const [showAvisos, setShowAvisos] = useState(false);
  const reloadResumo = useCallback(() => {
    if (!supabase) return;
    rpc<ResumoPainel>("resumo_painel", { p_est: est.id }).then(setResumo).catch(() => setResumo(null));
  }, [est.id]);
  useEffect(() => {
    reloadResumo();
    const t = setInterval(reloadResumo, 60_000);
    return () => clearInterval(t);
  }, [reloadResumo]);

  const base = `/painel/${est.slug}`;
  const links: { to: string; label: string; icon: typeof Bell; end?: boolean; badge?: number }[] = [
    { to: base, label: "Resumo", icon: LayoutDashboard, end: true },
    { to: `${base}/agenda`, label: "Agenda", icon: CalendarDays, badge: resumo?.agendamentos_pendentes },
    { to: `${base}/pedidos`, label: "Pedidos", icon: ShoppingCart, badge: resumo?.pedidos_aguardando },
    { to: `${base}/produtos`, label: "Produtos e estoque", icon: Package, badge: resumo?.estoque_baixo },
    { to: `${base}/clientes`, label: "Clientes", icon: Users },
    { to: `${base}/pontos`, label: "Pontos e prêmios", icon: Star, badge: resumo?.resgates_pendentes },
    { to: `${base}/mensagens`, label: "Mensagens", icon: MessageSquare, badge: resumo?.notificacoes_falhas },
    { to: `${base}/configuracoes`, label: "Horários e serviços", icon: Settings },
    { to: `${base}/identidade`, label: "Identidade visual", icon: Palette },
  ];

  return (
    <BrandScope theme={est.branding.theme} dark={false} className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
          <Link to="/painel" className="grid size-11 place-items-center rounded-full hover:bg-surface-alt" aria-label="Meus estabelecimentos">
            <ArrowLeft className="size-5" />
          </Link>
          <BrandMark est={est} size={36} />
          <div className="min-w-0 flex-1">
            <p className="brand-heading truncate font-semibold">{est.branding.info.tradeName}</p>
            <p className="text-xs text-muted">Painel do proprietário</p>
          </div>
          <button onClick={() => setShowAvisos(true)} className="relative grid size-11 place-items-center rounded-full hover:bg-surface-alt" aria-label="Avisos">
            <Bell className="size-6" />
            {!!resumo?.avisos_nao_lidos && (
              <span className="absolute top-1 right-1 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-xs font-bold text-white">{resumo.avisos_nao_lidos}</span>
            )}
          </button>
          <Link to={`/${est.slug}`} target="_blank" className="hidden sm:block">
            <Button variant="outline" icon={<ExternalLink className="size-5" />}>Ver site</Button>
          </Link>
          <div className="hidden sm:block"><SignOutButton /></div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-4 pb-2 lg:hidden" aria-label="Seções do painel">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `inline-flex min-h-11 shrink-0 items-center gap-2 rounded-btn px-3 text-sm font-medium ${isActive ? "bg-brand text-on-brand" : "bg-surface-alt"}`}>
              {l.label}
              {!!l.badge && <span className="rounded-full bg-danger px-1.5 text-xs font-bold text-white">{l.badge}</span>}
            </NavLink>
          ))}
        </nav>
      </header>
      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6">
        <nav className="hidden w-56 shrink-0 lg:block" aria-label="Seções do painel">
          <ul className="sticky top-24 space-y-1">
            {links.map((l) => (
              <li key={l.to}>
                <NavLink to={l.to} end={l.end} className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-btn px-3 font-medium ${isActive ? "bg-brand-soft text-brand-text" : "hover:bg-surface-alt"}`}>
                  <l.icon className="size-5" aria-hidden />
                  <span className="flex-1">{l.label}</span>
                  {!!l.badge && <span className="rounded-full bg-danger px-1.5 text-xs font-bold text-white">{l.badge}</span>}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <main className="min-w-0 flex-1">
          {supabase ? (
            <Outlet context={{ est, resumo, reloadResumo } satisfies GestaoCtx} />
          ) : (
            <EmptyState title="Banco de dados não configurado" message="Agenda, loja, pontos e mensagens precisam do Supabase. Veja o passo a passo no README." />
          )}
        </main>
      </div>
      {showAvisos && <AvisosDrawer estId={est.id} onClose={() => { setShowAvisos(false); reloadResumo(); }} />}
    </BrandScope>
  );
}

function AvisosDrawer({ estId, onClose }: { estId: string; onClose: () => void }) {
  const [list, setList] = useState<Notificacao[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    select<Notificacao[]>(
      db().from("notificacoes").select("*").eq("estabelecimento_id", estId).eq("destinatario", "proprietario").eq("canal", "sistema").eq("status", "enviada").order("enviada_em", { ascending: false }).limit(50),
    )
      .then((l) => {
        setList(l);
        if (l.some((n) => !n.lida_em)) rpc("marcar_notificacoes_lidas", { p_est: estId }).catch(() => {});
      })
      .catch((e) => setError(errorMessage(e)));
  }, [estId]);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <aside role="dialog" aria-label="Avisos" className="h-full w-full max-w-md overflow-y-auto bg-surface p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center">
          <h2 className="brand-heading flex-1 text-xl font-semibold">Avisos</h2>
          <Button variant="ghost" onClick={onClose}>Fechar</Button>
        </div>
        {error ? <ErrorState message={error} /> : !list ? <LoadingState /> : list.length ? (
          <ul className="space-y-2">
            {list.map((n) => (
              <li key={n.id} className={`rounded-card border border-line p-3 ${n.lida_em ? "" : "bg-brand-soft"}`}>
                <p className="font-semibold">{n.titulo}</p>
                <p className="text-sm">{n.mensagem}</p>
                <p className="text-xs text-muted">{fmtDateTime(n.enviada_em ?? n.criado_em)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Nenhum aviso ainda" message="Novos agendamentos, pedidos, estoque baixo e prêmios aparecem aqui." />
        )}
      </aside>
    </div>
  );
}

export function PageHeader({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="brand-heading text-2xl font-bold">{title}</h1>
        {text && <p className="text-muted">{text}</p>}
      </div>
      {action}
    </div>
  );
}
