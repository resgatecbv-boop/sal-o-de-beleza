import type { Session } from "@supabase/supabase-js";
import { DatabaseZap } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Establishment } from "../../branding/types";
import { ErrorState, LoadingState } from "../../components/ui";
import { errorMessage, rpc, select, db } from "../../data/api";
import { LoginCard, useSession } from "../../data/auth";
import { supabase } from "../../data/supabase";
import type { Cliente, ConfigPublica } from "../../data/types";
import { CadastroClienteForm } from "./CadastroCliente";

export interface CartItem {
  variacao_id: string;
  quantidade: number;
}

interface ClienteCtx {
  est: Establishment;
  session: Session | null | undefined;
  /** undefined = carregando; null = ainda sem cadastro neste estabelecimento. */
  cliente: Cliente | null | undefined;
  clienteError: string | null;
  setCliente: (c: Cliente) => void;
  reloadCliente: () => void;
  config: ConfigPublica | null;
  cart: CartItem[];
  setCartQty: (variacaoId: string, qtd: number) => void;
  clearCart: () => void;
}

const Ctx = createContext<ClienteCtx | null>(null);

export function useCliente() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCliente fora do ClienteProvider");
  return c;
}

function useCart(estId: string) {
  const key = `salao:v1:carrinho:${estId}`;
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? "[]");
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(cart));
  }, [key, cart]);
  const setCartQty = useCallback((variacao_id: string, quantidade: number) => {
    setCart((c) => {
      const rest = c.filter((i) => i.variacao_id !== variacao_id);
      return quantidade > 0 ? [...rest, { variacao_id, quantidade: Math.min(99, quantidade) }] : rest;
    });
  }, []);
  const clearCart = useCallback(() => setCart([]), []);
  return { cart, setCartQty, clearCart };
}

export function ClienteProvider({ est, children }: { est: Establishment; children: ReactNode }) {
  const session = useSession();
  const [cliente, setCliente] = useState<Cliente | null | undefined>(undefined);
  const [clienteError, setClienteError] = useState<string | null>(null);
  const [config, setConfig] = useState<ConfigPublica | null>(null);
  const { cart, setCartQty, clearCart } = useCart(est.id);
  const userId = session?.user.id;

  const reloadCliente = useCallback(() => {
    if (!supabase || !userId) {
      setCliente(session === undefined ? undefined : null);
      return;
    }
    setCliente(undefined);
    setClienteError(null);
    select<Cliente[]>(db().from("clientes").select("*").eq("estabelecimento_id", est.id).eq("usuario_id", userId))
      .then((rows) => setCliente(rows[0] ?? null))
      .catch((e) => setClienteError(errorMessage(e)));
  }, [est.id, userId, session]);

  useEffect(reloadCliente, [reloadCliente]);

  useEffect(() => {
    if (!supabase) return;
    rpc<ConfigPublica>("config_publica", { p_est: est.id })
      .then(setConfig)
      .catch(() => setConfig(null));
  }, [est.id]);

  const value = useMemo(
    () => ({ est, session, cliente, clienteError, setCliente, reloadCliente, config, cart, setCartQty, clearCart }),
    [est, session, cliente, clienteError, reloadCliente, config, cart, setCartQty, clearCart],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Aviso honesto para quando o site roda sem banco (modo demonstração). */
export function NeedsDatabase({ what }: { what: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card border-2 border-dashed border-line px-6 py-12 text-center">
      <DatabaseZap className="size-10 text-muted" aria-hidden />
      <p className="text-lg font-semibold">{what} ainda não está disponível</p>
      <p className="max-w-sm text-muted">Esta função precisa do banco de dados conectado. O estabelecimento ainda está terminando a configuração.</p>
    </div>
  );
}

/**
 * Exige login e cadastro completo antes de mostrar o conteúdo. No primeiro
 * acesso, pede os dados do cliente (nome, celular, endereço, preferências e
 * aceite dos termos).
 */
export function ClientGate({ children, motivo }: { children: ReactNode; motivo: string }) {
  const { session, cliente, clienteError, reloadCliente, setCliente } = useCliente();
  if (!supabase) return <NeedsDatabase what="A área do cliente" />;
  if (session === undefined) return <LoadingState label="Verificando acesso..." />;
  if (!session)
    return (
      <div className="flex justify-center">
        <LoginCard title="Entre ou crie sua conta" text={`Digite seu e-mail ${motivo}. Enviamos um link de acesso, sem senha para lembrar. Se for seu primeiro acesso, a conta é criada automaticamente.`} />
      </div>
    );
  if (clienteError) return <ErrorState message={clienteError} onRetry={reloadCliente} />;
  if (cliente === undefined) return <LoadingState label="Carregando seu cadastro..." />;
  if (cliente === null)
    return (
      <div className="mx-auto max-w-xl">
        <h1 className="brand-heading mb-1 text-2xl font-bold">Complete seu cadastro</h1>
        <p className="mb-5 text-muted">Só no primeiro acesso. Seus dados ficam visíveis apenas para você e para o estabelecimento.</p>
        <CadastroClienteForm novo email={session.user.email ?? ""} onSaved={setCliente} />
      </div>
    );
  return <>{children}</>;
}
