import { supabase } from "./supabase";

/** Erro com mensagem pronta para mostrar ao usuário. */
export class ApiError extends Error {}

/** Converte um erro do Supabase em uma mensagem clara em português. */
export function friendlyError(error: { message?: string; code?: string } | null | undefined, fallback: string): ApiError {
  if (error) console.error("[supabase]", error.code ?? "", error.message ?? error);
  const code = error?.code;
  const msg = error?.message ?? "";
  // Mensagens das funções do banco (regras de negócio) já vêm em português.
  if (code === "P0001" && msg) return new ApiError(msg);
  if (code === "PGRST202" || code === "PGRST205" || code === "42883" || code === "42P01")
    return new ApiError("O banco de dados ainda não está atualizado. Rode o arquivo supabase/configurar.sql no SQL Editor do Supabase e tente de novo.");
  if (code === "42501") return new ApiError(msg && !/permission denied/i.test(msg) ? msg : "Você não tem permissão para fazer isso.");
  if (code === "23505") return new ApiError("Esse registro já existe.");
  if (code === "23514") return new ApiError("Algum dado está fora do formato aceito. Confira os campos e tente de novo.");
  if (code === "22P02") return new ApiError("Algum valor informado não é válido. Confira os campos.");
  if (/fetch|network|Failed to fetch/i.test(msg)) return new ApiError("Sem conexão com o servidor. Verifique sua internet e tente de novo.");
  return new ApiError(fallback);
}

export function errorMessage(e: unknown, fallback = "Algo deu errado. Tente de novo."): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

export function db() {
  if (!supabase) throw new ApiError("Esta função precisa do banco de dados configurado.");
  return supabase;
}

/** Chama uma função do banco (RPC). Todas as regras são validadas lá. */
export async function rpc<T>(name: string, args: Record<string, unknown>, fallback = "Não foi possível concluir. Tente de novo."): Promise<T> {
  const { data, error } = await db().rpc(name, args);
  if (error) throw friendlyError(error, fallback);
  return data as T;
}

/** Leitura de uma tabela (as políticas do banco limitam o que cada um vê). */
export async function select<T>(promise: PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>, fallback = "Não foi possível carregar.") {
  const { data, error } = await promise;
  if (error) throw friendlyError(error, fallback);
  return (data ?? []) as T;
}

/** Identificador único para evitar pedidos, reservas e resgates duplicados. */
export function newKey(): string {
  return crypto.randomUUID();
}
