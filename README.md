# Contas em Dia

Aplicativo React Native (Expo SDK 58 + TypeScript + Expo Router) para **gestão financeira pessoal simples e acessível**, feito especialmente para quem quer organizar suas contas do dia a dia sem termos complicados.

## O que o aplicativo faz

- **Tela Inicial simples**: mostra quanto dinheiro entra no mês, quanto já foi pago, quanto ainda falta pagar e quanto sobra no mês, com alertas visuais para contas atrasadas, vencendo hoje ou nos próximos dias.
- **Entradas de dinheiro**: cadastre **Salário**, **Vale / Adiantamento**, **Bico / Extra**, **Aposentadoria / Auxílio** e **Vendas / Outros**, com opção única ou repetida todo mês.
- **Todos os tipos de contas e gastos**:
  - Contas da casa (luz, água, internet, gás, telefone)
  - Aluguel e moradia
  - Cartão de crédito (com compras à vista ou parceladas e cálculo automático da fatura do mês)
  - Gastos únicos (mercado, farmácia, transporte, imprevistos)
  - Outros gastos mensais recorrentes
- **Listas de Gastos personalizadas**: monte listas (como *Compras do Mercado* ou *Farmácia*), marque os itens com checkbox, veja a soma ao vivo e lance o valor direto nos gastos do mês.
- **Lembretes e Agenda**:
  - **Notificações locais** configuráveis (`expo-notifications`) para lembrar no dia, 1 dia antes, 3 dias antes ou 7 dias antes do vencimento.
  - **Agenda do celular / Google Agenda** (`expo-calendar`) para gravar os vencimentos direto na agenda do aparelho, atalho direto para abrir no **Google Agenda**, e exportação universal de arquivo **`.ics`** (compatível com Google Agenda, Apple Calendar e Outlook).
- **Offline-first e Acessibilidade**:
  - Funciona sem login obrigatório: dados salvos no próprio aparelho com **SQLite (`expo-sqlite`)** no Android e iOS (e armazenamento local na Web).
  - Suporte a **Modo Claro acolhedor**, **Modo Escuro**, opção **Letras Maiores** e **Cópia de Segurança (`.json`)**, inclusive **com senha**.
- **Conta na nuvem (opcional)**: login por **magic link** (Supabase) e sync por snapshot entre aparelhos / PWA.
- **PWA**: versão web instalável no iPhone e Android — veja [`docs/pwa-cloudflare.md`](docs/pwa-cloudflare.md).

## Como rodar o projeto

```bash
npm install
npm start
```

Depois, escolha onde abrir:
- **Android**: `npm run android` (ou escaneie o QR Code no Expo Go / Development Build)
- **iOS** (em macOS ou pelo app Expo Go no iPhone): `npm run ios`
- **Web**: `npm run web`

> **Dica sobre notificações e agenda nativa**: para testar notificações locais completas no Android (SDK 53+/58+) e integração com calendário do aparelho, recomenda-se usar um **Development Build** (`npx expo run:android` / `npx expo run:ios` ou `eas build`). O atalho para abrir no Google Agenda e a exportação `.ics` funcionam também diretamente.

## Conta na nuvem e PWA

1. Copie `.env.example` → `.env.local` e preencha as chaves do Supabase.
2. Rode a migration em `supabase/migrations/001_user_backups.sql`.
3. Para publicar a PWA de graça (Cloudflare Pages ou Vercel): [`docs/pwa-cloudflare.md`](docs/pwa-cloudflare.md).

```bash
npm run export:web   # Gera a pasta dist/ para deploy
```

## Verificações disponíveis

```bash
npm run typecheck  # Tipagem TypeScript
npm run lint       # ESLint e React Compiler
npm test           # Regras financeiras, backup, sync snapshot
```
