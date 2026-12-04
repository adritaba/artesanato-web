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
- [ ] **Políticas de troca, devolução e prazo de produção**: o CDC garante devolução em até 7 dias nas compras pela internet (direito de arrependimento). Criar uma página (ex.: `src/app/(loja)/trocas/page.tsx`) com troca, devolução, reembolso e prazo de produção/envio, ligada no rodapé (`src/app/(loja)/layout.tsx`), no checkout e nos e-mails de pedido (`src/lib/order-emails.ts`). _A definir: prazos e condições (quem paga o frete da devolução, peças sob encomenda)._
- [ ] **Personalizar a página "Sobre o ateliê"** (`src/app/(loja)/sobre/page.tsx`): o texto atual é genérico de propósito. _A definir: história de quem faz as peças (nome, cidade, técnicas, inspirações) e fotos do processo._
- [ ] **Fotos em produção**: o driver `local` perde as fotos a cada deploy no Fly.io. Antes de publicar, implementar o driver S3 em `src/lib/storage.ts` (Neon Object Storage ou Cloudflare R2) ou montar um volume do Fly em `UPLOADS_DIR` e definir `STORAGE_DRIVER=local`. Escolhido o volume: configurado no `fly.toml` e no `Dockerfile` e já criado no Fly. Ele prende o app a uma máquina e só tem os snapshots diários do Fly (guardados por poucos dias); migrar para S3 se precisar de mais de uma máquina.
- [ ] **Proteger o branch `production` do Neon** quando o plano permitir (o plano atual não permite).
- [ ] **IP de saída do Fly bloqueado pelo Melhor Envio**: até 2026-12-04 toda cotação em produção recebia HTTP 403 com página HTML e o frete caía na tabela fixa por UF. Depois que o Fly migrou a máquina de servidor (IP de saída novo, `152.233.19.7`), a mesma cotação, com o mesmo token e User-Agent, passou a responder 200: a causa provável é bloqueio do IP de saída do servidor antigo. Pode voltar a cada migração. Se voltar (log `"area":"shipping.melhor-envio"` com 403): alocar um IP de saída fixo (`fly machine egress-ip allocate`, pago à parte) e pedir ao suporte do Melhor Envio para liberá-lo. Diagnóstico: rodar dentro da máquina, com `fly ssh console`, uma cotação sem token, com o token e User-Agent reais e com um User-Agent genérico (403 em HTML = bloqueio de IP; 401 em JSON = credenciais).
- [ ] **Melhor Envio em produção**: hoje o Fly usa um token do **sandbox**, com `MELHOR_ENVIO_ENV = "sandbox"` no `fly.toml` (as cotações não são reais). Antes de abrir a loja: criar a conta, gerar o token de produção (com permissão de cotação) e definir `MELHOR_ENVIO_TOKEN`, `MELHOR_ENVIO_ENV = "production"` (no `fly.toml`), `MELHOR_ENVIO_FROM_ZIP` (CEP de envio) e `MELHOR_ENVIO_USER_AGENT` (nome + e-mail técnico) nos secrets. Antes, testar a cotação real com um token do sandbox no `.env`. Revisar peso e medidas das peças maiores no painel (o padrão é 300 g, 20×15×10 cm).
- [ ] **Alertas de erro**: definir `ALERT_EMAIL` nos secrets (exige `RESEND_API_KEY`) e conferir que um erro crítico chega por e-mail.

## 2. Funcionalidades

- [ ] **Etiquetas do Melhor Envio pelo painel**: comprar a etiqueta do serviço escolhido pelo cliente (`shippingServiceId` do pedido) e preencher o rastreio automaticamente ao marcar como enviado.

## 3. Qualidade e operação

- [ ] **Site cai junto com a única máquina**: em 2026-12-04 o Fly migrou a máquina de servidor e o site ficou fora do ar por ~13 min (16:52–17:05, HTTP 502). Com uma máquina só, que hoje é obrigatório porque o volume das fotos fica preso a ela, qualquer manutenção do Fly derruba a loja. Para ter duas máquinas, levar as fotos para armazenamento S3 (driver em `src/lib/storage.ts`, ver "Fotos em produção") e remover o volume. Até lá, vale um monitor externo gratuito (ex.: UptimeRobot) avisando por e-mail quando o site cair.
- [ ] **CI no GitHub Actions**: `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm build` a cada push (os testes rodam sem banco externo).
- [ ] **Testes das telas**: os testes cobrem a lógica (`src/lib`); faltam testes de ponta a ponta no navegador (ex.: Playwright) para checkout, painel e tutorial.
- [ ] **Mesma versão do Node em todos os ambientes**: a máquina local usa Node 26 e o Docker usa Node 22.
- [ ] Decidir sobre o `AGENTS.md` gerado pelo Next.js 16 (manter, apagar ou desligar com `agentRules: false` no `next.config.ts`).
- [ ] (Opcional, dev) Não enviar `payer.email` ao MP quando as credenciais forem de teste, para evitar o erro de "parte de teste" ao usar um e-mail real no checkout.

## 4. Usabilidade

Melhorias de experiência de compra levantadas em 2026-12-04, em ordem de prioridade. Já feitos na mesma data: página "Sobre o ateliê", frete na página do produto, galeria com deslizar e tela cheia, botão de compra fixo no celular, "Você também pode gostar" e compartilhar no WhatsApp.

- [ ] **Selos de confiança e formas de pagamento**: no rodapé (`src/app/(loja)/layout.tsx`) e perto do botão de compra (`src/app/(loja)/produtos/[slug]/page.tsx`), ícones de Pix, cartão e boleto e o selo "Pagamento seguro via Mercado Pago". Ligar à página de trocas (seção 1).
- [ ] **Contato visível**: botão de WhatsApp (flutuante ou no cabeçalho), e-mail e Instagram no rodapé, e "Dúvidas sobre esta peça? Fale comigo" na página do produto, com o nome da peça já na mensagem. _A definir: número do WhatsApp, e-mail de contato e perfil do Instagram (sugestão: variáveis em `src/lib/env.ts`)._
- [ ] **Preço no Pix e parcelamento**: mostrar "R$ X no Pix" e "ou N× de R$ Y sem juros" no card (`src/components/product-card.tsx`) e na página do produto. O desconto no Pix exige aplicar o valor no pedido (`src/lib/orders.ts`) e restringir o meio de pagamento na preferência do Mercado Pago (`src/lib/mercadopago.ts`). _A definir: percentual de desconto no Pix (ou nenhum) e número de parcelas sem juros (o custo é do vendedor)._
- [ ] **Não sair da página ao adicionar ao carrinho**: hoje `addToCart` (`src/app/(loja)/carrinho/actions.ts`) redireciona para o carrinho e interrompe a navegação. Trocar por um aviso ("Adicionado ✓ · Ver carrinho") ou uma gaveta lateral com o resumo, atualizando o contador do cabeçalho.
- [ ] **Medidas, materiais e cuidados da peça**: hoje o banco só guarda a embalagem (para o frete). Adicionar campos opcionais em `products` (`src/db/schema.ts`, com migração), no formulário do painel (`src/app/admin/(painel)/produtos/product-form.tsx`) e na página do produto, para evitar devoluções por expectativa errada.
- [ ] **Quantidade com botões −/+ no carrinho** (`src/app/(loja)/carrinho/page.tsx`): atualizar sozinho, sem digitar o número e clicar em "Atualizar".
- [ ] **Máscara de telefone e sugestão de e-mail no checkout** (`src/app/(loja)/checkout/checkout-form.tsx`): telefone no formato `(31) 99999-9999`; avisar erros comuns de digitação no domínio ("Você quis dizer @gmail.com?"), já que um e-mail errado faz o cliente perder todos os avisos do pedido.
- [ ] **Lembrar os dados do comprador**: guardar nome, e-mail, telefone e endereço no navegador (`localStorage`, com aviso e opção de esquecer) para preencher a próxima compra. O CEP já é lembrado pelo cálculo de frete da página do produto (`atelie:cep`) e pode ser reaproveitado no checkout.
- [ ] **"Avise-me quando chegar" em peças esgotadas**: campo de e-mail na página da peça esgotada, com consentimento (LGPD); nova tabela de interessados e aviso quando o produto voltar a ter estoque ou quando houver peça parecida. Lista visível no painel.
- [ ] **Opção de presente no checkout**: embalagem para presente e mensagem para quem recebe, gravadas no pedido (`src/db/schema.ts`, com migração) e mostradas no painel do pedido. _A definir: se a embalagem é cobrada e quanto._
- [ ] **Categorias e busca na vitrine** (`src/app/(loja)/page.tsx`): necessárias quando o catálogo passar de 20–30 peças. Categoria no produto (painel), filtros na vitrine e busca por nome.
- [ ] **Dados estruturados e sitemap**: JSON-LD de `Product` (preço, disponibilidade, fotos) na página do produto e `src/app/sitemap.ts`/`robots.ts`, para aparecer melhor no Google e no Google Shopping.
- [ ] **Consultar meus pedidos**: página para o cliente achar o pedido com e-mail + número (hoje só pelo link do e-mail), com limite por IP (`src/lib/rate-limit.ts`).
- [ ] **Aviso de peça única no carrinho** (`src/app/(loja)/carrinho/page.tsx`): "Peça única — garantida só após o pagamento", para informar e criar urgência honesta.
- [ ] **Acessibilidade**: link "Pular para o conteúdo" nos layouts, foco visível em todos os controles e conferir o contraste de `text-muted-foreground` sobre o fundo bege (meta WCAG AA, 4,5:1).
