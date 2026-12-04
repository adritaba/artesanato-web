# Próximos passos

Recomendações de implementação, em ordem de prioridade. O funcionamento atual da aplicação está descrito no [README.md](README.md).

## 1. Antes de publicar (produção)

- [ ] **Exigir `MP_WEBHOOK_SECRET` em produção** (`src/lib/env.ts`): hoje, sem ele, o webhook aceita qualquer chamada. O risco é baixo (o status é sempre consultado na API do MP), mas em produção a assinatura deve ser obrigatória.
- [ ] **Publicar no Fly.io + Neon**:
  - O `fly.toml` e o workflow de deploy automático (`.github/workflows/deploy.yml`) já estão no repositório; o passo a passo está no `README.md` ("Publicar no Fly.io"). App `artesanato-web`, volume `uploads` e secret `FLY_API_TOKEN` no GitHub já criados. Por causa de uma falha de IPv6 da rede local com a API do Fly, o `flyctl` roda em container (`docker run --rm -e FLY_API_TOKEN flyio/flyctl:latest ...`).
  - `fly secrets set DATABASE_URL=... MP_ACCESS_TOKEN=... MP_WEBHOOK_SECRET=... APP_URL=https://... BETTER_AUTH_SECRET=... CRON_SECRET=...` (valores de produção; `BETTER_AUTH_SECRET` diferente do de dev). Já definidos, mas por enquanto com o Mercado Pago de teste, o Melhor Envio em sandbox e `EMAIL_OVERRIDE_TO` (ver os itens abaixo).
  - Migrações novas: aplicar no branch `production` do Neon passando a URL na hora (nunca deixá-la no `.env`), porque o deploy não as roda. As 5 atuais já estão aplicadas e o primeiro administrador já foi criado. No ar em https://artesanato-web.fly.dev desde 2026-12-04.
  - Apontar o domínio (registro.br) para o Fly.
- [ ] **Agendar a expiração de pedidos**: chamar `POST /api/cron/expire-orders` com `Authorization: Bearer $CRON_SECRET` a cada ~15 min. Pronto em `.github/workflows/expire-orders.yml`, com o secret `CRON_SECRET` e a variável `APP_URL` já definidos no GitHub.
- [ ] **Mercado Pago em produção**: hoje o Fly usa o `MP_ACCESS_TOKEN` de **teste** (pagamentos só com comprador e cartões de teste). Antes de abrir a loja: ativar as credenciais de produção da conta real, configurar o webhook no painel (modo produção) com `https://<domínio>/api/webhooks/mercadopago` e copiar a assinatura secreta para `MP_WEBHOOK_SECRET`.
- [ ] **E-mails em produção**: registrar o domínio, verificá-lo no Resend (registros SPF/DKIM e, de preferência, DMARC), definir `RESEND_API_KEY` e `EMAIL_FROM` (ex.: `Ateliê <pedidos@sualoja.com.br>`) nos secrets e **remover** o `EMAIL_OVERRIDE_TO`, que hoje está definido no Fly e manda todos os e-mails para um endereço só (`fly secrets unset EMAIL_OVERRIDE_TO`).
- [ ] **Revisar a política de privacidade** (`src/app/(loja)/privacidade/page.tsx`) com um profissional, incluindo a data de atualização.
- [ ] **Fotos em produção**: o driver `local` perde as fotos a cada deploy no Fly.io. Antes de publicar, implementar o driver S3 em `src/lib/storage.ts` (Neon Object Storage ou Cloudflare R2) ou montar um volume do Fly em `UPLOADS_DIR` e definir `STORAGE_DRIVER=local`. Escolhido o volume: configurado no `fly.toml` e no `Dockerfile` e já criado no Fly. Ele prende o app a uma máquina e só tem os snapshots diários do Fly (guardados por poucos dias); migrar para S3 se precisar de mais de uma máquina.
- [ ] **Proteger o branch `production` do Neon** quando o plano permitir (o plano atual não permite).
- [ ] **Investigar o 403 do Melhor Envio no Fly**: em produção, toda cotação recebe HTTP 403 com uma página HTML (log `"area":"shipping.melhor-envio"`) e o frete cai na tabela fixa por UF. Do computador local, a mesma API responde normalmente (401 em JSON sem token, com qualquer User-Agent), e o sandbox só tem IPv4, então a suspeita é bloqueio do IP de data center do Fly. Para confirmar, repetir a requisição de dentro da máquina com `fly ssh console` (`node -e` com `https.request` para `sandbox.melhorenvio.com.br/api/v2/me/shipment/calculate`, `family` 4 e 6, sem token): 403 com HTML confirma o bloqueio (abrir chamado no suporte do Melhor Envio pedindo liberação); 401 com JSON aponta para os secrets `MELHOR_ENVIO_TOKEN` (precisa ser do sandbox) ou `MELHOR_ENVIO_USER_AGENT` (formato `Nome (email)`).
- [ ] **Melhor Envio em produção**: hoje o Fly usa um token do **sandbox**, com `MELHOR_ENVIO_ENV = "sandbox"` no `fly.toml` (as cotações não são reais). Antes de abrir a loja: criar a conta, gerar o token de produção (com permissão de cotação) e definir `MELHOR_ENVIO_TOKEN`, `MELHOR_ENVIO_ENV = "production"` (no `fly.toml`), `MELHOR_ENVIO_FROM_ZIP` (CEP de envio) e `MELHOR_ENVIO_USER_AGENT` (nome + e-mail técnico) nos secrets. Antes, testar a cotação real com um token do sandbox no `.env`. Revisar peso e medidas das peças maiores no painel (o padrão é 300 g, 20×15×10 cm).
- [ ] **Alertas de erro**: definir `ALERT_EMAIL` nos secrets (exige `RESEND_API_KEY`) e conferir que um erro crítico chega por e-mail.

## 2. Funcionalidades

- [ ] **Etiquetas do Melhor Envio pelo painel**: comprar a etiqueta do serviço escolhido pelo cliente (`shippingServiceId` do pedido) e preencher o rastreio automaticamente ao marcar como enviado.

## 3. Qualidade e operação

- [ ] **CI no GitHub Actions**: `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm build` a cada push (os testes rodam sem banco externo).
- [ ] **Testes das telas**: os testes cobrem a lógica (`src/lib`); faltam testes de ponta a ponta no navegador (ex.: Playwright) para checkout, painel e tutorial.
- [ ] **Mesma versão do Node em todos os ambientes**: a máquina local usa Node 26 e o Docker usa Node 22.
- [ ] Decidir sobre o `AGENTS.md` gerado pelo Next.js 16 (manter, apagar ou desligar com `agentRules: false` no `next.config.ts`).
- [ ] (Opcional, dev) Não enviar `payer.email` ao MP quando as credenciais forem de teste, para evitar o erro de "parte de teste" ao usar um e-mail real no checkout.
