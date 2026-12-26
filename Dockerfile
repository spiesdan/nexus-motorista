# Imagem estática do app web do motorista (fork AGPL). Sem secrets no build.
FROM node:22-bookworm-slim AS build
WORKDIR /src
RUN corepack enable && corepack prepare yarn@3.6.4 --activate
COPY package.json yarn.lock .yarnrc.yml ./
COPY babel.config.js .eslintrc.js jest.config.js webpack.config.js tsconfig.v3.json tsconfig.json ./
COPY scripts ./scripts
COPY web ./web
COPY assets ./assets
COPY translations ./translations
COPY src ./src
COPY index.web.tsx App.web.tsx ./
RUN yarn install --immutable
ARG APP_COMMIT=dev
ARG AGPL_SOURCE_URL=https://github.com/spiesdan/nexus-motorista
ENV APP_COMMIT=$APP_COMMIT \
    AGPL_SOURCE_URL=$AGPL_SOURCE_URL
RUN yarn typecheck && yarn lint && yarn test --ci --runInBand && yarn web:build --env publicPath=/motorista/ \
    && node scripts/check-secrets.mjs --dist && node scripts/check-brand.mjs --dist

FROM caddy:2-alpine
COPY --from=build /src/dist /srv/motorista
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY deploy/entrypoint.sh /usr/local/bin/nexus-entrypoint.sh
RUN addgroup -S caddy && adduser -S -G caddy caddy \
    && chmod +x /usr/local/bin/nexus-entrypoint.sh \
    && chown -R caddy:caddy /srv/motorista
USER caddy
ENV MOTORISTA_API_BASE=
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/healthz || exit 1
ENTRYPOINT ["/usr/local/bin/nexus-entrypoint.sh"]
