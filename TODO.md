# Próximos passos

Recomendações de implementação, em ordem de prioridade. O funcionamento atual da aplicação está descrito no [README.md](README.md).

## 1. Antes de publicar (produção)

- [ ] **Exigir `MP_WEBHOOK_SECRET` em produção** (`src/lib/env.ts`): hoje, sem ele, o webhook aceita qualquer chamada. O risco é baixo (o status é sempre consultado na API do MP), mas em produção a assinatura deve ser obrigatória.
- [ ] **Publicar no Fly.io + Neon**:
  - `fly launch` na região `gru` (São Paulo), gerando e versionando o `fly.toml`.
  - `fly secrets set DATABASE_URL=... MP_ACCESS_TOKEN=... MP_WEBHOOK_SECRET=... APP_URL=https://... BETTER_AUTH_SECRET=... CRON_SECRET=...` (valores de produção; `BETTER_AUTH_SECRET` diferente do de dev).
  - Aplicar as migrações no branch `production` do Neon passando a URL na hora (nunca deixá-la no `.env`), e criar o primeiro administrador com `pnpm admin:create` apontando para produção.
  - Apontar o domínio (registro.br) para o Fly.
- [ ] **Agendar a expiração de pedidos**: chamar `POST /api/cron/expire-orders` com `Authorization: Bearer $CRON_SECRET` a cada ~15 min (agendador do Fly, GitHub Actions ou similar).
- [ ] **Mercado Pago em produção**: ativar as credenciais de produção da conta real, configurar o webhook no painel (modo produção) com `https://<domínio>/api/webhooks/mercadopago` e copiar a assinatura secreta para `MP_WEBHOOK_SECRET`.
- [ ] **E-mails em produção**: registrar o domínio, verificá-lo no Resend (registros SPF/DKIM e, de preferência, DMARC), definir `RESEND_API_KEY` e `EMAIL_FROM` (ex.: `Ateliê <pedidos@sualoja.com.br>`) nos secrets e **não** definir `EMAIL_OVERRIDE_TO`.
- [ ] **Revisar a política de privacidade** (`src/app/(loja)/privacidade/page.tsx`) com um profissional, incluindo a data de atualização.
- [ ] **Proteger o branch `production` do Neon** quando o plano permitir (o plano atual não permite).

## 2. Funcionalidades

- [ ] **Código de rastreio**: campo no pedido (preenchido ao marcar como enviado) e link de rastreio no e-mail de envio.
- [ ] **Fotos dos produtos**: upload para um armazenamento de arquivos (ex.: Cloudflare R2) e exibição com `next/image` (hoje o produto só tem um campo de URL).
- [ ] **Frete real** por CEP e peso (Melhor Envio / Correios), substituindo a tabela fixa por UF.
- [ ] **Painel: troca e redefinição de senha** dos administradores (hoje é preciso remover e recriar a conta).

## 3. Qualidade e operação

- [ ] **CI no GitHub Actions**: `pnpm lint`, `pnpm typecheck` e `pnpm build` a cada push.
- [ ] **Testes automatizados** do fluxo de pedido e pagamento (`createOrder`, `applyPaymentStatus`, `expireStaleOrders`) e das ações do painel.
- [ ] **Monitoramento de erros** (ex.: Sentry), com alerta para falhas de checkout/webhook e para o log `ATENÇÃO` de pagamento em pedido cancelado.
- [ ] **Limite de requisições no checkout**, para evitar que robôs criem pedidos em massa e reservem o estoque.
- [ ] **Mesma versão do Node em todos os ambientes**: a máquina local usa Node 26 e o Docker usa Node 22.
- [ ] Decidir sobre o `AGENTS.md` gerado pelo Next.js 16 (manter, apagar ou desligar com `agentRules: false` no `next.config.ts`).
- [ ] (Opcional, dev) Não enviar `payer.email` ao MP quando as credenciais forem de teste, para evitar o erro de "parte de teste" ao usar um e-mail real no checkout.
