# Painel admin SYN — imagem montada no GitHub; o servidor só roda.

# 1) Dependências
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# 2) Build do site + script de criar admin
FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && npm run build:script

# 3) Imagem final, enxuta, sem código-fonte nem ferramentas de build
FROM node:24-alpine AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
COPY --from=build --chown=app:app /app/migracoes ./migracoes
COPY --from=build --chown=app:app /app/dist/criar-admin.mjs ./criar-admin.mjs
COPY --from=build --chown=app:app /app/dist/redefinir-senha.mjs ./redefinir-senha.mjs
COPY --from=build --chown=app:app /app/dist/conferir-banco.mjs ./conferir-banco.mjs
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/api/saude || exit 1
CMD ["node", "server.js"]
