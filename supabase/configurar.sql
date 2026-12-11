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
