import { CalendarCheck, CalendarX, ChevronLeft, Clock, Hourglass, RefreshCw, User } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BUSINESS_TYPES } from "../../branding/defaults";
import { Button, EmptyState, ErrorState, Field, LoadingState, Skeleton } from "../../components/ui";
import { db, errorMessage, newKey, rpc, select } from "../../data/api";
import { supabase } from "../../data/supabase";
import type { Agendamento, Profissional, Servico } from "../../data/types";
import { brl, dayLabel, fmtLongDay, fmtTime, nextDays } from "../../lib/format";
import { ClientGate, NeedsDatabase, useCliente } from "./clienteContext";

interface Slot {
  inicio: string;
  profissional_id: string;
}

export function useCatalogoAgenda(estId: string) {
  const [state, setState] = useState<{ servicos: Servico[]; profs: Profissional[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    if (!supabase) return;
    setError(null);
    Promise.all([
      select<Servico[]>(db().from("servicos").select("*").eq("estabelecimento_id", estId).eq("ativo", true).order("nome")),
      select<Profissional[]>(db().from("profissionais").select("*").eq("estabelecimento_id", estId).eq("ativo", true).order("nome")),
    ])
      .then(([servicos, profs]) => setState({ servicos, profs }))
      .catch((e) => setError(errorMessage(e)));
  }, [estId]);
  useEffect(load, [load]);
  return { state, error, reload: load };
}

export function BookingPage() {
  const { est, config } = useCliente();
  const type = BUSINESS_TYPES[est.branding.info.businessType];
  const [params, setParams] = useSearchParams();
  const remarcarId = params.get("remarcar");
  const { state, error, reload } = useCatalogoAgenda(est.id);
  const [service, setService] = useState<Servico | null>(null);
  const [prof, setProf] = useState<string>("");
  const [slot, setSlot] = useState<Slot | null>(null);
  const [done, setDone] = useState<Agendamento | null>(null);

  // Remarcação: já abre no serviço do agendamento.
  useEffect(() => {
    const sid = params.get("servico");
    if (state && sid && !service) setService(state.servicos.find((s) => s.id === sid) ?? null);
  }, [state, params, service]);

  if (!supabase) return <Page><NeedsDatabase what="O agendamento online" /></Page>;
  if (error) return <Page><ErrorState message={error} onRetry={reload} /></Page>;
  if (!state) return <Page><LoadingState label="Carregando serviços..." /></Page>;

  if (done) return <Page><Done ag={done} profs={state.profs} remarcado={!!remarcarId} /></Page>;

  if (slot && service)
    return (
      <Page>
        <ClientGate motivo="para confirmar seu horário">
          {remarcarId ? (
            <ConfirmReschedule agId={remarcarId} service={service} slot={slot} profs={state.profs} onBack={() => setSlot(null)} onDone={setDone} />
          ) : (
            <ConfirmBooking service={service} slot={slot} profs={state.profs} onBack={() => setSlot(null)} onDone={setDone} />
          )}
        </ClientGate>
      </Page>
    );

  const eligible = service ? state.profs.filter((p) => !service.profissionais.length || service.profissionais.includes(p.id)) : [];

  return (
    <Page>
      <h1 className="brand-heading mb-1 text-2xl font-bold">{remarcarId ? "Remarcar horário" : "Agendar horário"}</h1>
      <p className="mb-6 text-muted">
        {remarcarId ? "Escolha o novo dia e horário. O horário antigo é liberado quando você confirmar." : `Escolha o ${type.service}, o dia e o horário.`}
      </p>
      {remarcarId && (
        <button onClick={() => setParams({})} className="mb-4 inline-flex min-h-11 items-center gap-1 font-medium text-brand-text">
          <ChevronLeft className="size-5" /> Desistir de remarcar
        </button>
      )}

      {!service ? (
        state.servicos.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {state.servicos.map((s) => (
              <li key={s.id}>
                <button onClick={() => setService(s)} className="brand-card flex min-h-20 w-full items-center justify-between gap-3 p-4 text-left hover:ring-2 hover:ring-brand">
                  <span>
                    <span className="block font-semibold">{s.nome}</span>
                    <span className="flex items-center gap-1 text-sm text-muted">
                      <Clock className="size-4" aria-hidden /> {s.duracao_min} min
                    </span>
                    {s.descricao && <span className="mt-1 block text-sm text-muted">{s.descricao}</span>}
                  </span>
                  <span className="shrink-0 font-semibold text-brand-text">{Number(s.preco) ? brl(s.preco) : "A combinar"}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={`Nenhum ${type.service} disponível`} message="Este estabelecimento ainda não cadastrou serviços para agendamento online." />
        )
      ) : (
        <>
          {!remarcarId && (
            <button onClick={() => { setService(null); setProf(""); }} className="mb-4 inline-flex min-h-11 items-center gap-1 font-medium text-brand-text">
              <ChevronLeft className="size-5" /> Trocar {type.service}: {service.nome}
            </button>
          )}
          {!remarcarId && eligible.length > 1 && (
            <div className="mb-6">
              <h2 className="mb-2 font-semibold">Profissional</h2>
              <div className="flex flex-wrap gap-2">
                {[{ id: "", nome: "Qualquer um" }, ...eligible].map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setProf(p.id)}
                    aria-pressed={prof === p.id}
                    className={`inline-flex min-h-12 items-center gap-2 rounded-btn border-2 px-4 font-medium ${prof === p.id ? "border-transparent bg-brand text-on-brand" : "border-line bg-surface"}`}
                  >
                    <User className="size-4" aria-hidden /> {p.nome}
                  </button>
                ))}
              </div>
            </div>
          )}
          <SlotPicker estId={est.id} service={service} prof={prof || null} days={Math.min(config?.limite_max_dias ?? 30, 60)} onPick={setSlot} />
        </>
      )}
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  return <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>;
}

function SlotPicker({ estId, service, prof, days, onPick }: { estId: string; service: Servico; prof: string | null; days: number; onPick: (s: Slot) => void }) {
  const dayList = useMemo(() => nextDays(days + 1), [days]);
  const [day, setDay] = useState(dayList[0]);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setSlots(null);
    setError(null);
    rpc<Slot[]>("horarios_livres", { p_est: estId, p_servico: service.id, p_profissional: prof, p_data: day }, "Não foi possível carregar os horários.")
      .then(setSlots)
      .catch((e) => setError(errorMessage(e)));
  }, [estId, service.id, prof, day]);
  useEffect(load, [load]);

  return (
    <>
      <h2 className="mb-2 font-semibold">Dia</h2>
      <div className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-2">
        {dayList.map((d) => {
          const active = d === day;
          const l = dayLabel(d);
          return (
            <button
              key={d}
              onClick={() => setDay(d)}
              aria-pressed={active}
              className={`flex min-h-16 min-w-20 shrink-0 flex-col items-center justify-center rounded-btn border-2 px-3 font-medium capitalize ${active ? "border-transparent bg-brand text-on-brand" : "border-line bg-surface"}`}
            >
              <span className="text-sm">{l.weekday}</span>
              <span>{l.day}</span>
            </button>
          );
        })}
      </div>

      <div className="mb-2 flex items-center">
        <h2 className="flex-1 font-semibold">Horário</h2>
        <button onClick={load} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand-text">
          <RefreshCw className="size-4" aria-hidden /> Atualizar
        </button>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !slots ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Carregando horários">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : slots.length ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {slots.map((s) => (
            <button key={s.inicio} onClick={() => onPick(s)} className="min-h-12 rounded-btn border-2 border-line bg-surface font-semibold hover:border-brand">
              {fmtTime(s.inicio)}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-card border-2 border-dashed border-line p-8 text-center">
          <CalendarX className="size-10 text-muted" aria-hidden />
          <p className="font-semibold">Sem horários livres neste dia</p>
          <p className="text-muted">Escolha outro dia acima.</p>
        </div>
      )}
    </>
  );
}

function useCountdown(until: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  if (!until) return null;
  return Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
}

/** Reserva o horário por alguns minutos e pede a confirmação do cliente. */
function ConfirmBooking({ service, slot, profs, onBack, onDone }: { service: Servico; slot: Slot; profs: Profissional[]; onBack: () => void; onDone: (a: Agendamento) => void }) {
  const { est } = useCliente();
  const key = useRef(newKey());
  const [hold, setHold] = useState<Agendamento | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [obs, setObs] = useState("");
  const [sending, setSending] = useState(false);
  const left = useCountdown(hold?.reserva_expira_em ?? null);

  useEffect(() => {
    let alive = true;
    rpc<Agendamento>("reservar_horario", { p_est: est.id, p_servico: service.id, p_profissional: slot.profissional_id, p_inicio: slot.inicio, p_chave: key.current }, "Não foi possível reservar o horário.")
      .then((a) => alive && setHold(a))
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [est.id, service.id, slot]);

  const back = () => {
    if (hold) rpc("liberar_reserva", { p_ag: hold.id }).catch(() => {});
    onBack();
  };

  const confirm = async () => {
    if (!hold) return;
    setSending(true);
    setError(null);
    try {
      onDone(await rpc<Agendamento>("confirmar_reserva", { p_ag: hold.id, p_observacao: obs }, "Não foi possível confirmar."));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  if (error && !hold)
    return (
      <div role="alert" className="brand-card flex flex-col items-center gap-3 p-8 text-center">
        <CalendarX className="size-12 text-danger" aria-hidden />
        <p className="text-lg font-semibold">{error}</p>
        <Button onClick={onBack}>Escolher outro horário</Button>
      </div>
    );
  if (!hold) return <LoadingState label="Reservando o horário para você..." />;

  const expired = left === 0;
  const profName = profs.find((p) => p.id === hold.profissional_id)?.nome;
  return (
    <div className="space-y-4">
      <div className="brand-card space-y-2 p-5">
        <h1 className="brand-heading text-2xl font-bold">Confirme seu horário</h1>
        <p className="text-lg">
          <strong>{service.nome}</strong>
          {profName && profs.length > 1 ? ` com ${profName}` : ""}
        </p>
        <p>{fmtLongDay(hold.inicio)} às {fmtTime(hold.inicio)}</p>
        <p className="text-muted">Duração: {service.duracao_min} min{Number(service.preco) ? ` · ${brl(service.preco)}` : ""}</p>
      </div>
      <div role="status" className={`flex items-center gap-3 rounded-card p-4 ${expired ? "bg-[color-mix(in_srgb,var(--b-danger)_12%,transparent)] text-danger" : "bg-brand-soft"}`}>
        <Hourglass className="size-6 shrink-0" aria-hidden />
        {expired ? (
          <p>O tempo acabou e o horário foi liberado. Escolha de novo.</p>
        ) : (
          <p>
            Guardamos este horário para você por <strong>{Math.floor((left ?? 0) / 60)}:{String((left ?? 0) % 60).padStart(2, "0")}</strong>. Confirme antes do tempo acabar.
          </p>
        )}
      </div>
      <Field label="Observação (opcional)" multiline value={obs} maxLength={300} placeholder="Algo que devemos saber?" onChange={(e) => setObs(e.target.value)} />
      {error && <p role="alert" className="font-medium text-danger">{error}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="outline" onClick={back}>Voltar</Button>
        {expired ? (
          <Button onClick={onBack}>Escolher de novo</Button>
        ) : (
          <Button onClick={confirm} loading={sending} icon={<CalendarCheck className="size-5" />} className="min-h-14 text-lg">
            Confirmar agendamento
          </Button>
        )}
      </div>
    </div>
  );
}

function ConfirmReschedule({ agId, service, slot, profs, onBack, onDone }: { agId: string; service: Servico; slot: Slot; profs: Profissional[]; onBack: () => void; onDone: (a: Agendamento) => void }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const profName = profs.find((p) => p.id === slot.profissional_id)?.nome;
  const confirm = async () => {
    setSending(true);
    setError(null);
    try {
      onDone(await rpc<Agendamento>("remarcar_agendamento", { p_ag: agId, p_inicio: slot.inicio, p_profissional: slot.profissional_id }, "Não foi possível remarcar."));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  };
  return (
    <div className="space-y-4">
      <div className="brand-card space-y-2 p-5">
        <h1 className="brand-heading text-2xl font-bold">Confirmar remarcação</h1>
        <p className="text-lg"><strong>{service.nome}</strong>{profName && profs.length > 1 ? ` com ${profName}` : ""}</p>
        <p>Novo horário: {fmtLongDay(slot.inicio)} às {fmtTime(slot.inicio)}</p>
      </div>
      {error && <p role="alert" className="font-medium text-danger">{error}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="outline" onClick={onBack}>Voltar</Button>
        <Button onClick={confirm} loading={sending} icon={<CalendarCheck className="size-5" />}>Confirmar novo horário</Button>
      </div>
    </div>
  );
}

function Done({ ag, profs, remarcado }: { ag: Agendamento; profs: Profissional[]; remarcado: boolean }) {
  const { est } = useCliente();
  const pendente = ag.status === "pendente";
  const profName = profs.find((p) => p.id === ag.profissional_id)?.nome;
  return (
    <div role="status" className="brand-card flex flex-col items-center gap-3 p-8 text-center">
      <CalendarCheck className="size-14 text-success" aria-hidden />
      <h1 className="brand-heading text-2xl font-bold">
        {remarcado ? "Horário remarcado!" : pendente ? "Pedido de horário enviado!" : "Horário confirmado!"}
      </h1>
      <p>
        {ag.servico_nome} — {fmtLongDay(ag.inicio)} às {fmtTime(ag.inicio)}
        {profName && profs.length > 1 ? ` com ${profName}` : ""}.
      </p>
      <p className="text-muted">
        {pendente
          ? `${est.branding.info.tradeName} vai confirmar o seu horário. Você recebe um aviso em "Meu perfil".`
          : "Você recebe a confirmação e os lembretes em \"Meu perfil\" (e por e-mail, se ativado)."}
      </p>
      <Link to={`/${est.slug}/perfil`} className="w-full sm:w-auto">
        <Button full>Ver meus agendamentos</Button>
      </Link>
    </div>
  );
}
