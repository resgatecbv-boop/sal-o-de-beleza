import { Ban, CalendarClock, Check, ChevronLeft, ChevronRight, Plus, Trash2, UserX, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge, Button, EmptyState, ErrorState, Field, LoadingState, Modal, Select, Tabs, Toast, type ToastData } from "../../../components/ui";
import { db, errorMessage, rpc, select } from "../../../data/api";
import type { Agendamento, Bloqueio, FaixaMapa, Profissional } from "../../../data/types";
import { dayLabel, fmtDateTime, fmtLongDay, fmtTime, localDateKey, localToIso, STATUS_AGENDAMENTO } from "../../../lib/format";
import { useLoad } from "../../../lib/useLoad";
import { PageHeader, useGestao } from "./GestaoLayout";

type Aba = "dia" | "proximos" | "bloqueios";

const addDays = (key: string, n: number) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n, 12)).toISOString().slice(0, 10);
};

const SITUACAO: Record<FaixaMapa["situacao"], { label: string; cls: string }> = {
  livre: { label: "Livre", cls: "bg-[color-mix(in_srgb,var(--b-success)_14%,transparent)] text-success" },
  ocupado: { label: "Ocupado", cls: "bg-brand text-on-brand" },
  reservado: { label: "Reservado", cls: "bg-amber-200 text-amber-900" },
  bloqueado: { label: "Bloqueado", cls: "bg-surface-alt text-muted line-through" },
  pausa: { label: "Pausa", cls: "bg-surface-alt text-muted" },
};

export function AgendaPage() {
  const [aba, setAba] = useState<Aba>("dia");
  return (
    <>
      <PageHeader title="Agenda" text="Veja os horários ocupados, livres e bloqueados; confirme, cancele, remarque e bloqueie horários." />
      <Tabs<Aba>
        label="Agenda"
        value={aba}
        onChange={setAba}
        tabs={[
          { id: "dia", label: "Dia a dia" },
          { id: "proximos", label: "Próximos agendamentos" },
          { id: "bloqueios", label: "Folgas e bloqueios" },
        ]}
      />
      {aba === "dia" && <DiaView />}
      {aba === "proximos" && <Proximos />}
      {aba === "bloqueios" && <Bloqueios />}
    </>
  );
}

function useProfs(estId: string) {
  return useLoad(() => select<Profissional[]>(db().from("profissionais").select("*").eq("estabelecimento_id", estId).order("criado_em")), [estId]);
}

function DiaView() {
  const { est, reloadResumo } = useGestao();
  const [dia, setDia] = useState(() => localDateKey(new Date()));
  const { data, error, reload } = useLoad(() => {
    const ini = localToIso(dia, "00:00");
    const fim = localToIso(addDays(dia, 1), "00:00");
    return Promise.all([
      rpc<FaixaMapa[]>("mapa_do_dia", { p_est: est.id, p_data: dia }),
      select<Agendamento[]>(
        db().from("agendamentos").select("*, clientes(nome, telefone, email), profissionais(nome)").eq("estabelecimento_id", est.id)
          .in("status", ["reservado", "pendente", "confirmado", "concluido", "faltou", "cancelado"]).gte("inicio", ini).lt("inicio", fim).order("inicio"),
      ),
    ]);
  }, [est.id, dia]);
  const [toast, setToast] = useState<ToastData | null>(null);
  const done = (msg: string) => {
    setToast({ kind: "sucesso", message: msg });
    reload();
    reloadResumo();
  };

  const label = dayLabel(dia);
  const porProf = useMemo(() => {
    const m = new Map<string, { nome: string; faixas: FaixaMapa[] }>();
    for (const f of data?.[0] ?? []) {
      if (!m.has(f.profissional_id)) m.set(f.profissional_id, { nome: f.profissional_nome, faixas: [] });
      m.get(f.profissional_id)!.faixas.push(f);
    }
    return [...m.values()];
  }, [data]);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="outline" aria-label="Dia anterior" onClick={() => setDia(addDays(dia, -1))}><ChevronLeft className="size-5" /></Button>
        <input type="date" value={dia} onChange={(e) => e.target.value && setDia(e.target.value)} className="min-h-12 rounded-xl border-2 border-line bg-surface px-3" aria-label="Escolher dia" />
        <Button variant="outline" aria-label="Próximo dia" onClick={() => setDia(addDays(dia, 1))}><ChevronRight className="size-5" /></Button>
        <Button variant="ghost" onClick={() => setDia(localDateKey(new Date()))}>Hoje</Button>
        <span className="font-semibold capitalize">{label.weekday}, {label.day}</span>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <LoadingState />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
          <section>
            <h2 className="brand-heading mb-2 text-lg font-semibold">Mapa do dia</h2>
            <div className="mb-3 flex flex-wrap gap-2 text-sm">
              {Object.entries(SITUACAO).map(([k, v]) => <span key={k} className={`rounded-full px-2 py-0.5 ${v.cls}`}>{v.label}</span>)}
            </div>
            {porProf.length ? (
              <div className="space-y-4">
                {porProf.map((p) => (
                  <div key={p.nome} className="brand-card p-4">
                    <p className="mb-2 font-semibold">{p.nome}</p>
                    <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                      {p.faixas.map((f) => (
                        <li key={f.inicio} title={f.detalhe ?? undefined} className={`rounded-lg px-2 py-1.5 text-center text-sm ${SITUACAO[f.situacao].cls}`}>
                          <span className="font-semibold">{fmtTime(f.inicio)}</span>
                          <span className="block truncate text-xs">{f.situacao === "livre" ? "Livre" : f.detalhe}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="Sem expediente neste dia" message="Não há horário de trabalho configurado para este dia da semana." />
            )}
          </section>
          <section>
            <h2 className="brand-heading mb-2 text-lg font-semibold">Agendamentos do dia</h2>
            <AgendamentoList list={data[1]} onDone={done} onError={(m) => setToast({ kind: "erro", message: m })} />
          </section>
        </div>
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

function Proximos() {
  const { est, reloadResumo } = useGestao();
  const { data, error, reload } = useLoad(
    () =>
      select<Agendamento[]>(
        db().from("agendamentos").select("*, clientes(nome, telefone, email), profissionais(nome)").eq("estabelecimento_id", est.id)
          .in("status", ["pendente", "confirmado"]).gte("inicio", new Date().toISOString()).order("inicio").limit(200),
      ),
    [est.id],
  );
  const [toast, setToast] = useState<ToastData | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  return (
    <>
      <AgendamentoList list={data} showDate onDone={(m) => { setToast({ kind: "sucesso", message: m }); reload(); reloadResumo(); }} onError={(m) => setToast({ kind: "erro", message: m })} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

function AgendamentoList({ list, showDate, onDone, onError }: { list: Agendamento[]; showDate?: boolean; onDone: (msg: string) => void; onError: (msg: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [remarcar, setRemarcar] = useState<Agendamento | null>(null);
  const [cancelar, setCancelar] = useState<Agendamento | null>(null);
  const act = async (id: string, fn: string, args: Record<string, unknown>, msg: string) => {
    setBusy(id + fn);
    try {
      await rpc(fn, args);
      onDone(msg);
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  if (!list.length) return <EmptyState title="Nenhum agendamento" />;
  return (
    <>
      <ul className="space-y-2">
        {list.map((a) => {
          const ativo = a.status === "pendente" || a.status === "confirmado";
          const passou = new Date(a.inicio).getTime() < Date.now();
          return (
            <li key={a.id} className="brand-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="flex-1 font-semibold">
                  {showDate ? fmtDateTime(a.inicio) : `${fmtTime(a.inicio)}–${fmtTime(a.fim)}`} · {a.servico_nome}
                </p>
                <Badge tone={STATUS_AGENDAMENTO[a.status].tone}>{STATUS_AGENDAMENTO[a.status].label}</Badge>
              </div>
              <p className="text-muted">
                {a.clientes?.nome}
                {a.clientes?.telefone && (
                  <> · <a className="underline" href={`tel:${a.clientes.telefone}`}>{a.clientes.telefone}</a></>
                )}
                {a.profissionais?.nome ? ` · ${a.profissionais.nome}` : ""}
              </p>
              {a.observacao && <p className="text-sm">Obs.: {a.observacao}</p>}
              {a.motivo_cancelamento && <p className="text-sm text-muted">Motivo: {a.motivo_cancelamento}</p>}
              {ativo && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {a.status === "pendente" && (
                    <Button icon={<Check className="size-4" />} loading={busy === a.id + "confirmar_agendamento"} onClick={() => act(a.id, "confirmar_agendamento", { p_ag: a.id }, "Agendamento confirmado. O cliente foi avisado.")}>Confirmar</Button>
                  )}
                  {passou ? (
                    <>
                      <Button icon={<Check className="size-4" />} loading={busy === a.id + "finalizar_atendimento"} onClick={() => act(a.id, "finalizar_atendimento", { p_ag: a.id, p_compareceu: true }, "Atendimento registrado.")}>Atendido</Button>
                      <Button variant="outline" icon={<UserX className="size-4" />} onClick={() => act(a.id, "finalizar_atendimento", { p_ag: a.id, p_compareceu: false }, "Falta registrada.")}>Faltou</Button>
                    </>
                  ) : (
                    <Button variant="outline" icon={<CalendarClock className="size-4" />} onClick={() => setRemarcar(a)}>Remarcar</Button>
                  )}
                  <Button variant="danger" icon={<X className="size-4" />} onClick={() => setCancelar(a)}>Cancelar</Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {remarcar && <RemarcarModal ag={remarcar} onClose={() => setRemarcar(null)} onDone={() => { setRemarcar(null); onDone("Agendamento remarcado. O cliente foi avisado."); }} />}
      {cancelar && (
        <CancelarModal ag={cancelar} onClose={() => setCancelar(null)} onDone={() => { setCancelar(null); onDone("Agendamento cancelado. O horário foi liberado e o cliente avisado."); }} />
      )}
    </>
  );
}

function CancelarModal({ ag, onClose, onDone }: { ag: Agendamento; onClose: () => void; onDone: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal title="Cancelar agendamento?" onClose={onClose}>
      <p className="mb-3">{ag.clientes?.nome} · {ag.servico_nome} · {fmtDateTime(ag.inicio)}</p>
      <Field label="Motivo (o cliente verá)" value={motivo} maxLength={200} onChange={(e) => setMotivo(e.target.value)} />
      {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onClose}>Voltar</Button>
        <Button variant="danger" loading={busy} onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await rpc("cancelar_agendamento", { p_ag: ag.id, p_motivo: motivo });
            onDone();
          } catch (e) {
            setError(errorMessage(e));
            setBusy(false);
          }
        }}>Cancelar agendamento</Button>
      </div>
    </Modal>
  );
}

function RemarcarModal({ ag, onClose, onDone }: { ag: Agendamento; onClose: () => void; onDone: () => void }) {
  const { est } = useGestao();
  const [dia, setDia] = useState(() => localDateKey(new Date(ag.inicio)));
  const [prof, setProf] = useState(ag.profissional_id);
  const profs = useProfs(est.id);
  const slots = useLoad(() => rpc<{ inicio: string; profissional_id: string }[]>("horarios_livres", { p_est: est.id, p_servico: ag.servico_id, p_profissional: prof, p_data: dia }), [dia, prof]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal title="Remarcar" onClose={onClose}>
      <p className="mb-3">{ag.clientes?.nome} · {ag.servico_nome}<br /><span className="text-muted">Atual: {fmtDateTime(ag.inicio)}</span></p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Novo dia" type="date" value={dia} onChange={(e) => e.target.value && setDia(e.target.value)} />
        {profs.data && profs.data.length > 1 && (
          <Select label="Profissional" value={prof} onChange={(e) => setProf(e.target.value)}>
            {profs.data.filter((p) => p.ativo).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </Select>
        )}
      </div>
      <p className="mt-4 mb-2 font-medium">Horários livres em {fmtLongDay(localToIso(dia, "12:00"))}</p>
      {slots.error ? <p className="text-danger">{slots.error}</p> : !slots.data ? <LoadingState /> : slots.data.length ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {slots.data.map((s) => (
            <Button key={s.inicio} variant="outline" loading={busy === s.inicio} onClick={async () => {
              setBusy(s.inicio);
              setError(null);
              try {
                await rpc("remarcar_agendamento", { p_ag: ag.id, p_inicio: s.inicio, p_profissional: prof });
                onDone();
              } catch (e) {
                setError(errorMessage(e));
                slots.reload();
              } finally {
                setBusy(null);
              }
            }}>{fmtTime(s.inicio)}</Button>
          ))}
        </div>
      ) : (
        <p className="text-muted">Sem horários livres neste dia.</p>
      )}
      {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
    </Modal>
  );
}

function Bloqueios() {
  const { est } = useGestao();
  const profs = useProfs(est.id);
  const { data, error, reload } = useLoad(
    () => select<Bloqueio[]>(db().from("bloqueios").select("*").eq("estabelecimento_id", est.id).gte("fim", new Date().toISOString()).order("inicio")),
    [est.id],
  );
  const hoje = localDateKey(new Date());
  const [form, setForm] = useState({ profissional_id: "", tipo: "bloqueio", diaInicio: hoje, horaInicio: "", diaFim: hoje, horaFim: "", motivo: "" });
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  useEffect(() => {
    if (form.diaFim < form.diaInicio) setForm((f) => ({ ...f, diaFim: f.diaInicio }));
  }, [form.diaInicio, form.diaFim]);

  if (error || profs.error) return <ErrorState message={error ?? profs.error!} onRetry={reload} />;
  if (!data || !profs.data) return <LoadingState />;
  const nomeProf = (id: string | null) => (id ? profs.data!.find((p) => p.id === id)?.nome ?? "?" : "Todos");
  const TIPOS: Record<string, string> = { bloqueio: "Bloqueio", folga: "Folga", ferias: "Férias", feriado: "Feriado" };

  const criar = async () => {
    setBusy(true);
    try {
      const inicio = localToIso(form.diaInicio, form.horaInicio || "00:00");
      const fim = form.horaFim ? localToIso(form.diaFim, form.horaFim) : localToIso(addDays(form.diaFim, 1), "00:00");
      const r = await rpc<{ conflitos: number }>("criar_bloqueio", {
        p_est: est.id, p_profissional: form.profissional_id || null, p_tipo: form.tipo, p_inicio: inicio, p_fim: fim, p_motivo: form.motivo,
      });
      setToast(
        r.conflitos
          ? { kind: "erro", message: `Bloqueio criado. Atenção: já existem ${r.conflitos} agendamento(s) confirmado(s) nesse período. Cancele ou remarque na aba "Dia a dia".` }
          : { kind: "sucesso", message: "Bloqueio criado. Esses horários não aparecem mais para os clientes." },
      );
      setForm((f) => ({ ...f, horaInicio: "", horaFim: "", motivo: "" }));
      reload();
    } catch (e) {
      setToast({ kind: "erro", message: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <section className="brand-card space-y-3 p-5">
        <h2 className="brand-heading text-lg font-semibold">Novo bloqueio</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Tipo" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
            {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Select label="Profissional" value={form.profissional_id} onChange={(e) => setForm({ ...form, profissional_id: e.target.value })}>
            <option value="">Todos</option>
            {profs.data.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </Select>
          <Field label="De (dia)" type="date" value={form.diaInicio} onChange={(e) => setForm({ ...form, diaInicio: e.target.value })} />
          <Field label="Hora inicial" type="time" value={form.horaInicio} onChange={(e) => setForm({ ...form, horaInicio: e.target.value })} hint="Vazio = dia inteiro" />
          <Field label="Até (dia)" type="date" value={form.diaFim} min={form.diaInicio} onChange={(e) => setForm({ ...form, diaFim: e.target.value })} />
          <Field label="Hora final" type="time" value={form.horaFim} onChange={(e) => setForm({ ...form, horaFim: e.target.value })} hint="Vazio = até o fim do dia" />
        </div>
        <Field label="Motivo (só a equipe vê)" value={form.motivo} maxLength={200} onChange={(e) => setForm({ ...form, motivo: e.target.value })} />
        <Button full loading={busy} icon={<Plus className="size-5" />} onClick={criar}>Bloquear período</Button>
      </section>
      <section>
        <h2 className="brand-heading mb-2 text-lg font-semibold">Bloqueios ativos e futuros</h2>
        {data.length ? (
          <ul className="space-y-2">
            {data.map((b) => (
              <li key={b.id} className="brand-card flex items-center gap-3 p-4">
                <Ban className="size-5 shrink-0 text-muted" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{TIPOS[b.tipo]} · {nomeProf(b.profissional_id)}</p>
                  <p className="text-sm text-muted">{fmtDateTime(b.inicio)} até {fmtDateTime(b.fim)}</p>
                  {b.motivo && <p className="text-sm">{b.motivo}</p>}
                </div>
                <button className="grid size-11 place-items-center rounded-full hover:bg-surface-alt" aria-label="Remover bloqueio" onClick={async () => {
                  try {
                    await rpc("remover_bloqueio", { p_id: b.id });
                    reload();
                  } catch (e) {
                    setToast({ kind: "erro", message: errorMessage(e) });
                  }
                }}>
                  <Trash2 className="size-5" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Nenhum bloqueio" message="Folgas, férias e feriados que você cadastrar aparecem aqui." />
        )}
      </section>
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
