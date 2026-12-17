# Publicar a PWA no Cloudflare Pages

Supabase, magic link e a tabela `user_backups` já funcionam. Este guia só cobre o deploy da PWA, as URLs de auth e o que mandar para o colega no iPhone.

Projeto alvo: **`contas-em-dia`** → `https://contas-em-dia-43a.pages.dev`

Se esse nome já estiver ocupado na Cloudflare, troque nos três lugares: comando do Wrangler, `EXPO_PUBLIC_APP_URL` e Site URL / Redirect URLs do Supabase. Depois rode `npm run export:web` de novo (as variáveis `EXPO_PUBLIC_*` entram no JavaScript na hora do build, não quando a página abre).

## 1. Build local

`.env.local` (não vai para o git) precisa ter:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://SEU_PROJETO.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=sua_anon_key
EXPO_PUBLIC_APP_URL=https://contas-em-dia-43a.pages.dev
```

```bash
npm run export:web
```

Isso gera `dist/` e o script `scripts/patch-pwa-html.mjs` injeta manifest, ícone da tela de início e service worker no `index.html`. Os arquivos `public/_redirects` e `public/_headers` precisam estar dentro de `dist/` (o Expo copia `public/`).

## 2. Deploy direto (Wrangler)

Na máquina, uma vez:

```bash
npx wrangler login
```

O navegador abre na **mesma máquina** em que o comando está rodando (o retorno do login é `localhost`). Autorize a conta Cloudflare.

Publicar:

```bash
npx wrangler pages deploy dist --project-name=contas-em-dia --commit-dirty=true
```

O comando cria o projeto se ele ainda não existir e imprime a URL `https://contas-em-dia-43a.pages.dev`.

Nesse caminho as variáveis do painel da Cloudflare **não alteram** um `dist/` já gerado. O que vale é o `.env.local` usado no `npm run export:web`. Para publicar uma correção: export de novo e `pages deploy` de novo.

## 3. Alternativa: conectar o Git no painel

Use isto se o login do Wrangler não for possível. Clique a clique:

1. [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Autorize o GitHub e escolha `miguelpaiva/contas-em-dia`.
3. Produção:
   - Branch: `master`
   - Framework preset: **None**
   - Build command: `npm ci && npm run export:web`
   - Build output directory: `dist`
   - Variável `NODE_VERSION` = `22` (Environment variables, Production)
4. Nas mesmas variáveis de **Production** (e Preview, se quiser), antes do primeiro build:

| Nome | Valor |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | URL do projeto (Settings → API no Supabase) |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | anon / publishable key |
| `EXPO_PUBLIC_APP_URL` | `https://contas-em-dia-43a.pages.dev` |

5. **Save and Deploy**.

O `.env.local` não está no repositório. Sem essas três variáveis no painel, o build do Git sai sem Supabase.

## 4. Supabase Auth → URL Configuration

No projeto Supabase: **Authentication → URL Configuration**. Salve com:

- **Site URL:** `https://contas-em-dia-43a.pages.dev`
- **Redirect URLs** (uma por linha; mantenha o localhost para o dev):

```text
https://contas-em-dia-43a.pages.dev/auth/callback
https://*.contas-em-dia-43a.pages.dev/auth/callback
http://localhost:8081/auth/callback
http://127.0.0.1:8081/auth/callback
```

O app web pede o magic link para `origem-atual/auth/callback`. Se essa origem não estiver na lista, o Supabase recusa o e-mail.

## 5. Mensagem para o colega (iPhone)

Mande o link de produção (`https://contas-em-dia-43a.pages.dev`), não um preview `*.pages.dev` aleatório, a menos que o wildcard acima já esteja salvo.

Texto para encaminhar:

> 1. Abra este link no **Safari** (não use o Chrome): https://contas-em-dia-43a.pages.dev
> 2. Toque em **Compartilhar** (quadrado com seta) → **Adicionar à Tela de Início** → **Adicionar**. O nome fica **Contas**.
> 3. Abra o ícone. Se pedir para começar, pode pular até **Ajustes**.
> 4. Em **Ajustes e Lembretes**, role até a conta na nuvem, digite o e-mail e toque em **Receber link de entrada**.
> 5. Abra o e-mail no iPhone. Se o Mail abrir uma janela por cima, toque e segure o link, **Copiar**, volte ao **mesmo Safari** (ou ao ícone, se foi nele que você pediu o e-mail) e cole na barra de endereço. O link precisa abrir no mesmo lugar em que foi pedido, senão o login falha.
> 6. Você cai em Ajustes já logado. Toque em **Baixar nuvem → aparelho** e confirme.

Limitações no iPhone: notificação de vencimento no Safari é fraca (use exportar `.ics` / Google Agenda). O iPhone pode apagar o armazenamento do site; a cópia na nuvem é o que recupera os dados.

## 6. Checklist se algo quebrar

- A página abre e o login diz que a nuvem não está configurada: o build não viu as `EXPO_PUBLIC_*`. Exporte de novo com `.env.local` preenchido, ou confira as variáveis no painel e dispare outro deploy.
- O e-mail não chega ou o link volta com erro de redirect: Site URL e Redirect URLs do passo 4, com `https` e sem barra no final do domínio.
- “Peça um link novo e abra no mesmo navegador”: o Mail abriu outro app. Copie a URL do e-mail e cole no Safari em que o link foi pedido.
- Ícone da tela de início abre vazio e o Safari está logado: no iPhone o ícone e o Safari às vezes não compartilham os dados. Peça o magic link de novo **pelo ícone** e cole o link de volta nele, ou use o Safari para **Baixar nuvem → aparelho** e depois o ícone só se os dados aparecerem lá.
