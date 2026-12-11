import { Bell, CalendarClock, Gift, Star, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { useLoad } from "../../lib/useLoad";
import { Link, useSearchParams } from "react-router-dom";
import { BrandMark } from "../../components/EstablishmentView";
import { Badge, Button, EmptyState, ErrorState, Field, LoadingState, Modal, Tabs } from "../../components/ui";
import { db, errorMessage, newKey, rpc, select } from "../../data/api";
import { SignOutButton } from "../../data/auth";
import type { Agendamento, Meta, MovimentoPontos, Notificacao, Pedido, Premio, Resgate } from "../../data/types";
import { brl, fmtDate, fmtDateTime, fmtLongDay, fmtTime, STATUS_AGENDAMENTO, STATUS_PEDIDO, TIPO_PONTOS } from "../../lib/format";
import { CadastroClienteForm } from "./CadastroCliente";
import { ClientGate, useCliente } from "./clienteContext";

type Aba = "agendamentos" | "pedidos" | "pontos" | "avisos" | "dados";

export function ClientProfilePage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-6">
      <ClientGate motivo="para ver seus agendamentos, pedidos e pontos">
        <Profile />
      </ClientGate>
    </main>
  );
}

function Profile() {
  const { est, cliente, session, setCliente } = useCliente();
  const [params, setParams] = useSearchParams();
  const aba = (params.get("aba") as Aba) || "agendamentos";
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!cliente) return;
    // Entrega lembretes que chegaram na hora e conta os avisos não lidos.
    rpc("processar_pendencias", {})
      .catch(() => {})
      .then(() =>
        db()
          .from("notificacoes")
          .select("id", { count: "exact", head: true })
          .eq("cliente_id", cliente.id)
          .eq("destinatario", "cliente")
          .eq("canal", "sistema")
          .eq("status", "enviada")
          .is("lida_em", null),
      )
      .then((r) => setUnread(r?.count ?? 0));
  }, [cliente]);

  if (!cliente) return null;
  return (
    <>
      <div className="brand-card mb-5 flex items-center gap-4 p-5">
        <span className="brand-heading grid size-16 shrink-0 place-items-center rounded-full bg-brand-soft text-2xl font-bold text-brand-text">
          {cliente.nome.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="brand-heading truncate text-xl font-bold">Olá, {cliente.nome.split(" ")[0]}</h1>
          <p className="truncate text-muted">Cliente de {est.branding.info.tradeName}</p>
        </div>
        <BrandMark est={est} size={40} />
      </div>
      <Tabs<Aba>
        label="Seções do perfil"
        value={aba}
        onChange={(t) => setParams({ aba: t }, { replace: true })}
        tabs={[
          { id: "agendamentos", label: "Agendamentos" },
          { id: "pedidos", label: "Compras" },
          { id: "pontos", label: "Pontos" },
          { id: "avisos", label: "Avisos", badge: unread },
          { id: "dados", label: "Meus dados" },
        ]}
      />
      {aba === "agendamentos" && <MeusAgendamentos />}
      {aba === "pedidos" && <MeusPedidos />}
      {aba === "pontos" && <MeusPontos />}
      {aba === "avisos" && <MeusAvisos onRead={() => setUnread(0)} />}
      {aba === "dados" && <CadastroClienteForm novo={false} email={session?.user.email ?? ""} cliente={cliente} onSaved={setCliente} />}
      <div className="mt-8">
        <SignOutButton full />
      </div>
    </>
  );
}

function MeusAgendamentos() {
  const { est, cliente, config } = useCliente();
  const { data, error, reload } = useLoad(() =>
    select<Agendamento[]>(
      db().from("agendamentos").select("*, profissionais(nome)").eq("cliente_id", cliente!.id).in("status", ["pendente", "confirmado", "concluido", "faltou", "cancelado"]).order("inicio", { ascending: false }).limit(100),
    ),
  );
  const [cancel, setCancel] = useState<Agendamento | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  const now = Date.now();
  const proximos = data.filter((a) => ["pendente", "confirmado"].includes(a.status) && new Date(a.inicio).getTime() > now).reverse();
  const historico = data.filter((a) => !proximos.includes(a));
  const podeMexer = (a: Agendamento) => new Date(a.inicio).getTime() - now > (config?.cancelar_ate_horas ?? 0) * 3600_000;

  return (
    <>
      <h2 className="brand-heading mb-3 text-lg font-semibold">Próximos horários</h2>
      {proximos.length ? (
        <ul className="space-y-3">
          {proximos.map((a) => (
            <li key={a.id} className="brand-card border-l-4 p-4" style={{ borderLeftColor: "var(--b-primary)" }}>
              <div className="flex flex-wrap items-center gap-2">
                <p className="flex-1 font-semibold">{a.servico_nome}</p>
                <Badge tone={STATUS_AGENDAMENTO[a.status].tone}>{STATUS_AGENDAMENTO[a.status].label}</Badge>
              </div>
              <p className="text-muted">
                {fmtLongDay(a.inicio)} às {fmtTime(a.inicio)}
                {a.profissionais?.nome ? ` · ${a.profissionais.nome}` : ""}
              </p>
              {podeMexer(a) ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Link to={`/${est.slug}/agendar?remarcar=${a.id}&servico=${a.servico_id}`}>
                    <Button full variant="outline">Remarcar</Button>
                  </Link>
                  <Button variant="danger" onClick={() => setCancel(a)}>Cancelar</Button>
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted">Para cancelar ou remarcar agora, fale com o estabelecimento.</p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Nenhum horário marcado" action={<Link to={`/${est.slug}/agendar`}><Button>Agendar agora</Button></Link>} />
      )}
      <h2 className="brand-heading mt-6 mb-3 text-lg font-semibold">Histórico</h2>
      {historico.length ? (
        <ul className="space-y-2">
          {historico.map((a) => (
            <li key={a.id} className="brand-card flex flex-wrap items-center gap-2 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{a.servico_nome}</p>
                <p className="text-sm text-muted">{fmtDateTime(a.inicio)}</p>
              </div>
              <Badge tone={STATUS_AGENDAMENTO[a.status].tone}>{STATUS_AGENDAMENTO[a.status].label}</Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">Seus atendimentos anteriores aparecem aqui.</p>
      )}
      {cancel && <CancelModal ag={cancel} onClose={() => setCancel(null)} onDone={() => { setCancel(null); reload(); }} />}
    </>
  );
}

function CancelModal({ ag, onClose, onDone }: { ag: Agendamento; onClose: () => void; onDone: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal title="Cancelar horário?" onClose={onClose}>
      <p className="mb-3">
        {ag.servico_nome} — <span>{fmtLongDay(ag.inicio)}</span> às {fmtTime(ag.inicio)}. O horário fica livre para outras pessoas.
      </p>
      <Field label="Motivo (opcional)" value={motivo} maxLength={200} onChange={(e) => setMotivo(e.target.value)} />
      {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onClose}>Manter</Button>
        <Button
          variant="danger"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await rpc("cancelar_agendamento", { p_ag: ag.id, p_motivo: motivo }, "Não foi possível cancelar.");
              onDone();
            } catch (e) {
              setError(errorMessage(e));
              setBusy(false);
            }
          }}
        >
          Cancelar horário
        </Button>
      </div>
    </Modal>
  );
}

function MeusPedidos() {
  const { est, cliente, config } = useCliente();
  const { data, error, reload } = useLoad(() =>
    select<Pedido[]>(db().from("pedidos").select("*, pedido_itens(*)").eq("cliente_id", cliente!.id).order("criado_em", { ascending: false }).limit(50)),
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  if (!data.length)
    return <EmptyState title="Você ainda não fez compras" action={<Link to={`/${est.slug}/loja`}><Button>Ver a loja</Button></Link>} />;
  return (
    <ul className="space-y-3">
      {msg && <p role="alert" className="text-danger">{msg}</p>}
      {data.map((p) => (
        <li key={p.id} className="brand-card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex-1 font-semibold">Pedido #{p.numero}</p>
            <Badge tone={STATUS_PEDIDO[p.status].tone}>{STATUS_PEDIDO[p.status].label}</Badge>
          </div>
          <p className="text-sm text-muted">{fmtDateTime(p.criado_em)}</p>
          <ul className="my-2 text-sm">
            {p.pedido_itens?.map((i) => (
              <li key={i.id}>
                {i.quantidade}× {i.descricao} — {brl(i.preco_unitario * i.quantidade)}
              </li>
            ))}
          </ul>
          <p className="font-bold">Total: {brl(p.total)}</p>
          {p.status === "aguardando_pagamento" && (
            <>
              <p className="mt-2 text-sm">Reservado até {fmtDateTime(p.reserva_expira_em)}.</p>
              {config?.instrucoes_pagamento && <p className="mt-1 text-sm whitespace-pre-line text-muted">{config.instrucoes_pagamento}</p>}
              <Button
                variant="danger"
                className="mt-3"
                loading={busy === p.id}
                onClick={async () => {
                  setBusy(p.id);
                  setMsg(null);
                  try {
                    await rpc("cancelar_pedido", { p_pedido: p.id, p_motivo: "Cancelado pelo cliente" }, "Não foi possível cancelar.");
                    reload();
                  } catch (e) {
                    setMsg(errorMessage(e));
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                Cancelar pedido
              </Button>
            </>
          )}
          {p.motivo_cancelamento && p.status !== "confirmado" && <p className="mt-1 text-sm text-muted">{p.motivo_cancelamento}</p>}
        </li>
      ))}
    </ul>
  );
}

function MeusPontos() {
  const { est, cliente, config } = useCliente();
  const { data, error, reload } = useLoad(() =>
    Promise.all([
      rpc<number>("meu_saldo_pontos", { p_est: est.id }),
      select<Premio[]>(db().from("pontos_premios").select("*").eq("estabelecimento_id", est.id).eq("ativo", true).order("custo_pontos")),
      select<Meta[]>(db().from("pontos_metas").select("*").eq("estabelecimento_id", est.id).eq("ativo", true).order("pontos")),
      select<MovimentoPontos[]>(db().from("pontos_movimentos").select("*").eq("cliente_id", cliente!.id).order("id", { ascending: false }).limit(100)),
      select<Resgate[]>(db().from("pontos_resgates").select("*").eq("cliente_id", cliente!.id).order("criado_em", { ascending: false })),
    ]),
  );
  const [confirm, setConfirm] = useState<Premio | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  const [saldo, premios, metas, extrato, resgates] = data;
  if (!config?.pontos_ativo && !extrato.length)
    return <EmptyState title="Programa de pontos" message={`${est.branding.info.tradeName} ainda não ativou o programa de pontos.`} />;
  const proxima = metas.find((m) => m.pontos > saldo);

  return (
    <div className="space-y-6">
      <div className="brand-card flex items-center gap-4 p-5">
        <Star className="size-10 shrink-0 text-brand-text" aria-hidden />
        <div className="flex-1">
          <p className="text-muted">Seu saldo</p>
          <p className="brand-heading text-3xl font-bold">{saldo} pontos</p>
          {config?.pontos_ativo && (
            <p className="text-sm text-muted">
              {Number(config.pontos_por_real) > 0 && `${Number(config.pontos_por_real)} ponto(s) por real gasto`}
              {config.pontos_por_compra > 0 && ` + ${config.pontos_por_compra} por compra ou atendimento`}
              {config.pontos_validade_dias ? `. Valem por ${config.pontos_validade_dias} dias.` : "."}
            </p>
          )}
        </div>
      </div>

      {proxima && (
        <div className="brand-card p-5">
          <p className="flex items-center gap-2 font-semibold"><Trophy className="size-5 text-brand-text" aria-hidden /> Próxima meta: {proxima.nome}</p>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-surface-alt" role="progressbar" aria-valuemin={0} aria-valuemax={proxima.pontos} aria-valuenow={saldo}>
            <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (saldo / proxima.pontos) * 100)}%` }} />
          </div>
          <p className="mt-1 text-sm text-muted">Faltam {proxima.pontos - saldo} pontos.</p>
        </div>
      )}

      <section>
        <h2 className="brand-heading mb-3 text-lg font-semibold">Benefícios disponíveis</h2>
        {premios.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {premios.map((p) => {
              const esgotado = p.quantidade_disponivel === 0;
              const pode = saldo >= p.custo_pontos && saldo >= (config?.pontos_resgate_minimo ?? 0) && !esgotado && !!config?.pontos_ativo;
              return (
                <li key={p.id} className="brand-card flex flex-col gap-2 p-4">
                  <p className="flex items-center gap-2 font-semibold"><Gift className="size-5 text-brand-text" aria-hidden /> {p.nome}</p>
                  {p.descricao && <p className="text-sm text-muted">{p.descricao}</p>}
                  <p className="font-bold text-brand-text">{p.custo_pontos} pontos</p>
                  <Button disabled={!pode} onClick={() => setConfirm(p)} className="mt-auto">
                    {esgotado ? "Esgotado" : pode ? "Resgatar" : `Faltam ${Math.max(0, p.custo_pontos - saldo)} pontos`}
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-muted">Nenhum benefício cadastrado ainda.</p>
        )}
        {config?.pontos_regras && <p className="mt-3 text-sm whitespace-pre-line text-muted">{config.pontos_regras}</p>}
      </section>

      {resgates.length > 0 && (
        <section>
          <h2 className="brand-heading mb-3 text-lg font-semibold">Meus resgates</h2>
          <ul className="space-y-2">
            {resgates.map((r) => (
              <li key={r.id} className="brand-card flex flex-wrap items-center gap-2 p-3">
                <div className="flex-1">
                  <p className="font-medium">{r.premio_nome}</p>
                  <p className="text-sm text-muted">{fmtDate(r.criado_em)} · {r.pontos} pontos</p>
                </div>
                {r.status === "solicitado" ? (
                  <span className="rounded-lg bg-brand-soft px-3 py-1 font-mono text-lg font-bold tracking-widest text-brand-text" aria-label={`Código ${r.codigo}`}>{r.codigo}</span>
                ) : (
                  <Badge tone={r.status === "entregue" ? "ok" : "neutro"}>{r.status === "entregue" ? "Entregue" : "Cancelado"}</Badge>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-muted">Mostre o código no estabelecimento para receber o benefício.</p>
        </section>
      )}

      <section>
        <h2 className="brand-heading mb-3 text-lg font-semibold">Extrato</h2>
        {extrato.length ? (
          <ul className="brand-card divide-y divide-line">
            {extrato.map((m) => (
              <li key={m.id} className="flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{m.descricao}</p>
                  <p className="text-sm text-muted">
                    {fmtDate(m.criado_em)} · {TIPO_PONTOS[m.tipo]}
                    {m.tipo === "credito" && m.expira_em ? ` · vence em ${fmtDate(m.expira_em)}` : ""}
                  </p>
                </div>
                <span className={`font-bold ${m.pontos > 0 ? "text-success" : "text-danger"}`}>{m.pontos > 0 ? `+${m.pontos}` : m.pontos}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">Você ganha pontos quando uma compra ou atendimento é confirmado.</p>
        )}
      </section>

      {confirm && <RedeemModal premio={confirm} onClose={() => setConfirm(null)} onDone={() => { setConfirm(null); reload(); }} />}
    </div>
  );
}

function RedeemModal({ premio, onClose, onDone }: { premio: Premio; onClose: () => void; onDone: () => void }) {
  const [key] = useState(newKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  return (
    <Modal title={code ? "Resgate confirmado!" : "Resgatar benefício?"} onClose={code ? onDone : onClose}>
      {code ? (
        <div className="space-y-3 text-center">
          <p>Mostre este código no estabelecimento:</p>
          <p className="font-mono text-4xl font-bold tracking-widest text-brand-text">{code}</p>
          <Button full onClick={onDone}>Pronto</Button>
        </div>
      ) : (
        <>
          <p>
            Trocar <strong>{premio.custo_pontos} pontos</strong> por <strong>{premio.nome}</strong>?
          </p>
          {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={onClose}>Agora não</Button>
            <Button
              loading={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  const r = await rpc<Resgate>("resgatar_premio", { p_premio: premio.id, p_chave: key }, "Não foi possível resgatar.");
                  setCode(r.codigo);
                } catch (e) {
                  setError(errorMessage(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Resgatar
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}

function MeusAvisos({ onRead }: { onRead: () => void }) {
  const { est, cliente } = useCliente();
  const { data, error, reload } = useLoad(() =>
    select<Notificacao[]>(db().from("notificacoes").select("*").eq("cliente_id", cliente!.id).eq("destinatario", "cliente").eq("canal", "sistema").eq("status", "enviada").order("enviada_em", { ascending: false }).limit(100)),
  );
  useEffect(() => {
    if (data?.some((n) => !n.lida_em)) rpc("marcar_notificacoes_lidas", { p_est: est.id }).then(onRead).catch(() => {});
  }, [data, est.id, onRead]);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  if (!data.length) return <EmptyState title="Nenhum aviso" message="Confirmações, lembretes e novidades sobre seus pontos aparecem aqui." />;
  return (
    <ul className="space-y-2">
      {data.map((n) => (
        <li key={n.id} className={`brand-card flex gap-3 p-4 ${n.lida_em ? "" : "ring-2 ring-[var(--b-primary)]"}`}>
          {n.tipo === "lembrete" ? <CalendarClock className="size-6 shrink-0 text-brand-text" aria-hidden /> : <Bell className="size-6 shrink-0 text-brand-text" aria-hidden />}
          <div>
            <p className="font-semibold">{n.titulo}</p>
            <p>{n.mensagem}</p>
            <p className="text-sm text-muted">{fmtDateTime(n.enviada_em ?? n.criado_em)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
