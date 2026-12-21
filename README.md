# Ateliê — e-commerce de artesanato

Monólito **Next.js (App Router) + TypeScript**, **Tailwind**, **PostgreSQL (Neon) + Drizzle**, **Better Auth** (painel de administração) e **Mercado Pago Checkout Pro** (Pix, cartão e boleto).

Próximos passos de implementação: veja [TODO.md](TODO.md).

## Pré-requisitos (Windows)

| Item | Como instalar | Obrigatório |
|---|---|---|
| Node.js 26.13.1 (versão fixa: `.nvmrc`, `package.json` e `Dockerfile`) | `winget install OpenJS.NodeJS --version 26.13.1` (reabra o terminal e o VS Code depois) | Sim |
| pnpm | `npm install -g corepack` e depois `corepack enable pnpm` (o Node 25+ não traz o corepack; terminal **como administrador**) | Sim |
| Banco Neon | Crie um projeto em neon.tech e copie as connection strings (pooled e direta) de um branch de **desenvolvimento** | Sim |
| Mercado Pago | Em mercadopago.com.br/developers, crie uma aplicação (Checkout Pro) e contas de teste (vendedor e comprador) | Sim |
| Túnel https | `winget install Cloudflare.cloudflared` | Opcional (webhooks e retorno automático em dev) |
| WSL2 + Docker Desktop | `wsl --install` (reinicie) e `winget install Docker.DockerDesktop` | Opcional (ambiente local completo e depuração em container) |

## Primeiros passos

```powershell
pnpm install
Copy-Item .env.example .env   # preencha DATABASE_URL, DATABASE_URL_UNPOOLED, MP_ACCESS_TOKEN e BETTER_AUTH_SECRET
pnpm db:migrate               # aplica as migrações de ./drizzle no banco do .env
pnpm db:seed                  # cadastra 8 peças de exemplo
pnpm admin:create -- voce@exemplo.com "Seu Nome"   # primeiro acesso ao painel /admin (mostra a senha gerada)
pnpm dev                      # http://localhost:3000 (loja) e http://localhost:3000/admin (painel)
```

O `.env` é só de desenvolvimento e nunca vai para o Git. Ele deve apontar para um banco de desenvolvimento, nunca para o de produção.

## Scripts

| Script | O que faz |
|---|---|
| `pnpm dev` / `build` / `start` | Next.js |
| `pnpm lint` / `typecheck` | ESLint e TypeScript |
| `pnpm test` / `test:watch` | Testes automatizados (Vitest, em `tests/`); não precisam de rede, Docker nem do Neon |
| `pnpm db:generate` | Gera uma migração SQL em `./drizzle` a partir de `src/db/schema.ts` |
| `pnpm db:migrate` / `db:studio` | Aplica as migrações / abre o Drizzle Studio |
| `pnpm db:seed` | Produtos de exemplo (não duplica) |
| `pnpm admin:create -- email "Nome"` | Cria um administrador do painel (senha de `ADMIN_PASSWORD` ou gerada e exibida) |
| `pnpm orders:expire` | Expira pedidos abandonados e devolve o estoque (`-- 0` para todos os pendentes) |
| `pnpm test:stock` | Dois pedidos simultâneos para uma peça única contra o banco do `.env`: só um pode passar (concorrência real, que o banco em memória dos testes não reproduz) |

## Como funciona

- **Carrinho**: cookie httpOnly com IDs e quantidades. Preço e estoque vêm sempre do banco.
- **Pedido** (`src/lib/orders.ts`): cria o pedido e baixa o estoque **na mesma transação**, com `UPDATE ... WHERE stock >= qtd`. Isso impede vender a mesma peça duas vezes.
- **Pagamento** (`src/lib/mercadopago.ts`): cria uma preferência do Checkout Pro com `external_reference = id do pedido` (link válido por 60 min) e redireciona o comprador.
- **Confirmação** (`src/lib/payments.ts`): o status é sempre consultado na API do MP, nunca lido da notificação. Isso acontece em dois lugares:
  - no webhook `POST /api/webhooks/mercadopago` (assinatura validada com `MP_WEBHOOK_SECRET`, quando definido);
  - na página `/pedido/[id]`, quando o comprador volta do MP com `payment_id`. Por isso o fluxo funciona em dev mesmo sem túnel.
- **Status**: `pending_payment → paid → in_production → shipped → delivered` (ou `canceled`). Pagamento `cancelled` (Pix ou boleto expirado) devolve as peças ao estoque. Pagamento `rejected` não cancela, porque o comprador pode tentar outro meio.
- **Expiração** (`expireStaleOrders` em `src/lib/payments.ts`): com 90 min, o pedido ainda pendente é verificado no MP. Pagamento aprovado → `paid` (recupera webhook perdido); Pix/boleto em aberto → mantém a reserva até o MP aprovar ou cancelar; sem pagamento → `canceled` e o estoque volta. Rode `pnpm orders:expire` ou chame `POST /api/cron/expire-orders` com `Authorization: Bearer $CRON_SECRET` (rota desligada sem `CRON_SECRET`).
- **Busca de CEP** (`src/lib/cep.ts`): no checkout, o CEP vem primeiro e ganha a máscara `00000-000` ao digitar ou colar. Com 8 dígitos, o navegador consulta o **ViaCEP** e, se ele falhar ou não achar, a **BrasilAPI** (as duas gratuitas, sem chave e com CORS liberado; a consulta não passa pelo servidor). Rua, bairro, cidade e UF são preenchidos e continuam editáveis; o cursor vai para o número (ou para a rua, em cidades de CEP único). Se as duas falharem, o cliente preenche à mão.
- **Frete** (`src/lib/shipping-quote.ts`): ao digitar o CEP no checkout, o site cota no **Melhor Envio** (`src/lib/melhor-envio.ts`) com o peso e a caixa de cada peça (cadastrados no produto; padrão 300 g e 20×15×10 cm) e o preço como valor segurado; o cliente escolhe entre as opções (PAC, SEDEX...), com preço e prazo, e a UF é preenchida pelo CEP. No pedido, o servidor **cota de novo** e usa o preço dele, nunca o do navegador; o serviço, o prazo e o valor ficam gravados no pedido. Sem `MELHOR_ENVIO_TOKEN`/`MELHOR_ENVIO_FROM_ZIP`, ou se a API falhar ou não atender o CEP, vale a **tabela fixa por região** (`src/lib/shipping.ts`; o pedido fica marcado como "tabela fixa" no painel) e a falha vai para o monitoramento. A consulta de frete é limitada por IP.
- **Limite no checkout** (`src/lib/rate-limit.ts`): cada checkout reserva estoque, então há no máximo 5 tentativas por IP a cada 10 min e 5 por e-mail por hora (10× mais em dev). O contador fica no Postgres (tabela `rate_limits`, um UPSERT atômico), vale com várias instâncias do app e é limpo pela rotina de expiração. O IP vem de `Fly-Client-IP` no Fly.io (ou `X-Forwarded-For` atrás de outro proxy).
- **Fotos dos produtos** (`src/lib/product-images.ts`, tabela `product_images`): galeria por produto (até 12 fotos; a primeira é a capa) gerida na edição do produto no painel: enviar várias, usar como capa, reordenar, remover. Cada foto é validada, reduzida para no máximo 1600 px, convertida para WebP e **tem os metadados EXIF removidos** (fotos de celular podem trazer a localização GPS). A loja exibe com `next/image`. O armazenamento fica em `src/lib/storage.ts`, com dois drivers: `local` grava em `UPLOADS_DIR` (padrão em dev) e `s3` grava num bucket privado compatível com S3 (Cloudflare R2, variáveis `S3_*`). Nos dois casos as fotos são servidas pelo app em `/uploads/...` (`src/app/uploads/[...key]/route.ts`), então as URLs no banco não dependem do driver. `pnpm storage:migrate -- <origem>` copia para o bucket as fotos referenciadas no banco, com as mesmas chaves (configuração em `.env.r2`; veja o cabeçalho de `scripts/migrate-uploads-to-s3.ts`).
- **Banners de campanha** (`src/lib/banners.ts`, tabela `banners`, painel em **Banners**): imagens no alto da página inicial (Black Friday, Natal...). Cada banner tem uma arte para computador (recortada ao centro em 3:1, 1800×600) e, opcionalmente, uma para celular (4:3, 1200×900, exibida abaixo de 640 px via `<picture>`), texto alternativo, link opcional (caminho do site ou URL http/https) e período opcional de início/fim no horário de Brasília. Fica no ar quando está ativo e dentro do período; com mais de um, a loja mostra um carrossel (troca a cada 6 s, pausa com mouse/foco/botão e respeita "reduzir movimento"). As imagens usam o mesmo processamento das fotos (`src/lib/image-processing.ts`) e o mesmo armazenamento, na chave `banners/`.
- **Épocas do ano** (`src/lib/store-settings.ts`, tabela `store_settings`, painel em **Épocas do ano**): o administrador ativa um tema por vez (Natal, Páscoa, Dia das Crianças ou Festa Junina; lista em `src/lib/seasonal-themes.ts`) e a loja ganha um efeito suave no fundo (`src/components/seasonal-effects.tsx`): neve, coelhinhos e cenouras, menino e menina, ou balõezinhos e fogueiras. Fica ligado até ser desativado. É só SVG e CSS, atrás do conteúdo, sem bloquear cliques; no celular há metade dos itens e, com "reduzir movimento" no sistema, eles ficam parados. Se a leitura falhar, a loja abre sem o efeito.
- **Estatísticas** (`src/lib/stats.ts`, tabela `product_views`, painel em **Estatísticas**): a página do produto avisa `POST /api/product-views` pelo navegador (`src/components/product-view-tracker.tsx`), e o banco soma uma visualização por produto por dia (horário de Brasília), sem dado de quem visitou. Cada navegador conta uma vez por produto por dia (data guardada no `localStorage`); robôs, administradores logados e mais de 60 avisos por IP em 10 min não contam. Vendas = itens de pedidos pagos e não cancelados, pela data do pedido. O painel mostra, por período (7, 30, 90 dias ou tudo), visualizações, peças vendidas, pedidos, vendas em peças (sem frete) e conversão (pedidos ÷ visualizações). Na vitrine, `/?ordem=mais-vistos` e `/?ordem=mais-vendidos` usam os últimos 90 dias (`STOREFRONT_RANK_DAYS`), com as peças esgotadas no fim.
- **Página do produto** (`src/app/(loja)/produtos/[slug]/page.tsx`): galeria que desliza no celular, com setas no computador e tela cheia com zoom (`src/components/product-gallery.tsx`); **calcular frete** com o CEP, para uma unidade da peça, lembrando o último CEP no navegador (`src/components/product-shipping-estimate.tsx`, mesma cotação e limite por IP do checkout); barra fixa de compra no celular quando o botão principal sai da tela (`src/components/sticky-buy-bar.tsx`); compartilhar no WhatsApp, no menu nativo do celular ou copiando o link (`src/components/share-buttons.tsx`); e "Você também pode gostar", com outras peças à venda, as mais vistas e vendidas nos últimos 90 dias primeiro (`listRelatedProducts` em `src/lib/stats.ts`).
- **Carrinho sem sair da página** (`src/components/add-to-cart-form.tsx`): "Adicionar ao carrinho" mostra um aviso com "Ver carrinho" e atualiza o contador do cabeçalho; nunca passa do estoque e avisa quando a peça já está no carrinho. No carrinho, quantidade com botões −/+ (`src/components/cart-quantity.tsx`) e o aviso "Peça única — garantida só após o pagamento".
- **Selos de confiança** (`src/components/trust-badges.tsx`): formas de pagamento e "Pagamento seguro via Mercado Pago" no rodapé, perto do botão de compra e no resumo do checkout.
- **Checkout**: telefone com máscara `(31) 99999-9999` (o servidor exige DDD + 10 ou 11 dígitos) e sugestão de correção para domínios de e-mail digitados errado ("@gmial.com" → "@gmail.com"), em `src/lib/contact-input.ts`.
- **Avise-me quando chegar** (`src/lib/stock-alerts.ts`, tabela `stock_alerts`): na peça esgotada, o cliente deixa o e-mail (com consentimento). Quando o estoque volta a ser maior que 0 — ao salvar o produto no painel ou quando um pedido pendente é cancelado/expira — cada pessoa recebe um único e-mail. O painel mostra quantos aguardam por produto.
- **Meus pedidos** (`/meus-pedidos`, `src/lib/order-lookup.ts`): o cliente abre o pedido com e-mail + número (os 8 primeiros caracteres, como nos e-mails) ou pede a lista de pedidos do último ano por e-mail. A resposta da lista é sempre a mesma, para não revelar quem comprou; os dois formulários têm limite por IP (e por e-mail, na lista).
- **Sobre o ateliê** (`src/app/(loja)/sobre/page.tsx`, link no cabeçalho e no rodapé): texto genérico, a personalizar com a história de quem faz as peças.
- **Mascote "Tentaculino"** (`src/components/mascot.tsx`): avatar em SVG do polvo de crochê, com poses (`idle`, `wave`, `point`) e humores (`happy`, `excited`, `sad`). Aparece no cabeçalho da loja (ao lado do título), no carrinho vazio, na confirmação do pagamento, quando não há peças e nas páginas 404. Para trocar por uma arte profissional, basta substituir o desenho desse componente.
- **Tutorial "Como usar o site"** (`src/components/site-tour.tsx`, passos em `src/components/home-tour.ts`): botão no cabeçalho, exibido só na página inicial (`src/components/header-tour.tsx`; no celular, só o ícone), que percorre os elementos marcados com `data-tour="..."`, destacando cada um e escurecendo o resto, com o mascote numa caixa com Anterior/Próximo e Finalizar. Fecha com Esc ou clique fora, navega com as setas, prende o foco na caixa e, ao terminar, devolve a rolagem e o foco de antes. Passos sem elemento na página (ex.: sem banners no ar) são pulados.
- **Painel** (`/admin`): login com Better Auth (e-mail e senha, tabelas `user`/`session`/`account`/`verification` no próprio Postgres; cadastro público desligado). Resumo do mês, pedidos (filtro por status, detalhe, avançar pago → em produção → enviado → entregue, com código e link de rastreio ao marcar como enviado, cancelar pendente, verificar pagamento no MP) e produtos (cadastrar, editar, ativar/desativar; produtos não são excluídos porque há pedidos ligados a eles). Requer `BETTER_AUTH_SECRET` (32+ caracteres, diferente em cada ambiente). O primeiro administrador é criado com `pnpm admin:create`; os demais, em `/admin/administradores`. **Senhas**: cada um troca a sua em **Minha conta** (clique no próprio nome; pede a senha atual e encerra as outras sessões); em **Administradores**, um admin define uma senha nova para outro (encerra as sessões dele); e o login tem **Esqueci minha senha**, que manda por e-mail um link de uso único, válido por 1 hora, para `/admin/redefinir-senha` (resposta igual exista ou não o e-mail; limite por IP e por e-mail; ao redefinir, todas as sessões da conta caem). O link exige `RESEND_API_KEY` em produção; em dev ele aparece no log do servidor. Toda página e Server Action do painel chama `requireAdmin()` (`src/lib/auth.ts`).
- **Pago depois de cancelado**: se um pagamento é aprovado para um pedido já cancelado (ex.: expirou e o cliente pagou depois), o pagamento fica registrado no pedido, o painel mostra um alerta no Resumo e o filtro **Pagos após cancelar**. No pedido, **Reativar** confere o pagamento no MP, reserva o estoque de novo (só se ainda houver as peças) e marca como pago; sem estoque, o painel orienta a estornar no MP.
- **E-mails** (`src/lib/order-emails.ts`, enviados pelo Resend em `src/lib/email.ts`): o cliente recebe um e-mail quando o pedido fica **pago**, **em produção**, **enviado** (com o código e o link de rastreio, se informados) e **entregue** (inclusive na reativação). O envio acontece depois de a mudança ser gravada, não se repete em webhooks duplicados e uma falha no e-mail nunca desfaz a mudança de status. Sem `RESEND_API_KEY`, o e-mail só aparece no log do servidor. Com o remetente de teste do Resend (`onboarding@resend.dev`), só o e-mail da própria conta Resend recebe: em dev, defina `EMAIL_OVERRIDE_TO` com esse e-mail para receber todas as mensagens.
- **Monitoramento de erros** (`src/lib/monitoring.ts`, sem serviço externo): todo erro vira **uma linha JSON** no log com `"monitor":true`, área (`checkout`, `webhook.mercadopago`, `shipping.melhor-envio`...), gravidade e detalhes, fácil de filtrar com `fly logs | grep '"monitor":true'`. Entram os erros de servidor capturados pelo Next (`src/instrumentation.ts`, `onRequestError`), os do navegador (páginas de erro `error.tsx`/`global-error.tsx` enviam para `POST /api/client-errors`, com limite por IP) e os já tratados no código. Erros **críticos** (falha no checkout, no webhook, em Server Action, pagamento com valor divergente ou aprovado após cancelamento) também mandam e-mail para `ALERT_EMAIL`, no máximo um por área a cada 15 min.
- **Testes** (`tests/`, Vitest): pedidos e estoque, estatísticas e ordenação da vitrine, máscara e busca de CEP, pagamento e expiração, frete (Melhor Envio simulado e tabela reserva), senhas (com o Better Auth de verdade), monitoramento e catálogo. Cada arquivo roda num **Postgres em memória** (PGlite) com as migrações do Drizzle aplicadas (`tests/setup.ts`).
- **Interface**: loja e painel usam componentes [shadcn/ui](https://ui.shadcn.com) em `src/components/ui` (adicione outros com `pnpm dlx shadcn@latest add <componente>`; a configuração fica em `components.json`). O tema (cores da marca, raio, fontes) está em `src/app/globals.css`: prefira os tokens (`bg-primary`, `text-muted-foreground`, `border`...) a cores fixas.
- **Rotas**: páginas públicas em `src/app/(loja)/` (layout com carrinho), painel em `src/app/admin/`, APIs em `src/app/api/` (`auth`, `webhooks/mercadopago`, `cron/expire-orders`, `client-errors`).

### Testar o pagamento em dev

1. No `.env`, use o Access Token das credenciais de **teste** (no painel do MP, ou as da conta de teste **vendedor**).
2. No checkout da loja, preencha o **e-mail do comprador de teste** (`...@testuser.com`). Um e-mail real com vendedor de teste é recusado pelo MP ("Uma das partes ... é de teste").
3. Na página do MP, use uma **janela anônima**, entre com o **comprador de teste** e pague com um cartão de teste da documentação do MP. O titular `APRO` aprova; `OTHE` recusa; `CONT` deixa pendente.
4. Sem túnel, volte pelo botão **"Voltar ao site"** (ou rode `pnpm orders:expire`) para o pedido ser confirmado.
5. Para webhooks e retorno automático: `cloudflared tunnel --url http://localhost:3000`, ponha a URL https gerada em `APP_URL`, reinicie o `pnpm dev` e acesse a loja **pela URL do túnel**. A URL muda a cada execução; ao terminar, volte `APP_URL` para `http://localhost:3000`.

Os pagamentos de teste ficam registrados na conta do **vendedor de teste** (entre com ela em mercadopago.com.br → Atividade), não na conta real dona da aplicação.

## Docker

- `Dockerfile` multi-stage com saída `standalone`. Não precisa de segredos para o build.
- `docker-compose.yml` sobe Postgres 17 local, aplica as migrações e o seed (serviço `migrate`) e sobe o app: `docker compose up --build` → http://localhost:3000. Usa um banco próprio (ignora o `DATABASE_URL` do `.env`) e requer `MP_ACCESS_TOKEN` e `BETTER_AUTH_SECRET` no `.env`. As fotos enviadas ficam no volume `uploads`. Para zerar o banco local: `docker compose down -v`. Credenciais do Postgres local: `artesanato` / `artesanato`, porta 5432.
- **Depurar no container com o VS Code**: `docker compose -f docker-compose.yml -f docker-compose.debug.yml up --build` sobe o app com `next dev` e o depurador na porta 9229 (só local). No VS Code: Executar e Depurar → **"Docker: anexar ao Next.js"** (F5). O código compilado e os source maps ficam em `.next-docker/` (espelhada no projeto) para os breakpoints de `src/` funcionarem; edições em `src/` recarregam sozinhas (polling de 1s). Um breakpoint fica branco até a página ser aberta uma vez.
- No Windows, o Docker Desktop precisa do WSL2: `wsl --install` em terminal **como administrador**, reinicie e abra o Docker Desktop antes de usar o `docker`.
- O container começa como root só para acertar o dono da pasta das fotos (`UPLOADS_DIR`), porque volumes como o do Fly são montados com dono root. Depois ele troca para o usuário `app` (via `su-exec`) antes de iniciar o Node.

## Publicar no Fly.io

O que está no repositório:

- **`fly.toml`**: região `gru`, uma máquina sempre ligada (512 MB), HTTPS obrigatório e o volume `uploads` montado em `/app/uploads` com `STORAGE_DRIVER=local`. Mantenha **uma máquina só**, porque o volume fica preso a ela.
- **`.github/workflows/deploy.yml`**: roda `flyctl deploy --remote-only` a cada push na `main`. Requer o secret `FLY_API_TOKEN` no GitHub e, sem ele, só avisa.
- **`.github/workflows/expire-orders.yml`**: chama `POST /api/cron/expire-orders` a cada 15 min. Requer o secret `CRON_SECRET` e a variável `APP_URL` no GitHub e, sem eles, só avisa.

Primeira publicação (PowerShell):

1. Instale o flyctl (`iwr https://fly.io/install.ps1 -useb | iex`) e rode `fly auth login`.
2. `fly apps create artesanato-web`. Se o nome estiver em uso, escolha outro e troque `app` no `fly.toml`.
3. `fly volumes create uploads --region gru --size 1`.
4. `fly secrets set DATABASE_URL=... BETTER_AUTH_SECRET=... CRON_SECRET=... APP_URL=https://... MP_ACCESS_TOKEN=... MP_WEBHOOK_SECRET=... RESEND_API_KEY=... EMAIL_FROM=... ALERT_EMAIL=... MELHOR_ENVIO_TOKEN=... MELHOR_ENVIO_FROM_ZIP=... MELHOR_ENVIO_USER_AGENT=...`. Use valores de produção, diferentes dos de dev. Não defina `EMAIL_OVERRIDE_TO`.
5. `fly deploy`, depois `fly status` e `fly logs`.
6. As migrações **não** rodam no deploy. Aplique-as da sua máquina com a URL de produção. Crie o primeiro admin da mesma forma: `$env:DATABASE_URL="<URL de produção>"; pnpm admin:create; Remove-Item Env:DATABASE_URL`.
7. No GitHub (Settings → Secrets and variables → Actions):
   - secret `FLY_API_TOKEN`, gerado com `fly tokens create deploy`;
   - secret `CRON_SECRET`, o mesmo valor do Fly;
   - variável `APP_URL`.
8. Domínio próprio: rode `fly certs add seudominio.com.br` e crie no registro.br os registros A/AAAA com os IPs de `fly ips list`. Depois, atualize `APP_URL` no Fly e no GitHub.
