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
