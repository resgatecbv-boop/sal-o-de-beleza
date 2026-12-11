-- Configuração completa do banco (pode rodar mais de uma vez sem erro).
-- Cole todo este arquivo no SQL Editor do Supabase e toque em Run.

-- Identidade visual por estabelecimento (Supabase / PostgreSQL).
-- Cada linha pertence a UM estabelecimento; as políticas de RLS garantem que
-- só a equipe daquele estabelecimento altera a sua identidade.

create table if not exists public.estabelecimentos (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  criado_em timestamptz not null default now()
);

create table if not exists public.estabelecimento_membros (
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  papel text not null default 'admin' check (papel in ('dono', 'admin', 'equipe')),
  primary key (estabelecimento_id, usuario_id)
);

create table if not exists public.identidade_visual (
  estabelecimento_id uuid primary key references public.estabelecimentos(id) on delete cascade,
  -- Dados
  nome_fantasia text not null check (char_length(nome_fantasia) between 1 and 60),
  razao_social text,
  responsavel_nome text,
  mostrar_responsavel boolean not null default false,
  tipo_negocio text not null default 'salao' check (tipo_negocio in ('salao','barbearia','tatuagem','estetica','outro')),
  descricao text check (char_length(descricao) <= 280),
  endereco text,
  telefone text,
  whatsapp text,
  email text,
  redes_sociais jsonb not null default '{}'::jsonb,
  -- Aparência (sempre dentro de um tema predefinido)
  tema_id text not null default 'padrao',
  cor_principal text not null default '#7c3a5c' check (cor_principal ~ '^#[0-9a-f]{6}$'),
  cor_secundaria text not null default '#c9a27e' check (cor_secundaria ~ '^#[0-9a-f]{6}$'),
  botao_formato text not null default 'arredondado' check (botao_formato in ('arredondado','pilula','reto')),
  botao_estilo text not null default 'solido' check (botao_estilo in ('solido','degrade','contorno')),
  cartao_estilo text not null default 'sombra' check (cartao_estilo in ('sombra','borda','plano')),
  fonte_estilo text not null default 'moderna' check (fonte_estilo in ('moderna','elegante','marcante')),
  modo_padrao text not null default 'automatico' check (modo_padrao in ('claro','escuro','automatico')),
  -- Imagens: caminhos no bucket "identidade" ({estabelecimento_id}/arquivo)
  logo jsonb,
  icone jsonb,
  capa jsonb,
  fotos jsonb not null default '[]'::jsonb check (jsonb_array_length(fotos) <= 12),
  usando_tema_padrao boolean not null default true,
  atualizado_em timestamptz not null default now()
);

alter table public.identidade_visual enable row level security;
alter table public.estabelecimento_membros enable row level security;

create or replace function public.eh_membro(est uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.estabelecimento_membros
    where estabelecimento_id = est and usuario_id = auth.uid() and papel in ('dono','admin')
  );
$$;

drop policy if exists "membro vê seus vínculos" on public.estabelecimento_membros;
create policy "membro vê seus vínculos" on public.estabelecimento_membros
  for select using (usuario_id = auth.uid());

drop policy if exists "equipe lê a identidade completa" on public.identidade_visual;
create policy "equipe lê a identidade completa" on public.identidade_visual
  for select using (public.eh_membro(estabelecimento_id));
drop policy if exists "equipe altera só a própria identidade" on public.identidade_visual;
create policy "equipe altera só a própria identidade" on public.identidade_visual
  for update using (public.eh_membro(estabelecimento_id)) with check (public.eh_membro(estabelecimento_id));
drop policy if exists "equipe cria a própria identidade" on public.identidade_visual;
create policy "equipe cria a própria identidade" on public.identidade_visual
  for insert with check (public.eh_membro(estabelecimento_id));

-- Visão pública: sem razão social e com o nome do responsável só quando autorizado.
create or replace view public.identidade_publica with (security_invoker = false) as
select
  e.slug,
  i.estabelecimento_id,
  i.nome_fantasia,
  case when i.mostrar_responsavel then i.responsavel_nome end as responsavel_nome,
  i.tipo_negocio, i.descricao, i.endereco, i.telefone, i.whatsapp, i.email, i.redes_sociais,
  i.tema_id, i.cor_principal, i.cor_secundaria, i.botao_formato, i.botao_estilo,
  i.cartao_estilo, i.fonte_estilo, i.modo_padrao, i.logo, i.icone, i.capa, i.fotos
from public.identidade_visual i
join public.estabelecimentos e on e.id = i.estabelecimento_id;

grant select on public.identidade_publica to anon, authenticated;

-- Armazenamento das imagens: leitura pública, escrita só na pasta do próprio estabelecimento.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('identidade', 'identidade', true, 5242880, array['image/png','image/jpeg','image/webp','image/svg+xml'])
on conflict (id) do nothing;

drop policy if exists "imagens públicas" on storage.objects;
create policy "imagens públicas" on storage.objects
  for select using (bucket_id = 'identidade');
drop policy if exists "equipe envia imagens na própria pasta" on storage.objects;
create policy "equipe envia imagens na própria pasta" on storage.objects
  for insert with check (bucket_id = 'identidade' and public.eh_membro(((storage.foldername(name))[1])::uuid));
drop policy if exists "equipe troca imagens na própria pasta" on storage.objects;
create policy "equipe troca imagens na própria pasta" on storage.objects
  for update using (bucket_id = 'identidade' and public.eh_membro(((storage.foldername(name))[1])::uuid));
drop policy if exists "equipe remove imagens na própria pasta" on storage.objects;
create policy "equipe remove imagens na própria pasta" on storage.objects
  for delete using (bucket_id = 'identidade' and public.eh_membro(((storage.foldername(name))[1])::uuid));

-- Cadastro de estabelecimentos pelo painel e leitura dos dados pela equipe.

-- A equipe pode ver os estabelecimentos dos quais faz parte.
alter table public.estabelecimentos enable row level security;

drop policy if exists "membro vê seus estabelecimentos" on public.estabelecimentos;
create policy "membro vê seus estabelecimentos" on public.estabelecimentos
  for select using (
    exists (
      select 1 from public.estabelecimento_membros m
      where m.estabelecimento_id = id and m.usuario_id = auth.uid()
    )
  );

-- Cria um estabelecimento já com o usuário atual como dono e o tema padrão.
-- Roda com privilégios do dono da função para inserir nas três tabelas de uma vez.
create or replace function public.criar_estabelecimento(p_slug text, p_nome text, p_tipo text default 'salao')
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  novo uuid;
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para criar um estabelecimento.' using errcode = '42501';
  end if;
  -- Endereços usados pelo próprio sistema (rotas do site).
  if lower(trim(p_slug)) = any (array['painel','api','admin','assets','login','entrar','sair','novo','sw','manifest']) then
    raise exception 'Esse endereço é reservado pelo sistema.' using errcode = '22023';
  end if;
  insert into public.estabelecimentos (slug) values (lower(trim(p_slug))) returning id into novo;
  insert into public.estabelecimento_membros (estabelecimento_id, usuario_id, papel) values (novo, auth.uid(), 'dono');
  insert into public.identidade_visual (estabelecimento_id, nome_fantasia, tipo_negocio) values (novo, trim(p_nome), p_tipo);
  return novo;
end;
$$;

revoke all on function public.criar_estabelecimento(text, text, text) from public, anon;
grant execute on function public.criar_estabelecimento(text, text, text) to authenticated;

-- Mantém "atualizado_em" correto em toda alteração.
create or replace function public.tocar_atualizado_em() returns trigger
language plpgsql as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

drop trigger if exists identidade_visual_atualizado on public.identidade_visual;
create trigger identidade_visual_atualizado before update on public.identidade_visual
  for each row execute function public.tocar_atualizado_em();

-- Avisa a API do Supabase para recarregar a lista de tabelas e funções
-- (sem isso, uma função recém-criada pode aparecer como "não encontrada").
notify pgrst, 'reload schema';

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

-- Funções (regras de negócio validadas no servidor).
-- Pode rodar mais de uma vez sem erro.

-- ===========================================================================
-- Auxiliares internas (não ficam expostas na API)
-- ===========================================================================

create or replace function interno.erro(msg text) returns void
language plpgsql as $$ begin raise exception using message = msg, errcode = 'P0001'; end; $$;

create or replace function interno.exigir_equipe(est uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.eh_membro(est) then
    raise exception using message = 'Apenas a equipe do estabelecimento pode fazer isso.', errcode = '42501';
  end if;
end; $$;

create or replace function interno.config(est uuid) returns public.configuracoes
language plpgsql security definer set search_path = public as $$
declare c public.configuracoes;
begin
  select * into c from public.configuracoes where estabelecimento_id = est;
  if not found then
    insert into public.configuracoes (estabelecimento_id) values (est)
      on conflict (estabelecimento_id) do nothing;
    select * into c from public.configuracoes where estabelecimento_id = est;
  end if;
  return c;
end; $$;

create or replace function interno.cliente_atual(est uuid, travar boolean default false) returns public.clientes
language plpgsql security definer set search_path = public as $$
declare c public.clientes;
begin
  if auth.uid() is null then
    raise exception using message = 'Entre na sua conta para continuar.', errcode = '42501';
  end if;
  if travar then
    select * into c from public.clientes where estabelecimento_id = est and usuario_id = auth.uid() for update;
  else
    select * into c from public.clientes where estabelecimento_id = est and usuario_id = auth.uid();
  end if;
  if not found then
    perform interno.erro('Complete seu cadastro antes de continuar.');
  end if;
  return c;
end; $$;

create or replace function interno.nome_est(est uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select nome_fantasia from public.identidade_visual where estabelecimento_id = est), 'Estabelecimento');
$$;

-- Registra uma notificação em cada canal ativo. "sistema" é a notificação dentro
-- do site (entregue na hora); "email" entra na fila e só vira "enviada" quando o
-- serviço de e-mail confirmar o envio.
create or replace function interno.notificar(
  p_est uuid, p_dest text, p_cliente uuid, p_tipo text, p_titulo text, p_msg text,
  p_ag uuid default null, p_enviar_em timestamptz default now(), p_chave text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  cfg public.configuracoes := interno.config(p_est);
  cli public.clientes;
  imediato boolean := p_enviar_em <= now();
begin
  if p_dest = 'cliente' then
    select * into cli from public.clientes where id = p_cliente;
    if cfg.canal_sistema then
      insert into public.notificacoes (estabelecimento_id, destinatario, cliente_id, canal, tipo, titulo, mensagem, agendamento_id, enviar_em, chave, status, enviada_em)
      values (p_est, 'cliente', p_cliente, 'sistema', p_tipo, p_titulo, p_msg, p_ag, p_enviar_em, p_chave,
              case when imediato then 'enviada' else 'pendente' end, case when imediato then now() end)
      on conflict (chave, canal) where chave is not null do nothing;
    end if;
    if cfg.canal_email and cli.aceita_email then
      insert into public.notificacoes (estabelecimento_id, destinatario, cliente_id, canal, tipo, titulo, mensagem, email_destino, agendamento_id, enviar_em, chave)
      values (p_est, 'cliente', p_cliente, 'email', p_tipo, p_titulo, p_msg, cli.email, p_ag, p_enviar_em, p_chave)
      on conflict (chave, canal) where chave is not null do nothing;
    end if;
  else
    insert into public.notificacoes (estabelecimento_id, destinatario, cliente_id, canal, tipo, titulo, mensagem, agendamento_id, enviar_em, chave, status, enviada_em)
    values (p_est, 'proprietario', p_cliente, 'sistema', p_tipo, p_titulo, p_msg, p_ag, p_enviar_em, p_chave,
            case when imediato then 'enviada' else 'pendente' end, case when imediato then now() end)
    on conflict (chave, canal) where chave is not null do nothing;
    if cfg.canal_email and cfg.email_avisos is not null then
      insert into public.notificacoes (estabelecimento_id, destinatario, cliente_id, canal, tipo, titulo, mensagem, email_destino, agendamento_id, enviar_em, chave)
      values (p_est, 'proprietario', p_cliente, 'email', p_tipo, p_titulo, p_msg, cfg.email_avisos, p_ag, p_enviar_em, p_chave)
      on conflict (chave, canal) where chave is not null do nothing;
    end if;
  end if;
end; $$;

-- ===========================================================================
-- Cadastro do cliente
-- ===========================================================================

create or replace function public.salvar_meu_cadastro(p_est uuid, p jsonb) returns public.clientes
language plpgsql security definer set search_path = public as $$
declare
  atual public.clientes;
  v_nome text := btrim(coalesce(p->>'nome', ''));
  v_tel text := regexp_replace(coalesce(p->>'telefone', ''), '\D', '', 'g');
  v_email text := lower(btrim(coalesce(p->>'email', '')));
  v_cep text := regexp_replace(coalesce(p->>'cep', ''), '\D', '', 'g');
  v_uf text := upper(btrim(coalesce(p->>'uf', '')));
  v_prof uuid := nullif(p->>'profissional_preferido', '')::uuid;
  v_periodo text := nullif(p->>'periodo_preferido', '');
  r public.clientes;
begin
  if auth.uid() is null then
    raise exception using message = 'Entre na sua conta para continuar.', errcode = '42501';
  end if;
  if not exists (select 1 from public.estabelecimentos where id = p_est) then perform interno.erro('Estabelecimento não encontrado.'); end if;
  if char_length(v_nome) < 3 or v_nome !~ '\s' then perform interno.erro('Informe seu nome completo (nome e sobrenome).'); end if;
  if char_length(v_nome) > 120 then perform interno.erro('O nome pode ter no máximo 120 caracteres.'); end if;
  if v_tel !~ '^[1-9]{2}9[0-9]{8}$' then perform interno.erro('Informe um celular válido com DDD (11 dígitos).'); end if;
  if v_email = '' then v_email := lower((select email from auth.users where id = auth.uid())); end if;
  if v_email is null or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then perform interno.erro('Informe um e-mail válido.'); end if;
  if v_cep !~ '^[0-9]{8}$' then perform interno.erro('Informe um CEP válido (8 números).'); end if;
  if char_length(btrim(coalesce(p->>'logradouro',''))) < 2 then perform interno.erro('Informe a rua.'); end if;
  if char_length(btrim(coalesce(p->>'numero',''))) < 1 then perform interno.erro('Informe o número (ou "s/n").'); end if;
  if char_length(btrim(coalesce(p->>'bairro',''))) < 2 then perform interno.erro('Informe o bairro.'); end if;
  if char_length(btrim(coalesce(p->>'cidade',''))) < 2 then perform interno.erro('Informe a cidade.'); end if;
  if v_uf not in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO') then
    perform interno.erro('Escolha um estado válido.');
  end if;
  if v_periodo is not null and v_periodo not in ('manha','tarde','noite') then perform interno.erro('Período preferido inválido.'); end if;
  if v_prof is not null and not exists (select 1 from public.profissionais where id = v_prof and estabelecimento_id = p_est) then
    v_prof := null;
  end if;

  select * into atual from public.clientes where estabelecimento_id = p_est and usuario_id = auth.uid() for update;
  if not found then
    if coalesce((p->>'aceite_termos')::boolean, false) is not true then
      perform interno.erro('Para criar o cadastro, aceite os termos de uso e a política de privacidade.');
    end if;
    insert into public.clientes (estabelecimento_id, usuario_id, nome, telefone, email, cep, logradouro, numero, complemento,
      bairro, cidade, uf, aceita_email, aceita_promocoes, periodo_preferido, profissional_preferido, observacoes,
      termos_aceitos_em, versao_termos)
    values (p_est, auth.uid(), v_nome, v_tel, v_email, v_cep, btrim(p->>'logradouro'), btrim(p->>'numero'),
      nullif(btrim(coalesce(p->>'complemento','')), ''), btrim(p->>'bairro'), btrim(p->>'cidade'), v_uf,
      coalesce((p->>'aceita_email')::boolean, true), coalesce((p->>'aceita_promocoes')::boolean, false),
      v_periodo, v_prof, nullif(btrim(coalesce(p->>'observacoes','')), ''),
      now(), coalesce(nullif(p->>'versao_termos',''), '1'))
    returning * into r;
    perform interno.notificar(p_est, 'proprietario', r.id, 'novo_cliente', 'Novo cliente cadastrado', r.nome || ' criou um cadastro.');
  else
    update public.clientes set
      nome = v_nome, telefone = v_tel, email = v_email, cep = v_cep,
      logradouro = btrim(p->>'logradouro'), numero = btrim(p->>'numero'),
      complemento = nullif(btrim(coalesce(p->>'complemento','')), ''),
      bairro = btrim(p->>'bairro'), cidade = btrim(p->>'cidade'), uf = v_uf,
      aceita_email = coalesce((p->>'aceita_email')::boolean, atual.aceita_email),
      aceita_promocoes = coalesce((p->>'aceita_promocoes')::boolean, atual.aceita_promocoes),
      periodo_preferido = v_periodo, profissional_preferido = v_prof,
      observacoes = nullif(btrim(coalesce(p->>'observacoes','')), ''),
      atualizado_em = now()
    where id = atual.id
    returning * into r;
  end if;
  return r;
end; $$;

-- Dados que o site precisa mostrar ao cliente (sem nada sensível).
create or replace function public.config_publica(p_est uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.configuracoes := interno.config(p_est);
begin
  return jsonb_build_object(
    'antecedencia_min_horas', c.antecedencia_min_horas,
    'limite_max_dias', c.limite_max_dias,
    'prazo_reserva_horario_min', c.prazo_reserva_horario_min,
    'confirmacao_automatica', c.confirmacao_automatica,
    'cancelar_ate_horas', c.cancelar_ate_horas,
    'prazo_reserva_pedido_min', c.prazo_reserva_pedido_min,
    'instrucoes_pagamento', c.instrucoes_pagamento,
    'pontos_ativo', c.pontos_ativo,
    'pontos_por_real', c.pontos_por_real,
    'pontos_por_compra', c.pontos_por_compra,
    'pontos_validade_dias', c.pontos_validade_dias,
    'pontos_resgate_minimo', c.pontos_resgate_minimo,
    'pontos_regras', c.pontos_regras,
    'fuso', c.fuso
  );
end; $$;

create or replace function public.salvar_configuracoes(p_est uuid, p jsonb) returns public.configuracoes
language plpgsql security definer set search_path = public as $$
declare c public.configuracoes;
begin
  perform interno.exigir_equipe(p_est);
  c := interno.config(p_est);
  begin
    update public.configuracoes set
      antecedencia_min_horas = coalesce((p->>'antecedencia_min_horas')::int, c.antecedencia_min_horas),
      limite_max_dias = coalesce((p->>'limite_max_dias')::int, c.limite_max_dias),
      passo_min = coalesce((p->>'passo_min')::int, c.passo_min),
      prazo_reserva_horario_min = coalesce((p->>'prazo_reserva_horario_min')::int, c.prazo_reserva_horario_min),
      confirmacao_automatica = coalesce((p->>'confirmacao_automatica')::boolean, c.confirmacao_automatica),
      cancelar_ate_horas = coalesce((p->>'cancelar_ate_horas')::int, c.cancelar_ate_horas),
      prazo_reserva_pedido_min = coalesce((p->>'prazo_reserva_pedido_min')::int, c.prazo_reserva_pedido_min),
      instrucoes_pagamento = case when p ? 'instrucoes_pagamento' then nullif(btrim(p->>'instrucoes_pagamento'), '') else c.instrucoes_pagamento end,
      pontos_ativo = coalesce((p->>'pontos_ativo')::boolean, c.pontos_ativo),
      pontos_por_real = coalesce((p->>'pontos_por_real')::numeric, c.pontos_por_real),
      pontos_por_compra = coalesce((p->>'pontos_por_compra')::int, c.pontos_por_compra),
      pontos_validade_dias = case when p ? 'pontos_validade_dias' then nullif(p->>'pontos_validade_dias', '')::int else c.pontos_validade_dias end,
      pontos_ao_cancelar = coalesce(p->>'pontos_ao_cancelar', c.pontos_ao_cancelar),
      pontos_resgate_minimo = coalesce((p->>'pontos_resgate_minimo')::int, c.pontos_resgate_minimo),
      pontos_regras = case when p ? 'pontos_regras' then nullif(btrim(p->>'pontos_regras'), '') else c.pontos_regras end,
      canal_sistema = coalesce((p->>'canal_sistema')::boolean, c.canal_sistema),
      canal_email = coalesce((p->>'canal_email')::boolean, c.canal_email),
      email_avisos = case when p ? 'email_avisos' then nullif(lower(btrim(p->>'email_avisos')), '') else c.email_avisos end,
      lembretes_horas = case when p ? 'lembretes_horas' then
          coalesce((select array_agg(distinct x::int order by x::int desc) from jsonb_array_elements_text(p->'lembretes_horas') x), '{}')
        else c.lembretes_horas end,
      msg_confirmacao = coalesce(nullif(btrim(p->>'msg_confirmacao'), ''), c.msg_confirmacao),
      msg_alteracao = coalesce(nullif(btrim(p->>'msg_alteracao'), ''), c.msg_alteracao),
      msg_cancelamento = coalesce(nullif(btrim(p->>'msg_cancelamento'), ''), c.msg_cancelamento),
      msg_lembrete = coalesce(nullif(btrim(p->>'msg_lembrete'), ''), c.msg_lembrete),
      atualizado_em = now()
    where estabelecimento_id = p_est
    returning * into c;
  exception
    when check_violation then perform interno.erro('Algum valor está fora do permitido. Confira os campos e tente de novo.');
    when invalid_text_representation then perform interno.erro('Use apenas números nos campos numéricos.');
  end;
  return c;
end; $$;

-- ===========================================================================
-- Estoque
-- ===========================================================================

create or replace function interno.mov_estoque(v public.produto_variacoes, p_tipo text, p_qtd int, p_pedido uuid, p_motivo text)
returns void language sql security definer set search_path = public as $$
  insert into public.estoque_movimentos (estabelecimento_id, variacao_id, tipo, quantidade, estoque_apos, reservado_apos, pedido_id, motivo, usuario_id)
  values (v.estabelecimento_id, v.id, p_tipo, p_qtd, v.estoque, v.reservado, p_pedido, p_motivo, auth.uid());
$$;

-- Avisa o proprietário uma vez quando o estoque chega no mínimo; o aviso volta a
-- valer quando o estoque é reposto acima do mínimo.
create or replace function interno.verificar_estoque_minimo(p_var uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.produto_variacoes; pr public.produtos;
begin
  select * into v from public.produto_variacoes where id = p_var;
  select * into pr from public.produtos where id = v.produto_id;
  if pr.removido_em is not null or not v.ativo then return; end if;
  if v.estoque <= pr.estoque_minimo and not v.alerta_enviado then
    update public.produto_variacoes set alerta_enviado = true where id = v.id;
    perform interno.notificar(v.estabelecimento_id, 'proprietario', null, 'estoque_minimo',
      'Estoque baixo: ' || pr.nome,
      pr.nome || case when v.nome <> 'Único' then ' (' || v.nome || ')' else '' end ||
      ' chegou a ' || v.estoque || ' unidade(s). O mínimo configurado é ' || pr.estoque_minimo || '.');
  elsif v.estoque > pr.estoque_minimo and v.alerta_enviado then
    update public.produto_variacoes set alerta_enviado = false where id = v.id;
  end if;
end; $$;

create or replace function public.salvar_produto(p_est uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := nullif(p->>'id', '')::uuid;
  v_nome text := btrim(coalesce(p->>'nome', ''));
  v_preco numeric := (p->>'preco')::numeric;
  v_promo numeric := nullif(p->>'preco_promocional', '')::numeric;
  v_sit text := coalesce(p->>'situacao', 'disponivel');
  v_min int := coalesce(nullif(p->>'estoque_minimo', '')::int, 0);
  item jsonb;
  manter uuid[] := '{}';
  var public.produto_variacoes;
  v_var_id uuid;
  v_inicial int;
  v_ordem int := 0;
begin
  perform interno.exigir_equipe(p_est);
  if char_length(v_nome) < 2 then perform interno.erro('Informe o nome do produto.'); end if;
  if v_preco is null or v_preco < 0 then perform interno.erro('Informe um preço de venda válido.'); end if;
  if v_promo is not null and v_promo >= v_preco then perform interno.erro('O preço promocional precisa ser menor que o preço de venda.'); end if;
  if v_sit = 'promocao' and v_promo is null then perform interno.erro('Para deixar em promoção, informe o preço promocional.'); end if;
  if v_min < 0 then perform interno.erro('O estoque mínimo não pode ser negativo.'); end if;
  if jsonb_array_length(coalesce(p->'variacoes', '[]')) = 0 then perform interno.erro('Cadastre ao menos uma variação (ou "Único").'); end if;

  begin
    if v_id is null then
      insert into public.produtos (estabelecimento_id, nome, categoria, descricao, fotos, preco, preco_promocional, situacao, estoque_minimo, participa_pontos)
      values (p_est, v_nome, nullif(btrim(coalesce(p->>'categoria','')), ''), nullif(btrim(coalesce(p->>'descricao','')), ''),
        coalesce(p->'fotos', '[]'), v_preco, v_promo, v_sit, v_min, coalesce((p->>'participa_pontos')::boolean, true))
      returning id into v_id;
    else
      update public.produtos set nome = v_nome, categoria = nullif(btrim(coalesce(p->>'categoria','')), ''),
        descricao = nullif(btrim(coalesce(p->>'descricao','')), ''), fotos = coalesce(p->'fotos', '[]'),
        preco = v_preco, preco_promocional = v_promo, situacao = v_sit, estoque_minimo = v_min,
        participa_pontos = coalesce((p->>'participa_pontos')::boolean, true), atualizado_em = now()
      where id = v_id and estabelecimento_id = p_est and removido_em is null;
      if not found then perform interno.erro('Produto não encontrado.'); end if;
    end if;

    for item in select * from jsonb_array_elements(p->'variacoes') loop
      v_ordem := v_ordem + 1;
      v_var_id := nullif(item->>'id', '')::uuid;
      if char_length(btrim(coalesce(item->>'nome',''))) < 1 then perform interno.erro('Dê um nome a cada variação (ex.: 250 ml, Azul).'); end if;
      if v_var_id is null then
        v_inicial := coalesce(nullif(item->>'estoque_inicial', '')::int, 0);
        if v_inicial < 0 then perform interno.erro('O estoque inicial não pode ser negativo.'); end if;
        insert into public.produto_variacoes (produto_id, estabelecimento_id, nome, estoque, ordem)
        values (v_id, p_est, btrim(item->>'nome'), v_inicial, v_ordem) returning * into var;
        if v_inicial > 0 then perform interno.mov_estoque(var, 'entrada', v_inicial, null, 'Estoque inicial'); end if;
      else
        update public.produto_variacoes set nome = btrim(item->>'nome'), ativo = true, ordem = v_ordem
        where id = v_var_id and produto_id = v_id returning * into var;
        if not found then perform interno.erro('Variação não encontrada.'); end if;
      end if;
      manter := manter || var.id;
      perform interno.verificar_estoque_minimo(var.id);
    end loop;
    -- Variações retiradas da lista ficam inativas (o histórico é mantido).
    update public.produto_variacoes set ativo = false where produto_id = v_id and not (id = any(manter));
  exception
    when check_violation then perform interno.erro('Algum dado do produto está fora do permitido (nome, preço, fotos ou estoque).');
    when invalid_text_representation then perform interno.erro('Use apenas números nos campos de preço e estoque.');
  end;
  return v_id;
end; $$;

create or replace function public.remover_produto(p_produto uuid) returns void
language plpgsql security definer set search_path = public as $$
declare pr public.produtos;
begin
  select * into pr from public.produtos where id = p_produto;
  if not found then perform interno.erro('Produto não encontrado.'); end if;
  perform interno.exigir_equipe(pr.estabelecimento_id);
  if exists (select 1 from public.pedido_itens i join public.pedidos pe on pe.id = i.pedido_id
             where i.produto_id = p_produto and pe.status = 'aguardando_pagamento') then
    perform interno.erro('Há pedidos aguardando pagamento com este produto. Confirme ou cancele esses pedidos antes de remover.');
  end if;
  update public.produtos set removido_em = now(), situacao = 'indisponivel' where id = p_produto;
end; $$;

-- Entrada (soma), saída (subtrai) ou ajuste (define a quantidade contada).
create or replace function public.ajustar_estoque(p_variacao uuid, p_tipo text, p_quantidade int, p_motivo text) returns public.produto_variacoes
language plpgsql security definer set search_path = public as $$
declare v public.produto_variacoes; delta int;
begin
  select * into v from public.produto_variacoes where id = p_variacao for update;
  if not found then perform interno.erro('Produto não encontrado.'); end if;
  perform interno.exigir_equipe(v.estabelecimento_id);
  if p_quantidade is null or p_quantidade < 0 then perform interno.erro('Informe uma quantidade válida.'); end if;
  if p_tipo = 'entrada' then delta := p_quantidade;
  elsif p_tipo = 'saida' then delta := -p_quantidade;
  elsif p_tipo = 'ajuste' then delta := p_quantidade - v.estoque;
  else perform interno.erro('Tipo de movimento inválido.');
  end if;
  if p_tipo <> 'ajuste' and p_quantidade = 0 then perform interno.erro('A quantidade precisa ser maior que zero.'); end if;
  if v.estoque + delta < 0 then perform interno.erro('O estoque não pode ficar negativo. Há ' || v.estoque || ' unidade(s).'); end if;
  if v.estoque + delta < v.reservado then
    perform interno.erro('Há ' || v.reservado || ' unidade(s) reservada(s) em pedidos aguardando pagamento. O estoque não pode ficar abaixo disso.');
  end if;
  update public.produto_variacoes set estoque = estoque + delta where id = v.id returning * into v;
  perform interno.mov_estoque(v, p_tipo, delta, null, nullif(btrim(coalesce(p_motivo, '')), ''));
  perform interno.verificar_estoque_minimo(v.id);
  return v;
end; $$;

-- ===========================================================================
-- Pontos
-- ===========================================================================

create or replace function interno.saldo(p_cliente uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(restante), 0)::int from public.pontos_movimentos
  where cliente_id = p_cliente and restante > 0 and (expira_em is null or expira_em > now());
$$;

create or replace function public.meu_saldo_pontos(p_est uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(interno.saldo(public.meu_cliente_id(p_est)), 0);
$$;

create or replace function interno.verificar_metas(p_cliente uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  cli public.clientes;
  s int := interno.saldo(p_cliente);
  m record;
begin
  select * into cli from public.clientes where id = p_cliente;
  for m in
    select mt.*, pr.nome as premio_nome from public.pontos_metas mt
    left join public.pontos_premios pr on pr.id = mt.premio_id and pr.ativo
    where mt.estabelecimento_id = cli.estabelecimento_id and mt.ativo and mt.pontos <= s
      and not exists (select 1 from public.pontos_metas_atingidas a where a.meta_id = mt.id and a.cliente_id = p_cliente)
    order by mt.pontos
  loop
    insert into public.pontos_metas_atingidas (meta_id, cliente_id) values (m.id, p_cliente) on conflict do nothing;
    perform interno.notificar(cli.estabelecimento_id, 'cliente', p_cliente, 'meta_atingida',
      'Você atingiu a meta "' || m.nome || '"!',
      'Parabéns! Você chegou a ' || m.pontos || ' pontos' ||
      coalesce(' e liberou o prêmio "' || m.premio_nome || '". Resgate em Meu perfil > Pontos.', '.'));
    perform interno.notificar(cli.estabelecimento_id, 'proprietario', p_cliente, 'meta_atingida',
      'Prêmio liberado para ' || cli.nome,
      cli.nome || ' atingiu a meta "' || m.nome || '" (' || m.pontos || ' pontos)' ||
      coalesce(' e liberou o prêmio "' || m.premio_nome || '".', '.'));
  end loop;
end; $$;

-- Crédito único por pedido ou atendimento (o índice único impede duplicar).
create or replace function interno.creditar(p_cliente uuid, p_valor numeric, p_pedido uuid, p_ag uuid, p_desc text) returns int
language plpgsql security definer set search_path = public as $$
declare
  cli public.clientes;
  cfg public.configuracoes;
  pts int;
  novo bigint;
begin
  select * into cli from public.clientes where id = p_cliente for update;
  cfg := interno.config(cli.estabelecimento_id);
  if not cfg.pontos_ativo or p_valor <= 0 then return 0; end if;
  pts := floor(p_valor * cfg.pontos_por_real)::int + cfg.pontos_por_compra;
  if pts <= 0 then return 0; end if;
  insert into public.pontos_movimentos (estabelecimento_id, cliente_id, tipo, pontos, restante, expira_em, pedido_id, agendamento_id, descricao)
  values (cli.estabelecimento_id, p_cliente, 'credito', pts, pts,
          case when cfg.pontos_validade_dias is not null then now() + make_interval(days => cfg.pontos_validade_dias) end,
          p_pedido, p_ag, p_desc)
  on conflict do nothing
  returning id into novo;
  if novo is null then return 0; end if; -- já creditado antes
  perform interno.notificar(cli.estabelecimento_id, 'cliente', p_cliente, 'pontos_creditados',
    'Você ganhou ' || pts || ' pontos', p_desc || '. Seu saldo agora é de ' || interno.saldo(p_cliente) || ' pontos.');
  perform interno.verificar_metas(p_cliente);
  return pts;
end; $$;

-- Estorna os pontos ainda não usados do crédito daquele pedido ou atendimento.
create or replace function interno.estornar(p_pedido uuid, p_ag uuid, p_desc text) returns void
language plpgsql security definer set search_path = public as $$
declare cr public.pontos_movimentos; cfg public.configuracoes;
begin
  select * into cr from public.pontos_movimentos
  where tipo = 'credito' and ((p_pedido is not null and pedido_id = p_pedido) or (p_ag is not null and agendamento_id = p_ag))
  for update;
  if not found then return; end if;
  cfg := interno.config(cr.estabelecimento_id);
  if cfg.pontos_ao_cancelar <> 'estornar' or cr.restante = 0 then return; end if;
  insert into public.pontos_movimentos (estabelecimento_id, cliente_id, tipo, pontos, credito_id, pedido_id, agendamento_id, descricao)
  values (cr.estabelecimento_id, cr.cliente_id, 'estorno', -cr.restante, cr.id, cr.pedido_id, cr.agendamento_id, p_desc)
  on conflict do nothing;
  update public.pontos_movimentos set restante = 0 where id = cr.id;
end; $$;

-- Consome pontos dos créditos mais antigos (que vencem primeiro).
create or replace function interno.consumir(p_cliente uuid, p_qtd int) returns void
language plpgsql security definer set search_path = public as $$
declare falta int := p_qtd; lote record; usar int;
begin
  for lote in
    select id, restante from public.pontos_movimentos
    where cliente_id = p_cliente and restante > 0 and (expira_em is null or expira_em > now())
    order by coalesce(expira_em, 'infinity'::timestamptz), id
    for update
  loop
    exit when falta = 0;
    usar := least(falta, lote.restante);
    update public.pontos_movimentos set restante = restante - usar where id = lote.id;
    falta := falta - usar;
  end loop;
  if falta > 0 then perform interno.erro('Saldo de pontos insuficiente.'); end if;
end; $$;

create or replace function interno.expirar_pontos() returns int
language plpgsql security definer set search_path = public as $$
declare lote record; n int := 0;
begin
  for lote in
    select * from public.pontos_movimentos where restante > 0 and expira_em is not null and expira_em <= now()
    for update skip locked
  loop
    insert into public.pontos_movimentos (estabelecimento_id, cliente_id, tipo, pontos, credito_id, descricao)
    values (lote.estabelecimento_id, lote.cliente_id, 'expiracao', -lote.restante, lote.id, 'Pontos vencidos');
    update public.pontos_movimentos set restante = 0 where id = lote.id;
    n := n + 1;
  end loop;
  return n;
end; $$;

create or replace function public.resgatar_premio(p_premio uuid, p_chave uuid) returns public.pontos_resgates
language plpgsql security definer set search_path = public as $$
declare
  pr public.pontos_premios;
  cli public.clientes;
  cfg public.configuracoes;
  r public.pontos_resgates;
  s int;
begin
  select * into pr from public.pontos_premios where id = p_premio for update;
  if not found or not pr.ativo then perform interno.erro('Este prêmio não está mais disponível.'); end if;
  cli := interno.cliente_atual(pr.estabelecimento_id, true);
  select * into r from public.pontos_resgates where cliente_id = cli.id and chave_idempotencia = p_chave;
  if found then return r; end if; -- mesmo pedido enviado de novo
  cfg := interno.config(pr.estabelecimento_id);
  if not cfg.pontos_ativo then perform interno.erro('O programa de pontos está pausado no momento.'); end if;
  perform interno.expirar_pontos();
  s := interno.saldo(cli.id);
  if s < cfg.pontos_resgate_minimo then
    perform interno.erro('Para resgatar, é preciso ter pelo menos ' || cfg.pontos_resgate_minimo || ' pontos.');
  end if;
  if s < pr.custo_pontos then
    perform interno.erro('Você tem ' || s || ' pontos. Faltam ' || (pr.custo_pontos - s) || ' para este prêmio.');
  end if;
  if pr.quantidade_disponivel is not null then
    if pr.quantidade_disponivel = 0 then perform interno.erro('Este prêmio esgotou.'); end if;
    update public.pontos_premios set quantidade_disponivel = quantidade_disponivel - 1 where id = pr.id;
  end if;
  perform interno.consumir(cli.id, pr.custo_pontos);
  insert into public.pontos_resgates (estabelecimento_id, cliente_id, premio_id, premio_nome, pontos, codigo, chave_idempotencia)
  values (pr.estabelecimento_id, cli.id, pr.id, pr.nome, pr.custo_pontos, upper(substr(md5(gen_random_uuid()::text), 1, 6)), p_chave)
  returning * into r;
  insert into public.pontos_movimentos (estabelecimento_id, cliente_id, tipo, pontos, resgate_id, descricao)
  values (pr.estabelecimento_id, cli.id, 'resgate', -pr.custo_pontos, r.id, 'Resgate: ' || pr.nome);
  perform interno.notificar(pr.estabelecimento_id, 'cliente', cli.id, 'premio_resgatado', 'Resgate confirmado: ' || pr.nome,
    'Mostre o código ' || r.codigo || ' no estabelecimento para receber seu prêmio.');
  perform interno.notificar(pr.estabelecimento_id, 'proprietario', cli.id, 'premio_resgatado', 'Prêmio resgatado por ' || cli.nome,
    cli.nome || ' resgatou "' || pr.nome || '" (' || pr.custo_pontos || ' pontos). Código: ' || r.codigo || '.');
  return r;
end; $$;

create or replace function public.finalizar_resgate(p_resgate uuid, p_entregue boolean) returns public.pontos_resgates
language plpgsql security definer set search_path = public as $$
declare r public.pontos_resgates;
begin
  select * into r from public.pontos_resgates where id = p_resgate for update;
  if not found then perform interno.erro('Resgate não encontrado.'); end if;
  perform interno.exigir_equipe(r.estabelecimento_id);
  if r.status <> 'solicitado' then return r; end if;
  if p_entregue then
    update public.pontos_resgates set status = 'entregue', finalizado_em = now() where id = r.id returning * into r;
  else
    update public.pontos_resgates set status = 'cancelado', finalizado_em = now() where id = r.id returning * into r;
    update public.pontos_premios set quantidade_disponivel = quantidade_disponivel + 1 where id = r.premio_id and quantidade_disponivel is not null;
    insert into public.pontos_movimentos (estabelecimento_id, cliente_id, tipo, pontos, restante, resgate_id, descricao)
    values (r.estabelecimento_id, r.cliente_id, 'devolucao', r.pontos, r.pontos, r.id, 'Resgate cancelado: ' || r.premio_nome);
    perform interno.notificar(r.estabelecimento_id, 'cliente', r.cliente_id, 'resgate_cancelado', 'Resgate cancelado',
      'O resgate de "' || r.premio_nome || '" foi cancelado e os ' || r.pontos || ' pontos voltaram para o seu saldo.');
  end if;
  return r;
end; $$;

create or replace function public.ajustar_pontos(p_cliente uuid, p_pontos int, p_motivo text) returns int
language plpgsql security definer set search_path = public as $$
declare cli public.clientes;
begin
  select * into cli from public.clientes where id = p_cliente for update;
  if not found then perform interno.erro('Cliente não encontrado.'); end if;
  perform interno.exigir_equipe(cli.estabelecimento_id);
  if p_pontos is null or p_pontos = 0 then perform interno.erro('Informe a quantidade de pontos.'); end if;
  if char_length(btrim(coalesce(p_motivo, ''))) < 3 then perform interno.erro('Informe o motivo do ajuste.'); end if;
  if p_pontos > 0 then
    insert into public.pontos_movimentos (estabelecimento_id, cliente_id, tipo, pontos, restante, descricao)
    values (cli.estabelecimento_id, cli.id, 'ajuste', p_pontos, p_pontos, 'Ajuste: ' || btrim(p_motivo));
    perform interno.verificar_metas(cli.id);
  else
    perform interno.consumir(cli.id, -p_pontos);
    insert into public.pontos_movimentos (estabelecimento_id, cliente_id, tipo, pontos, descricao)
    values (cli.estabelecimento_id, cli.id, 'ajuste', p_pontos, 'Ajuste: ' || btrim(p_motivo));
  end if;
  return interno.saldo(cli.id);
end; $$;

create or replace function public.salvar_premio(p_est uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid := nullif(p->>'id','')::uuid;
begin
  perform interno.exigir_equipe(p_est);
  if char_length(btrim(coalesce(p->>'nome',''))) < 2 then perform interno.erro('Informe o nome do prêmio.'); end if;
  if coalesce(nullif(p->>'custo_pontos','')::int, 0) <= 0 then perform interno.erro('Informe quantos pontos o prêmio custa.'); end if;
  if v_id is null then
    insert into public.pontos_premios (estabelecimento_id, nome, descricao, custo_pontos, quantidade_disponivel, ativo)
    values (p_est, btrim(p->>'nome'), nullif(btrim(coalesce(p->>'descricao','')),''), (p->>'custo_pontos')::int,
            nullif(p->>'quantidade_disponivel','')::int, coalesce((p->>'ativo')::boolean, true))
    returning id into v_id;
  else
    update public.pontos_premios set nome = btrim(p->>'nome'), descricao = nullif(btrim(coalesce(p->>'descricao','')),''),
      custo_pontos = (p->>'custo_pontos')::int, quantidade_disponivel = nullif(p->>'quantidade_disponivel','')::int,
      ativo = coalesce((p->>'ativo')::boolean, true)
    where id = v_id and estabelecimento_id = p_est;
    if not found then perform interno.erro('Prêmio não encontrado.'); end if;
  end if;
  return v_id;
exception when check_violation then perform interno.erro('Confira os valores do prêmio.'); return null;
end; $$;

create or replace function public.salvar_meta(p_est uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid := nullif(p->>'id','')::uuid; v_premio uuid := nullif(p->>'premio_id','')::uuid;
begin
  perform interno.exigir_equipe(p_est);
  if char_length(btrim(coalesce(p->>'nome',''))) < 2 then perform interno.erro('Informe o nome da meta.'); end if;
  if coalesce(nullif(p->>'pontos','')::int, 0) <= 0 then perform interno.erro('Informe quantos pontos a meta exige.'); end if;
  if v_premio is not null and not exists (select 1 from public.pontos_premios where id = v_premio and estabelecimento_id = p_est) then
    perform interno.erro('Prêmio não encontrado.');
  end if;
  if v_id is null then
    insert into public.pontos_metas (estabelecimento_id, nome, pontos, premio_id, ativo)
    values (p_est, btrim(p->>'nome'), (p->>'pontos')::int, v_premio, coalesce((p->>'ativo')::boolean, true)) returning id into v_id;
  else
    update public.pontos_metas set nome = btrim(p->>'nome'), pontos = (p->>'pontos')::int, premio_id = v_premio,
      ativo = coalesce((p->>'ativo')::boolean, true)
    where id = v_id and estabelecimento_id = p_est;
    if not found then perform interno.erro('Meta não encontrada.'); end if;
  end if;
  return v_id;
end; $$;

-- ===========================================================================
-- Pedidos
-- ===========================================================================

-- Devolve ao estoque as reservas de pedidos não pagos no prazo e libera
-- horários reservados e não confirmados no prazo.
create or replace function interno.liberar_expirados() returns int
language plpgsql security definer set search_path = public as $$
declare pe record; it record; v public.produto_variacoes; n int := 0;
begin
  update public.agendamentos set status = 'expirado'
  where status = 'reservado' and reserva_expira_em <= now();

  for pe in
    select * from public.pedidos where status = 'aguardando_pagamento' and reserva_expira_em <= now()
    order by id for update skip locked
  loop
    for it in select * from public.pedido_itens where pedido_id = pe.id order by variacao_id loop
      update public.produto_variacoes set reservado = reservado - it.quantidade
      where id = it.variacao_id returning * into v;
      perform interno.mov_estoque(v, 'liberacao', it.quantidade, pe.id, 'Reserva expirada (pagamento não confirmado no prazo)');
    end loop;
    update public.pedidos set status = 'expirado', cancelado_em = now(), motivo_cancelamento = 'Pagamento não confirmado no prazo'
    where id = pe.id;
    perform interno.notificar(pe.estabelecimento_id, 'cliente', pe.cliente_id, 'pedido_expirado', 'Pedido #' || pe.numero || ' expirou',
      'O prazo para pagamento acabou e os produtos voltaram para a loja. Se ainda quiser, faça um novo pedido.');
    n := n + 1;
  end loop;
  return n;
end; $$;

create or replace function public.criar_pedido(p_est uuid, p_itens jsonb, p_chave uuid, p_observacao text default null) returns public.pedidos
language plpgsql security definer set search_path = public as $$
declare
  cli public.clientes;
  cfg public.configuracoes;
  pe public.pedidos;
  it record;
  v public.produto_variacoes;
  v_total numeric := 0;
begin
  cli := interno.cliente_atual(p_est, true);
  select * into pe from public.pedidos where cliente_id = cli.id and chave_idempotencia = p_chave;
  if found then return pe; end if; -- clique repetido: devolve o mesmo pedido
  cfg := interno.config(p_est);
  perform interno.liberar_expirados();
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    perform interno.erro('Seu carrinho está vazio.');
  end if;
  if jsonb_array_length(p_itens) > 30 then perform interno.erro('Muitos itens em um só pedido.'); end if;
  if (select count(*) from public.pedidos where cliente_id = cli.id and status = 'aguardando_pagamento') >= 3 then
    perform interno.erro('Você já tem pedidos aguardando pagamento. Conclua ou cancele um deles antes de fazer outro.');
  end if;

  insert into public.pedidos (estabelecimento_id, cliente_id, total, reserva_expira_em, chave_idempotencia, observacao)
  values (p_est, cli.id, 0, now() + make_interval(mins => cfg.prazo_reserva_pedido_min), p_chave,
          nullif(btrim(coalesce(p_observacao, '')), ''))
  returning * into pe;

  -- Agrupa por variação e trava as linhas sempre na mesma ordem (evita impasse).
  for it in
    select (x->>'variacao_id')::uuid as variacao_id, sum((x->>'quantidade')::int)::int as qtd
    from jsonb_array_elements(p_itens) x group by 1 order by 1
  loop
    if it.qtd is null or it.qtd < 1 or it.qtd > 99 then perform interno.erro('Quantidade inválida.'); end if;
    select vv.* into v from public.produto_variacoes vv where vv.id = it.variacao_id for update;
    declare pr public.produtos; preco numeric;
    begin
      select * into pr from public.produtos where id = v.produto_id;
      if v.id is null or pr.estabelecimento_id <> p_est or pr.removido_em is not null or not v.ativo then
        perform interno.erro('Um dos produtos não está mais disponível. Atualize a página.');
      end if;
      if pr.situacao = 'indisponivel' then perform interno.erro(pr.nome || ' está indisponível no momento.'); end if;
      if v.estoque - v.reservado < it.qtd then
        perform interno.erro(case when v.estoque - v.reservado <= 0 then pr.nome || ' esgotou.'
          else 'Só há ' || (v.estoque - v.reservado) || ' unidade(s) de ' || pr.nome || ' disponível(is).' end);
      end if;
      preco := case when pr.situacao = 'promocao' and pr.preco_promocional is not null then pr.preco_promocional else pr.preco end;
      update public.produto_variacoes set reservado = reservado + it.qtd where id = v.id returning * into v;
      perform interno.mov_estoque(v, 'reserva', it.qtd, pe.id, 'Reserva do pedido #' || pe.numero);
      insert into public.pedido_itens (pedido_id, produto_id, variacao_id, descricao, preco_unitario, quantidade, participa_pontos)
      values (pe.id, pr.id, v.id, pr.nome || case when v.nome <> 'Único' then ' — ' || v.nome else '' end, preco, it.qtd, pr.participa_pontos);
      v_total := v_total + preco * it.qtd;
    end;
  end loop;

  update public.pedidos set total = v_total where id = pe.id returning * into pe;
  perform interno.notificar(p_est, 'proprietario', cli.id, 'novo_pedido', 'Novo pedido #' || pe.numero,
    cli.nome || ' fez um pedido de R$ ' || replace(to_char(pe.total, 'FM999999990.00'), '.', ',') || '. Confirme quando receber o pagamento.');
  return pe;
end; $$;

create or replace function interno.devolver_reserva(pe public.pedidos, motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare it record; v public.produto_variacoes;
begin
  for it in select * from public.pedido_itens where pedido_id = pe.id order by variacao_id loop
    update public.produto_variacoes set reservado = reservado - it.quantidade where id = it.variacao_id returning * into v;
    perform interno.mov_estoque(v, 'liberacao', it.quantidade, pe.id, motivo);
  end loop;
end; $$;

-- Pagamento recebido: baixa o estoque (uma única vez) e credita os pontos.
create or replace function public.confirmar_pedido(p_pedido uuid) returns public.pedidos
language plpgsql security definer set search_path = public as $$
declare pe public.pedidos; it record; v public.produto_variacoes; valor_pontos numeric;
begin
  select * into pe from public.pedidos where id = p_pedido for update;
  if not found then perform interno.erro('Pedido não encontrado.'); end if;
  perform interno.exigir_equipe(pe.estabelecimento_id);
  if pe.status = 'confirmado' then return pe; end if; -- já confirmado: nada a fazer
  if pe.status not in ('aguardando_pagamento', 'expirado') then perform interno.erro('Este pedido foi cancelado e não pode ser confirmado.'); end if;

  for it in select * from public.pedido_itens where pedido_id = pe.id order by variacao_id loop
    select * into v from public.produto_variacoes where id = it.variacao_id for update;
    if pe.status = 'aguardando_pagamento' then
      update public.produto_variacoes set estoque = estoque - it.quantidade, reservado = reservado - it.quantidade
      where id = v.id returning * into v;
    else
      -- A reserva expirou: só confirma se ainda houver estoque livre.
      if v.estoque - v.reservado < it.quantidade then
        perform interno.erro('A reserva deste pedido expirou e não há mais estoque de ' || it.descricao || '.');
      end if;
      update public.produto_variacoes set estoque = estoque - it.quantidade where id = v.id returning * into v;
    end if;
    perform interno.mov_estoque(v, 'venda', -it.quantidade, pe.id, 'Venda do pedido #' || pe.numero);
    perform interno.verificar_estoque_minimo(v.id);
  end loop;

  update public.pedidos set status = 'confirmado', confirmado_em = now(), cancelado_em = null, motivo_cancelamento = null
  where id = pe.id returning * into pe;
  select coalesce(sum(preco_unitario * quantidade), 0) into valor_pontos from public.pedido_itens where pedido_id = pe.id and participa_pontos;
  perform interno.notificar(pe.estabelecimento_id, 'cliente', pe.cliente_id, 'pedido_confirmado', 'Pedido #' || pe.numero || ' confirmado',
    'Recebemos seu pagamento. Seu pedido está separado para retirada.');
  perform interno.creditar(pe.cliente_id, valor_pontos, pe.id, null, 'Compra #' || pe.numero);
  return pe;
end; $$;

-- Cancela um pedido. Antes do pagamento: devolve a reserva. Depois: devolve ao
-- estoque, marca como cancelado ou reembolsado e ajusta os pontos.
create or replace function public.cancelar_pedido(p_pedido uuid, p_motivo text default null, p_reembolso boolean default false) returns public.pedidos
language plpgsql security definer set search_path = public as $$
declare pe public.pedidos; it record; v public.produto_variacoes; equipe boolean;
begin
  select * into pe from public.pedidos where id = p_pedido for update;
  if not found then perform interno.erro('Pedido não encontrado.'); end if;
  equipe := public.eh_membro(pe.estabelecimento_id);
  if not equipe and pe.cliente_id is distinct from public.meu_cliente_id(pe.estabelecimento_id) then
    raise exception using message = 'Você não tem permissão para alterar este pedido.', errcode = '42501';
  end if;
  if pe.status in ('cancelado','expirado','reembolsado') then return pe; end if;
  if pe.status = 'confirmado' and not equipe then
    perform interno.erro('Este pedido já foi pago. Fale com o estabelecimento para cancelar.');
  end if;

  if pe.status = 'aguardando_pagamento' then
    perform interno.devolver_reserva(pe, 'Pedido cancelado');
  else
    for it in select * from public.pedido_itens where pedido_id = pe.id order by variacao_id loop
      update public.produto_variacoes set estoque = estoque + it.quantidade where id = it.variacao_id returning * into v;
      perform interno.mov_estoque(v, 'cancelamento', it.quantidade, pe.id, 'Cancelamento do pedido #' || pe.numero);
      perform interno.verificar_estoque_minimo(v.id);
    end loop;
    perform interno.estornar(pe.id, null, 'Estorno da compra #' || pe.numero);
  end if;

  update public.pedidos set status = case when pe.status = 'confirmado' and p_reembolso then 'reembolsado' else 'cancelado' end,
    cancelado_em = now(), motivo_cancelamento = nullif(btrim(coalesce(p_motivo, '')), '')
  where id = pe.id returning * into pe;
  if equipe then
    perform interno.notificar(pe.estabelecimento_id, 'cliente', pe.cliente_id, 'pedido_cancelado', 'Pedido #' || pe.numero || ' cancelado',
      coalesce('Motivo: ' || pe.motivo_cancelamento, 'O pedido foi cancelado pelo estabelecimento.'));
  else
    perform interno.notificar(pe.estabelecimento_id, 'proprietario', pe.cliente_id, 'pedido_cancelado', 'Pedido #' || pe.numero || ' cancelado pelo cliente',
      'Os produtos reservados voltaram para a loja.');
  end if;
  return pe;
end; $$;

-- ===========================================================================
-- Agenda
-- ===========================================================================

create or replace function public.salvar_profissional(p_est uuid, p_id uuid, p_nome text, p_ativo boolean default true) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid := p_id;
begin
  perform interno.exigir_equipe(p_est);
  if char_length(btrim(coalesce(p_nome, ''))) < 2 then perform interno.erro('Informe o nome do profissional.'); end if;
  if v_id is null then
    insert into public.profissionais (estabelecimento_id, nome, ativo) values (p_est, btrim(p_nome), coalesce(p_ativo, true)) returning id into v_id;
  else
    update public.profissionais set nome = btrim(p_nome), ativo = coalesce(p_ativo, true) where id = v_id and estabelecimento_id = p_est;
    if not found then perform interno.erro('Profissional não encontrado.'); end if;
  end if;
  return v_id;
end; $$;

create or replace function public.salvar_servico(p_est uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid := nullif(p->>'id','')::uuid; profs uuid[];
begin
  perform interno.exigir_equipe(p_est);
  if char_length(btrim(coalesce(p->>'nome',''))) < 2 then perform interno.erro('Informe o nome do serviço.'); end if;
  if coalesce(nullif(p->>'duracao_min','')::int, 0) < 5 then perform interno.erro('Informe a duração do serviço (mínimo 5 minutos).'); end if;
  select coalesce(array_agg(x::uuid), '{}') into profs from jsonb_array_elements_text(coalesce(p->'profissionais', '[]')) x;
  if exists (select 1 from unnest(profs) u where not exists (select 1 from public.profissionais pp where pp.id = u and pp.estabelecimento_id = p_est)) then
    perform interno.erro('Profissional não encontrado.');
  end if;
  begin
    if v_id is null then
      insert into public.servicos (estabelecimento_id, nome, descricao, duracao_min, intervalo_apos_min, preco, participa_pontos, ativo, profissionais)
      values (p_est, btrim(p->>'nome'), nullif(btrim(coalesce(p->>'descricao','')),''), (p->>'duracao_min')::int,
        coalesce(nullif(p->>'intervalo_apos_min','')::int, 0), coalesce(nullif(p->>'preco','')::numeric, 0),
        coalesce((p->>'participa_pontos')::boolean, true), coalesce((p->>'ativo')::boolean, true), profs)
      returning id into v_id;
    else
      update public.servicos set nome = btrim(p->>'nome'), descricao = nullif(btrim(coalesce(p->>'descricao','')),''),
        duracao_min = (p->>'duracao_min')::int, intervalo_apos_min = coalesce(nullif(p->>'intervalo_apos_min','')::int, 0),
        preco = coalesce(nullif(p->>'preco','')::numeric, 0), participa_pontos = coalesce((p->>'participa_pontos')::boolean, true),
        ativo = coalesce((p->>'ativo')::boolean, true), profissionais = profs
      where id = v_id and estabelecimento_id = p_est;
      if not found then perform interno.erro('Serviço não encontrado.'); end if;
    end if;
  exception when check_violation then perform interno.erro('Confira a duração (5 a 720 min), o intervalo (até 240 min) e o preço.');
  end;
  return v_id;
end; $$;

-- Substitui os horários e pausas da semana (geral ou de um profissional).
-- p_horarios / p_pausas: [{ "dia_semana": 1, "inicio": "09:00", "fim": "18:00" }, ...]
create or replace function public.salvar_horarios(p_est uuid, p_profissional uuid, p_horarios jsonb, p_pausas jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform interno.exigir_equipe(p_est);
  if p_profissional is not null and not exists (select 1 from public.profissionais where id = p_profissional and estabelecimento_id = p_est) then
    perform interno.erro('Profissional não encontrado.');
  end if;
  delete from public.horarios_trabalho where estabelecimento_id = p_est and profissional_id is not distinct from p_profissional;
  delete from public.pausas where estabelecimento_id = p_est and profissional_id is not distinct from p_profissional;
  begin
    insert into public.horarios_trabalho (estabelecimento_id, profissional_id, dia_semana, inicio, fim)
    select p_est, p_profissional, (x->>'dia_semana')::int, (x->>'inicio')::time, (x->>'fim')::time
    from jsonb_array_elements(coalesce(p_horarios, '[]')) x;
    insert into public.pausas (estabelecimento_id, profissional_id, dia_semana, inicio, fim, descricao)
    select p_est, p_profissional, (x->>'dia_semana')::int, (x->>'inicio')::time, (x->>'fim')::time, nullif(x->>'descricao','')
    from jsonb_array_elements(coalesce(p_pausas, '[]')) x;
  exception
    when check_violation then perform interno.erro('Em cada dia, o horário de término precisa ser depois do início.');
    when invalid_datetime_format or datetime_field_overflow then perform interno.erro('Use horários no formato HH:MM.');
  end;
  if exists (
    select 1 from public.horarios_trabalho a join public.horarios_trabalho b
      on a.id < b.id and a.estabelecimento_id = b.estabelecimento_id and a.profissional_id is not distinct from b.profissional_id
      and a.dia_semana = b.dia_semana and a.inicio < b.fim and b.inicio < a.fim
    where a.estabelecimento_id = p_est and a.profissional_id is not distinct from p_profissional
  ) then
    perform interno.erro('Há turnos sobrepostos no mesmo dia. Ajuste os horários.');
  end if;
end; $$;

-- Motivo pelo qual o horário não pode ser usado, ou null se estiver livre.
create or replace function interno.motivo_indisponivel(p_est uuid, p_prof uuid, p_inicio timestamptz, p_fim timestamptz, p_ignorar uuid default null)
returns text
language plpgsql stable security definer set search_path = public as $$
declare
  tz text := (select fuso from public.configuracoes where estabelecimento_id = p_est);
  dia date;
  dow int;
  proprio boolean;
begin
  tz := coalesce(tz, 'America/Sao_Paulo');
  dia := (p_inicio at time zone tz)::date;
  dow := extract(dow from dia)::int;
  if not exists (select 1 from public.profissionais where id = p_prof and estabelecimento_id = p_est and ativo) then
    return 'Profissional indisponível.';
  end if;
  proprio := exists (select 1 from public.horarios_trabalho where profissional_id = p_prof);
  if not exists (
    select 1 from public.horarios_trabalho h
    where h.estabelecimento_id = p_est and h.dia_semana = dow
      and ((proprio and h.profissional_id = p_prof) or (not proprio and h.profissional_id is null))
      and ((dia + h.inicio) at time zone tz) <= p_inicio and ((dia + h.fim) at time zone tz) >= p_fim
  ) then
    return 'Fora do horário de atendimento.';
  end if;
  if exists (
    select 1 from public.pausas pa
    where pa.estabelecimento_id = p_est and pa.dia_semana = dow and (pa.profissional_id is null or pa.profissional_id = p_prof)
      and ((dia + pa.inicio) at time zone tz) < p_fim and ((dia + pa.fim) at time zone tz) > p_inicio
  ) then
    return 'Horário de pausa.';
  end if;
  if exists (
    select 1 from public.bloqueios b
    where b.estabelecimento_id = p_est and (b.profissional_id is null or b.profissional_id = p_prof)
      and b.inicio < p_fim and b.fim > p_inicio
  ) then
    return 'Horário bloqueado.';
  end if;
  if exists (
    select 1 from public.agendamentos a
    where a.profissional_id = p_prof and a.id is distinct from p_ignorar
      and a.inicio < p_fim and a.fim > p_inicio
      and (a.status in ('pendente','confirmado','concluido') or (a.status = 'reservado' and a.reserva_expira_em > now()))
  ) then
    return 'Horário já ocupado.';
  end if;
  return null;
end; $$;

create or replace function interno.profissionais_do_servico(s public.servicos, p_prof uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.profissionais p
  where p.estabelecimento_id = s.estabelecimento_id and p.ativo
    and (cardinality(s.profissionais) = 0 or p.id = any(s.profissionais))
    and (p_prof is null or p.id = p_prof)
  order by p.criado_em, p.id;
$$;

-- Horários realmente livres para um serviço em um dia (calculado no servidor).
create or replace function public.horarios_livres(p_est uuid, p_servico uuid, p_profissional uuid, p_data date)
returns table (inicio timestamptz, profissional_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare
  s public.servicos;
  cfg public.configuracoes;
  dur interval;
  equipe boolean := public.eh_membro(p_est);
begin
  select * into s from public.servicos where id = p_servico and estabelecimento_id = p_est and ativo;
  if not found then return; end if;
  select * into cfg from public.configuracoes where estabelecimento_id = p_est;
  if not found then return; end if;
  dur := make_interval(mins => s.duracao_min + s.intervalo_apos_min);
  return query
  select distinct on (t.ini) t.ini, t.prof
  from (
    select g.ini, pr.id as prof, pr.ord
    from (select id, row_number() over () as ord from interno.profissionais_do_servico(s, p_profissional) id) pr
    join public.horarios_trabalho h on h.estabelecimento_id = p_est
      and h.dia_semana = extract(dow from p_data)::int
      and (h.profissional_id = pr.id or (h.profissional_id is null and not exists (select 1 from public.horarios_trabalho h2 where h2.profissional_id = pr.id)))
    cross join lateral generate_series(
      (p_data + h.inicio) at time zone cfg.fuso,
      ((p_data + h.fim) at time zone cfg.fuso) - dur,
      make_interval(mins => cfg.passo_min)) as g(ini)
  ) t
  where (equipe or t.ini >= now() + make_interval(hours => cfg.antecedencia_min_horas))
    and t.ini > now()
    and (equipe or t.ini <= now() + make_interval(days => cfg.limite_max_dias))
    and interno.motivo_indisponivel(p_est, t.prof, t.ini, t.ini + dur) is null
  order by t.ini, t.ord;
end; $$;

create or replace function interno.texto_agendamento(tpl text, a public.agendamentos) returns text
language plpgsql stable security definer set search_path = public as $$
declare tz text := coalesce((select fuso from public.configuracoes where estabelecimento_id = a.estabelecimento_id), 'America/Sao_Paulo');
begin
  return replace(replace(replace(replace(replace(replace(tpl,
    '{cliente}', coalesce((select split_part(nome, ' ', 1) from public.clientes where id = a.cliente_id), '')),
    '{servico}', a.servico_nome),
    '{estabelecimento}', interno.nome_est(a.estabelecimento_id)),
    '{data}', to_char(a.inicio at time zone tz, 'DD/MM/YYYY')),
    '{hora}', to_char(a.inicio at time zone tz, 'HH24:MI')),
    '{profissional}', coalesce((select nome from public.profissionais where id = a.profissional_id), ''));
end; $$;

create or replace function interno.agendar_lembretes(a public.agendamentos) returns void
language plpgsql security definer set search_path = public as $$
declare cfg public.configuracoes := interno.config(a.estabelecimento_id); h int;
begin
  foreach h in array cfg.lembretes_horas loop
    if a.inicio - make_interval(hours => h) > now() then
      perform interno.notificar(a.estabelecimento_id, 'cliente', a.cliente_id, 'lembrete', 'Lembrete do seu horário',
        interno.texto_agendamento(cfg.msg_lembrete, a), a.id, a.inicio - make_interval(hours => h), 'lembrete:' || a.id || ':' || h);
    end if;
  end loop;
end; $$;

create or replace function interno.cancelar_lembretes(p_ag uuid, motivo text) returns void
language sql security definer set search_path = public as $$
  update public.notificacoes set status = 'cancelada', erro = motivo
  where agendamento_id = p_ag and tipo = 'lembrete' and status = 'pendente';
$$;

-- Avisos de confirmação, alteração e cancelamento (cliente e proprietário).
create or replace function interno.avisar_agendamento(a public.agendamentos, evento text, por_equipe boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  cfg public.configuracoes := interno.config(a.estabelecimento_id);
  cli text := (select nome from public.clientes where id = a.cliente_id);
  quando text := to_char(a.inicio at time zone cfg.fuso, 'DD/MM "às" HH24:MI');
  prof text := (select nome from public.profissionais where id = a.profissional_id);
begin
  if evento = 'confirmacao' then
    perform interno.notificar(a.estabelecimento_id, 'cliente', a.cliente_id, 'agendamento_confirmado', 'Horário confirmado',
      interno.texto_agendamento(cfg.msg_confirmacao, a), a.id, now(), 'confirmacao:' || a.id);
    if not por_equipe then
      perform interno.notificar(a.estabelecimento_id, 'proprietario', a.cliente_id, 'novo_agendamento', 'Novo agendamento',
        cli || ' marcou ' || a.servico_nome || ' para ' || quando || ' com ' || prof || '.', a.id);
    end if;
  elsif evento = 'pendente' then
    perform interno.notificar(a.estabelecimento_id, 'cliente', a.cliente_id, 'agendamento_recebido', 'Pedido de horário recebido',
      'Recebemos seu pedido de ' || a.servico_nome || ' para ' || quando || '. Avisaremos quando o estabelecimento confirmar.', a.id);
    perform interno.notificar(a.estabelecimento_id, 'proprietario', a.cliente_id, 'novo_agendamento', 'Agendamento aguardando sua confirmação',
      cli || ' pediu ' || a.servico_nome || ' para ' || quando || ' com ' || prof || '. Confirme no painel.', a.id);
  elsif evento = 'alteracao' then
    perform interno.notificar(a.estabelecimento_id, 'cliente', a.cliente_id, 'agendamento_alterado', 'Horário alterado',
      interno.texto_agendamento(cfg.msg_alteracao, a), a.id);
    if not por_equipe then
      perform interno.notificar(a.estabelecimento_id, 'proprietario', a.cliente_id, 'agendamento_alterado', 'Agendamento remarcado',
        cli || ' remarcou ' || a.servico_nome || ' para ' || quando || ' com ' || prof || '.', a.id);
    end if;
  elsif evento = 'cancelamento' then
    perform interno.notificar(a.estabelecimento_id, 'cliente', a.cliente_id, 'agendamento_cancelado', 'Horário cancelado',
      interno.texto_agendamento(cfg.msg_cancelamento, a), a.id);
    if not por_equipe then
      perform interno.notificar(a.estabelecimento_id, 'proprietario', a.cliente_id, 'agendamento_cancelado', 'Agendamento cancelado',
        cli || ' cancelou ' || a.servico_nome || ' de ' || quando || '.', a.id);
    end if;
  end if;
end; $$;

-- Passo 1: reserva temporária do horário enquanto o cliente confirma.
create or replace function public.reservar_horario(p_est uuid, p_servico uuid, p_profissional uuid, p_inicio timestamptz, p_chave uuid)
returns public.agendamentos
language plpgsql security definer set search_path = public as $$
declare
  cli public.clientes;
  cfg public.configuracoes;
  s public.servicos;
  a public.agendamentos;
  prof uuid;
  escolhido uuid;
  v_fim timestamptz;
  motivo text;
begin
  cli := interno.cliente_atual(p_est, true);
  select * into a from public.agendamentos where cliente_id = cli.id and chave_idempotencia = p_chave;
  if found then return a; end if;
  cfg := interno.config(p_est);
  select * into s from public.servicos where id = p_servico and estabelecimento_id = p_est and ativo;
  if not found then perform interno.erro('Serviço indisponível.'); end if;
  if p_inicio < now() + make_interval(hours => cfg.antecedencia_min_horas) then
    perform interno.erro('Este horário precisa ser marcado com pelo menos ' || cfg.antecedencia_min_horas || ' hora(s) de antecedência.');
  end if;
  if p_inicio > now() + make_interval(days => cfg.limite_max_dias) then
    perform interno.erro('Só é possível agendar até ' || cfg.limite_max_dias || ' dias à frente.');
  end if;
  perform interno.liberar_expirados();
  -- Cada cliente segura no máximo uma reserva por vez.
  update public.agendamentos set status = 'expirado' where cliente_id = cli.id and status = 'reservado';
  v_fim := p_inicio + make_interval(mins => s.duracao_min + s.intervalo_apos_min);

  for prof in select * from interno.profissionais_do_servico(s, p_profissional) loop
    -- Serializa reservas do mesmo profissional; o banco ainda garante pela restrição de sobreposição.
    perform pg_advisory_xact_lock(hashtext('agenda:' || prof::text));
    motivo := interno.motivo_indisponivel(p_est, prof, p_inicio, v_fim);
    if motivo is null then escolhido := prof; exit; end if;
  end loop;
  if escolhido is null then
    perform interno.erro('Este horário não está mais disponível. Escolha outro.');
  end if;
  begin
    insert into public.agendamentos (estabelecimento_id, cliente_id, profissional_id, servico_id, servico_nome, preco, inicio, fim,
      status, reserva_expira_em, chave_idempotencia)
    values (p_est, cli.id, escolhido, s.id, s.nome, s.preco, p_inicio, v_fim, 'reservado',
      now() + make_interval(mins => cfg.prazo_reserva_horario_min), p_chave)
    returning * into a;
  exception when exclusion_violation then
    perform interno.erro('Este horário acabou de ser ocupado. Escolha outro.');
  end;
  return a;
end; $$;

-- Passo 2: o cliente confirma dentro do prazo da reserva.
create or replace function public.confirmar_reserva(p_ag uuid, p_observacao text default null) returns public.agendamentos
language plpgsql security definer set search_path = public as $$
declare a public.agendamentos; cfg public.configuracoes;
begin
  select * into a from public.agendamentos where id = p_ag for update;
  if not found or a.cliente_id is distinct from public.meu_cliente_id(a.estabelecimento_id) then
    perform interno.erro('Agendamento não encontrado.');
  end if;
  if a.status in ('pendente','confirmado') then return a; end if; -- clique repetido
  if a.status <> 'reservado' or a.reserva_expira_em <= now() then
    update public.agendamentos set status = 'expirado' where id = a.id and status = 'reservado';
    perform interno.erro('O tempo para confirmar este horário acabou e ele foi liberado. Escolha o horário de novo.');
  end if;
  cfg := interno.config(a.estabelecimento_id);
  update public.agendamentos set
    status = case when cfg.confirmacao_automatica then 'confirmado' else 'pendente' end,
    confirmado_em = case when cfg.confirmacao_automatica then now() end,
    reserva_expira_em = null,
    observacao = nullif(btrim(coalesce(p_observacao, '')), '')
  where id = a.id returning * into a;
  if a.status = 'confirmado' then
    perform interno.avisar_agendamento(a, 'confirmacao', false);
    perform interno.agendar_lembretes(a);
  else
    perform interno.avisar_agendamento(a, 'pendente', false);
  end if;
  return a;
end; $$;

-- O cliente desistiu durante o preenchimento: libera o horário na hora.
create or replace function public.liberar_reserva(p_ag uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.agendamentos set status = 'expirado'
  where id = p_ag and status = 'reservado' and cliente_id = public.meu_cliente_id(estabelecimento_id);
end; $$;

-- A equipe confirma um agendamento que estava aguardando aprovação.
create or replace function public.confirmar_agendamento(p_ag uuid) returns public.agendamentos
language plpgsql security definer set search_path = public as $$
declare a public.agendamentos;
begin
  select * into a from public.agendamentos where id = p_ag for update;
  if not found then perform interno.erro('Agendamento não encontrado.'); end if;
  perform interno.exigir_equipe(a.estabelecimento_id);
  if a.status = 'confirmado' then return a; end if;
  if a.status <> 'pendente' then perform interno.erro('Só é possível confirmar agendamentos que aguardam confirmação.'); end if;
  update public.agendamentos set status = 'confirmado', confirmado_em = now() where id = a.id returning * into a;
  perform interno.avisar_agendamento(a, 'confirmacao', true);
  perform interno.agendar_lembretes(a);
  return a;
end; $$;

create or replace function public.cancelar_agendamento(p_ag uuid, p_motivo text default null) returns public.agendamentos
language plpgsql security definer set search_path = public as $$
declare a public.agendamentos; cfg public.configuracoes; equipe boolean;
begin
  select * into a from public.agendamentos where id = p_ag for update;
  if not found then perform interno.erro('Agendamento não encontrado.'); end if;
  equipe := public.eh_membro(a.estabelecimento_id);
  if not equipe and a.cliente_id is distinct from public.meu_cliente_id(a.estabelecimento_id) then
    perform interno.erro('Agendamento não encontrado.');
  end if;
  if a.status in ('cancelado','expirado','remarcado') then return a; end if;
  if a.status in ('concluido','faltou') then perform interno.erro('Este atendimento já foi finalizado.'); end if;
  cfg := interno.config(a.estabelecimento_id);
  if not equipe and a.status <> 'reservado' and a.inicio < now() + make_interval(hours => cfg.cancelar_ate_horas) then
    perform interno.erro('Cancelamentos pelo site só até ' || cfg.cancelar_ate_horas || ' hora(s) antes. Fale com o estabelecimento.');
  end if;
  update public.agendamentos set status = 'cancelado', cancelado_em = now(), motivo_cancelamento = nullif(btrim(coalesce(p_motivo,'')),'')
  where id = a.id returning * into a;
  perform interno.cancelar_lembretes(a.id, 'Agendamento cancelado');
  -- Uma reserva que o cliente ainda não confirmou não gera aviso.
  if a.confirmado_em is not null or a.reserva_expira_em is null then
    perform interno.avisar_agendamento(a, 'cancelamento', equipe);
  end if;
  return a;
end; $$;

-- Remarca: libera o horário antigo e ocupa o novo na mesma operação.
create or replace function public.remarcar_agendamento(p_ag uuid, p_inicio timestamptz, p_profissional uuid default null) returns public.agendamentos
language plpgsql security definer set search_path = public as $$
declare
  a public.agendamentos; novo public.agendamentos; cfg public.configuracoes; s public.servicos;
  equipe boolean; prof uuid; escolhido uuid; v_fim timestamptz;
begin
  select * into a from public.agendamentos where id = p_ag for update;
  if not found then perform interno.erro('Agendamento não encontrado.'); end if;
  equipe := public.eh_membro(a.estabelecimento_id);
  if not equipe and a.cliente_id is distinct from public.meu_cliente_id(a.estabelecimento_id) then
    perform interno.erro('Agendamento não encontrado.');
  end if;
  if a.status not in ('pendente','confirmado') then perform interno.erro('Só é possível remarcar horários ativos.'); end if;
  cfg := interno.config(a.estabelecimento_id);
  if not equipe then
    if a.inicio < now() + make_interval(hours => cfg.cancelar_ate_horas) then
      perform interno.erro('Remarcações pelo site só até ' || cfg.cancelar_ate_horas || ' hora(s) antes. Fale com o estabelecimento.');
    end if;
    if p_inicio < now() + make_interval(hours => cfg.antecedencia_min_horas) or p_inicio > now() + make_interval(days => cfg.limite_max_dias) then
      perform interno.erro('Escolha um horário dentro do período permitido para agendamento.');
    end if;
  elsif p_inicio <= now() then
    perform interno.erro('Escolha um horário no futuro.');
  end if;
  select * into s from public.servicos where id = a.servico_id;
  v_fim := p_inicio + make_interval(mins => s.duracao_min + s.intervalo_apos_min);
  -- Libera o antigo antes de checar o novo (permite mudar para um horário vizinho).
  update public.agendamentos set status = 'remarcado' where id = a.id;
  for prof in select * from interno.profissionais_do_servico(s, coalesce(p_profissional, a.profissional_id)) loop
    perform pg_advisory_xact_lock(hashtext('agenda:' || prof::text));
    if interno.motivo_indisponivel(a.estabelecimento_id, prof, p_inicio, v_fim) is null then escolhido := prof; exit; end if;
  end loop;
  if escolhido is null then perform interno.erro('O novo horário não está disponível. Escolha outro.'); end if;
  begin
    insert into public.agendamentos (estabelecimento_id, cliente_id, profissional_id, servico_id, servico_nome, preco, inicio, fim,
      status, chave_idempotencia, remarcado_de, observacao, confirmado_em)
    values (a.estabelecimento_id, a.cliente_id, escolhido, a.servico_id, a.servico_nome, a.preco, p_inicio, v_fim,
      a.status, gen_random_uuid(), a.id, a.observacao, a.confirmado_em)
    returning * into novo;
  exception when exclusion_violation then
    perform interno.erro('O novo horário acabou de ser ocupado. Escolha outro.');
  end;
  perform interno.cancelar_lembretes(a.id, 'Agendamento remarcado');
  if novo.status = 'confirmado' then perform interno.agendar_lembretes(novo); end if;
  perform interno.avisar_agendamento(novo, 'alteracao', equipe);
  return novo;
end; $$;

-- Atendimento realizado (gera pontos) ou falta.
create or replace function public.finalizar_atendimento(p_ag uuid, p_compareceu boolean) returns public.agendamentos
language plpgsql security definer set search_path = public as $$
declare a public.agendamentos; s public.servicos;
begin
  select * into a from public.agendamentos where id = p_ag for update;
  if not found then perform interno.erro('Agendamento não encontrado.'); end if;
  perform interno.exigir_equipe(a.estabelecimento_id);
  if a.status in ('concluido','faltou') then return a; end if;
  if a.status not in ('confirmado','pendente') then perform interno.erro('Este agendamento não está ativo.'); end if;
  update public.agendamentos set status = case when p_compareceu then 'concluido' else 'faltou' end where id = a.id returning * into a;
  perform interno.cancelar_lembretes(a.id, 'Atendimento finalizado');
  if p_compareceu then
    select * into s from public.servicos where id = a.servico_id;
    if s.participa_pontos then
      perform interno.creditar(a.cliente_id, a.preco, null, a.id, 'Atendimento: ' || a.servico_nome);
    end if;
  end if;
  return a;
end; $$;

create or replace function public.criar_bloqueio(p_est uuid, p_profissional uuid, p_tipo text, p_inicio timestamptz, p_fim timestamptz, p_motivo text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare b public.bloqueios; conflitos int;
begin
  perform interno.exigir_equipe(p_est);
  if p_inicio is null or p_fim is null or p_fim <= p_inicio then perform interno.erro('O fim do bloqueio precisa ser depois do início.'); end if;
  if p_profissional is not null and not exists (select 1 from public.profissionais where id = p_profissional and estabelecimento_id = p_est) then
    perform interno.erro('Profissional não encontrado.');
  end if;
  insert into public.bloqueios (estabelecimento_id, profissional_id, tipo, inicio, fim, motivo)
  values (p_est, p_profissional, coalesce(p_tipo, 'bloqueio'), p_inicio, p_fim, nullif(btrim(coalesce(p_motivo,'')),''))
  returning * into b;
  select count(*) into conflitos from public.agendamentos a
  where a.estabelecimento_id = p_est and (p_profissional is null or a.profissional_id = p_profissional)
    and a.status in ('pendente','confirmado') and a.inicio < p_fim and a.fim > p_inicio;
  return jsonb_build_object('id', b.id, 'conflitos', conflitos);
exception when check_violation then perform interno.erro('Tipo de bloqueio inválido.'); return null;
end; $$;

create or replace function public.remover_bloqueio(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b public.bloqueios;
begin
  select * into b from public.bloqueios where id = p_id;
  if not found then return; end if;
  perform interno.exigir_equipe(b.estabelecimento_id);
  delete from public.bloqueios where id = p_id;
end; $$;

-- Mapa do dia para o painel: cada faixa de horário como livre, ocupada,
-- reservada (aguardando o cliente), bloqueada ou pausa.
create or replace function public.mapa_do_dia(p_est uuid, p_data date)
returns table (profissional_id uuid, profissional_nome text, inicio timestamptz, fim timestamptz, situacao text, detalhe text)
language plpgsql stable security definer set search_path = public as $$
declare cfg public.configuracoes;
begin
  perform interno.exigir_equipe(p_est);
  select * into cfg from public.configuracoes where estabelecimento_id = p_est;
  if not found then return; end if;
  return query
  select pr.id, pr.nome, g.ini, g.ini + make_interval(mins => cfg.passo_min),
    case
      when ag.status in ('pendente','confirmado','concluido') then 'ocupado'
      when ag.status = 'reservado' then 'reservado'
      when bl.id is not null then 'bloqueado'
      when pa.id is not null then 'pausa'
      else 'livre'
    end,
    coalesce(ag.servico_nome || ' — ' || cl.nome, bl.motivo, bl.tipo, pa.descricao, 'Pausa')
  from public.profissionais pr
  join public.horarios_trabalho h on h.estabelecimento_id = p_est and h.dia_semana = extract(dow from p_data)::int
    and (h.profissional_id = pr.id or (h.profissional_id is null and not exists (select 1 from public.horarios_trabalho h2 where h2.profissional_id = pr.id)))
  cross join lateral generate_series((p_data + h.inicio) at time zone cfg.fuso,
    ((p_data + h.fim) at time zone cfg.fuso) - make_interval(mins => cfg.passo_min), make_interval(mins => cfg.passo_min)) g(ini)
  left join lateral (
    select a.* from public.agendamentos a where a.profissional_id = pr.id
      and a.inicio < g.ini + make_interval(mins => cfg.passo_min) and a.fim > g.ini
      and (a.status in ('pendente','confirmado','concluido') or (a.status = 'reservado' and a.reserva_expira_em > now()))
    limit 1) ag on true
  left join public.clientes cl on cl.id = ag.cliente_id
  left join lateral (
    select b.* from public.bloqueios b where b.estabelecimento_id = p_est and (b.profissional_id is null or b.profissional_id = pr.id)
      and b.inicio < g.ini + make_interval(mins => cfg.passo_min) and b.fim > g.ini limit 1) bl on true
  left join lateral (
    select x.* from public.pausas x where x.estabelecimento_id = p_est and x.dia_semana = extract(dow from p_data)::int
      and (x.profissional_id is null or x.profissional_id = pr.id)
      and ((p_data + x.inicio) at time zone cfg.fuso) < g.ini + make_interval(mins => cfg.passo_min)
      and ((p_data + x.fim) at time zone cfg.fuso) > g.ini limit 1) pa on true
  where pr.estabelecimento_id = p_est and pr.ativo
  order by pr.criado_em, pr.id, g.ini;
end; $$;

-- ===========================================================================
-- Notificações e manutenção
-- ===========================================================================

-- Libera reservas vencidas, vence pontos, cancela lembretes que não valem mais
-- e entrega as notificações do site que chegaram na hora. Seguro rodar sempre.
create or replace function public.processar_pendencias() returns jsonb
language plpgsql security definer set search_path = public as $$
declare liberados int; vencidos int; cancelados int; entregues int;
begin
  liberados := interno.liberar_expirados();
  vencidos := interno.expirar_pontos();
  with c as (
    update public.notificacoes n set status = 'cancelada', erro = 'Agendamento não está mais ativo'
    from public.agendamentos a
    where n.agendamento_id = a.id and n.tipo = 'lembrete' and n.status = 'pendente'
      and (a.status <> 'confirmado' or a.inicio <= now())
    returning 1)
  select count(*) into cancelados from c;
  with e as (
    update public.notificacoes set status = 'enviada', enviada_em = now()
    where canal = 'sistema' and status = 'pendente' and enviar_em <= now()
    returning 1)
  select count(*) into entregues from e;
  -- Envios de e-mail interrompidos há mais de 15 minutos voltam para a fila.
  update public.notificacoes set status = case when tentativas >= 3 then 'falhou' else 'pendente' end,
    erro = coalesce(erro, 'Envio interrompido')
  where status = 'enviando' and coalesce(enviando_desde, enviar_em) < now() - interval '15 minutes';
  return jsonb_build_object('reservas_liberadas', liberados, 'pontos_vencidos', vencidos,
    'lembretes_cancelados', cancelados, 'notificacoes_entregues', entregues);
end; $$;

-- Libera reservas de produtos e horários vencidas. Pode ser chamada por
-- qualquer visitante (sem parâmetros e sem efeito além de liberar o que venceu),
-- para a loja mostrar o estoque certo mesmo sem a tarefa automática.
create or replace function public.liberar_reservas_vencidas() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform interno.liberar_expirados();
end; $$;

create or replace function public.marcar_notificacoes_lidas(p_est uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.eh_membro(p_est) then
    update public.notificacoes set lida_em = now()
    where estabelecimento_id = p_est and destinatario = 'proprietario' and canal = 'sistema' and lida_em is null;
  else
    update public.notificacoes set lida_em = now()
    where estabelecimento_id = p_est and cliente_id = public.meu_cliente_id(p_est)
      and destinatario = 'cliente' and canal = 'sistema' and lida_em is null;
  end if;
end; $$;

create or replace function public.reenviar_notificacao(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare n public.notificacoes;
begin
  select * into n from public.notificacoes where id = p_id for update;
  if not found then perform interno.erro('Mensagem não encontrada.'); end if;
  perform interno.exigir_equipe(n.estabelecimento_id);
  if n.status <> 'falhou' then perform interno.erro('Só mensagens com falha podem ser reenviadas.'); end if;
  update public.notificacoes set status = 'pendente', tentativas = 0, enviar_em = now() where id = p_id;
end; $$;

-- Usadas só pelo serviço de envio de e-mails (chave service_role, nunca no site).
create or replace function public.pegar_emails_para_envio(p_limite int default 20) returns setof public.notificacoes
language plpgsql security definer set search_path = public as $$
begin
  perform public.processar_pendencias();
  return query
  update public.notificacoes n set status = 'enviando', tentativas = n.tentativas + 1, enviando_desde = now()
  where n.id in (
    select id from public.notificacoes
    where canal = 'email' and status = 'pendente' and enviar_em <= now()
    order by enviar_em limit p_limite for update skip locked)
  returning n.*;
end; $$;

create or replace function public.registrar_envio(p_id uuid, p_ok boolean, p_erro text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_ok then
    update public.notificacoes set status = 'enviada', enviada_em = now(), erro = null where id = p_id and status = 'enviando';
  else
    update public.notificacoes set status = case when tentativas >= 3 then 'falhou' else 'pendente' end,
      erro = left(coalesce(p_erro, 'Falha no envio'), 500)
    where id = p_id and status = 'enviando';
  end if;
end; $$;

-- ===========================================================================
-- Painel
-- ===========================================================================

create or replace function public.resumo_painel(p_est uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cfg public.configuracoes; hoje_ini timestamptz; mes_ini timestamptz;
begin
  perform interno.exigir_equipe(p_est);
  perform public.processar_pendencias();
  cfg := interno.config(p_est);
  hoje_ini := (date_trunc('day', now() at time zone cfg.fuso)) at time zone cfg.fuso;
  mes_ini := (date_trunc('month', now() at time zone cfg.fuso)) at time zone cfg.fuso;
  return jsonb_build_object(
    'vendas_hoje', (select coalesce(sum(total), 0) from public.pedidos where estabelecimento_id = p_est and status = 'confirmado' and confirmado_em >= hoje_ini),
    'vendas_mes', (select coalesce(sum(total), 0) from public.pedidos where estabelecimento_id = p_est and status = 'confirmado' and confirmado_em >= mes_ini),
    'pedidos_mes', (select count(*) from public.pedidos where estabelecimento_id = p_est and status = 'confirmado' and confirmado_em >= mes_ini),
    'pedidos_aguardando', (select count(*) from public.pedidos where estabelecimento_id = p_est and status = 'aguardando_pagamento'),
    'estoque_baixo', (select count(*) from public.produto_variacoes v join public.produtos p on p.id = v.produto_id
                      where p.estabelecimento_id = p_est and p.removido_em is null and v.ativo and v.estoque <= p.estoque_minimo),
    'agendamentos_hoje', (select count(*) from public.agendamentos where estabelecimento_id = p_est and status in ('pendente','confirmado','concluido')
                          and inicio >= hoje_ini and inicio < hoje_ini + interval '1 day'),
    'agendamentos_pendentes', (select count(*) from public.agendamentos where estabelecimento_id = p_est and status = 'pendente'),
    'clientes', (select count(*) from public.clientes where estabelecimento_id = p_est),
    'pontos_emitidos', (select coalesce(sum(pontos), 0) from public.pontos_movimentos where estabelecimento_id = p_est and tipo in ('credito','ajuste') and pontos > 0),
    'resgates_pendentes', (select count(*) from public.pontos_resgates where estabelecimento_id = p_est and status = 'solicitado'),
    'emails_pendentes', (select count(*) from public.notificacoes where estabelecimento_id = p_est and canal = 'email' and status in ('pendente','enviando')),
    'notificacoes_falhas', (select count(*) from public.notificacoes where estabelecimento_id = p_est and status = 'falhou'),
    'avisos_nao_lidos', (select count(*) from public.notificacoes where estabelecimento_id = p_est and destinatario = 'proprietario'
                         and canal = 'sistema' and status = 'enviada' and lida_em is null),
    'configurado', jsonb_build_object(
      'profissionais', exists (select 1 from public.profissionais where estabelecimento_id = p_est and ativo),
      'servicos', exists (select 1 from public.servicos where estabelecimento_id = p_est and ativo),
      'horarios', exists (select 1 from public.horarios_trabalho where estabelecimento_id = p_est))
  );
end; $$;

-- ===========================================================================
-- Permissões das funções
-- ===========================================================================
do $$
declare f record;
begin
  -- Internas: ninguém de fora executa.
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'interno' loop
    execute format('revoke all on function %s from public', f.sig);
    begin execute format('revoke all on function %s from anon, authenticated', f.sig); exception when undefined_object then null; end;
  end loop;
  -- Públicas: só usuários com login (anon só consulta horários e dados públicos).
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in (
             'salvar_meu_cadastro','salvar_configuracoes','salvar_produto','remover_produto','ajustar_estoque','meu_saldo_pontos',
             'resgatar_premio','finalizar_resgate','ajustar_pontos','salvar_premio','salvar_meta','criar_pedido','confirmar_pedido',
             'cancelar_pedido','salvar_profissional','salvar_servico','salvar_horarios','reservar_horario','confirmar_reserva',
             'liberar_reserva','confirmar_agendamento','cancelar_agendamento','remarcar_agendamento','finalizar_atendimento',
             'criar_bloqueio','remover_bloqueio','mapa_do_dia','marcar_notificacoes_lidas','reenviar_notificacao','resumo_painel',
             'processar_pendencias','config_publica','horarios_livres','meu_cliente_id','liberar_reservas_vencidas',
             'pegar_emails_para_envio','registrar_envio') loop
    execute format('revoke all on function %s from public', f.sig);
    begin execute format('revoke all on function %s from anon', f.sig); exception when undefined_object then null; end;
    if f.proname in ('pegar_emails_para_envio','registrar_envio') then
      begin execute format('revoke all on function %s from authenticated', f.sig); exception when undefined_object then null; end;
      begin execute format('grant execute on function %s to service_role', f.sig); exception when undefined_object then null; end;
    else
      begin execute format('grant execute on function %s to authenticated', f.sig); exception when undefined_object then null; end;
      if f.proname in ('config_publica','horarios_livres','liberar_reservas_vencidas') then
        begin execute format('grant execute on function %s to anon', f.sig); exception when undefined_object then null; end;
      end if;
    end if;
  end loop;
end $$;

-- Tarefa automática a cada minuto (libera reservas, vence pontos e entrega
-- lembretes). Usa a extensão pg_cron do Supabase, quando disponível.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('salao-pendencias', '* * * * *', 'select public.processar_pendencias()');
  end if;
exception when others then
  raise notice 'Tarefa automática não foi criada (%). O site continua funcionando: as pendências são processadas a cada acesso.', sqlerrm;
end $$;

notify pgrst, 'reload schema';
