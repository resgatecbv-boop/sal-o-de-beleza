import { Check, Gift, Pencil, Plus, Save, Trophy, X } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge, Button, EmptyState, ErrorState, Field, LoadingState, Modal, Select, Switch, Tabs, Toast, type ToastData } from "../../../components/ui";
import { db, errorMessage, rpc, select } from "../../../data/api";
import type { Meta, MovimentoPontos, Premio, Resgate } from "../../../data/types";
import { fmtDateTime, pointsFor, TIPO_PONTOS } from "../../../lib/format";
import { useLoad } from "../../../lib/useLoad";
import { useConfigDraft } from "./Configuracoes";
import { PageHeader, useGestao } from "./GestaoLayout";

type Aba = "regras" | "premios" | "resgates" | "movimentos";

export function PontosPage() {
  const { resumo } = useGestao();
  const [params, setParams] = useSearchParams();
  const aba = (params.get("aba") as Aba) || "regras";
  return (
    <>
      <PageHeader title="Pontos e prêmios" text="Programa de fidelidade: defina como o cliente ganha pontos, metas e benefícios." />
      <Tabs<Aba>
        label="Pontos"
        value={aba}
        onChange={(t) => setParams({ aba: t }, { replace: true })}
        tabs={[
          { id: "regras", label: "Regras" },
          { id: "premios", label: "Prêmios e metas" },
          { id: "resgates", label: "Resgates", badge: resumo?.resgates_pendentes },
          { id: "movimentos", label: "Pontos emitidos" },
        ]}
      />
      {aba === "regras" && <Regras />}
      {aba === "premios" && <PremiosMetas />}
      {aba === "resgates" && <Resgates />}
      {aba === "movimentos" && <Movimentos />}
    </>
  );
}

function Regras() {
  const { est } = useGestao();
  const { draft, error, reload, set, save, busy, toast, setToast } = useConfigDraft(est.id);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!draft) return <LoadingState />;
  const exemplo = pointsFor(100, Number(draft.pontos_por_real) || 0, Number(draft.pontos_por_compra) || 0);
  return (
    <section className="brand-card space-y-4 p-5">
      <Switch checked={draft.pontos_ativo} onChange={(v) => set("pontos_ativo", v)} label="Programa de pontos ativo" hint="Desligado: ninguém ganha nem resgata pontos (o saldo é mantido)." />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Pontos por real gasto" type="number" min={0} step="0.1" inputMode="decimal" value={draft.pontos_por_real} onChange={(e) => set("pontos_por_real", Number(e.target.value))} hint="Ex.: 1 = R$ 50 rendem 50 pontos." />
        <Field label="Pontos fixos por compra ou atendimento" type="number" min={0} inputMode="numeric" value={draft.pontos_por_compra} onChange={(e) => set("pontos_por_compra", Number(e.target.value))} />
        <Field label="Validade dos pontos (dias)" type="number" min={1} inputMode="numeric" value={draft.pontos_validade_dias ?? ""} placeholder="Sem validade" onChange={(e) => set("pontos_validade_dias", e.target.value ? Number(e.target.value) : null)} hint="Vazio = os pontos não vencem." />
        <Field label="Saldo mínimo para resgatar" type="number" min={0} inputMode="numeric" value={draft.pontos_resgate_minimo} onChange={(e) => set("pontos_resgate_minimo", Number(e.target.value))} />
        <Select label="Se a compra for cancelada ou reembolsada" value={draft.pontos_ao_cancelar} onChange={(e) => set("pontos_ao_cancelar", e.target.value as "estornar" | "manter")}>
          <option value="estornar">Retirar os pontos daquela compra</option>
          <option value="manter">Manter os pontos</option>
        </Select>
      </div>
      <Field label="Regras para o cliente (aparecem na área de pontos)" multiline maxLength={1000} value={draft.pontos_regras ?? ""} placeholder="Ex.: Pontos não são trocados por dinheiro. Um resgate por visita." onChange={(e) => set("pontos_regras", e.target.value)} />
      <p className="text-muted">Exemplo: uma compra de R$ 100,00 rende {exemplo} pontos. Os pontos só entram depois que o pagamento ou o atendimento é confirmado. Quais produtos e serviços participam é definido no cadastro de cada um.</p>
      <Button loading={busy} icon={<Save className="size-5" />} onClick={() => save(["pontos_ativo", "pontos_por_real", "pontos_por_compra", "pontos_validade_dias", "pontos_resgate_minimo", "pontos_ao_cancelar", "pontos_regras"])}>
        Salvar regras
      </Button>
      <Toast toast={toast} onClose={() => setToast(null)} />
    </section>
  );
}

function PremiosMetas() {
  const { est } = useGestao();
  const { data, error, reload } = useLoad(
    () =>
      Promise.all([
        select<Premio[]>(db().from("pontos_premios").select("*").eq("estabelecimento_id", est.id).order("custo_pontos")),
        select<Meta[]>(db().from("pontos_metas").select("*").eq("estabelecimento_id", est.id).order("pontos")),
      ]),
    [est.id],
  );
  const [premio, setPremio] = useState<Partial<Premio> | null>(null);
  const [meta, setMeta] = useState<Partial<Meta> | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  const [premios, metas] = data;
  const salvar = async (fn: string, p: unknown, close: () => void) => {
    setBusy(true);
    setMsg(null);
    try {
      await rpc(fn, { p_est: est.id, p });
      close();
      reload();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <section>
        <h2 className="brand-heading mb-1 text-lg font-semibold">Prêmios e benefícios</h2>
        <p className="mb-3 text-muted">O que o cliente pode trocar pelos pontos.</p>
        {premios.length ? (
          <ul className="mb-3 space-y-2">
            {premios.map((p) => (
              <li key={p.id} className="brand-card flex items-center gap-3 p-4">
                <Gift className="size-5 shrink-0 text-brand-text" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{p.nome} {!p.ativo && <Badge>Inativo</Badge>}</p>
                  <p className="text-sm text-muted">{p.custo_pontos} pontos{p.quantidade_disponivel != null ? ` · ${p.quantidade_disponivel} disponível(is)` : ""}</p>
                </div>
                <Button variant="outline" icon={<Pencil className="size-4" />} onClick={() => setPremio(p)}>Editar</Button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Nenhum prêmio" message="Ex.: Escova grátis por 200 pontos; 10% de desconto por 100 pontos." />
        )}
        <Button icon={<Plus className="size-5" />} className="mt-2" onClick={() => setPremio({ nome: "", custo_pontos: 100, ativo: true, quantidade_disponivel: null })}>Novo prêmio</Button>
      </section>
      <section>
        <h2 className="brand-heading mb-1 text-lg font-semibold">Metas</h2>
        <p className="mb-3 text-muted">Ao atingir a meta, o cliente é avisado (e você também), com o prêmio liberado.</p>
        {metas.length ? (
          <ul className="mb-3 space-y-2">
            {metas.map((m) => (
              <li key={m.id} className="brand-card flex items-center gap-3 p-4">
                <Trophy className="size-5 shrink-0 text-brand-text" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{m.nome} {!m.ativo && <Badge>Inativa</Badge>}</p>
                  <p className="text-sm text-muted">{m.pontos} pontos{m.premio_id ? ` · libera ${premios.find((p) => p.id === m.premio_id)?.nome ?? "prêmio"}` : ""}</p>
                </div>
                <Button variant="outline" icon={<Pencil className="size-4" />} onClick={() => setMeta(m)}>Editar</Button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Nenhuma meta" message="Ex.: Cliente Ouro aos 500 pontos." />
        )}
        <Button icon={<Plus className="size-5" />} className="mt-2" onClick={() => setMeta({ nome: "", pontos: 500, ativo: true, premio_id: null })}>Nova meta</Button>
      </section>

      {premio && (
        <Modal title={premio.id ? "Editar prêmio" : "Novo prêmio"} onClose={() => setPremio(null)}>
          <div className="space-y-3">
            <Field label="Nome" value={premio.nome ?? ""} onChange={(e) => setPremio({ ...premio, nome: e.target.value })} />
            <Field label="Descrição" multiline value={premio.descricao ?? ""} maxLength={500} onChange={(e) => setPremio({ ...premio, descricao: e.target.value })} />
            <Field label="Custo em pontos" type="number" min={1} inputMode="numeric" value={premio.custo_pontos ?? ""} onChange={(e) => setPremio({ ...premio, custo_pontos: Number(e.target.value) })} />
            <Field label="Quantidade disponível" type="number" min={0} inputMode="numeric" value={premio.quantidade_disponivel ?? ""} placeholder="Sem limite" onChange={(e) => setPremio({ ...premio, quantidade_disponivel: e.target.value === "" ? null : Number(e.target.value) })} />
            <Switch checked={premio.ativo ?? true} onChange={(v) => setPremio({ ...premio, ativo: v })} label="Disponível para resgate" />
            {msg && <p role="alert" className="text-danger">{msg}</p>}
            <Button full loading={busy} icon={<Save className="size-5" />} onClick={() => salvar("salvar_premio", premio, () => setPremio(null))}>Salvar</Button>
          </div>
        </Modal>
      )}
      {meta && (
        <Modal title={meta.id ? "Editar meta" : "Nova meta"} onClose={() => setMeta(null)}>
          <div className="space-y-3">
            <Field label="Nome" value={meta.nome ?? ""} onChange={(e) => setMeta({ ...meta, nome: e.target.value })} />
            <Field label="Pontos necessários" type="number" min={1} inputMode="numeric" value={meta.pontos ?? ""} onChange={(e) => setMeta({ ...meta, pontos: Number(e.target.value) })} />
            <Select label="Prêmio liberado (opcional)" value={meta.premio_id ?? ""} onChange={(e) => setMeta({ ...meta, premio_id: e.target.value || null })}>
              <option value="">Nenhum</option>
              {premios.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </Select>
            <Switch checked={meta.ativo ?? true} onChange={(v) => setMeta({ ...meta, ativo: v })} label="Meta ativa" />
            {msg && <p role="alert" className="text-danger">{msg}</p>}
            <Button full loading={busy} icon={<Save className="size-5" />} onClick={() => salvar("salvar_meta", meta, () => setMeta(null))}>Salvar</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Resgates() {
  const { est, reloadResumo } = useGestao();
  const { data, error, reload } = useLoad(
    () => select<Resgate[]>(db().from("pontos_resgates").select("*, clientes(nome, telefone)").eq("estabelecimento_id", est.id).order("criado_em", { ascending: false }).limit(200)),
    [est.id],
  );
  const [code, setCode] = useState("");
  const [toast, setToast] = useState<ToastData | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  const act = async (r: Resgate, entregue: boolean) => {
    try {
      await rpc("finalizar_resgate", { p_resgate: r.id, p_entregue: entregue });
      setToast({ kind: "sucesso", message: entregue ? "Prêmio marcado como entregue." : "Resgate cancelado; os pontos voltaram para o cliente." });
      reload();
      reloadResumo();
    } catch (e) {
      setToast({ kind: "erro", message: errorMessage(e) });
    }
  };
  const shown = data.filter((r) => !code || r.codigo.includes(code.toUpperCase()));
  return (
    <>
      <Field label="Buscar pelo código que o cliente mostrou" value={code} maxLength={6} className="mb-4 max-w-xs" onChange={(e) => setCode(e.target.value)} />
      {shown.length ? (
        <ul className="space-y-2">
          {shown.map((r) => (
            <li key={r.id} className="brand-card flex flex-wrap items-center gap-3 p-4">
              <span className="font-mono text-lg font-bold tracking-widest">{r.codigo}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{r.premio_nome} · {r.clientes?.nome}</p>
                <p className="text-sm text-muted">{fmtDateTime(r.criado_em)} · {r.pontos} pontos</p>
              </div>
              {r.status === "solicitado" ? (
                <div className="flex gap-2">
                  <Button icon={<Check className="size-4" />} onClick={() => act(r, true)}>Entregue</Button>
                  <Button variant="outline" icon={<X className="size-4" />} onClick={() => act(r, false)}>Cancelar</Button>
                </div>
              ) : (
                <Badge tone={r.status === "entregue" ? "ok" : "neutro"}>{r.status === "entregue" ? "Entregue" : "Cancelado"}</Badge>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Nenhum resgate" />
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

function Movimentos() {
  const { est, resumo } = useGestao();
  const { data, error, reload } = useLoad(
    () => select<(MovimentoPontos & { clientes: { nome: string } })[]>(db().from("pontos_movimentos").select("*, clientes(nome)").eq("estabelecimento_id", est.id).order("id", { ascending: false }).limit(200)),
    [est.id],
  );
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  return (
    <>
      <p className="mb-3">Total de pontos emitidos: <strong>{resumo?.pontos_emitidos ?? "—"}</strong></p>
      {data.length ? (
        <ul className="brand-card divide-y divide-line">
          {data.map((m) => (
            <li key={m.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{m.clientes?.nome} · {m.descricao}</p>
                <p className="text-sm text-muted">{fmtDateTime(m.criado_em)} · {TIPO_PONTOS[m.tipo]}</p>
              </div>
              <span className={`font-bold ${m.pontos > 0 ? "text-success" : "text-danger"}`}>{m.pontos > 0 ? `+${m.pontos}` : m.pontos}</span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Nenhum ponto emitido ainda" />
      )}
    </>
  );
}
