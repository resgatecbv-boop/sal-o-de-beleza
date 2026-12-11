import { Pencil, Plus, Save, Trash2 } from "lucide-react";
import { useEffect, useState, type ChangeEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge, Button, Checkbox, EmptyState, ErrorState, Field, LoadingState, Modal, Select, Switch, Tabs, Toast, type ToastData } from "../../../components/ui";
import { db, errorMessage, rpc, select } from "../../../data/api";
import type { Configuracoes, Horario, Profissional, Servico } from "../../../data/types";
import { brl, WEEKDAYS } from "../../../lib/format";
import { useLoad } from "../../../lib/useLoad";
import { formatPrazo } from "../../public/Loja";
import { PageHeader, useGestao } from "./GestaoLayout";

type Aba = "profissionais" | "servicos" | "horarios" | "regras";

export function ConfiguracoesPage() {
  const [params, setParams] = useSearchParams();
  const aba = (params.get("aba") as Aba) || "horarios";
  return (
    <>
      <PageHeader title="Horários e serviços" text="Defina quem atende, o que é oferecido, quando e as regras de agendamento e da loja." />
      <Tabs<Aba>
        label="Configurações"
        value={aba}
        onChange={(t) => setParams({ aba: t }, { replace: true })}
        tabs={[
          { id: "horarios", label: "Dias e horários" },
          { id: "servicos", label: "Serviços" },
          { id: "profissionais", label: "Profissionais" },
          { id: "regras", label: "Regras da agenda e da loja" },
        ]}
      />
      {aba === "profissionais" && <Profissionais />}
      {aba === "servicos" && <Servicos />}
      {aba === "horarios" && <Horarios />}
      {aba === "regras" && <Regras />}
    </>
  );
}

export function useProfissionais(estId: string) {
  return useLoad(() => select<Profissional[]>(db().from("profissionais").select("*").eq("estabelecimento_id", estId).order("criado_em")), [estId]);
}

function Profissionais() {
  const { est, reloadResumo } = useGestao();
  const { data, error, reload } = useProfissionais(est.id);
  const [edit, setEdit] = useState<Partial<Profissional> | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await rpc("salvar_profissional", { p_est: est.id, p_id: edit?.id ?? null, p_nome: edit?.nome ?? "", p_ativo: edit?.ativo ?? true });
      setEdit(null);
      reload();
      reloadResumo();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <p className="mb-4 text-muted">Se só você atende, cadastre apenas você. Com mais de um profissional, o cliente pode escolher com quem quer ser atendido.</p>
      {data.length ? (
        <ul className="mb-4 space-y-2">
          {data.map((p) => (
            <li key={p.id} className="brand-card flex items-center gap-3 p-4">
              <span className="flex-1 font-semibold">{p.nome}</span>
              {!p.ativo && <Badge>Inativo</Badge>}
              <Button variant="outline" icon={<Pencil className="size-4" />} onClick={() => setEdit(p)}>Editar</Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Nenhum profissional" message="Cadastre quem faz os atendimentos." />
      )}
      <Button icon={<Plus className="size-5" />} onClick={() => setEdit({ nome: "", ativo: true })} className="mt-2">Adicionar profissional</Button>
      {edit && (
        <Modal title={edit.id ? "Editar profissional" : "Novo profissional"} onClose={() => setEdit(null)}>
          <div className="space-y-3">
            <Field label="Nome" value={edit.nome ?? ""} onChange={(e) => setEdit({ ...edit, nome: e.target.value })} />
            <Switch checked={edit.ativo ?? true} onChange={(v) => setEdit({ ...edit, ativo: v })} label="Atendendo" hint="Desligue para parar de oferecer horários com este profissional." />
            {msg && <p role="alert" className="text-danger">{msg}</p>}
            <Button full loading={busy} onClick={save} icon={<Save className="size-5" />}>Salvar</Button>
          </div>
        </Modal>
      )}
    </>
  );
}

function Servicos() {
  const { est, reloadResumo } = useGestao();
  const { data, error, reload } = useLoad(
    () =>
      Promise.all([
        select<Servico[]>(db().from("servicos").select("*").eq("estabelecimento_id", est.id).order("nome")),
        select<Profissional[]>(db().from("profissionais").select("*").eq("estabelecimento_id", est.id).order("criado_em")),
      ]),
    [est.id],
  );
  const [edit, setEdit] = useState<Partial<Servico> | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  const [servicos, profs] = data;
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await rpc("salvar_servico", { p_est: est.id, p: edit });
      setEdit(null);
      reload();
      reloadResumo();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {servicos.length ? (
        <ul className="mb-4 grid gap-2 md:grid-cols-2">
          {servicos.map((s) => (
            <li key={s.id} className="brand-card flex items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{s.nome} {!s.ativo && <Badge>Inativo</Badge>}</p>
                <p className="text-sm text-muted">
                  {s.duracao_min} min{s.intervalo_apos_min ? ` + ${s.intervalo_apos_min} min de intervalo` : ""} · {Number(s.preco) ? brl(s.preco) : "A combinar"}
                </p>
                <p className="text-sm text-muted">
                  {s.profissionais.length ? profs.filter((p) => s.profissionais.includes(p.id)).map((p) => p.nome).join(", ") : "Todos os profissionais"}
                </p>
              </div>
              <Button variant="outline" icon={<Pencil className="size-4" />} onClick={() => setEdit(s)}>Editar</Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Nenhum serviço" message="Cadastre os serviços com duração e preço para liberar o agendamento online." />
      )}
      <Button icon={<Plus className="size-5" />} className="mt-2" onClick={() => setEdit({ nome: "", duracao_min: 60, intervalo_apos_min: 0, preco: 0, participa_pontos: true, ativo: true, profissionais: [] })}>
        Adicionar serviço
      </Button>
      {edit && (
        <Modal title={edit.id ? "Editar serviço" : "Novo serviço"} onClose={() => setEdit(null)}>
          <div className="space-y-3">
            <Field label="Nome" value={edit.nome ?? ""} onChange={(e) => setEdit({ ...edit, nome: e.target.value })} />
            <Field label="Descrição (opcional)" multiline value={edit.descricao ?? ""} maxLength={500} onChange={(e) => setEdit({ ...edit, descricao: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Duração (min)" type="number" inputMode="numeric" min={5} max={720} value={edit.duracao_min ?? ""} onChange={(e) => setEdit({ ...edit, duracao_min: Number(e.target.value) })} />
              <Field label="Intervalo depois (min)" type="number" inputMode="numeric" min={0} max={240} value={edit.intervalo_apos_min ?? 0} onChange={(e) => setEdit({ ...edit, intervalo_apos_min: Number(e.target.value) })} hint="Limpeza, preparo" />
            </div>
            <Field label="Preço (R$)" type="number" inputMode="decimal" step="0.01" min={0} value={edit.preco ?? 0} onChange={(e) => setEdit({ ...edit, preco: Number(e.target.value) })} hint="Use 0 para 'a combinar'." />
            {profs.length > 1 && (
              <fieldset>
                <legend className="mb-1 font-medium">Quem faz este serviço</legend>
                <p className="text-sm text-muted">Nenhum marcado = todos.</p>
                {profs.map((p) => (
                  <Checkbox
                    key={p.id}
                    label={p.nome}
                    checked={!!edit.profissionais?.includes(p.id)}
                    onChange={(v) => setEdit({ ...edit, profissionais: v ? [...(edit.profissionais ?? []), p.id] : (edit.profissionais ?? []).filter((x) => x !== p.id) })}
                  />
                ))}
              </fieldset>
            )}
            <Switch checked={edit.participa_pontos ?? true} onChange={(v) => setEdit({ ...edit, participa_pontos: v })} label="Gera pontos" />
            <Switch checked={edit.ativo ?? true} onChange={(v) => setEdit({ ...edit, ativo: v })} label="Disponível para agendamento" />
            {msg && <p role="alert" className="text-danger">{msg}</p>}
            <Button full loading={busy} onClick={save} icon={<Save className="size-5" />}>Salvar</Button>
          </div>
        </Modal>
      )}
    </>
  );
}

interface DiaEdit {
  trabalha: boolean;
  turnos: { inicio: string; fim: string }[];
  pausas: { inicio: string; fim: string; descricao: string }[];
}

const hhmm = (t: string) => t.slice(0, 5);

function toDias(horarios: Horario[], pausas: Horario[]): DiaEdit[] {
  return WEEKDAYS.map((_, d) => {
    const t = horarios.filter((h) => h.dia_semana === d).sort((a, b) => a.inicio.localeCompare(b.inicio));
    return {
      trabalha: t.length > 0,
      turnos: t.length ? t.map((h) => ({ inicio: hhmm(h.inicio), fim: hhmm(h.fim) })) : [{ inicio: "09:00", fim: "18:00" }],
      pausas: pausas.filter((p) => p.dia_semana === d).map((p) => ({ inicio: hhmm(p.inicio), fim: hhmm(p.fim), descricao: p.descricao ?? "" })),
    };
  });
}

function Horarios() {
  const { est, reloadResumo } = useGestao();
  const profs = useProfissionais(est.id);
  const [alvo, setAlvo] = useState<string>("");
  const { data, error, reload } = useLoad(
    () =>
      Promise.all([
        select<Horario[]>(db().from("horarios_trabalho").select("*").eq("estabelecimento_id", est.id)),
        select<Horario[]>(db().from("pausas").select("*").eq("estabelecimento_id", est.id)),
      ]),
    [est.id],
  );
  const [dias, setDias] = useState<DiaEdit[] | null>(null);
  const [usaProprio, setUsaProprio] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);

  useEffect(() => {
    if (!data) return;
    const [h, p] = data;
    const of = (x: Horario) => (x.profissional_id ?? "") === alvo;
    const proprio = alvo !== "" && h.some(of);
    setUsaProprio(proprio);
    setDias(alvo === "" || proprio ? toDias(h.filter(of), p.filter(of)) : toDias(h.filter((x) => !x.profissional_id), p.filter((x) => !x.profissional_id)));
  }, [data, alvo]);

  if (error || profs.error) return <ErrorState message={error ?? profs.error!} onRetry={reload} />;
  if (!data || !dias || !profs.data) return <LoadingState />;

  const upd = (d: number, patch: Partial<DiaEdit>) => setDias(dias.map((x, i) => (i === d ? { ...x, ...patch } : x)));
  const save = async () => {
    setBusy(true);
    try {
      const somenteGeral = alvo !== "" && !usaProprio;
      await rpc("salvar_horarios", {
        p_est: est.id,
        p_profissional: alvo || null,
        p_horarios: somenteGeral ? [] : dias.flatMap((d, i) => (d.trabalha ? d.turnos.map((t) => ({ dia_semana: i, ...t })) : [])),
        p_pausas: somenteGeral ? [] : dias.flatMap((d, i) => (d.trabalha ? d.pausas.map((p) => ({ dia_semana: i, ...p })) : [])),
      });
      setToast({ kind: "sucesso", message: "Horários salvos. A agenda do site já usa os novos horários." });
      reload();
      reloadResumo();
    } catch (e) {
      setToast({ kind: "erro", message: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {profs.data.length > 1 && (
        <Select label="Horário de quem?" value={alvo} onChange={(e) => setAlvo(e.target.value)} className="mb-3 max-w-sm">
          <option value="">Geral do estabelecimento</option>
          {profs.data.map((p) => (
            <option key={p.id} value={p.id}>{p.nome}</option>
          ))}
        </Select>
      )}
      {alvo !== "" && (
        <div className="mb-4">
          <Switch checked={usaProprio} onChange={setUsaProprio} label="Este profissional tem horário próprio" hint="Desligado = segue o horário geral do estabelecimento." />
        </div>
      )}
      {(alvo === "" || usaProprio) && (
        <ul className="space-y-3">
          {dias.map((d, i) => (
            <li key={i} className="brand-card p-4">
              <Switch checked={d.trabalha} onChange={(v) => upd(i, { trabalha: v })} label={WEEKDAYS[i]} hint={d.trabalha ? undefined : "Folga"} />
              {d.trabalha && (
                <div className="mt-3 space-y-3 pl-1">
                  {d.turnos.map((t, k) => (
                    <div key={k} className="flex flex-wrap items-end gap-2">
                      <Field label={k ? "Início (outro turno)" : "Início"} type="time" value={t.inicio} onChange={(e) => upd(i, { turnos: d.turnos.map((x, j) => (j === k ? { ...x, inicio: e.target.value } : x)) })} id={`ini-${i}-${k}`} />
                      <Field label="Término" type="time" value={t.fim} onChange={(e) => upd(i, { turnos: d.turnos.map((x, j) => (j === k ? { ...x, fim: e.target.value } : x)) })} id={`fim-${i}-${k}`} />
                      {d.turnos.length > 1 && (
                        <button className="grid size-12 place-items-center rounded-full hover:bg-surface-alt" aria-label="Remover turno" onClick={() => upd(i, { turnos: d.turnos.filter((_, j) => j !== k) })}>
                          <Trash2 className="size-5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {d.pausas.map((p, k) => (
                    <div key={`p${k}`} className="flex flex-wrap items-end gap-2 rounded-xl bg-surface-alt p-2">
                      <Field label="Pausa das" type="time" value={p.inicio} onChange={(e) => upd(i, { pausas: d.pausas.map((x, j) => (j === k ? { ...x, inicio: e.target.value } : x)) })} id={`pi-${i}-${k}`} />
                      <Field label="até" type="time" value={p.fim} onChange={(e) => upd(i, { pausas: d.pausas.map((x, j) => (j === k ? { ...x, fim: e.target.value } : x)) })} id={`pf-${i}-${k}`} />
                      <Field label="Descrição" value={p.descricao} placeholder="Almoço" onChange={(e) => upd(i, { pausas: d.pausas.map((x, j) => (j === k ? { ...x, descricao: e.target.value } : x)) })} id={`pd-${i}-${k}`} />
                      <button className="grid size-12 place-items-center rounded-full hover:bg-surface" aria-label="Remover pausa" onClick={() => upd(i, { pausas: d.pausas.filter((_, j) => j !== k) })}>
                        <Trash2 className="size-5" />
                      </button>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" icon={<Plus className="size-4" />} onClick={() => upd(i, { pausas: [...d.pausas, { inicio: "12:00", fim: "13:00", descricao: "Almoço" }] })}>Pausa / almoço</Button>
                    <Button variant="ghost" icon={<Plus className="size-4" />} onClick={() => upd(i, { turnos: [...d.turnos, { inicio: "14:00", fim: "18:00" }] })}>Outro turno</Button>
                    {i > 0 && dias[i - 1].trabalha && (
                      <Button variant="ghost" onClick={() => upd(i, { turnos: dias[i - 1].turnos, pausas: dias[i - 1].pausas })}>Copiar de {WEEKDAYS[i - 1]}</Button>
                    )}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-muted">Folgas, férias, feriados e bloqueios de horários específicos ficam na Agenda.</p>
      <div className="sticky bottom-3 mt-4">
        <Button full loading={busy} onClick={save} icon={<Save className="size-5" />} className="shadow-lg">Salvar horários</Button>
      </div>
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

export function useConfiguracoes(estId: string) {
  return useLoad(async () => {
    const rows = await select<Configuracoes[]>(db().from("configuracoes").select("*").eq("estabelecimento_id", estId));
    if (rows[0]) return rows[0];
    // Cria a configuração padrão na primeira visita.
    await rpc("salvar_configuracoes", { p_est: estId, p: {} });
    return (await select<Configuracoes[]>(db().from("configuracoes").select("*").eq("estabelecimento_id", estId)))[0];
  }, [estId]);
}

/** Formulário genérico das configurações: guarda um rascunho e salva tudo de uma vez. */
export function useConfigDraft(estId: string) {
  const { data, error, reload } = useConfiguracoes(estId);
  const [draft, setDraft] = useState<Configuracoes | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  useEffect(() => setDraft(data), [data]);
  const set = <K extends keyof Configuracoes>(k: K, v: Configuracoes[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const save = async (fields: (keyof Configuracoes)[]) => {
    if (!draft) return;
    setBusy(true);
    try {
      await rpc("salvar_configuracoes", { p_est: estId, p: Object.fromEntries(fields.map((f) => [f, draft[f]])) });
      setToast({ kind: "sucesso", message: "Configurações salvas." });
      reload();
    } catch (e) {
      setToast({ kind: "erro", message: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };
  return { draft, error, reload, set, save, busy, toast, setToast };
}

function Regras() {
  const { est } = useGestao();
  const { draft, error, reload, set, save, busy, toast, setToast } = useConfigDraft(est.id);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!draft) return <LoadingState />;
  const num = (k: keyof Configuracoes) => (e: ChangeEvent<HTMLInputElement>) => set(k, Number(e.target.value) as never);
  return (
    <div className="space-y-5">
      <section className="brand-card space-y-4 p-5">
        <h2 className="brand-heading text-lg font-semibold">Agenda</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Antecedência mínima (horas)" type="number" min={0} max={720} value={draft.antecedencia_min_horas} onChange={num("antecedencia_min_horas")} hint="Ex.: 2 = o cliente não marca para daqui a menos de 2 horas." />
          <Field label="Agendar até quantos dias à frente" type="number" min={1} max={365} value={draft.limite_max_dias} onChange={num("limite_max_dias")} />
          <Field label="Intervalo entre horários oferecidos (min)" type="number" min={5} max={240} value={draft.passo_min} onChange={num("passo_min")} hint="Ex.: 30 = 9:00, 9:30, 10:00..." />
          <Field label="Tempo para o cliente confirmar (min)" type="number" min={2} max={120} value={draft.prazo_reserva_horario_min} onChange={num("prazo_reserva_horario_min")} hint="O horário fica reservado enquanto o cliente confirma. Depois, é liberado." />
          <Field label="Cancelar ou remarcar pelo site até (horas antes)" type="number" min={0} max={720} value={draft.cancelar_ate_horas} onChange={num("cancelar_ate_horas")} />
        </div>
        <Switch checked={draft.confirmacao_automatica} onChange={(v) => set("confirmacao_automatica", v)} label="Confirmar agendamentos automaticamente" hint="Desligado: o horário fica bloqueado e aguarda você confirmar no painel." />
        <Button loading={busy} icon={<Save className="size-5" />} onClick={() => save(["antecedencia_min_horas", "limite_max_dias", "passo_min", "prazo_reserva_horario_min", "cancelar_ate_horas", "confirmacao_automatica"])}>
          Salvar regras da agenda
        </Button>
      </section>
      <section className="brand-card space-y-4 p-5">
        <h2 className="brand-heading text-lg font-semibold">Loja</h2>
        <Field label="Prazo para pagamento do pedido (min)" type="number" min={5} max={10080} value={draft.prazo_reserva_pedido_min} onChange={num("prazo_reserva_pedido_min")}
          hint={`Os produtos ficam reservados por ${formatPrazo(draft.prazo_reserva_pedido_min || 0)}. Sem pagamento confirmado, voltam para a loja.`} />
        <Field label="Como o cliente paga" multiline maxLength={600} value={draft.instrucoes_pagamento ?? ""} placeholder="Ex.: Pix para a chave (11) 91234-5678 e envie o comprovante pelo WhatsApp, ou pague na retirada." onChange={(e) => set("instrucoes_pagamento", e.target.value)} />
        <Button loading={busy} icon={<Save className="size-5" />} onClick={() => save(["prazo_reserva_pedido_min", "instrucoes_pagamento"])}>Salvar regras da loja</Button>
      </section>
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
