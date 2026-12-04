# Próximos passos

Recomendações de implementação, em ordem de prioridade. O funcionamento atual da aplicação está descrito no [README.md](README.md).

## 1. Antes de publicar (produção)

- [ ] **Exigir `MP_WEBHOOK_SECRET` em produção** (`src/lib/env.ts`): hoje, sem ele, o webhook aceita qualquer chamada. O risco é baixo (o status é sempre consultado na API do MP), mas em produção a assinatura deve ser obrigatória.
- [ ] **Publicar no Fly.io + Neon**:
  - O `fly.toml` e o workflow de deploy automático (`.github/workflows/deploy.yml`) já estão no repositório; o passo a passo está no `README.md` ("Publicar no Fly.io"). Falta a parte da conta: `fly apps create`, `fly volumes create uploads`, `fly deploy` e o secret `FLY_API_TOKEN` no GitHub.
  - `fly secrets set DATABASE_URL=... MP_ACCESS_TOKEN=... MP_WEBHOOK_SECRET=... APP_URL=https://... BETTER_AUTH_SECRET=... CRON_SECRET=...` (valores de produção; `BETTER_AUTH_SECRET` diferente do de dev).
  - Aplicar as migrações no branch `production` do Neon passando a URL na hora (nunca deixá-la no `.env`), e criar o primeiro administrador com `pnpm admin:create` apontando para produção.
  - Apontar o domínio (registro.br) para o Fly.
- [ ] **Agendar a expiração de pedidos**: chamar `POST /api/cron/expire-orders` com `Authorization: Bearer $CRON_SECRET` a cada ~15 min Pronto em `.github/workflows/expire-orders.yml`: falta definir o secret `CRON_SECRET` e a variável `APP_URL` no GitHub.
- [ ] **Mercado Pago em produção**: ativar as credenciais de produção da conta real, configurar o webhook no painel (modo produção) com `https://<domínio>/api/webhooks/mercadopago` e copiar a assinatura secreta para `MP_WEBHOOK_SECRET`.
- [ ] **E-mails em produção**: registrar o domínio, verificá-lo no Resend (registros SPF/DKIM e, de preferência, DMARC), definir `RESEND_API_KEY` e `EMAIL_FROM` (ex.: `Ateliê <pedidos@sualoja.com.br>`) nos secrets e **não** definir `EMAIL_OVERRIDE_TO`.
- [ ] **Revisar a política de privacidade** (`src/app/(loja)/privacidade/page.tsx`) com um profissional, incluindo a data de atualização.
- [ ] **Fotos em produção**: o driver `local` perde as fotos a cada deploy no Fly.io. Antes de publicar, implementar o driver S3 em `src/lib/storage.ts` (Neon Object Storage ou Cloudflare R2) ou montar um volume do Fly em `UPLOADS_DIR` e definir `STORAGE_DRIVER=local`. Escolhido o volume: já configurado no `fly.toml` e no `Dockerfile`; falta criá-lo com `fly volumes create uploads --region gru --size 1`. Ele prende o app a uma máquina e só tem os snapshots diários do Fly (guardados por poucos dias); migrar para S3 se precisar de mais de uma máquina.
- [ ] **Proteger o branch `production` do Neon** quando o plano permitir (o plano atual não permite).
- [ ] **Melhor Envio em produção**: criar a conta, gerar o token de produção (com permissão de cotação) e definir `MELHOR_ENVIO_TOKEN`, `MELHOR_ENVIO_ENV=production`, `MELHOR_ENVIO_FROM_ZIP` (CEP de envio) e `MELHOR_ENVIO_USER_AGENT` (nome + e-mail técnico) nos secrets. Antes, testar a cotação real com um token do sandbox no `.env`. Revisar peso e medidas das peças maiores no painel (o padrão é 300 g, 20×15×10 cm).
- [ ] **Alertas de erro**: definir `ALERT_EMAIL` nos secrets (exige `RESEND_API_KEY`) e conferir que um erro crítico chega por e-mail.

## 2. Funcionalidades

- [ ] **Etiquetas do Melhor Envio pelo painel**: comprar a etiqueta do serviço escolhido pelo cliente (`shippingServiceId` do pedido) e preencher o rastreio automaticamente ao marcar como enviado.

## 3. Qualidade e operação

- [ ] **CI no GitHub Actions**: `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm build` a cada push (os testes rodam sem banco externo).
- [ ] **Testes das telas**: os testes cobrem a lógica (`src/lib`); faltam testes de ponta a ponta no navegador (ex.: Playwright) para checkout, painel e tutorial.
- [ ] **Mesma versão do Node em todos os ambientes**: a máquina local usa Node 26 e o Docker usa Node 22.
- [ ] Decidir sobre o `AGENTS.md` gerado pelo Next.js 16 (manter, apagar ou desligar com `agentRules: false` no `next.config.ts`).
- [ ] (Opcional, dev) Não enviar `payer.email` ao MP quando as credenciais forem de teste, para evitar o erro de "parte de teste" ao usar um e-mail real no checkout.
