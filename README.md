# Salão de beleza

Sistema de agendamento para salões, barbearias, estúdios de tatuagem, clínicas de estética e negócios semelhantes, com vários estabelecimentos no mesmo sistema. Cada estabelecimento tem a sua própria identidade visual.

## Como rodar

```sh
npm install
npm run dev      # abre em http://localhost:5173
npm test         # testes automáticos
npm run build    # versão de produção
```

## Telas

| Endereço | O que é |
| --- | --- |
| `/` | Lista de estabelecimentos (cada cartão com a identidade dele) |
| `/painel/:slug` | Painel do proprietário: resumo, agenda, pedidos, produtos e estoque, clientes, pontos, mensagens, horários e serviços |
| `/painel/:slug/identidade` | Personalização: dados, logo e fotos, cores e tema, contato, com prévia |
| `/:slug` | Página pública do estabelecimento |
| `/:slug/agendar` | Agendamento |
| `/:slug/loja` | Loja (carrinho e finalização em `/:slug/loja/finalizar`) |
| `/:slug/perfil` | Área do cliente: agendamentos, compras, pontos, avisos e dados |
| `/:slug/termos` | Termos de uso e política de privacidade |

Exemplos já cadastrados: `studio-bella` (salão, tema Rosé), `dom-bigode` (barbearia, modo escuro) e `tinta-viva` (tatuagem, ainda no tema padrão).

## Identidade visual

- **Isolamento por estabelecimento**: as cores viram variáveis CSS aplicadas só no elemento raiz daquele estabelecimento (`BrandScope`), nunca no documento inteiro. O repositório só grava o estabelecimento informado. No banco, as políticas de RLS em `supabase/migrations` garantem o mesmo.
- **Temas predefinidos** (`src/branding/defaults.ts`): a empresa escolhe um tema e pode trocar as cores principal e secundária, o formato e o estilo dos botões, os cartões e a letra dos títulos.
- **Modo claro e escuro** (`src/branding/color.ts`): a paleta é gerada a partir das cores da empresa. No escuro, o matiz é mantido e só a luminosidade é ajustada até atingir o contraste mínimo (WCAG). Há testes garantindo a legibilidade de todos os temas.
- **Imagens** (`src/branding/images.ts`): valida formato, tamanho e dimensões, avisa quando a proporção não é a ideal e reduz a imagem automaticamente antes de salvar.
- **Prévia**: celular e computador, claro e escuro, e-mail, WhatsApp e ícone na tela inicial, tudo antes de salvar.
- **Tema padrão**: usado por quem ainda não personalizou. "Restaurar tema padrão" apaga só a aparência e mantém os dados de cadastro.
- **PWA** (`src/branding/pwa.ts`): nome, ícone, cor da barra e manifesto do estabelecimento aberto. Em produção, prefira servir `buildManifest()` por um endpoint `/:slug/manifest.webmanifest`.
- **E-mails e mensagens** (`src/branding/messages.ts`): HTML com cores, logo e contatos. Se o serviço de e-mail não aceitar imagens embutidas, a logo vira o nome da empresa em texto.

## Armazenamento (Supabase)

Sem configuração, os dados ficam no navegador (modo demonstração). Para salvar de verdade:

1. Crie um projeto em [supabase.com](https://supabase.com).
2. No **SQL Editor**, cole todo o arquivo `supabase/configurar.sql` e toque em **Run**. Ele pode rodar mais de uma vez sem erro.
3. Em **Authentication > URL Configuration**, coloque o endereço do site em *Site URL* e em *Redirect URLs* (por exemplo `http://localhost:5173/**` e o endereço publicado).
4. Copie `.env.example` para `.env.local` e preencha com a *Project URL* e a chave *anon public* (em **Project Settings > API**). Nunca use a chave `service_role` no site.
5. Rode `npm run dev`, abra `/painel`, entre com seu e-mail (o link chega por e-mail) e cadastre o estabelecimento.

O que fica protegido pelo banco (RLS):
- Qualquer pessoa lê a identidade pública pela visão `identidade_publica`, sem a razão social e com o nome do responsável só quando a empresa autoriza.
- Só a equipe (dono ou admin) de um estabelecimento lê os dados completos e altera a identidade dele.
- As imagens ficam no bucket público `identidade`, na pasta do estabelecimento. Só a equipe dele envia, troca ou apaga arquivos nessa pasta. Imagens removidas ou trocadas são apagadas do armazenamento ao salvar.

## Clientes, loja, pontos e agenda

Tudo fica no Supabase. As regras são validadas **no banco** (funções em `supabase/migrations/004_funcoes.sql`), não só na tela:

- **Cadastro do cliente**: login por link no e-mail; no primeiro acesso o cliente informa nome, celular, e-mail, endereço (o CEP preenche a rua pelo ViaCEP), preferências e aceita os termos. Cada cliente só vê os próprios dados; a equipe vê os clientes do seu estabelecimento.
- **Estoque**: a compra reserva os produtos até o prazo de pagamento. A baixa acontece uma única vez quando a equipe confirma o pagamento. Sem pagamento no prazo, a reserva volta para a loja sozinha. O banco não deixa vender acima do estoque nem ficar negativo, e registra entradas, saídas, ajustes, reservas, vendas e cancelamentos. Ao chegar no estoque mínimo, o proprietário é avisado.
- **Pontos**: creditados só quando a compra é paga ou o atendimento é marcado como realizado, no máximo uma vez. Cancelamento ou reembolso estorna os pontos ainda não usados (configurável). Validade, metas, prêmios, saldo mínimo e regras são configuráveis.
- **Agenda**: o banco impede dois horários sobrepostos para o mesmo profissional (restrição de exclusão, considerando duração e intervalo). Ao escolher um horário, ele fica reservado por alguns minutos; se o cliente não confirmar, é liberado. Cancelar ou remarcar libera o horário na hora.
- **Mensagens**: confirmações, alterações, cancelamentos e lembretes ficam registrados com status. Lembretes só saem para horários confirmados e ainda ativos.

### O que depende de configuração externa

| Recurso | Funciona sem configurar? | Como ativar |
| --- | --- | --- |
| Avisos dentro do site (cliente e proprietário) | Sim | Já ativo |
| Liberar reservas vencidas e entregar lembretes no horário | Sim, a cada acesso ao site | Automático a cada minuto se a extensão **pg_cron** estiver ligada (o SQL tenta ligar sozinho) |
| Envio de **e-mails** | Não: ficam "Na fila" | Veja abaixo |
| Pagamento online (Pix/cartão) | Não existe: o cliente paga direto ao estabelecimento e a equipe confirma no painel | Integração com um gateway seria um passo futuro |
| Preenchimento do endereço pelo CEP | Sim (serviço público ViaCEP) | Se falhar, o cliente digita |

### Envio de e-mails

1. Crie uma conta em [resend.com](https://resend.com), verifique seu domínio e gere uma API key.
2. No Supabase, abra **Edge Functions > Deploy a new function > Via Editor**, dê o nome `enviar-emails` e cole o arquivo `supabase/functions/enviar-emails/index.ts`.
3. Em **Edge Functions > Secrets**, crie `RESEND_API_KEY` e `EMAIL_REMETENTE` (ex.: `NEXO BEAUTY <avisos@seudominio.com.br>`).
4. Em **Integrations > Cron**, crie um job a cada minuto que chame a função `enviar-emails`.
5. No painel do site, em **Mensagens > Lembretes e textos**, ligue o canal "E-mail".

Um e-mail só aparece como "Enviada" quando o Resend confirma. Falhas são tentadas de novo até 3 vezes e depois aparecem como "Falhou", com o erro, e podem ser reenviadas.

### Testes do banco

`supabase/testes/rodar.sh` cria um banco local que imita o Supabase e executa os fluxos (cadastro, compra, estoque, pontos, resgate, reserva e conflito de horário, cancelamento, remarcação, bloqueio e lembretes).
