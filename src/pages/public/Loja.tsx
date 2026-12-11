import { CheckCircle2, Minus, PackageCheck, Plus, ShoppingBag, ShoppingCart, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Badge, Button, EmptyState, ErrorState, Field, LoadingState, Modal, Select, Skeleton } from "../../components/ui";
import { db, errorMessage, newKey, rpc, select } from "../../data/api";
import { supabase } from "../../data/supabase";
import type { Pedido, Produto, Variacao } from "../../data/types";
import { brl, fmtDateTime, pointsFor, precoAtual } from "../../lib/format";
import { ClientGate, NeedsDatabase, useCliente } from "./clienteContext";

export function useProdutosLoja(estId: string) {
  const [produtos, setProdutos] = useState<Produto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    if (!supabase) return;
    setError(null);
    // Devolve à loja as reservas de pedidos que não foram pagos no prazo.
    rpc("liberar_reservas_vencidas", {})
      .catch(() => {})
      .then(() => select<Produto[]>(
      db().from("produtos").select("*, produto_variacoes(*)").eq("estabelecimento_id", estId).is("removido_em", null).neq("situacao", "indisponivel").order("nome"),
      "Não foi possível carregar os produtos.",
    ))
      .then((ps) =>
        setProdutos(
          ps.map((p) => ({ ...p, produto_variacoes: p.produto_variacoes.filter((v) => v.ativo).sort((a, b) => a.ordem - b.ordem) })).filter((p) => p.produto_variacoes.length),
        ),
      )
      .catch((e) => setError(errorMessage(e)));
  }, [estId]);
  useEffect(load, [load]);
  return { produtos, error, reload: load };
}

const livre = (v: Variacao) => Math.max(0, v.estoque - v.reservado);

function Availability({ qty }: { qty: number }) {
  if (qty <= 0) return <Badge tone="erro">Esgotado</Badge>;
  if (qty <= 3) return <Badge tone="aviso">Últimas {qty} unidades</Badge>;
  return <Badge tone="ok">Disponível</Badge>;
}

function ProductCard({ p, onAdd }: { p: Produto; onAdd: (v: Variacao) => void }) {
  const [varId, setVarId] = useState(p.produto_variacoes[0].id);
  const v = p.produto_variacoes.find((x) => x.id === varId) ?? p.produto_variacoes[0];
  const promo = p.situacao === "promocao" && p.preco_promocional != null;
  const foto = p.fotos[0];
  return (
    <li className="brand-card flex flex-col overflow-hidden">
      <div className="relative grid aspect-[4/3] place-items-center bg-surface-alt">
        {foto ? (
          <img src={foto.url} alt={p.nome} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <ShoppingBag className="size-10 text-brand-text" aria-hidden />
        )}
        {promo && <span className="absolute top-2 left-2 rounded-full bg-brand px-3 py-1 text-sm font-bold text-on-brand">Promoção</span>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        {p.categoria && <p className="text-sm text-muted">{p.categoria}</p>}
        <p className="font-semibold">{p.nome}</p>
        {p.descricao && <p className="line-clamp-3 text-sm text-muted">{p.descricao}</p>}
        <p className="flex items-baseline gap-2">
          <span className="text-lg font-bold text-brand-text">{brl(precoAtual(p))}</span>
          {promo && <span className="text-sm text-muted line-through">{brl(p.preco)}</span>}
        </p>
        {p.produto_variacoes.length > 1 && (
          <Select label="Opção" id={`var-${p.id}`} value={varId} onChange={(e) => setVarId(e.target.value)}>
            {p.produto_variacoes.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nome}{livre(x) <= 0 ? " (esgotado)" : ""}
              </option>
            ))}
          </Select>
        )}
        <div>
          <Availability qty={livre(v)} />
        </div>
        <div className="mt-auto pt-2">
          {livre(v) > 0 ? (
            <Button full icon={<ShoppingCart className="size-5" />} onClick={() => onAdd(v)}>
              Comprar
            </Button>
          ) : (
            <Button full variant="outline" disabled>
              Esgotado
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

interface CartLine {
  produto: Produto;
  variacao: Variacao;
  quantidade: number;
}

function useCartLines(produtos: Produto[] | null) {
  const { cart } = useCliente();
  return useMemo(() => {
    if (!produtos) return [];
    const out: CartLine[] = [];
    for (const item of cart) {
      for (const p of produtos) {
        const v = p.produto_variacoes.find((x) => x.id === item.variacao_id);
        if (v) out.push({ produto: p, variacao: v, quantidade: item.quantidade });
      }
    }
    return out;
  }, [cart, produtos]);
}

function CartList({ lines, editable }: { lines: CartLine[]; editable: boolean }) {
  const { setCartQty } = useCliente();
  return (
    <ul className="divide-y divide-line">
      {lines.map(({ produto, variacao, quantidade }) => {
        const max = livre(variacao);
        return (
          <li key={variacao.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {produto.nome}
                {variacao.nome !== "Único" ? ` — ${variacao.nome}` : ""}
              </p>
              <p className="text-sm text-muted">{brl(precoAtual(produto))} cada</p>
              {quantidade > max && <p className="text-sm text-danger">Só há {max} disponível(is).</p>}
            </div>
            {editable ? (
              <div className="flex items-center gap-1">
                <button className="grid size-11 place-items-center rounded-full border-2 border-line" aria-label="Diminuir" onClick={() => setCartQty(variacao.id, quantidade - 1)}>
                  {quantidade === 1 ? <Trash2 className="size-4" /> : <Minus className="size-4" />}
                </button>
                <span className="w-8 text-center font-semibold" aria-live="polite">{quantidade}</span>
                <button className="grid size-11 place-items-center rounded-full border-2 border-line disabled:opacity-40" aria-label="Aumentar" disabled={quantidade >= max} onClick={() => setCartQty(variacao.id, quantidade + 1)}>
                  <Plus className="size-4" />
                </button>
              </div>
            ) : (
              <span className="font-semibold">× {quantidade}</span>
            )}
            <span className="w-24 text-right font-semibold">{brl(precoAtual(produto) * quantidade)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function StorePage() {
  const { est, cart, setCartQty } = useCliente();
  const navigate = useNavigate();
  const { produtos, error, reload } = useProdutosLoja(est.id);
  const [showCart, setShowCart] = useState(false);
  const [cat, setCat] = useState("");
  const lines = useCartLines(produtos);
  const count = cart.reduce((n, i) => n + i.quantidade, 0);
  const total = lines.reduce((n, l) => n + precoAtual(l.produto) * l.quantidade, 0);
  const cats = useMemo(() => [...new Set((produtos ?? []).map((p) => p.categoria).filter(Boolean))] as string[], [produtos]);

  if (!supabase)
    return (
      <main className="mx-auto max-w-5xl px-4 py-6">
        <NeedsDatabase what="A loja" />
      </main>
    );

  const add = (v: Variacao) => {
    const atual = cart.find((i) => i.variacao_id === v.id)?.quantidade ?? 0;
    setCartQty(v.id, Math.min(atual + 1, livre(v)));
    setShowCart(true);
  };

  const shown = (produtos ?? []).filter((p) => !cat || p.categoria === cat);

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-6 flex items-start gap-3">
        <div className="flex-1">
          <h1 className="brand-heading mb-1 text-2xl font-bold">Loja</h1>
          <p className="text-muted">Produtos de {est.branding.info.tradeName}. Retire no estabelecimento.</p>
        </div>
        <Button variant="outline" icon={<ShoppingCart className="size-5" />} onClick={() => setShowCart(true)} aria-label={`Carrinho com ${count} itens`}>
          {count}
        </Button>
      </div>
      {cats.length > 1 && (
        <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {["", ...cats].map((c) => (
            <button key={c || "todas"} onClick={() => setCat(c)} aria-pressed={cat === c} className={`min-h-11 shrink-0 rounded-full px-4 font-medium ${cat === c ? "bg-brand text-on-brand" : "bg-surface-alt"}`}>
              {c || "Todas"}
            </button>
          ))}
        </div>
      )}
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !produtos ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-72" />
          ))}
        </div>
      ) : shown.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((p) => (
            <ProductCard key={p.id} p={p} onAdd={add} />
          ))}
        </ul>
      ) : (
        <EmptyState title="Nenhum produto na loja" message="Este estabelecimento ainda não colocou produtos à venda. Volte em breve!" />
      )}

      {count > 0 && !showCart && (
        <div className="sticky bottom-20 mt-6 md:bottom-4">
          <Button full className="min-h-14 text-lg shadow-lg" icon={<ShoppingCart className="size-5" />} onClick={() => setShowCart(true)}>
            Ver carrinho ({count}) · {brl(total)}
          </Button>
        </div>
      )}

      {showCart && (
        <Modal title="Seu carrinho" onClose={() => setShowCart(false)}>
          {lines.length ? (
            <>
              <CartList lines={lines} editable />
              <p className="mt-3 flex justify-between text-lg font-bold">
                <span>Total</span> <span>{brl(total)}</span>
              </p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <Button variant="outline" onClick={() => setShowCart(false)}>Continuar comprando</Button>
                <Button onClick={() => navigate(`/${est.slug}/loja/finalizar`)} disabled={lines.some((l) => l.quantidade > livre(l.variacao))}>
                  Finalizar pedido
                </Button>
              </div>
            </>
          ) : (
            <EmptyState title="Seu carrinho está vazio" message="Toque em Comprar em um produto para adicionar." />
          )}
        </Modal>
      )}
    </main>
  );
}

/** Finalização: reserva os produtos até o prazo de pagamento. */
export function CheckoutPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-6">
      <ClientGate motivo="para finalizar sua compra">
        <Checkout />
      </ClientGate>
    </main>
  );
}

function Checkout() {
  const { est, config, cart, clearCart } = useCliente();
  const { produtos, error, reload } = useProdutosLoja(est.id);
  const lines = useCartLines(produtos);
  const key = useRef(newKey());
  const [obs, setObs] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [pedido, setPedido] = useState<Pedido | null>(null);

  if (pedido)
    return (
      <div role="status" className="brand-card flex flex-col items-center gap-3 p-8 text-center">
        <CheckCircle2 className="size-14 text-success" aria-hidden />
        <h1 className="brand-heading text-2xl font-bold">Pedido #{pedido.numero} recebido!</h1>
        <p className="text-lg">Total: <strong>{brl(pedido.total)}</strong></p>
        <p>Os produtos estão reservados para você até <strong>{fmtDateTime(pedido.reserva_expira_em)}</strong>.</p>
        {config?.instrucoes_pagamento ? (
          <div className="w-full rounded-card bg-brand-soft p-4 text-left">
            <p className="font-semibold">Como pagar</p>
            <p className="whitespace-pre-line">{config.instrucoes_pagamento}</p>
          </div>
        ) : (
          <p className="text-muted">O pagamento é feito diretamente com {est.branding.info.tradeName}.</p>
        )}
        <p className="text-muted">Se o pagamento não for confirmado até o prazo, a reserva é cancelada automaticamente e os produtos voltam para a loja.</p>
        <Link to={`/${est.slug}/perfil?aba=pedidos`} className="w-full">
          <Button full>Ver meus pedidos</Button>
        </Link>
      </div>
    );

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!produtos) return <LoadingState label="Carregando seu carrinho..." />;
  if (!lines.length)
    return (
      <EmptyState
        title="Seu carrinho está vazio"
        action={
          <Link to={`/${est.slug}/loja`}>
            <Button>Ver produtos</Button>
          </Link>
        }
      />
    );

  const total = lines.reduce((n, l) => n + precoAtual(l.produto) * l.quantidade, 0);
  const pontosValor = lines.filter((l) => l.produto.participa_pontos).reduce((n, l) => n + precoAtual(l.produto) * l.quantidade, 0);
  const pontos = config?.pontos_ativo ? pointsFor(pontosValor, Number(config.pontos_por_real), config.pontos_por_compra) : 0;

  const send = async () => {
    setSending(true);
    setSendError(null);
    try {
      const p = await rpc<Pedido>("criar_pedido", { p_est: est.id, p_itens: cart, p_chave: key.current, p_observacao: obs }, "Não foi possível concluir o pedido.");
      clearCart();
      setPedido(p);
    } catch (e) {
      // Mantém a mesma chave: se o pedido chegou a ser criado e só a resposta
      // se perdeu, tentar de novo devolve o mesmo pedido em vez de duplicar.
      setSendError(errorMessage(e));
      reload();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="brand-heading text-2xl font-bold">Finalizar pedido</h1>
      <div className="brand-card p-5">
        <CartList lines={lines} editable={!sending} />
        <p className="mt-3 flex justify-between text-lg font-bold">
          <span>Total</span> <span>{brl(total)}</span>
        </p>
        {pontos > 0 && <p className="mt-1 text-sm text-success">Você ganha {pontos} pontos quando o pagamento for confirmado.</p>}
      </div>
      <div className="brand-card space-y-2 p-5">
        <p className="flex items-center gap-2 font-semibold">
          <PackageCheck className="size-5 text-brand-text" aria-hidden /> Retirada no estabelecimento
        </p>
        <p className="text-muted">
          Ao confirmar, os produtos ficam reservados por {formatPrazo(config?.prazo_reserva_pedido_min ?? 120)} enquanto você faz o pagamento.
        </p>
        {config?.instrucoes_pagamento && <p className="whitespace-pre-line">{config.instrucoes_pagamento}</p>}
      </div>
      <Field label="Observação (opcional)" multiline value={obs} maxLength={300} onChange={(e) => setObs(e.target.value)} />
      {sendError && <p role="alert" className="font-medium text-danger">{sendError}</p>}
      <Button full loading={sending} className="min-h-14 text-lg" onClick={send} disabled={lines.some((l) => l.quantidade > livre(l.variacao))}>
        Confirmar pedido · {brl(total)}
      </Button>
    </div>
  );
}

export function formatPrazo(min: number) {
  if (min < 60) return `${min} minutos`;
  if (min % 1440 === 0) return `${min / 1440} dia(s)`;
  if (min % 60 === 0) return `${min / 60} hora(s)`;
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`;
}
