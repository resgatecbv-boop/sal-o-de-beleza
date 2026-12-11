/** Formatação e validação usadas nas telas (o servidor valida de novo). */

export const brl = (v: number) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const onlyDigits = (s: string) => s.replace(/\D/g, "");

export function maskPhone(v: string): string {
  const d = onlyDigits(v).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function maskCep(v: string): string {
  const d = onlyDigits(v).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

export interface CadastroForm {
  nome: string;
  telefone: string;
  email: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  aceita_email: boolean;
  aceita_promocoes: boolean;
  periodo_preferido: "" | "manha" | "tarde" | "noite";
  profissional_preferido: string;
  observacoes: string;
  aceite_termos: boolean;
}

export type CadastroErrors = Partial<Record<keyof CadastroForm, string>>;

/** Mesmas regras da função salvar_meu_cadastro, para avisar antes de enviar. */
export function validateCadastro(f: CadastroForm, novo: boolean): CadastroErrors {
  const e: CadastroErrors = {};
  const nome = f.nome.trim();
  if (nome.length < 3 || !/\s/.test(nome)) e.nome = "Informe nome e sobrenome.";
  if (!/^[1-9]{2}9\d{8}$/.test(onlyDigits(f.telefone))) e.telefone = "Celular com DDD, 11 números.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "E-mail inválido.";
  if (onlyDigits(f.cep).length !== 8) e.cep = "CEP com 8 números.";
  if (f.logradouro.trim().length < 2) e.logradouro = "Informe a rua.";
  if (!f.numero.trim()) e.numero = 'Informe o número (ou "s/n").';
  if (f.bairro.trim().length < 2) e.bairro = "Informe o bairro.";
  if (f.cidade.trim().length < 2) e.cidade = "Informe a cidade.";
  if (!UFS.includes(f.uf)) e.uf = "Escolha o estado.";
  if (novo && !f.aceite_termos) e.aceite_termos = "É preciso aceitar para criar o cadastro.";
  return e;
}

const TZ = "America/Sao_Paulo";

export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" }) {
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, ...opts });
}

export function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
}

export function fmtDateTime(iso: string) {
  return `${fmtDate(iso)} às ${fmtTime(iso)}`;
}

export function fmtLongDay(iso: string) {
  const s = new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Data (AAAA-MM-DD) no fuso do estabelecimento. */
export function localDateKey(d: Date, tz = TZ): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return p;
}

/** Próximos `n` dias (AAAA-MM-DD) a partir de hoje. */
export function nextDays(n: number, from = new Date(), tz = TZ): string[] {
  const out: string[] = [];
  const base = new Date(from);
  for (let i = 0; i < n; i++) {
    out.push(localDateKey(new Date(base.getTime() + i * 86400000), tz));
  }
  return [...new Set(out)];
}

export function dayLabel(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return {
    weekday: dt.toLocaleDateString("pt-BR", { timeZone: "UTC", weekday: "short" }).replace(".", ""),
    day: dt.toLocaleDateString("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit" }),
  };
}

export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

/** Converte "AAAA-MM-DD" + "HH:MM" no fuso de São Paulo para ISO (com fuso). */
export function localToIso(date: string, time: string, tz = TZ): string {
  // Descobre o deslocamento do fuso naquele instante (Brasil hoje não tem horário de verão,
  // mas o cálculo funciona mesmo se voltar a ter).
  const guess = new Date(`${date}T${time}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(guess);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asLocal = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  const offset = asLocal - guess.getTime();
  return new Date(guess.getTime() - offset).toISOString();
}

export const STATUS_PEDIDO: Record<string, { label: string; tone: Tone }> = {
  aguardando_pagamento: { label: "Aguardando pagamento", tone: "aviso" },
  confirmado: { label: "Pago", tone: "ok" },
  cancelado: { label: "Cancelado", tone: "neutro" },
  expirado: { label: "Expirado", tone: "neutro" },
  reembolsado: { label: "Reembolsado", tone: "neutro" },
};

export const STATUS_AGENDAMENTO: Record<string, { label: string; tone: Tone }> = {
  reservado: { label: "Reservado (aguardando confirmação do cliente)", tone: "aviso" },
  pendente: { label: "Aguardando confirmação", tone: "aviso" },
  confirmado: { label: "Confirmado", tone: "ok" },
  concluido: { label: "Atendido", tone: "neutro" },
  faltou: { label: "Não compareceu", tone: "erro" },
  cancelado: { label: "Cancelado", tone: "neutro" },
  expirado: { label: "Reserva expirada", tone: "neutro" },
  remarcado: { label: "Remarcado", tone: "neutro" },
};

export const STATUS_NOTIFICACAO: Record<string, { label: string; tone: Tone }> = {
  pendente: { label: "Na fila", tone: "aviso" },
  enviando: { label: "Enviando", tone: "aviso" },
  enviada: { label: "Enviada", tone: "ok" },
  falhou: { label: "Falhou", tone: "erro" },
  cancelada: { label: "Cancelada", tone: "neutro" },
};

export const TIPO_PONTOS: Record<string, string> = {
  credito: "Ganhou",
  estorno: "Estorno",
  resgate: "Resgate",
  devolucao: "Devolução",
  expiracao: "Vencidos",
  ajuste: "Ajuste",
};

export type Tone = "ok" | "aviso" | "erro" | "neutro";

/** Pontos que uma compra ou serviço renderia (mesma conta do servidor). */
export function pointsFor(value: number, porReal: number, porCompra: number): number {
  if (value <= 0) return 0;
  return Math.floor(value * porReal) + porCompra;
}

export function precoAtual(p: { preco: number; preco_promocional: number | null; situacao: string }) {
  return p.situacao === "promocao" && p.preco_promocional != null ? Number(p.preco_promocional) : Number(p.preco);
}
