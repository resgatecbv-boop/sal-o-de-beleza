\set ON_ERROR_STOP 0
\pset pager off
insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-00000000000a','dona@nexo.com'),
 ('00000000-0000-0000-0000-0000000000c1','ana@x.com'),
 ('00000000-0000-0000-0000-0000000000c2','bia@x.com');
create or replace function pg_temp.como(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, false); end $$;
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.criar_estabelecimento('nexo-beauty','NEXO BEAUTY','salao') is not null as criado;
select id as est from public.estabelecimentos where slug='nexo-beauty' \gset
select public.salvar_configuracoes(:'est', '{"pontos_ativo":true,"pontos_por_real":1,"pontos_por_compra":5,"lembretes_horas":[24,2],"canal_email":true,"email_avisos":"dona@nexo.com"}') is not null as config_ok;

\echo '--- 1. cadastro do cliente'
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select public.salvar_meu_cadastro(:'est', '{"nome":"Ana","telefone":"11999998888"}');
select public.salvar_meu_cadastro(:'est', '{"nome":"Ana Souza","telefone":"(11) 99999-8888","cep":"01310-100","logradouro":"Av Paulista","numero":"1000","bairro":"Bela Vista","cidade":"São Paulo","uf":"sp"}');
select (public.salvar_meu_cadastro(:'est', '{"nome":"Ana Souza","telefone":"(11) 99999-8888","cep":"01310-100","logradouro":"Av Paulista","numero":"1000","bairro":"Bela Vista","cidade":"São Paulo","uf":"sp","aceite_termos":true}')).email as email_padrao;
select (public.salvar_meu_cadastro(:'est', '{"nome":"Ana Souza Lima","telefone":"11999998888","cep":"01310100","logradouro":"Av Paulista","numero":"1000","complemento":"ap 5","bairro":"Bela Vista","cidade":"São Paulo","uf":"SP","aceita_email":false}')).nome as editado;
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
select count(*) as c2_ve_clientes_alheios from public.clientes;
select (public.salvar_meu_cadastro(:'est', '{"nome":"Bia Costa","telefone":"21988887777","cep":"20000000","logradouro":"Rua A","numero":"1","bairro":"Centro","cidade":"Rio","uf":"RJ","aceite_termos":true}')).nome;
insert into public.clientes (estabelecimento_id, usuario_id, nome, telefone, email, cep, logradouro, numero, bairro, cidade, uf, termos_aceitos_em, versao_termos)
  values (:'est', '00000000-0000-0000-0000-0000000000c2', 'X Y', '11999998888', 'a@a.com', '01310100', 'r', '1', 'b', 'c', 'SP', now(), '1');
select public.salvar_produto(:'est', '{"nome":"hack","preco":1,"variacoes":[{"nome":"Único"}]}');

\echo '--- 2. produto e estoque'
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.salvar_produto(:'est', '{"nome":"Shampoo","preco":50,"preco_promocional":60,"variacoes":[{"nome":"Único"}]}');
select public.salvar_produto(:'est', '{"nome":"Shampoo","categoria":"Cabelo","preco":50,"preco_promocional":40,"situacao":"promocao","estoque_minimo":2,"variacoes":[{"nome":"250 ml","estoque_inicial":3},{"nome":"500 ml","estoque_inicial":10}]}') as prod \gset
select id as var1 from public.produto_variacoes where produto_id = :'prod' and nome='250 ml' \gset
select id as var2 from public.produto_variacoes where produto_id = :'prod' and nome='500 ml' \gset

\echo '--- 3. compra, reserva, estoque insuficiente, idempotência'
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select (public.criar_pedido(:'est', format('[{"variacao_id":"%s","quantidade":2}]', :'var1')::jsonb, '11111111-1111-1111-1111-111111111111')).id as ped1 \gset
select (public.criar_pedido(:'est', format('[{"variacao_id":"%s","quantidade":2}]', :'var1')::jsonb, '11111111-1111-1111-1111-111111111111')).id = :'ped1' as mesmo_pedido;
select total from public.pedidos where id = :'ped1';
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
select public.criar_pedido(:'est', format('[{"variacao_id":"%s","quantidade":2}]', :'var1')::jsonb, gen_random_uuid());
select count(*) as c2_ve_pedido_de_c1 from public.pedidos where id = :'ped1';
select public.confirmar_pedido(:'ped1');
reset role;
select estoque, reservado from public.produto_variacoes where id = :'var1';
set role authenticated;

\echo '--- 4. confirmação, baixa única, alerta de estoque mínimo, pontos'
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select (public.confirmar_pedido(:'ped1')).status;
select (public.confirmar_pedido(:'ped1')).status as de_novo;
reset role;
select estoque, reservado, alerta_enviado from public.produto_variacoes where id = :'var1';
select tipo, quantidade, estoque_apos, reservado_apos from public.estoque_movimentos where variacao_id = :'var1' order by id;
select destinatario, canal, tipo, status, titulo from public.notificacoes order by criado_em, canal;
select tipo, pontos, restante from public.pontos_movimentos;
set role authenticated;

\echo '--- 5. reserva expirada libera estoque'
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
select (public.criar_pedido(:'est', format('[{"variacao_id":"%s","quantidade":1}]', :'var1')::jsonb, gen_random_uuid())).id as ped2 \gset
reset role;
update public.pedidos set reserva_expira_em = now() - interval '1 minute' where id = :'ped2';
select public.processar_pendencias();
select status from public.pedidos where id = :'ped2';
select estoque, reservado from public.produto_variacoes where id = :'var1';
set role authenticated;

\echo '--- 6. ajuste manual, saída maior que estoque'
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.ajustar_estoque(:'var1', 'saida', 5, 'quebra');
select (public.ajustar_estoque(:'var1', 'entrada', 4, 'compra fornecedor')).estoque;

\echo '--- 7. pontos: meta, resgate, cancelamento com estorno'
select public.salvar_premio(:'est', '{"nome":"Escova grátis","custo_pontos":50,"quantidade_disponivel":1}') as premio \gset
select public.salvar_meta(:'est', format('{"nome":"Cliente fiel","pontos":80,"premio_id":"%s"}', :'premio')::jsonb);
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select public.meu_saldo_pontos(:'est') as saldo_ana;
select (public.resgatar_premio(:'premio', '22222222-2222-2222-2222-222222222222')).codigo is not null as resgatou;
select (public.resgatar_premio(:'premio', '22222222-2222-2222-2222-222222222222')).codigo is not null as mesmo_resgate;
select public.meu_saldo_pontos(:'est') as saldo_depois;
select public.resgatar_premio(:'premio', gen_random_uuid());
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select (public.cancelar_pedido(:'ped1', 'cliente desistiu', true)).status;
reset role;
select tipo, pontos, restante, descricao from public.pontos_movimentos order by id;
select estoque, reservado from public.produto_variacoes where id = :'var1';
set role authenticated;
