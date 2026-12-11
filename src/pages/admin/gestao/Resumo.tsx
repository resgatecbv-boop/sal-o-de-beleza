import { AlertTriangle, CheckCircle2, Circle } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Button, ErrorState, LoadingState, StatCard } from "../../../components/ui";
import { db, select } from "../../../data/api";
import type { Agendamento, Produto, Resgate } from "../../../data/types";
import { brl, fmtDateTime, STATUS_AGENDAMENTO } from "../../../lib/format";
import { useLoad } from "../../../lib/useLoad";
import { PageHeader, useGestao } from "./GestaoLayout";

export function ResumoPage() {
  const { est, resumo } = useGestao();
  const base = `/painel/${est.slug}`;
  const { data, error, reload } = useLoad(
    () =>
      Promise.all([
        select<Agendamento[]>(
          db().from("agendamentos").select("*, clientes(nome, telefone, email), profissionais(nome)").eq("estabelecimento_id", est.id)
            .in("status", ["pendente", "confirmado"]).gte("inicio", new Date().toISOString()).order("inicio").limit(8),
        ),
        select<Produto[]>(db().from("produtos").select("*, produto_variacoes(*)").eq("estabelecimento_id", est.id).is("removido_em", null)),
        select<Resgate[]>(db().from("pontos_resgates").select("*, clientes(nome, telefone)").eq("estabelecimento_id", est.id).eq("status", "solicitado").order("criado_em")),
      ]),
    [est.id],
  );

  if (!resumo || !data) return error ? <ErrorState message={error} onRetry={reload} /> : <LoadingState label="Carregando resumo..." />;
  const [proximos, produtos, resgates] = data;
  const baixo = produtos.flatMap((p) => p.produto_variacoes.filter((v) => v.ativo && v.estoque <= p.estoque_minimo).map((v) => ({ p, v })));
  const passos = [
    { ok: resumo.configurado.profissionais, label: "Cadastrar profissionais (pode ser só você)", to: `${base}/configuracoes?aba=profissionais` },
    { ok: resumo.configurado.servicos, label: "Cadastrar serviços com duração e preço", to: `${base}/configuracoes?aba=servicos` },
    { ok: resumo.configurado.horarios, label: "Definir dias e horários de trabalho", to: `${base}/configuracoes?aba=horarios` },
  ];

  return (
    <>
      <PageHeader title="Resumo" text="Vendas, agenda, estoque e pontos em um só lugar." />

      {passos.some((p) => !p.ok) && (
        <div className="brand-card mb-6 p-5">
          <p className="brand-heading mb-2 text-lg font-semibold">Para os clientes agendarem pelo site</p>
          <ul className="space-y-1">
            {passos.map((p) => (
              <li key={p.label}>
                <Link to={p.to} className="flex min-h-11 items-center gap-3">
                  {p.ok ? <CheckCircle2 className="size-5 text-success" /> : <Circle className="size-5 text-muted" />}
                  <span className={p.ok ? "text-muted line-through" : "font-medium underline"}>{p.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Vendas hoje" value={brl(resumo.vendas_hoje)} />
        <StatCard label="Vendas no mês" value={brl(resumo.vendas_mes)} hint={`${resumo.pedidos_mes} pedido(s) pagos`} />
        <StatCard label="Pedidos aguardando pagamento" value={resumo.pedidos_aguardando} tone={resumo.pedidos_aguardando ? "aviso" : undefined} />
        <StatCard label="Atendimentos hoje" value={resumo.agendamentos_hoje} hint={resumo.agendamentos_pendentes ? `${resumo.agendamentos_pendentes} aguardando sua confirmação` : undefined} tone={resumo.agendamentos_pendentes ? "aviso" : undefined} />
        <StatCard label="Produtos com estoque baixo" value={resumo.estoque_baixo} tone={resumo.estoque_baixo ? "erro" : undefined} />
        <StatCard label="Clientes cadastrados" value={resumo.clientes} />
        <StatCard label="Pontos emitidos" value={resumo.pontos_emitidos} hint={`${resumo.resgates_pendentes} resgate(s) a entregar`} />
        <StatCard label="Mensagens com falha" value={resumo.notificacoes_falhas} hint={resumo.emails_pendentes ? `${resumo.emails_pendentes} e-mail(s) na fila` : undefined} tone={resumo.notificacoes_falhas ? "erro" : undefined} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <section className="brand-card p-5">
          <div className="mb-3 flex items-center">
            <h2 className="brand-heading flex-1 text-lg font-semibold">Próximos agendamentos</h2>
            <Link to={`${base}/agenda`}><Button variant="ghost">Ver agenda</Button></Link>
          </div>
          {proximos.length ? (
            <ul className="divide-y divide-line">
              {proximos.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{a.clientes?.nome} · {a.servico_nome}</p>
                    <p className="text-sm text-muted">{fmtDateTime(a.inicio)}{a.profissionais?.nome ? ` · ${a.profissionais.nome}` : ""}</p>
                  </div>
                  <Badge tone={STATUS_AGENDAMENTO[a.status].tone}>{STATUS_AGENDAMENTO[a.status].label}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">Nenhum agendamento futuro.</p>
          )}
        </section>

        <section className="brand-card p-5">
          <div className="mb-3 flex items-center">
            <h2 className="brand-heading flex-1 text-lg font-semibold">Estoque baixo</h2>
            <Link to={`${base}/produtos`}><Button variant="ghost">Ver produtos</Button></Link>
          </div>
          {baixo.length ? (
            <ul className="divide-y divide-line">
              {baixo.map(({ p, v }) => (
                <li key={v.id} className="flex items-center gap-2 py-2">
                  <AlertTriangle className="size-5 text-danger" aria-hidden />
                  <span className="flex-1">{p.nome}{v.nome !== "Único" ? ` — ${v.nome}` : ""}</span>
                  <span className="font-semibold">{v.estoque} un. (mín. {p.estoque_minimo})</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">Nenhum produto abaixo do estoque mínimo.</p>
          )}
        </section>

        {resgates.length > 0 && (
          <section className="brand-card p-5">
            <div className="mb-3 flex items-center">
              <h2 className="brand-heading flex-1 text-lg font-semibold">Prêmios a entregar</h2>
              <Link to={`${base}/pontos?aba=resgates`}><Button variant="ghost">Ver resgates</Button></Link>
            </div>
            <ul className="divide-y divide-line">
              {resgates.map((r) => (
                <li key={r.id} className="flex items-center gap-2 py-2">
                  <span className="flex-1">{r.clientes?.nome} · {r.premio_nome}</span>
                  <span className="font-mono font-bold">{r.codigo}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
