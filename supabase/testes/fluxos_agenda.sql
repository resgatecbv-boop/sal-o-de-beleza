\set ON_ERROR_STOP 0
\pset pager off
create or replace function pg_temp.como(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, false); end $$;
select id as est from public.estabelecimentos where slug='nexo-beauty' \gset
-- próxima segunda-feira com pelo menos 3 dias de distância
select (current_date + 3 + ((8 - extract(isodow from current_date + 3)::int) % 7))::date as seg \gset
\echo 'segunda:' :seg
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
\echo '--- 8. configuração de horários'
select public.salvar_profissional(:'est', null, 'Carla') as carla \gset
select public.salvar_profissional(:'est', null, 'Duda') as duda \gset
select public.salvar_servico(:'est', format('{"nome":"Corte","duracao_min":60,"intervalo_apos_min":15,"preco":100,"profissionais":["%s"]}', :'carla')::jsonb) as corte \gset
select public.salvar_servico(:'est', '{"nome":"Escova","duracao_min":30,"preco":60}') as escova \gset
select public.salvar_horarios(:'est', null, '[{"dia_semana":1,"inicio":"09:00","fim":"18:00"},{"dia_semana":2,"inicio":"09:00","fim":"12:00"},{"dia_semana":2,"inicio":"11:00","fim":"18:00"}]', '[]');
select public.salvar_horarios(:'est', null,
  '[{"dia_semana":1,"inicio":"09:00","fim":"18:00"},{"dia_semana":2,"inicio":"09:00","fim":"18:00"}]',
  '[{"dia_semana":1,"inicio":"12:00","fim":"13:00","descricao":"Almoço"}]');
select public.salvar_horarios(:'est', :'duda', '[{"dia_semana":1,"inicio":"14:00","fim":"16:00"}]', '[]');
select to_char(inicio at time zone 'America/Sao_Paulo','HH24:MI') hora, (select nome from public.profissionais where id = profissional_id) prof
  from public.horarios_livres(:'est', :'corte', null, :'seg');
select string_agg(to_char(inicio at time zone 'America/Sao_Paulo','HH24:MI') || '/' || (select nome from public.profissionais where id = profissional_id), ' ')
  from public.horarios_livres(:'est', :'escova', null, :'seg');
\echo 'domingo (sem expediente):'
select count(*) from public.horarios_livres(:'est', :'corte', null, (:'seg'::date - 1));

\echo '--- 9. reserva, conflito, confirmação'
select ((:'seg'::date + time '10:00') at time zone 'America/Sao_Paulo') as t10 \gset
select ((:'seg'::date + time '10:30') at time zone 'America/Sao_Paulo') as t1030 \gset
select ((:'seg'::date + time '13:00') at time zone 'America/Sao_Paulo') as t1130 \gset
select ((:'seg'::date + time '12:00') at time zone 'America/Sao_Paulo') as t12 \gset
select ((:'seg'::date + time '14:00') at time zone 'America/Sao_Paulo') as t14 \gset
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select (public.reservar_horario(:'est', :'corte', null, :'t10', '33333333-3333-3333-3333-333333333333')).id as ag1 \gset
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
select public.reservar_horario(:'est', :'corte', null, :'t10', gen_random_uuid());
select public.reservar_horario(:'est', :'corte', null, :'t1030', gen_random_uuid());
select public.reservar_horario(:'est', :'corte', null, :'t12', gen_random_uuid());
select public.confirmar_reserva(:'ag1');
select count(*) as c2_ve_ag_c1 from public.agendamentos where id = :'ag1';
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select (public.confirmar_reserva(:'ag1', 'cabelo cacheado')).status;
select (public.confirmar_reserva(:'ag1')).status as de_novo;
select tipo, canal, status, to_char(enviar_em at time zone 'America/Sao_Paulo', 'DD HH24:MI') from public.notificacoes where agendamento_id = :'ag1' order by enviar_em;
\echo 'horário 10:00 sumiu dos livres:'
select string_agg(to_char(inicio at time zone 'America/Sao_Paulo','HH24:MI'), ' ') from public.horarios_livres(:'est', :'corte', null, :'seg');

\echo '--- 10. reserva temporária expira e libera'
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
select (public.reservar_horario(:'est', :'corte', null, :'t1130', gen_random_uuid())).id as ag2 \gset
select count(*) as livre_1130_durante_reserva from public.horarios_livres(:'est', :'corte', null, :'seg') where inicio = :'t1130';
reset role;
update public.agendamentos set reserva_expira_em = now() - interval '1 second' where id = :'ag2';
set role authenticated;
select count(*) as livre_1130_apos_expirar from public.horarios_livres(:'est', :'corte', null, :'seg') where inicio = :'t1130';
select public.confirmar_reserva(:'ag2');

\echo '--- 11. gravação direta bloqueada e restrição do banco'
insert into public.agendamentos (estabelecimento_id, cliente_id, profissional_id, servico_id, servico_nome, inicio, fim, status, chave_idempotencia)
  select :'est', id, :'carla', :'corte', 'x', :'t10', :'t1130', 'confirmado', gen_random_uuid() from public.clientes limit 1;
reset role;
insert into public.agendamentos (estabelecimento_id, cliente_id, profissional_id, servico_id, servico_nome, inicio, fim, status, chave_idempotencia)
  select :'est', id, :'carla', :'corte', 'x', :'t1030', :'t1130', 'confirmado', gen_random_uuid() from public.clientes limit 1;
set role authenticated;

\echo '--- 12. remarcar e cancelar'
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select (public.remarcar_agendamento(:'ag1', :'t1030')).id as ag1b \gset
select status from public.agendamentos where id = :'ag1';
select tipo, status, erro from public.notificacoes where agendamento_id in (:'ag1', :'ag1b') and canal='sistema' order by criado_em;
select (public.cancelar_agendamento(:'ag1b', 'imprevisto')).status;
select count(*) as livre_1030_apos_cancelar from public.horarios_livres(:'est', :'corte', null, :'seg') where inicio = :'t1030';
select tipo, status from public.notificacoes where agendamento_id = :'ag1b' and canal='sistema' order by criado_em;

\echo '--- 13. bloqueio e painel'
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.criar_bloqueio(:'est', null, 'folga', :'t14', :'t14'::timestamptz + interval '2 hours', 'Médico');
select string_agg(to_char(inicio at time zone 'America/Sao_Paulo','HH24:MI'), ' ') as livres_escova from public.horarios_livres(:'est', :'escova', null, :'seg');
select profissional_nome, situacao, count(*) from public.mapa_do_dia(:'est', :'seg') group by 1,2 order by 1,2;
select public.resumo_painel(:'est');
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select public.mapa_do_dia(:'est', :'seg');

\echo '--- 14. lembrete: entrega e não envia para cancelado'
select (public.reservar_horario(:'est', :'escova', null, :'t1130', gen_random_uuid())).id as ag3 \gset
select (public.confirmar_reserva(:'ag3')).status;
reset role;
update public.notificacoes set enviar_em = now() - interval '1 minute' where agendamento_id = :'ag3' and tipo = 'lembrete';
select public.processar_pendencias();
select tipo, canal, status from public.notificacoes where agendamento_id = :'ag3' order by criado_em;
select status, erro, count(*) from public.notificacoes where tipo='lembrete' group by 1,2;
\echo 'fila de e-mail (service_role):'
set role service_role;
select tipo, email_destino, status from public.pegar_emails_para_envio(50);
reset role;
select public.registrar_envio(id, false, 'SMTP 550') from public.notificacoes where status='enviando' and tipo='novo_pedido';
select public.registrar_envio(id, true) from public.notificacoes where status='enviando';
select status, tentativas, erro, count(*) from public.notificacoes where canal='email' group by 1,2,3;
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select public.pegar_emails_para_envio(5);
