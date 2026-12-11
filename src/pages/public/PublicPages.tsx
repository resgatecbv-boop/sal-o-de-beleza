import { CalendarCheck, CalendarX, ChevronLeft, Clock, LogOut, Mail, ShoppingBag } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BUSINESS_TYPES } from "../../branding/defaults";
import { bookingConfirmation } from "../../branding/messages";
import { BrandMark, EstablishmentHome, brl } from "../../components/EstablishmentView";
import { Button, EmptyState, Skeleton } from "../../components/ui";
import { CATALOG, type Service } from "../../data/seed";
import { useEstablishment } from "./PublicLayout";

export function EstablishmentPage() {
  const { est } = useEstablishment();
  const navigate = useNavigate();
  return <EstablishmentHome est={est} onBook={() => navigate(`/${est.slug}/agendar`)} />;
}

function nextDays(n: number) {
  const out: Date[] = [];
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  for (let i = 0; i < n; i++) {
    out.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/** Horários de exemplo. Domingo sem atendimento, para mostrar o estado vazio. */
function slotsFor(day: Date): string[] {
  if (day.getDay() === 0) return [];
  const all = ["09:00", "10:00", "11:00", "13:30", "14:30", "15:30", "16:30", "18:00"];
  return all.filter((_, i) => (i + day.getDate()) % 3 !== 0);
}

const fmtDay = (d: Date) => d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });

export function BookingPage() {
  const { est } = useEstablishment();
  const type = BUSINESS_TYPES[est.branding.info.businessType];
  const services = CATALOG[est.id]?.services ?? [];
  const days = useMemo(() => nextDays(7), []);
  const [service, setService] = useState<Service | null>(null);
  const [day, setDay] = useState<Date>(days[0]);
  const [time, setTime] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [showEmail, setShowEmail] = useState(false);

  useEffect(() => {
    setLoadingSlots(true);
    setTime(null);
    const t = setTimeout(() => setLoadingSlots(false), 400);
    return () => clearTimeout(t);
  }, [day, service]);

  const slots = slotsFor(day);
  const when = time ? `${day.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })} às ${time}` : "";
  const confirmation = service && time
    ? bookingConfirmation(est.branding, { clientName: "Ana", service: service.name, when, link: `${location.origin}/${est.slug}/perfil` })
    : null;

  if (done && confirmation) {
    return (
      <main className="mx-auto max-w-xl px-4 py-8">
        <div role="status" className="brand-card flex flex-col items-center gap-3 p-8 text-center">
          <CalendarCheck className="size-14 text-success" aria-hidden />
          <h1 className="brand-heading text-2xl font-bold">Horário confirmado!</h1>
          <p>
            {service!.name} — {when}.
          </p>
          <p className="text-muted">Enviamos a confirmação por e-mail e WhatsApp com a identidade de {est.branding.info.tradeName}.</p>
          <div className="mt-2 grid w-full gap-3 sm:grid-cols-2">
            <Button variant="outline" icon={<Mail className="size-5" />} onClick={() => setShowEmail((v) => !v)}>
              {showEmail ? "Esconder e-mail" : "Ver e-mail enviado"}
            </Button>
            <Link to={`/${est.slug}/perfil`}>
              <Button full>Meus agendamentos</Button>
            </Link>
          </div>
        </div>
        {showEmail && (
          <iframe title="E-mail de confirmação" srcDoc={confirmation.email} className="mt-4 h-[560px] w-full rounded-card border border-line bg-white" />
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <h1 className="brand-heading mb-1 text-2xl font-bold">Agendar horário</h1>
      <p className="mb-6 text-muted">Escolha o {type.service}, o dia e o horário. Leva menos de um minuto.</p>

      {!service ? (
        services.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {services.map((s) => (
              <li key={s.id}>
                <button onClick={() => setService(s)} className="brand-card flex min-h-20 w-full items-center justify-between gap-3 p-4 text-left hover:ring-2 hover:ring-brand">
                  <span>
                    <span className="block font-semibold">{s.name}</span>
                    <span className="flex items-center gap-1 text-sm text-muted">
                      <Clock className="size-4" aria-hidden /> {s.minutes} min
                    </span>
                  </span>
                  <span className="font-semibold text-brand-text">{s.price ? brl(s.price) : "Grátis"}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={`Nenhum ${type.service} disponível`} message="Este estabelecimento ainda não cadastrou serviços para agendamento online." />
        )
      ) : (
        <>
          <button onClick={() => setService(null)} className="mb-4 inline-flex min-h-11 items-center gap-1 font-medium text-brand-text">
            <ChevronLeft className="size-5" /> Trocar {type.service}: {service.name}
          </button>

          <h2 className="mb-2 font-semibold">Dia</h2>
          <div className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-2">
            {days.map((d) => {
              const active = d.getTime() === day.getTime();
              return (
                <button
                  key={d.toISOString()}
                  onClick={() => setDay(d)}
                  aria-pressed={active}
                  className={`min-h-16 min-w-20 shrink-0 rounded-btn border-2 px-3 font-medium capitalize ${active ? "border-transparent bg-brand text-on-brand" : "border-line bg-surface"}`}
                >
                  {fmtDay(d)}
                </button>
              );
            })}
          </div>

          <h2 className="mb-2 font-semibold">Horário</h2>
          {loadingSlots ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Carregando horários">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : slots.length ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {slots.map((s) => (
                <button
                  key={s}
                  onClick={() => setTime(s)}
                  aria-pressed={time === s}
                  className={`min-h-12 rounded-btn border-2 font-semibold ${time === s ? "border-transparent bg-brand text-on-brand" : "border-line bg-surface"}`}
                >
                  {s}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 rounded-card border-2 border-dashed border-line p-8 text-center">
              <CalendarX className="size-10 text-muted" aria-hidden />
              <p className="font-semibold">Sem horários neste dia</p>
              <p className="text-muted">Escolha outro dia acima.</p>
            </div>
          )}

          <div className="sticky bottom-20 mt-8 md:bottom-4">
            <Button
              full
              className="min-h-14 text-lg shadow-lg"
              disabled={!time}
              loading={sending}
              onClick={() => {
                setSending(true);
                setTimeout(() => {
                  setSending(false);
                  setDone(true);
                }, 700);
              }}
            >
              {time ? `Confirmar ${time}` : "Escolha um horário"}
            </Button>
          </div>
        </>
      )}
    </main>
  );
}

export function StorePage() {
  const { est } = useEstablishment();
  const products = CATALOG[est.id]?.products ?? [];
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 400);
    return () => clearTimeout(t);
  }, []);
  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="brand-heading mb-1 text-2xl font-bold">Vitrine</h1>
      <p className="mb-6 text-muted">Produtos indicados por {est.branding.info.tradeName}. Retire no estabelecimento.</p>
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : products.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <li key={p.id} className="brand-card flex flex-col overflow-hidden">
              <div className="grid h-32 place-items-center bg-surface-alt">
                <ShoppingBag className="size-10 text-brand-text" aria-hidden />
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <p className="font-semibold">{p.name}</p>
                <p className="text-lg font-bold text-brand-text">{brl(p.price)}</p>
                <div className="mt-auto">
                  {p.stock > 0 ? (
                    <Button full>Reservar</Button>
                  ) : (
                    <Button full variant="outline" disabled>
                      Esgotado
                    </Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Nenhum produto na vitrine" message="Este estabelecimento ainda não colocou produtos à venda. Volte em breve!" />
      )}
    </main>
  );
}

export function ClientProfilePage() {
  const { est } = useEstablishment();
  const services = CATALOG[est.id]?.services ?? [];
  const next = services[0];
  return (
    <main className="mx-auto max-w-xl px-4 py-6">
      <div className="brand-card flex items-center gap-4 p-5">
        <span className="brand-heading grid size-16 place-items-center rounded-full bg-brand-soft text-2xl font-bold text-brand-text">A</span>
        <div className="min-w-0 flex-1">
          <h1 className="brand-heading text-xl font-bold">Olá, Ana</h1>
          <p className="truncate text-muted">Cliente de {est.branding.info.tradeName}</p>
        </div>
        <BrandMark est={est} size={40} />
      </div>

      <h2 className="brand-heading mt-6 mb-3 text-lg font-semibold">Próximos horários</h2>
      {next ? (
        <div className="brand-card border-l-4 p-4" style={{ borderLeftColor: "var(--b-primary)" }}>
          <p className="font-semibold">{next.name}</p>
          <p className="text-muted">Sexta-feira, 10:00</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="outline">Remarcar</Button>
            <Button variant="danger">Cancelar</Button>
          </div>
        </div>
      ) : (
        <EmptyState title="Nenhum horário marcado" action={<Link to={`/${est.slug}/agendar`}><Button>Agendar agora</Button></Link>} />
      )}

      <h2 className="brand-heading mt-6 mb-3 text-lg font-semibold">Histórico</h2>
      <EmptyState title="Você ainda não tem atendimentos anteriores" message="Depois do seu primeiro atendimento, ele aparece aqui." />

      <div className="mt-6">
        <Button variant="ghost" full icon={<LogOut className="size-5" />}>
          Sair
        </Button>
      </div>
    </main>
  );
}
