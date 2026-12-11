-- Clientes, loja e estoque, programa de pontos, agenda e mensagens.
-- Pode rodar mais de uma vez sem erro (cole no SQL Editor do Supabase e toque em Run).
--
-- Regra geral de segurança:
--   * Leituras: pelas políticas de RLS (cada cliente vê só os próprios dados;
--     a equipe vê só os dados do próprio estabelecimento).
--   * Gravações: só por funções (RPC) que validam tudo no servidor. Nenhuma
--     tabela daqui aceita insert/update/delete direto do site.
--   * Funções internas ficam no esquema "interno", que a API não expõe.

create extension if not exists btree_gist with schema extensions;

create schema if not exists interno;
revoke all on schema interno from public;
do $$ begin
  execute 'revoke all on schema interno from anon, authenticated';
exception when undefined_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- Configurações do estabelecimento (agenda, loja, pontos, mensagens)
-- ---------------------------------------------------------------------------
create table if not exists public.configuracoes (
  estabelecimento_id uuid primary key references public.estabelecimentos(id) on delete cascade,
  fuso text not null default 'America/Sao_Paulo',
  -- Agenda
  antecedencia_min_horas int not null default 2 check (antecedencia_min_horas between 0 and 720),
  limite_max_dias int not null default 60 check (limite_max_dias between 1 and 365),
  passo_min int not null default 30 check (passo_min between 5 and 240),
  prazo_reserva_horario_min int not null default 10 check (prazo_reserva_horario_min between 2 and 120),
  confirmacao_automatica boolean not null default true,
  cancelar_ate_horas int not null default 2 check (cancelar_ate_horas between 0 and 720),
  -- Loja
  prazo_reserva_pedido_min int not null default 120 check (prazo_reserva_pedido_min between 5 and 10080),
  instrucoes_pagamento text check (char_length(instrucoes_pagamento) <= 600),
  -- Pontos
  pontos_ativo boolean not null default false,
  pontos_por_real numeric(8,2) not null default 1 check (pontos_por_real between 0 and 1000),
  pontos_por_compra int not null default 0 check (pontos_por_compra between 0 and 100000),
  pontos_validade_dias int check (pontos_validade_dias is null or pontos_validade_dias between 1 and 3650),
  pontos_ao_cancelar text not null default 'estornar' check (pontos_ao_cancelar in ('estornar','manter')),
  pontos_resgate_minimo int not null default 0 check (pontos_resgate_minimo >= 0),
  pontos_regras text check (char_length(pontos_regras) <= 1000),
  -- Mensagens
  canal_sistema boolean not null default true,
  canal_email boolean not null default false,
  email_avisos text check (email_avisos is null or email_avisos ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  lembretes_horas int[] not null default '{24,2}' check (cardinality(lembretes_horas) <= 5 and 1 <= all(lembretes_horas) and 336 >= all(lembretes_horas)),
  msg_confirmacao text not null default 'Olá, {cliente}! Seu horário de {servico} em {estabelecimento} está confirmado para {data} às {hora}.',
  msg_alteracao text not null default 'Olá, {cliente}! Seu horário de {servico} em {estabelecimento} foi alterado para {data} às {hora}.',
  msg_cancelamento text not null default 'Olá, {cliente}. Seu horário de {servico} em {estabelecimento} de {data} às {hora} foi cancelado.',
  msg_lembrete text not null default 'Lembrete: {cliente}, você tem {servico} em {estabelecimento} em {data} às {hora}. Até lá!',
  atualizado_em timestamptz not null default now()
);
alter table public.configuracoes enable row level security;

-- ---------------------------------------------------------------------------
-- Clientes (um cadastro por estabelecimento; cada pessoa só vê o seu)
-- ---------------------------------------------------------------------------
create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  nome text not null check (char_length(nome) between 3 and 120),
  telefone text not null check (telefone ~ '^[0-9]{10,11}$'),
  email text not null check (email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  cep text not null check (cep ~ '^[0-9]{8}$'),
  logradouro text not null check (char_length(logradouro) between 2 and 160),
  numero text not null check (char_length(numero) between 1 and 20),
  complemento text check (char_length(complemento) <= 80),
  bairro text not null check (char_length(bairro) between 2 and 80),
  cidade text not null check (char_length(cidade) between 2 and 80),
  uf text not null check (uf ~ '^[A-Z]{2}$'),
  -- Preferências de atendimento e comunicação
  aceita_email boolean not null default true,
  aceita_promocoes boolean not null default false,
  periodo_preferido text check (periodo_preferido in ('manha','tarde','noite')),
  profissional_preferido uuid,
  observacoes text check (char_length(observacoes) <= 500),
  -- Termos
  termos_aceitos_em timestamptz not null,
  versao_termos text not null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (estabelecimento_id, usuario_id)
);
alter table public.clientes enable row level security;

create or replace function public.meu_cliente_id(est uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.clientes where estabelecimento_id = est and usuario_id = auth.uid();
$$;

drop policy if exists "cliente vê o próprio cadastro" on public.clientes;
create policy "cliente vê o próprio cadastro" on public.clientes
  for select using (usuario_id = auth.uid() or public.eh_membro(estabelecimento_id));

drop policy if exists "equipe lê as configurações" on public.configuracoes;
create policy "equipe lê as configurações" on public.configuracoes
  for select using (public.eh_membro(estabelecimento_id));

-- ---------------------------------------------------------------------------
-- Loja: produtos, variações (estoque), movimentos e pedidos
-- ---------------------------------------------------------------------------
create table if not exists public.produtos (
  id uuid primary key default gen_random_uuid(),
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 100),
  categoria text check (char_length(categoria) <= 60),
  descricao text check (char_length(descricao) <= 1000),
  fotos jsonb not null default '[]'::jsonb check (jsonb_typeof(fotos) = 'array' and jsonb_array_length(fotos) <= 6),
  preco numeric(10,2) not null check (preco >= 0),
  preco_promocional numeric(10,2) check (preco_promocional is null or (preco_promocional >= 0 and preco_promocional < preco)),
  situacao text not null default 'disponivel' check (situacao in ('disponivel','indisponivel','promocao')),
  estoque_minimo int not null default 0 check (estoque_minimo >= 0),
  participa_pontos boolean not null default true,
  removido_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (situacao <> 'promocao' or preco_promocional is not null)
);
alter table public.produtos enable row level security;

create table if not exists public.produto_variacoes (
  id uuid primary key default gen_random_uuid(),
  produto_id uuid not null references public.produtos(id) on delete cascade,
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  nome text not null default 'Único' check (char_length(nome) between 1 and 60),
  estoque int not null default 0 check (estoque >= 0),
  reservado int not null default 0 check (reservado >= 0),
  alerta_enviado boolean not null default false,
  ativo boolean not null default true,
  ordem int not null default 0,
  check (reservado <= estoque)
);
alter table public.produto_variacoes enable row level security;
create index if not exists produto_variacoes_produto on public.produto_variacoes(produto_id);

drop policy if exists "todos veem produtos ativos" on public.produtos;
create policy "todos veem produtos ativos" on public.produtos
  for select using (removido_em is null or public.eh_membro(estabelecimento_id));
drop policy if exists "todos veem variações" on public.produto_variacoes;
create policy "todos veem variações" on public.produto_variacoes
  for select using (true);

create table if not exists public.pedidos (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity,
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  status text not null default 'aguardando_pagamento'
    check (status in ('aguardando_pagamento','confirmado','cancelado','expirado','reembolsado')),
  total numeric(10,2) not null check (total >= 0),
  reserva_expira_em timestamptz not null,
  chave_idempotencia uuid not null,
  observacao text check (char_length(observacao) <= 300),
  motivo_cancelamento text,
  criado_em timestamptz not null default now(),
  confirmado_em timestamptz,
  cancelado_em timestamptz,
  unique (cliente_id, chave_idempotencia)
);
alter table public.pedidos enable row level security;
create index if not exists pedidos_est_status on public.pedidos(estabelecimento_id, status, criado_em desc);

create table if not exists public.pedido_itens (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos(id) on delete cascade,
  produto_id uuid not null references public.produtos(id),
  variacao_id uuid not null references public.produto_variacoes(id),
  descricao text not null,
  preco_unitario numeric(10,2) not null check (preco_unitario >= 0),
  quantidade int not null check (quantidade between 1 and 99),
  participa_pontos boolean not null default true
);
alter table public.pedido_itens enable row level security;

drop policy if exists "cliente vê os próprios pedidos" on public.pedidos;
create policy "cliente vê os próprios pedidos" on public.pedidos
  for select using (cliente_id = public.meu_cliente_id(estabelecimento_id) or public.eh_membro(estabelecimento_id));
drop policy if exists "itens seguem o pedido" on public.pedido_itens;
create policy "itens seguem o pedido" on public.pedido_itens
  for select using (exists (select 1 from public.pedidos p where p.id = pedido_id));

create table if not exists public.estoque_movimentos (
  id bigint generated always as identity primary key,
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  variacao_id uuid not null references public.produto_variacoes(id) on delete cascade,
  tipo text not null check (tipo in ('entrada','saida','ajuste','reserva','liberacao','venda','cancelamento')),
  quantidade int not null,
  estoque_apos int not null,
  reservado_apos int not null,
  pedido_id uuid references public.pedidos(id) on delete set null,
  motivo text,
  usuario_id uuid,
  criado_em timestamptz not null default now()
);
alter table public.estoque_movimentos enable row level security;
-- Uma venda (baixa) e um cancelamento por item de pedido, no máximo.
create unique index if not exists estoque_venda_unica on public.estoque_movimentos(pedido_id, variacao_id, tipo)
  where tipo in ('venda','cancelamento');
drop policy if exists "equipe vê movimentos" on public.estoque_movimentos;
create policy "equipe vê movimentos" on public.estoque_movimentos
  for select using (public.eh_membro(estabelecimento_id));

-- ---------------------------------------------------------------------------
-- Agenda
-- ---------------------------------------------------------------------------
create table if not exists public.profissionais (
  id uuid primary key default gen_random_uuid(),
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 80),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
alter table public.profissionais enable row level security;

create table if not exists public.servicos (
  id uuid primary key default gen_random_uuid(),
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 100),
  descricao text check (char_length(descricao) <= 500),
  duracao_min int not null check (duracao_min between 5 and 720),
  intervalo_apos_min int not null default 0 check (intervalo_apos_min between 0 and 240),
  preco numeric(10,2) not null default 0 check (preco >= 0),
  participa_pontos boolean not null default true,
  ativo boolean not null default true,
  -- Profissionais que fazem o serviço; vazio = todos.
  profissionais uuid[] not null default '{}',
  criado_em timestamptz not null default now()
);
alter table public.servicos enable row level security;

-- Horários de trabalho. profissional_id nulo = horário geral do estabelecimento
-- (vale para quem não tem horário próprio). Vários trechos por dia são permitidos.
create table if not exists public.horarios_trabalho (
  id uuid primary key default gen_random_uuid(),
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  profissional_id uuid references public.profissionais(id) on delete cascade,
  dia_semana int not null check (dia_semana between 0 and 6),
  inicio time not null,
  fim time not null,
  check (fim > inicio)
);
alter table public.horarios_trabalho enable row level security;

-- Pausas fixas (almoço, intervalos). profissional_id nulo = todos.
create table if not exists public.pausas (
  id uuid primary key default gen_random_uuid(),
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  profissional_id uuid references public.profissionais(id) on delete cascade,
  dia_semana int not null check (dia_semana between 0 and 6),
  inicio time not null,
  fim time not null,
  descricao text,
  check (fim > inicio)
);
alter table public.pausas enable row level security;

-- Folgas, férias, feriados e bloqueios manuais. profissional_id nulo = todos.
create table if not exists public.bloqueios (
  id uuid primary key default gen_random_uuid(),
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  profissional_id uuid references public.profissionais(id) on delete cascade,
  tipo text not null default 'bloqueio' check (tipo in ('folga','ferias','feriado','bloqueio')),
  inicio timestamptz not null,
  fim timestamptz not null,
  motivo text check (char_length(motivo) <= 200),
  criado_em timestamptz not null default now(),
  check (fim > inicio)
);
alter table public.bloqueios enable row level security;

create table if not exists public.agendamentos (
  id uuid primary key default gen_random_uuid(),
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  profissional_id uuid not null references public.profissionais(id),
  servico_id uuid not null references public.servicos(id),
  servico_nome text not null,
  preco numeric(10,2) not null default 0,
  inicio timestamptz not null,
  fim timestamptz not null, -- inclui o intervalo após o serviço
  status text not null default 'reservado'
    check (status in ('reservado','pendente','confirmado','concluido','faltou','cancelado','expirado','remarcado')),
  reserva_expira_em timestamptz,
  chave_idempotencia uuid not null,
  remarcado_de uuid references public.agendamentos(id),
  observacao text check (char_length(observacao) <= 300),
  motivo_cancelamento text,
  criado_em timestamptz not null default now(),
  confirmado_em timestamptz,
  cancelado_em timestamptz,
  check (fim > inicio),
  unique (cliente_id, chave_idempotencia)
);
alter table public.agendamentos enable row level security;
create index if not exists agendamentos_est_inicio on public.agendamentos(estabelecimento_id, inicio);

-- REGRA FUNDAMENTAL: o próprio banco impede dois horários ativos sobrepostos
-- para o mesmo profissional (considerando a duração e o intervalo).
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'agendamentos_sem_sobreposicao') then
    alter table public.agendamentos add constraint agendamentos_sem_sobreposicao
      exclude using gist (profissional_id with =, tstzrange(inicio, fim) with &&)
      where (status in ('reservado','pendente','confirmado','concluido'));
  end if;
end $$;

-- Leitura pública só do que é necessário para agendar (sem dados pessoais).
drop policy if exists "todos veem profissionais" on public.profissionais;
create policy "todos veem profissionais" on public.profissionais for select using (true);
drop policy if exists "todos veem serviços" on public.servicos;
create policy "todos veem serviços" on public.servicos for select using (true);
drop policy if exists "equipe vê horários" on public.horarios_trabalho;
create policy "equipe vê horários" on public.horarios_trabalho for select using (public.eh_membro(estabelecimento_id));
drop policy if exists "equipe vê pausas" on public.pausas;
create policy "equipe vê pausas" on public.pausas for select using (public.eh_membro(estabelecimento_id));
drop policy if exists "equipe vê bloqueios" on public.bloqueios;
create policy "equipe vê bloqueios" on public.bloqueios for select using (public.eh_membro(estabelecimento_id));
drop policy if exists "cliente vê os próprios agendamentos" on public.agendamentos;
create policy "cliente vê os próprios agendamentos" on public.agendamentos
  for select using (cliente_id = public.meu_cliente_id(estabelecimento_id) or public.eh_membro(estabelecimento_id));

-- ---------------------------------------------------------------------------
-- Pontos
-- ---------------------------------------------------------------------------
create table if not exists public.pontos_premios (
  id uuid primary key default gen_random_uuid(),
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 100),
  descricao text check (char_length(descricao) <= 500),
  custo_pontos int not null check (custo_pontos > 0),
  quantidade_disponivel int check (quantidade_disponivel is null or quantidade_disponivel >= 0),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
alter table public.pontos_premios enable row level security;

create table if not exists public.pontos_metas (
  id uuid primary key default gen_random_uuid(),
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 100),
  pontos int not null check (pontos > 0),
  premio_id uuid references public.pontos_premios(id) on delete set null,
  ativo boolean not null default true
);
alter table public.pontos_metas enable row level security;

create table if not exists public.pontos_resgates (
  id uuid primary key default gen_random_uuid(),
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  premio_id uuid not null references public.pontos_premios(id),
  premio_nome text not null,
  pontos int not null check (pontos > 0),
  codigo text not null,
  status text not null default 'solicitado' check (status in ('solicitado','entregue','cancelado')),
  chave_idempotencia uuid not null,
  criado_em timestamptz not null default now(),
  finalizado_em timestamptz,
  unique (cliente_id, chave_idempotencia)
);
alter table public.pontos_resgates enable row level security;

-- Extrato. Créditos guardam quanto ainda resta (para validade e resgates).
create table if not exists public.pontos_movimentos (
  id bigint generated always as identity primary key,
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  tipo text not null check (tipo in ('credito','estorno','resgate','devolucao','expiracao','ajuste')),
  pontos int not null check (pontos <> 0),
  restante int not null default 0 check (restante >= 0),
  expira_em timestamptz,
  pedido_id uuid references public.pedidos(id) on delete set null,
  agendamento_id uuid references public.agendamentos(id) on delete set null,
  resgate_id uuid references public.pontos_resgates(id) on delete set null,
  credito_id bigint references public.pontos_movimentos(id),
  descricao text not null,
  criado_em timestamptz not null default now()
);
alter table public.pontos_movimentos enable row level security;
-- Sem pontuação duplicada: um crédito por pedido e um por atendimento.
create unique index if not exists pontos_credito_pedido on public.pontos_movimentos(pedido_id) where tipo = 'credito';
create unique index if not exists pontos_credito_agendamento on public.pontos_movimentos(agendamento_id) where tipo = 'credito';
create unique index if not exists pontos_estorno_unico on public.pontos_movimentos(credito_id) where tipo = 'estorno';
create index if not exists pontos_cliente on public.pontos_movimentos(cliente_id, criado_em desc);

create table if not exists public.pontos_metas_atingidas (
  meta_id uuid not null references public.pontos_metas(id) on delete cascade,
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  atingida_em timestamptz not null default now(),
  primary key (meta_id, cliente_id)
);
alter table public.pontos_metas_atingidas enable row level security;

drop policy if exists "todos veem prêmios" on public.pontos_premios;
create policy "todos veem prêmios" on public.pontos_premios for select using (true);
drop policy if exists "todos veem metas" on public.pontos_metas;
create policy "todos veem metas" on public.pontos_metas for select using (true);
drop policy if exists "cliente vê os próprios resgates" on public.pontos_resgates;
create policy "cliente vê os próprios resgates" on public.pontos_resgates
  for select using (cliente_id = public.meu_cliente_id(estabelecimento_id) or public.eh_membro(estabelecimento_id));
drop policy if exists "cliente vê o próprio extrato" on public.pontos_movimentos;
create policy "cliente vê o próprio extrato" on public.pontos_movimentos
  for select using (cliente_id = public.meu_cliente_id(estabelecimento_id) or public.eh_membro(estabelecimento_id));
drop policy if exists "cliente vê as próprias metas" on public.pontos_metas_atingidas;
create policy "cliente vê as próprias metas" on public.pontos_metas_atingidas
  for select using (exists (select 1 from public.clientes c where c.id = cliente_id));

-- ---------------------------------------------------------------------------
-- Notificações (histórico, status e fila de envio)
-- ---------------------------------------------------------------------------
create table if not exists public.notificacoes (
  id uuid primary key default gen_random_uuid(),
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  destinatario text not null check (destinatario in ('cliente','proprietario')),
  cliente_id uuid references public.clientes(id) on delete cascade,
  canal text not null check (canal in ('sistema','email')),
  tipo text not null,
  titulo text not null,
  mensagem text not null,
  email_destino text,
  agendamento_id uuid references public.agendamentos(id) on delete cascade,
  chave text,
  enviar_em timestamptz not null default now(),
  status text not null default 'pendente' check (status in ('pendente','enviando','enviada','falhou','cancelada')),
  tentativas int not null default 0,
  erro text,
  enviada_em timestamptz,
  lida_em timestamptz,
  criado_em timestamptz not null default now()
);
alter table public.notificacoes enable row level security;
-- Quando o serviço de e-mail pegou a mensagem (para detectar envios interrompidos).
alter table public.notificacoes add column if not exists enviando_desde timestamptz;
-- Evita lembretes e avisos repetidos.
create unique index if not exists notificacoes_chave on public.notificacoes(chave, canal) where chave is not null;
create index if not exists notificacoes_fila on public.notificacoes(status, enviar_em);
create index if not exists notificacoes_est on public.notificacoes(estabelecimento_id, criado_em desc);

drop policy if exists "cada um vê as próprias notificações" on public.notificacoes;
create policy "cada um vê as próprias notificações" on public.notificacoes
  for select using (
    (destinatario = 'cliente' and canal = 'sistema' and status = 'enviada' and cliente_id = public.meu_cliente_id(estabelecimento_id))
    or public.eh_membro(estabelecimento_id)
  );

-- Nenhuma tabela acima aceita gravação direta pelo site: tudo passa pelas funções.
do $$
declare t text;
begin
  foreach t in array array['configuracoes','clientes','produtos','produto_variacoes','pedidos','pedido_itens',
    'estoque_movimentos','profissionais','servicos','horarios_trabalho','pausas','bloqueios','agendamentos',
    'pontos_premios','pontos_metas','pontos_resgates','pontos_movimentos','pontos_metas_atingidas','notificacoes']
  loop
    execute format('revoke insert, update, delete, truncate on public.%I from public', t);
    begin
      execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
      -- Leitura explícita (projetos novos podem não liberar tabelas novas sozinhos); o RLS filtra as linhas.
      execute format('grant select on public.%I to anon, authenticated', t);
    exception when undefined_object then null;
    end;
  end loop;
end $$;
