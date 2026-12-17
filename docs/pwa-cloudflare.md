# PWA no Cloudflare Pages (free) + iPhone/Android

A versão web do Contas em Dia funciona como **PWA**: o colega abre o link no Safari/Chrome e adiciona à tela inicial — sem App Store e sem conta Apple Developer.

## 1. Configurar Supabase (nuvem opcional)

1. Crie um projeto em [supabase.com](https://supabase.com) (free tier).
2. Em **SQL Editor**, rode o arquivo [`supabase/migrations/001_user_backups.sql`](../supabase/migrations/001_user_backups.sql).
3. Em **Authentication → URL Configuration**:
   - **Site URL**: a URL da PWA (ex.: `https://contas-em-dia.pages.dev`)
   - **Redirect URLs**: `https://SEU_DOMINIO/auth/callback` e `http://localhost:8081/auth/callback`
4. Copie `.env.example` → `.env.local` e preencha:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJ...
EXPO_PUBLIC_APP_URL=https://contas-em-dia.pages.dev
```

## 2. Gerar o build web

```bash
npm install
npm run export:web
```

A pasta `dist/` contém a PWA estática. Os arquivos de `public/` (`manifest.webmanifest`, `sw.js`, ícones, `_redirects`) entram no export, e o script `scripts/patch-pwa-html.mjs` injeta manifest + service worker no `index.html` (necessário no modo SPA do Expo).

## 3. Publicar no Cloudflare Pages (free)

1. Conta em [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages**.
2. Conecte o repositório Git **ou** faça upload direto da pasta exportada.
3. Se usar Git + build na nuvem:

| Campo | Valor |
|--------|--------|
| Build command | `npm ci && npm run export:web` |
| Build output directory | `dist` |
| Environment variables | as `EXPO_PUBLIC_*` acima |

4. Alternativa local:

```bash
npx wrangler pages deploy dist --project-name=contas-em-dia
```

**Vercel (também free/Hobby):** mesmo `dist/`; framework preset “Other”, output `dist`, mesmas env vars. Os dois planos free bastam para poucos usuários.

## 4. Como o colega instala no iPhone

1. Abra o link da PWA no **Safari** (não no Chrome do iOS, se quiser “Adicionar à Tela de Início” clássico).
2. Toque em **Compartilhar** → **Adicionar à Tela de Início**.
3. Abra o ícone Contas → Ajustes → digite o e-mail → **Receber link de entrada**.
4. Abra o e-mail no iPhone e toque no magic link.
5. Em Ajustes: **Baixar nuvem → aparelho** (se você já enviou) ou comece do zero e depois **Enviar aparelho → nuvem**.

## 5. Android

1. Chrome → abrir o link → menu → **Instalar app** / **Adicionar à tela inicial**.
2. Login e sync iguais aos do iPhone.

## Limitações honestas no iPhone (PWA)

- Notificações locais de vencimento são limitadas no Safari; use exportação `.ics` / Google Agenda.
- Dados locais podem ser limpos se o iOS apagar storage do site — por isso a **conta na nuvem** importa para o colega.
