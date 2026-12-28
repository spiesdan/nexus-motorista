# syntax=docker/dockerfile:1
# App do motorista Nexus — imagem estática servida em /motorista/ (same-origin).
FROM node:22-alpine AS build
WORKDIR /src
RUN corepack enable && corepack prepare yarn@3.6.4 --activate
COPY package.json yarn.lock .yarnrc.yml navigator.brand.ts navigator.extensions.ts ./
COPY scripts ./scripts
COPY .yarn ./.yarn
RUN yarn install --immutable
COPY . .
RUN yarn web:build --env publicPath=/motorista/ && node scripts/check-secrets.mjs --dist && node scripts/check-brand.mjs

FROM caddy:2.10-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/dist /srv/motorista
EXPOSE 8080
# Sem publish/registry nesta fatia: a imagem é construída e testada localmente/CI.
