# syntax=docker/dockerfile:1

# Mesma versão do .nvmrc e do "engines" do package.json: ao trocar, mude nos três.
ARG NODE_VERSION=26.13.1

FROM node:${NODE_VERSION}-alpine AS base
# O Node 25+ não traz mais o corepack embutido: instala pelo npm (ele ativa o pnpm do "packageManager").
RUN npm install -g corepack@latest && corepack enable
WORKDIR /app

# 1) Dependências
FROM base AS deps
# pnpm-workspace.yaml traz overrides/allowBuilds; sem ele o --frozen-lockfile falha.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# 2) Build (gera .next/standalone; não precisa de segredos)
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

# 2b) Migrações + seed (usado pelo serviço `migrate` do docker-compose)
FROM base AS migrate
COPY --from=deps /app/node_modules ./node_modules
# Lockfile e pnpm-workspace.yaml (allowBuilds) evitam que o `pnpm exec` tente reinstalar
# as dependências antes de rodar e falhe com ERR_PNPM_IGNORED_BUILDS.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml drizzle.config.ts ./
COPY drizzle ./drizzle
COPY src/db ./src/db
CMD ["sh", "-c", "pnpm exec drizzle-kit migrate && pnpm exec tsx src/db/seed.ts"]

# 2c) Desenvolvimento com depurador (usado pelo docker-compose.debug.yml).
# Roda `next dev` com o inspector do Node na porta 9229 para o VS Code se anexar.
FROM base AS dev
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
EXPOSE 3000 9229
CMD ["pnpm", "exec", "next", "dev", "-H", "0.0.0.0", "--inspect=0.0.0.0:9229"]

# 3) Runtime mínimo
FROM node:${NODE_VERSION}-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# su-exec: o container começa como root só para acertar o dono da pasta das fotos e
# depois roda o app como `app` (ver ENTRYPOINT).
RUN apk add --no-cache su-exec \
 && addgroup -S app && adduser -S app -G app \
 # Pasta das fotos (STORAGE_DRIVER=local); o docker-compose e o Fly montam um volume aqui.
 && mkdir -p /app/uploads && chown app:app /app/uploads
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public

EXPOSE 3000
# O volume do Fly é montado com dono root, e o usuário `app` não conseguiria gravar as fotos.
# Como root, o container acerta o dono da pasta e troca para `app` antes de iniciar o Node.
# Se já começar sem root (ex.: `docker run --user`), só executa o comando.
ENTRYPOINT ["/bin/sh", "-c", "if [ \"$(id -u)\" = 0 ]; then d=\"${UPLOADS_DIR:-uploads}\"; mkdir -p \"$d\" && chown app:app \"$d\" && exec su-exec app \"$@\"; fi; exec \"$@\"", "--"]
CMD ["node", "server.js"]
