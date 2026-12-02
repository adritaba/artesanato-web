# Ateliê — e-commerce de artesanato

Monólito **Next.js (App Router) + TypeScript**, **Tailwind**, **PostgreSQL (Neon) + Drizzle** e **Mercado Pago Checkout Pro** (Pix, cartão e boleto).

## Pré-requisitos (Windows)

| Item | Como instalar | Obrigatório |
|---|---|---|
| Node.js 22 LTS | `winget install OpenJS.NodeJS.LTS` (reabra o terminal e o VS Code depois) | Sim |
| pnpm | `corepack enable pnpm` (em terminal **como administrador**) | Sim |
| Banco Neon | Crie um projeto em neon.tech e copie as connection strings (pooled e direta) | Sim |
| Mercado Pago | Em mercadopago.com.br/developers, crie uma aplicação e copie o **Access Token de teste** | Sim |
| Túnel https | `winget install Cloudflare.cloudflared` | Opcional (webhooks em dev) |
| WSL2 + Docker Desktop | `wsl --install` (reinicie) e `winget install Docker.DockerDesktop` | Opcional (testar a imagem localmente) |

## Primeiros passos

```powershell
pnpm install
Copy-Item .env.example .env   # preencha DATABASE_URL, DATABASE_URL_UNPOOLED, MP_ACCESS_TOKEN e BETTER_AUTH_SECRET
pnpm db:generate              # gera as migrações SQL em ./drizzle a partir de src/db/schema.ts
pnpm db:migrate               # aplica no Neon
pnpm db:seed                  # cadastra 8 peças de exemplo
pnpm admin:create -- voce@exemplo.com "Seu Nome"   # primeiro acesso ao painel /admin (mostra a senha gerada)
pnpm dev                      # http://localhost:3000
```

## Scripts

| Script | O que faz |
|---|---|
| `pnpm dev` / `build` / `start` | Next.js |
| `pnpm lint` / `typecheck` | ESLint e TypeScript |
| `pnpm db:generate` / `db:migrate` / `db:studio` | Drizzle Kit |
| `pnpm db:seed` | Produtos de exemplo |
| `pnpm test:stock` | Dois pedidos simultâneos para uma peça única: só um pode passar |
| `pnpm admin:create -- email "Nome"` | Cria um administrador do painel (senha de `ADMIN_PASSWORD` ou gerada e exibida) |
| `pnpm orders:expire` | Expira pedidos abandonados e devolve o estoque (`-- 0` para todos os pendentes) |

## Como funciona

- **Carrinho**: cookie httpOnly com IDs e quantidades. Preço e estoque vêm sempre do banco.
- **Pedido** (`src/lib/orders.ts`): cria o pedido e baixa o estoque **na mesma transação**, com `UPDATE ... WHERE stock >= qtd`. Isso impede vender a mesma peça duas vezes.
- **Pagamento** (`src/lib/mercadopago.ts`): cria uma preferência do Checkout Pro com `external_reference = id do pedido` e redireciona o comprador.
- **Confirmação** (`src/lib/payments.ts`): o status é sempre consultado na API do MP, nunca lido da notificação. Isso acontece em dois lugares:
  - no webhook `POST /api/webhooks/mercadopago`;
  - na página `/pedido/[id]`, quando o comprador volta do MP com `payment_id`. Por isso o fluxo funciona em dev mesmo sem túnel.
- **Status**: `pending_payment → paid → in_production → shipped → delivered` (ou `canceled`). Pagamento `cancelled` (Pix ou boleto expirado) devolve as peças ao estoque. Pagamento `rejected` não cancela, porque o comprador pode tentar outro meio.
- **Expiração** (`expireStaleOrders` em `src/lib/payments.ts`): o link de pagamento fecha 60 min após o pedido; com 90 min, o pedido ainda pendente é verificado no MP. Pagamento aprovado → `paid` (recupera webhook perdido); Pix/boleto em aberto → mantém a reserva até o MP aprovar ou cancelar; sem pagamento → `canceled` e o estoque volta. Rode `pnpm orders:expire` ou chame `POST /api/cron/expire-orders` com `Authorization: Bearer $CRON_SECRET` a cada ~15 min.
- **Frete**: tabela fixa por região (`src/lib/shipping.ts`).
- **Painel** (`/admin`): login com Better Auth (e-mail e senha, tabelas `user`/`session`/`account`/`verification` no próprio Postgres; cadastro público desligado). Resumo do mês, pedidos (filtro por status, detalhe, avançar pago → em produção → enviado → entregue, cancelar pendente) e produtos (cadastrar, editar, ativar/desativar; produtos não são excluídos porque há pedidos ligados a eles). Requer `BETTER_AUTH_SECRET` (32+ caracteres, diferente em cada ambiente). O primeiro administrador é criado com `pnpm admin:create`; os demais, em `/admin/administradores`. Toda página e Server Action do painel chama `requireAdmin()` (`src/lib/auth.ts`).

### Testar o pagamento em dev

1. Use o Access Token de **teste** e entre no Checkout Pro com um **usuário comprador de teste**, criado no painel do MP.
2. Pague com os cartões de teste da documentação do MP. O titular `APRO` aprova o pagamento.
3. Para receber webhooks e ter retorno automático: rode `cloudflared tunnel --url http://localhost:3000`, ponha a URL https gerada em `APP_URL` e reinicie o `pnpm dev`. O MP só aceita `notification_url` e `auto_return` com URL pública https.

## Docker / deploy

- `Dockerfile` multi-stage com saída `standalone`. Não precisa de segredos para o build.
- `docker-compose.yml` sobe Postgres 17, aplica as migrações e o seed (serviço `migrate`) e sobe o app: `docker compose up --build` → http://localhost:3000. Requer `MP_ACCESS_TOKEN` no `.env`. Para zerar o banco local: `docker compose down -v`.
- **Depurar no container com o VS Code**: `docker compose -f docker-compose.yml -f docker-compose.debug.yml up --build` sobe o app com `next dev` e o depurador na porta 9229 (só local). No VS Code: Executar e Depurar → **"Docker: anexar ao Next.js"** (F5). O código compilado e os source maps ficam em `.next-docker/` (espelhada no projeto) para os breakpoints de `src/` funcionarem; edições em `src/` recarregam sozinhas (polling de 1s). Um breakpoint fica branco até a página ser aberta uma vez.
- No Windows, o Docker Desktop precisa do WSL2: `wsl --install` em terminal **como administrador**, reinicie e abra o Docker Desktop antes de usar o `docker`.
- Produção (Fly.io + Neon): `fly launch` e depois `fly secrets set DATABASE_URL=... MP_ACCESS_TOKEN=... MP_WEBHOOK_SECRET=... APP_URL=https://...`. Rode `pnpm db:migrate` com a URL de produção antes do deploy.

## Próximos passos

- [x] Expirar pedidos `pending_payment` antigos e devolver o estoque
- [ ] Agendar `POST /api/cron/expire-orders` no ambiente de produção (a cada ~15 min)
- [x] Login (Better Auth) e painel admin de produtos e pedidos
- [ ] E-mails de confirmação e de mudança de status (Resend)
- [ ] Upload de fotos para Cloudflare R2 + `next/image`
- [ ] Componentes shadcn/ui (`pnpm dlx shadcn@latest init`)
- [ ] Cálculo de frete real (Melhor Envio / Correios)
- [ ] Revisar a política de privacidade (`src/app/privacidade`)
