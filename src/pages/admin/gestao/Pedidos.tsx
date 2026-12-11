import { Check, X } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Checkbox, EmptyState, ErrorState, Field, LoadingState, Modal, Tabs, Toast, type ToastData } from "../../../components/ui";
import { db, errorMessage, rpc, select } from "../../../data/api";
import type { Pedido, StatusPedido } from "../../../data/types";
import { brl, fmtDateTime, STATUS_PEDIDO } from "../../../lib/format";
import { useLoad } from "../../../lib/useLoad";
import { PageHeader, useGestao } from "./GestaoLayout";

type Filtro = "aguardando" | "pagos" | "encerrados";
const FILTROS: Record<Filtro, StatusPedido[]> = {
  aguardando: ["aguardando_pagamento"],
  pagos: ["confirmado"],
  encerrados: ["cancelado", "expirado", "reembolsado"],
};

export function PedidosPage() {
  const { est, resumo, reloadResumo } = useGestao();
  const [filtro, setFiltro] = useState<Filtro>("aguardando");
  const { data, error, reload } = useLoad(
    async () => {
      await rpc("processar_pendencias", {}).catch(() => {});
      return select<Pedido[]>(
        db().from("pedidos").select("*, pedido_itens(*), clientes(nome, telefone, email)").eq("estabelecimento_id", est.id).in("status", FILTROS[filtro]).order("criado_em", { ascending: false }).limit(200),
      );
    },
    [est.id, filtro],
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [cancel, setCancel] = useState<Pedido | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const refresh = (msg: string) => {
    setToast({ kind: "sucesso", message: msg });
    reload();
    reloadResumo();
  };

  return (
    <>
      <PageHeader title="Pedidos" text="Confirme o pagamento para baixar o estoque e dar os pontos ao cliente." />
      <Tabs<Filtro>
        label="Filtro de pedidos"
        value={filtro}
        onChange={setFiltro}
        tabs={[
          { id: "aguardando", label: "Aguardando pagamento", badge: resumo?.pedidos_aguardando },
          { id: "pagos", label: "Pagos" },
          { id: "encerrados", label: "Cancelados e expirados" },
        ]}
      />
      {error ? <ErrorState message={error} onRetry={reload} /> : !data ? <LoadingState /> : data.length ? (
        <ul className="space-y-3">
          {data.map((p) => (
            <li key={p.id} className="brand-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="flex-1 font-semibold">#{p.numero} · {p.clientes?.nome}</p>
                <Badge tone={STATUS_PEDIDO[p.status].tone}>{STATUS_PEDIDO[p.status].label}</Badge>
              </div>
              <p className="text-sm text-muted">
                {fmtDateTime(p.criado_em)}
                {p.clientes?.telefone && <> · <a className="underline" href={`tel:${p.clientes.telefone}`}>{p.clientes.telefone}</a></>}
              </p>
              <ul className="my-2 text-sm">
                {p.pedido_itens?.map((i) => <li key={i.id}>{i.quantidade}× {i.descricao} — {brl(i.preco_unitario * i.quantidade)}</li>)}
              </ul>
              <p className="font-bold">Total: {brl(p.total)}</p>
              {p.observacao && <p className="text-sm">Obs.: {p.observacao}</p>}
              {p.status === "aguardando_pagamento" && <p className="text-sm text-muted">Reserva até {fmtDateTime(p.reserva_expira_em)}</p>}
              {p.motivo_cancelamento && <p className="text-sm text-muted">Motivo: {p.motivo_cancelamento}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {(p.status === "aguardando_pagamento" || p.status === "expirado") && (
                  <Button icon={<Check className="size-4" />} loading={busy === p.id} onClick={async () => {
                    setBusy(p.id);
                    try {
                      await rpc("confirmar_pedido", { p_pedido: p.id });
                      refresh(`Pagamento do pedido #${p.numero} confirmado. Estoque baixado e pontos creditados.`);
                    } catch (e) {
                      setToast({ kind: "erro", message: errorMessage(e) });
                    } finally {
                      setBusy(null);
                    }
                  }}>Confirmar pagamento</Button>
                )}
                {(p.status === "aguardando_pagamento" || p.status === "confirmado") && (
                  <Button variant="danger" icon={<X className="size-4" />} onClick={() => setCancel(p)}>
                    {p.status === "confirmado" ? "Cancelar / reembolsar" : "Cancelar"}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Nenhum pedido aqui" />
      )}
      {cancel && <CancelarPedido pedido={cancel} onClose={() => setCancel(null)} onDone={(m) => { setCancel(null); refresh(m); }} />}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

function CancelarPedido({ pedido, onClose, onDone }: { pedido: Pedido; onClose: () => void; onDone: (msg: string) => void }) {
  const [motivo, setMotivo] = useState("");
  const [reembolso, setReembolso] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pago = pedido.status === "confirmado";
  return (
    <Modal title={`Cancelar pedido #${pedido.numero}?`} onClose={onClose}>
      <p className="mb-3">
        {pago
          ? "Os produtos voltam para o estoque e os pontos desta compra que o cliente ainda não usou são estornados (se essa regra estiver ativa). A devolução do dinheiro é feita por você, fora do sistema."
          : "A reserva é liberada e os produtos voltam para a loja."}
      </p>
      <Field label="Motivo (o cliente verá)" value={motivo} maxLength={200} onChange={(e) => setMotivo(e.target.value)} />
      {pago && <Checkbox checked={reembolso} onChange={setReembolso} label="Marcar como reembolsado" />}
      {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onClose}>Voltar</Button>
        <Button variant="danger" loading={busy} onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await rpc("cancelar_pedido", { p_pedido: pedido.id, p_motivo: motivo, p_reembolso: pago && reembolso });
            onDone(`Pedido #${pedido.numero} cancelado.`);
          } catch (e) {
            setError(errorMessage(e));
            setBusy(false);
          }
        }}>Cancelar pedido</Button>
      </div>
    </Modal>
  );
}
