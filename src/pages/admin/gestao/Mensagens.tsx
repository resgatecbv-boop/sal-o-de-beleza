import { AlertTriangle, Mail, MonitorSmartphone, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge, Button, EmptyState, ErrorState, Field, LoadingState, Select, Switch, Tabs, Toast, type ToastData } from "../../../components/ui";
import { db, errorMessage, rpc, select } from "../../../data/api";
import type { Configuracoes, Notificacao } from "../../../data/types";
import { fmtDateTime, STATUS_NOTIFICACAO } from "../../../lib/format";
import { useLoad } from "../../../lib/useLoad";
import { useConfigDraft } from "./Configuracoes";
import { PageHeader, useGestao } from "./GestaoLayout";

type Aba = "historico" | "configuracao";

export function MensagensPage() {
  const [params, setParams] = useSearchParams();
  const aba = (params.get("aba") as Aba) || "historico";
  return (
    <>
      <PageHeader title="Mensagens" text="Confirmações, lembretes e avisos enviados, com o status de cada um." />
      <Tabs<Aba>
        label="Mensagens"
        value={aba}
        onChange={(t) => setParams({ aba: t }, { replace: true })}
        tabs={[
          { id: "historico", label: "Histórico de envios" },
          { id: "configuracao", label: "Lembretes e textos" },
        ]}
      />
      {aba === "historico" ? <Historico /> : <Configuracao />}
    </>
  );
}

const TIPOS: Record<string, string> = {
  agendamento_confirmado: "Confirmação de horário",
  agendamento_recebido: "Pedido de horário recebido",
  agendamento_alterado: "Horário alterado",
  agendamento_cancelado: "Horário cancelado",
  lembrete: "Lembrete",
  novo_agendamento: "Novo agendamento",
  novo_pedido: "Novo pedido",
  pedido_confirmado: "Pedido confirmado",
  pedido_cancelado: "Pedido cancelado",
  pedido_expirado: "Pedido expirado",
  estoque_minimo: "Estoque baixo",
  pontos_creditados: "Pontos creditados",
  meta_atingida: "Meta atingida",
  premio_resgatado: "Prêmio resgatado",
  resgate_cancelado: "Resgate cancelado",
  novo_cliente: "Novo cliente",
};

function Historico() {
  const { est, reloadResumo } = useGestao();
  const [status, setStatus] = useState("");
  const [canal, setCanal] = useState("");
  const { data, error, reload } = useLoad(async () => {
    await rpc("processar_pendencias", {}).catch(() => {});
    let q = db().from("notificacoes").select("*, clientes(nome)").eq("estabelecimento_id", est.id).order("criado_em", { ascending: false }).limit(300);
    if (status) q = q.eq("status", status);
    if (canal) q = q.eq("canal", canal);
    return select<(Notificacao & { clientes: { nome: string } | null })[]>(q);
  }, [est.id, status, canal]);
  const [toast, setToast] = useState<ToastData | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  return (
    <>
      <div className="mb-4 grid max-w-xl gap-3 sm:grid-cols-2">
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Todos</option>
          {Object.entries(STATUS_NOTIFICACAO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </Select>
        <Select label="Canal" value={canal} onChange={(e) => setCanal(e.target.value)}>
          <option value="">Todos</option>
          <option value="sistema">No site</option>
          <option value="email">E-mail</option>
        </Select>
      </div>
      {!data ? <LoadingState /> : data.length ? (
        <ul className="space-y-2">
          {data.map((n) => (
            <li key={n.id} className="brand-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                {n.canal === "email" ? <Mail className="size-5 text-muted" aria-label="E-mail" /> : <MonitorSmartphone className="size-5 text-muted" aria-label="No site" />}
                <p className="flex-1 font-semibold">{TIPOS[n.tipo] ?? n.tipo} · {n.destinatario === "proprietario" ? "para você" : n.clientes?.nome ?? "cliente"}</p>
                <Badge tone={STATUS_NOTIFICACAO[n.status].tone}>{STATUS_NOTIFICACAO[n.status].label}</Badge>
              </div>
              <p className="mt-1 text-sm">{n.mensagem}</p>
              <p className="text-xs text-muted">
                {n.status === "enviada" && n.enviada_em ? `Enviada em ${fmtDateTime(n.enviada_em)}` : `Programada para ${fmtDateTime(n.enviar_em)}`}
                {n.email_destino ? ` · ${n.email_destino}` : ""}
                {n.tentativas ? ` · ${n.tentativas} tentativa(s)` : ""}
              </p>
              {n.erro && <p className="text-sm text-danger">{n.status === "cancelada" ? "Motivo" : "Erro"}: {n.erro}</p>}
              {n.status === "falhou" && (
                <Button variant="outline" className="mt-2" icon={<RotateCcw className="size-4" />} onClick={async () => {
                  try {
                    await rpc("reenviar_notificacao", { p_id: n.id });
                    setToast({ kind: "sucesso", message: "Mensagem colocada na fila de novo." });
                    reload();
                    reloadResumo();
                  } catch (e) {
                    setToast({ kind: "erro", message: errorMessage(e) });
                  }
                }}>Tentar de novo</Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Nenhuma mensagem" />
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

const CAMPOS: { k: keyof Configuracoes; label: string }[] = [
  { k: "msg_confirmacao", label: "Confirmação de horário" },
  { k: "msg_alteracao", label: "Horário alterado" },
  { k: "msg_cancelamento", label: "Horário cancelado" },
  { k: "msg_lembrete", label: "Lembrete" },
];

export function preview(tpl: string, tradeName: string) {
  return tpl
    .replaceAll("{cliente}", "Ana")
    .replaceAll("{servico}", "Corte")
    .replaceAll("{estabelecimento}", tradeName)
    .replaceAll("{data}", "20/12/2026")
    .replaceAll("{hora}", "14:30")
    .replaceAll("{profissional}", "Carla");
}

function Configuracao() {
  const { est, resumo } = useGestao();
  const { draft, error, reload, set, save, busy, toast, setToast } = useConfigDraft(est.id);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!draft) return <LoadingState />;
  const lembretes = draft.lembretes_horas;
  return (
    <div className="space-y-5">
      <section className="brand-card space-y-3 p-5">
        <h2 className="brand-heading text-lg font-semibold">Canais</h2>
        <Switch checked={draft.canal_sistema} onChange={(v) => set("canal_sistema", v)} label="Avisos no site" hint='O cliente vê em "Meu perfil > Avisos". Funciona sem configuração extra.' />
        <Switch checked={draft.canal_email} onChange={(v) => set("canal_email", v)} label="E-mail" hint="Só para clientes que aceitaram receber e-mails." />
        {draft.canal_email && (
          <div className="flex gap-3 rounded-card bg-amber-100 p-3 text-amber-900">
            <AlertTriangle className="size-5 shrink-0" aria-hidden />
            <p className="text-sm">
              O envio de e-mails depende de um serviço externo (Resend) configurado no Supabase. Até lá, os e-mails ficam "Na fila" e nunca aparecem como enviados.
              {resumo?.emails_pendentes ? ` Hoje há ${resumo.emails_pendentes} na fila.` : ""} O passo a passo está no arquivo LEIA-ME do projeto (seção "Envio de e-mails").
            </p>
          </div>
        )}
        <Field label="Seu e-mail para receber avisos" type="email" value={draft.email_avisos ?? ""} placeholder="Opcional" onChange={(e) => set("email_avisos", e.target.value)} hint="Novos agendamentos, cancelamentos, pedidos, estoque baixo e prêmios. No painel, os avisos aparecem no sino." />
      </section>
      <section className="brand-card space-y-3 p-5">
        <h2 className="brand-heading text-lg font-semibold">Lembretes</h2>
        <p className="text-muted">Enviados só para horários confirmados e ainda ativos. Se o horário for cancelado ou remarcado, os lembretes antigos são cancelados.</p>
        {lembretes.map((h, i) => (
          <div key={i} className="flex items-end gap-2">
            <Field className="w-40" id={`lemb-${i}`} label={`Lembrete ${i + 1}`} type="number" min={1} max={336} inputMode="numeric" value={h} onChange={(e) => set("lembretes_horas", lembretes.map((x, j) => (j === i ? Number(e.target.value) : x)))} />
            <span className="mb-3">horas antes</span>
            <button className="mb-0.5 grid size-12 place-items-center rounded-full hover:bg-surface-alt" aria-label="Remover lembrete" onClick={() => set("lembretes_horas", lembretes.filter((_, j) => j !== i))}>
              <Trash2 className="size-5" />
            </button>
          </div>
        ))}
        {lembretes.length < 5 && <Button variant="ghost" icon={<Plus className="size-4" />} onClick={() => set("lembretes_horas", [...lembretes, 1])}>Adicionar lembrete</Button>}
        {!lembretes.length && <p className="text-muted">Nenhum lembrete será enviado.</p>}
      </section>
      <section className="brand-card space-y-4 p-5">
        <h2 className="brand-heading text-lg font-semibold">Textos das mensagens</h2>
        <p className="text-sm text-muted">Use: {"{cliente}"}, {"{servico}"}, {"{data}"}, {"{hora}"}, {"{profissional}"}, {"{estabelecimento}"}.</p>
        {CAMPOS.map((c) => (
          <div key={c.k}>
            <Field label={c.label} multiline maxLength={500} value={String(draft[c.k] ?? "")} onChange={(e) => set(c.k, e.target.value as never)} />
            <p className="mt-1 rounded-lg bg-surface-alt p-2 text-sm"><span className="text-muted">Prévia: </span>{preview(String(draft[c.k] ?? ""), est.branding.info.tradeName)}</p>
          </div>
        ))}
      </section>
      <div className="sticky bottom-3">
        <Button full loading={busy} icon={<Save className="size-5" />} className="shadow-lg" onClick={() => {
          if (lembretes.some((h) => !(h >= 1 && h <= 336))) {
            setToast({ kind: "erro", message: "Cada lembrete precisa ser entre 1 e 336 horas antes." });
            return;
          }
          save(["canal_sistema", "canal_email", "email_avisos", "lembretes_horas", "msg_confirmacao", "msg_alteracao", "msg_cancelamento", "msg_lembrete"]);
        }}>Salvar</Button>
      </div>
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
