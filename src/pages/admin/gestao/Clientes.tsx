import { Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Badge, Button, EmptyState, ErrorState, Field, LoadingState, Modal, Tabs } from "../../../components/ui";
import { db, errorMessage, rpc, select } from "../../../data/api";
import type { Agendamento, Cliente, MovimentoPontos, Pedido } from "../../../data/types";
import { brl, fmtDate, fmtDateTime, maskCep, maskPhone, STATUS_AGENDAMENTO, STATUS_PEDIDO, TIPO_PONTOS } from "../../../lib/format";
import { useLoad } from "../../../lib/useLoad";
import { PageHeader, useGestao } from "./GestaoLayout";

const PERIODO = { manha: "Manhã", tarde: "Tarde", noite: "Noite" } as const;

export function saldoDe(movs: MovimentoPontos[]) {
  const now = Date.now();
  return movs.filter((m) => m.restante > 0 && (!m.expira_em || new Date(m.expira_em).getTime() > now)).reduce((n, m) => n + m.restante, 0);
}

export function ClientesPage() {
  const { est } = useGestao();
  const { data, error, reload } = useLoad(() => select<Cliente[]>(db().from("clientes").select("*").eq("estabelecimento_id", est.id).order("nome")), [est.id]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Cliente | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const digits = q.replace(/\D/g, "");
  const shown = data.filter((c) => !q || norm(`${c.nome} ${c.email}`).includes(norm(q.trim())) || (digits.length >= 3 && c.telefone.includes(digits)));
  return (
    <>
      <PageHeader title="Clientes" text={`${data.length} cliente(s) cadastrado(s). Os dados são visíveis só para a equipe.`} />
      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, e-mail ou celular" aria-label="Buscar cliente" className="min-h-12 w-full rounded-xl border-2 border-line bg-surface pr-4 pl-10" />
      </div>
      {shown.length ? (
        <ul className="grid gap-2 md:grid-cols-2">
          {shown.map((c) => (
            <li key={c.id}>
              <button onClick={() => setOpen(c)} className="brand-card flex w-full items-center gap-3 p-4 text-left hover:ring-2 hover:ring-brand">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft font-bold text-brand-text">{c.nome.charAt(0)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{c.nome}</span>
                  <span className="block truncate text-sm text-muted">{maskPhone(c.telefone)} · {c.email}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={data.length ? "Nenhum cliente encontrado" : "Nenhum cliente ainda"} message={data.length ? undefined : "Quando alguém se cadastrar pelo site, aparece aqui."} />
      )}
      {open && <ClienteModal c={open} onClose={() => setOpen(null)} />}
    </>
  );
}

type Aba = "dados" | "agendamentos" | "compras" | "pontos";

function ClienteModal({ c, onClose }: { c: Cliente; onClose: () => void }) {
  const [aba, setAba] = useState<Aba>("dados");
  const { data, error, reload } = useLoad(
    () =>
      Promise.all([
        select<Agendamento[]>(db().from("agendamentos").select("*, profissionais(nome)").eq("cliente_id", c.id).neq("status", "expirado").order("inicio", { ascending: false }).limit(100)),
        select<Pedido[]>(db().from("pedidos").select("*, pedido_itens(*)").eq("cliente_id", c.id).order("criado_em", { ascending: false }).limit(100)),
        select<MovimentoPontos[]>(db().from("pontos_movimentos").select("*").eq("cliente_id", c.id).order("id", { ascending: false })),
      ]),
    [c.id],
  );
  return (
    <Modal title={c.nome} onClose={onClose}>
      <Tabs<Aba> label="Dados do cliente" value={aba} onChange={setAba} tabs={[{ id: "dados", label: "Dados" }, { id: "agendamentos", label: "Agenda" }, { id: "compras", label: "Compras" }, { id: "pontos", label: "Pontos" }]} />
      {aba === "dados" && (
        <dl className="grid gap-2 text-sm">
          <Row k="Celular" v={<a className="underline" href={`tel:${c.telefone}`}>{maskPhone(c.telefone)}</a>} />
          <Row k="E-mail" v={<a className="underline" href={`mailto:${c.email}`}>{c.email}</a>} />
          <Row k="Endereço" v={`${c.logradouro}, ${c.numero}${c.complemento ? ` - ${c.complemento}` : ""}, ${c.bairro}, ${c.cidade}/${c.uf}, CEP ${maskCep(c.cep)}`} />
          <Row k="Período preferido" v={c.periodo_preferido ? PERIODO[c.periodo_preferido] : "Sem preferência"} />
          <Row k="Observações" v={c.observacoes ?? "—"} />
          <Row k="E-mails de agenda" v={c.aceita_email ? "Aceita" : "Não aceita"} />
          <Row k="Promoções" v={c.aceita_promocoes ? "Aceita receber" : "Não aceita"} />
          <Row k="Cliente desde" v={fmtDate(c.criado_em)} />
          <Row k="Termos aceitos em" v={`${fmtDateTime(c.termos_aceitos_em)} (versão ${c.versao_termos})`} />
        </dl>
      )}
      {aba !== "dados" && (error ? <ErrorState message={error} onRetry={reload} /> : !data ? <LoadingState /> : (
        <>
          {aba === "agendamentos" && (data[0].length ? (
            <ul className="divide-y divide-line">
              {data[0].map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="flex-1">{fmtDateTime(a.inicio)} · {a.servico_nome}</span>
                  <Badge tone={STATUS_AGENDAMENTO[a.status].tone}>{STATUS_AGENDAMENTO[a.status].label}</Badge>
                </li>
              ))}
            </ul>
          ) : <p className="text-muted">Nenhum agendamento.</p>)}
          {aba === "compras" && (data[1].length ? (
            <ul className="divide-y divide-line">
              {data[1].map((p) => (
                <li key={p.id} className="py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex-1 font-medium">#{p.numero} · {fmtDate(p.criado_em)} · {brl(p.total)}</span>
                    <Badge tone={STATUS_PEDIDO[p.status].tone}>{STATUS_PEDIDO[p.status].label}</Badge>
                  </div>
                  <p className="text-sm text-muted">{p.pedido_itens?.map((i) => `${i.quantidade}× ${i.descricao}`).join(", ")}</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-muted">Nenhuma compra.</p>)}
          {aba === "pontos" && <PontosCliente c={c} movs={data[2]} onChanged={reload} />}
        </>
      ))}
    </Modal>
  );
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-2">
      <dt className="text-muted">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function PontosCliente({ c, movs, onChanged }: { c: Cliente; movs: MovimentoPontos[]; onChanged: () => void }) {
  const [pts, setPts] = useState("");
  const [motivo, setMotivo] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  return (
    <>
      <p className="mb-3 text-lg">Saldo: <strong>{saldoDe(movs)} pontos</strong></p>
      <div className="mb-4 grid gap-2 rounded-card bg-surface-alt p-3 sm:grid-cols-[110px_1fr_auto] sm:items-end">
        <Field label="Pontos" type="number" inputMode="numeric" value={pts} onChange={(e) => setPts(e.target.value)} hint="Negativo para tirar" />
        <Field label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        <Button loading={busy} disabled={!pts || Number(pts) === 0} onClick={async () => {
          setBusy(true);
          setMsg(null);
          try {
            const s = await rpc<number>("ajustar_pontos", { p_cliente: c.id, p_pontos: Number(pts), p_motivo: motivo });
            setMsg({ ok: true, t: `Ajuste feito. Novo saldo: ${s} pontos.` });
            setPts("");
            setMotivo("");
            onChanged();
          } catch (e) {
            setMsg({ ok: false, t: errorMessage(e) });
          } finally {
            setBusy(false);
          }
        }}>Ajustar</Button>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mb-2 ${msg.ok ? "text-success" : "text-danger"}`}>{msg.t}</p>}
      {movs.length ? (
        <ul className="divide-y divide-line">
          {movs.map((m) => (
            <li key={m.id} className="flex items-center gap-2 py-2 text-sm">
              <span className="flex-1">{fmtDate(m.criado_em)} · {TIPO_PONTOS[m.tipo]} · {m.descricao}</span>
              <span className={`font-bold ${m.pontos > 0 ? "text-success" : "text-danger"}`}>{m.pontos > 0 ? `+${m.pontos}` : m.pontos}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">Sem movimentação de pontos.</p>
      )}
    </>
  );
}
