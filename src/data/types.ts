/** Linhas do banco usadas pelas telas (nomes iguais aos das colunas). */

export interface Cliente {
  id: string;
  estabelecimento_id: string;
  usuario_id: string;
  nome: string;
  telefone: string;
  email: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  cidade: string;
  uf: string;
  aceita_email: boolean;
  aceita_promocoes: boolean;
  periodo_preferido: "manha" | "tarde" | "noite" | null;
  profissional_preferido: string | null;
  observacoes: string | null;
  termos_aceitos_em: string;
  versao_termos: string;
  criado_em: string;
}

export interface Foto {
  url: string;
  width: number;
  height: number;
}

export type SituacaoProduto = "disponivel" | "indisponivel" | "promocao";

export interface Variacao {
  id: string;
  produto_id: string;
  nome: string;
  estoque: number;
  reservado: number;
  ativo: boolean;
  ordem: number;
}

export interface Produto {
  id: string;
  estabelecimento_id: string;
  nome: string;
  categoria: string | null;
  descricao: string | null;
  fotos: Foto[];
  preco: number;
  preco_promocional: number | null;
  situacao: SituacaoProduto;
  estoque_minimo: number;
  participa_pontos: boolean;
  removido_em: string | null;
  produto_variacoes: Variacao[];
}

export type StatusPedido = "aguardando_pagamento" | "confirmado" | "cancelado" | "expirado" | "reembolsado";

export interface PedidoItem {
  id: string;
  descricao: string;
  preco_unitario: number;
  quantidade: number;
}

export interface Pedido {
  id: string;
  numero: number;
  estabelecimento_id: string;
  cliente_id: string;
  status: StatusPedido;
  total: number;
  reserva_expira_em: string;
  observacao: string | null;
  motivo_cancelamento: string | null;
  criado_em: string;
  confirmado_em: string | null;
  cancelado_em: string | null;
  pedido_itens?: PedidoItem[];
  clientes?: Pick<Cliente, "nome" | "telefone" | "email">;
}

export interface MovimentoEstoque {
  id: number;
  variacao_id: string;
  tipo: "entrada" | "saida" | "ajuste" | "reserva" | "liberacao" | "venda" | "cancelamento";
  quantidade: number;
  estoque_apos: number;
  reservado_apos: number;
  pedido_id: string | null;
  motivo: string | null;
  criado_em: string;
}

export interface Profissional {
  id: string;
  estabelecimento_id: string;
  nome: string;
  ativo: boolean;
}

export interface Servico {
  id: string;
  estabelecimento_id: string;
  nome: string;
  descricao: string | null;
  duracao_min: number;
  intervalo_apos_min: number;
  preco: number;
  participa_pontos: boolean;
  ativo: boolean;
  profissionais: string[];
}

export interface Horario {
  id?: string;
  profissional_id?: string | null;
  dia_semana: number;
  inicio: string;
  fim: string;
  descricao?: string | null;
}

export interface Bloqueio {
  id: string;
  profissional_id: string | null;
  tipo: "folga" | "ferias" | "feriado" | "bloqueio";
  inicio: string;
  fim: string;
  motivo: string | null;
}

export type StatusAgendamento = "reservado" | "pendente" | "confirmado" | "concluido" | "faltou" | "cancelado" | "expirado" | "remarcado";

export interface Agendamento {
  id: string;
  estabelecimento_id: string;
  cliente_id: string;
  profissional_id: string;
  servico_id: string;
  servico_nome: string;
  preco: number;
  inicio: string;
  fim: string;
  status: StatusAgendamento;
  reserva_expira_em: string | null;
  observacao: string | null;
  motivo_cancelamento: string | null;
  remarcado_de: string | null;
  criado_em: string;
  profissionais?: Pick<Profissional, "nome">;
  clientes?: Pick<Cliente, "nome" | "telefone" | "email">;
}

export interface Premio {
  id: string;
  nome: string;
  descricao: string | null;
  custo_pontos: number;
  quantidade_disponivel: number | null;
  ativo: boolean;
}

export interface Meta {
  id: string;
  nome: string;
  pontos: number;
  premio_id: string | null;
  ativo: boolean;
}

export interface Resgate {
  id: string;
  cliente_id: string;
  premio_nome: string;
  pontos: number;
  codigo: string;
  status: "solicitado" | "entregue" | "cancelado";
  criado_em: string;
  clientes?: Pick<Cliente, "nome" | "telefone">;
}

export interface MovimentoPontos {
  id: number;
  cliente_id: string;
  tipo: "credito" | "estorno" | "resgate" | "devolucao" | "expiracao" | "ajuste";
  pontos: number;
  restante: number;
  expira_em: string | null;
  descricao: string;
  criado_em: string;
}

export interface Notificacao {
  id: string;
  destinatario: "cliente" | "proprietario";
  cliente_id: string | null;
  canal: "sistema" | "email";
  tipo: string;
  titulo: string;
  mensagem: string;
  email_destino: string | null;
  enviar_em: string;
  status: "pendente" | "enviando" | "enviada" | "falhou" | "cancelada";
  tentativas: number;
  erro: string | null;
  enviada_em: string | null;
  lida_em: string | null;
  criado_em: string;
}

export interface Configuracoes {
  estabelecimento_id: string;
  fuso: string;
  antecedencia_min_horas: number;
  limite_max_dias: number;
  passo_min: number;
  prazo_reserva_horario_min: number;
  confirmacao_automatica: boolean;
  cancelar_ate_horas: number;
  prazo_reserva_pedido_min: number;
  instrucoes_pagamento: string | null;
  pontos_ativo: boolean;
  pontos_por_real: number;
  pontos_por_compra: number;
  pontos_validade_dias: number | null;
  pontos_ao_cancelar: "estornar" | "manter";
  pontos_resgate_minimo: number;
  pontos_regras: string | null;
  canal_sistema: boolean;
  canal_email: boolean;
  email_avisos: string | null;
  lembretes_horas: number[];
  msg_confirmacao: string;
  msg_alteracao: string;
  msg_cancelamento: string;
  msg_lembrete: string;
}

export type ConfigPublica = Pick<
  Configuracoes,
  | "antecedencia_min_horas"
  | "limite_max_dias"
  | "prazo_reserva_horario_min"
  | "confirmacao_automatica"
  | "cancelar_ate_horas"
  | "prazo_reserva_pedido_min"
  | "instrucoes_pagamento"
  | "pontos_ativo"
  | "pontos_por_real"
  | "pontos_por_compra"
  | "pontos_validade_dias"
  | "pontos_resgate_minimo"
  | "pontos_regras"
  | "fuso"
>;

export interface ResumoPainel {
  vendas_hoje: number;
  vendas_mes: number;
  pedidos_mes: number;
  pedidos_aguardando: number;
  estoque_baixo: number;
  agendamentos_hoje: number;
  agendamentos_pendentes: number;
  clientes: number;
  pontos_emitidos: number;
  resgates_pendentes: number;
  emails_pendentes: number;
  notificacoes_falhas: number;
  avisos_nao_lidos: number;
  configurado: { profissionais: boolean; servicos: boolean; horarios: boolean };
}

export interface FaixaMapa {
  profissional_id: string;
  profissional_nome: string;
  inicio: string;
  fim: string;
  situacao: "livre" | "ocupado" | "reservado" | "bloqueado" | "pausa";
  detalhe: string | null;
}
