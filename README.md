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
| `/painel/:slug/identidade` | Personalização: dados, logo e fotos, cores e tema, contato, com prévia |
| `/:slug` | Página pública do estabelecimento |
| `/:slug/agendar` | Agendamento |
| `/:slug/loja` | Vitrine de produtos |
| `/:slug/perfil` | Perfil do cliente |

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
