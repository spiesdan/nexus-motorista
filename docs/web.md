# Build web do app do motorista (Nexus)

Este fork entrega o app web em `/motorista/` (same-origin com o Nexus), falando
somente com `/api/v1/expedicao-bff/**`. Sem árvore nativa, sem OTP/SMS, sem
signup/join, sem chamada direta à zona/Fleetbase.

## Comandos

```bash
corepack enable && corepack prepare yarn@3.6.4 --activate
yarn install --immutable
yarn typecheck
yarn lint
yarn test --ci --runInBand src/v3/nexus
yarn web:build --env publicPath=/motorista/
node scripts/check-secrets.mjs --dist
node scripts/check-brand.mjs
node scripts/check-licenses.mjs
```

`yarn web:build` gera `dist/` com `publicPath=/motorista/`, sem source maps.

`yarn lint` e `yarn typecheck` cobrem a superfície Nexus e o transporte BFF
(`index.web.tsx`, `App.web.tsx`, `src/v3/nexus/**`, `runtime.ts`,
`nexusSession.ts`, `NavigatorAdapter.ts`, `queue.ts`). A árvore v3 herdada do
upstream tem erros de lint/tipo pré-existentes, fora do recorte desta fatia;
ver `MODIFICATIONS.md`.

## Runtime config e white-label

`GET /api/v1/expedicao-bff/motorista/config` é público, same-origin, sem segredo (contrato do BFF do motorista, PR Nexus #1393). O app lê e normaliza (`src/v3/config/runtime.ts`) apenas:

- `branding { name, logo_url?, primary? }`
- `controller { name, cnpj?, dpo_email?, dpo_name?, contact_channel?, privacy_url?, terms_url?, support_url? }`
- `maps { provider?, browser_key?, fallback_tiles? { light, dark } }`
- `source { url?, version?, commit? }` -> normalizado como `app { name, version?, commit?, source_url }`
- `aviso { versao, hash, retencao? }` (ciência de aviso entra no PR-B)
- `api_base` (sempre vazio = same-origin) e `fixture` (só vale em `__DEV__`)

Sem controlador configurado, o rodapé mostra "Controlador não configurado pela
instalação" — nunca inventa controlador/DPO. Links só são renderizados se forem
`http(s)`. A marca do tenant vira `setRuntimeBranding(...)` antes do primeiro
render (tema/tokens do Navigator).

## Sessão e privacidade

- `POST /api/v1/expedicao-bff/motorista/drivers/login` emite `ndm_` (TTL 12 h/teto 24 h no
  servidor). O cliente valida o formato `ndm_<8hex>_<43 base64url>` e o teto de 24 h.
- A credencial vive só em memória e `sessionStorage` (`nexus.motorista.credencial.v1`);
  nunca `localStorage`, cookie, URL/query ou log. Recarregar a aba mantém a
  sessão; fechar a aba limpa.
- Logout: `POST /api/v1/expedicao-bff/motorista/drivers/logout` (best effort) + limpeza de
  credencial, fila offline, caches de resposta, orderStore e manifestStore.
- 401/403 no adapter pausam a fila (itens ficam pendentes, escopados ao mesmo
  motorista) e levam ao login.
- GPS e rastreamento não existem no PR-A; entram no PR-B só com carga em rota,
  com app aberto (sem background).

## Contrato BFF do motorista (D-24)

| Uso | Caminho |
|---|---|
| Config público | `GET /api/v1/expedicao-bff/motorista/config` |
| Login | `POST /api/v1/expedicao-bff/motorista/drivers/login` |
| Logout | `POST /api/v1/expedicao-bff/motorista/drivers/logout` |
| Motorista/org | `GET /api/v1/expedicao-bff/motorista/drivers/me` |

O login envia `{ email, password }` e recebe `{ data: { token, token_type, expires_at, driver, organization } }`;
login válido responde 201. É o mesmo contrato do BFF do motorista no Nexus (PR #1393,
`app/api/v1/expedicao-bff/motorista/**` espelhando `/api/v1/motorista-app/**`).

Enquanto o staging b8 não recebe essas rotas, o ingresso pode mapear
`/api/v1/expedicao-bff/motorista/*` para `/api/v1/motorista-app/*` no Caddy (mesmo
handler, same-origin), sem mudar o app. A fixture `src/v3/nexus/fixture.ts` responde
os mesmos caminhos atrás do mesmo fetch, **somente** quando `config.fixture === true`
e `__DEV__` (produção força `fixture=false`); dados sintéticos.

## Segurança do host estático

`deploy/Caddyfile` aplica:

- `Content-Security-Policy` com `default-src 'self'`, `script-src 'self'`,
  `connect-src 'self'`, `img-src 'self' data: blob:`, `frame-ancestors 'none'`,
  `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`;
  `style-src 'self' 'unsafe-inline'` é necessário pelo runtime do Navigator/Tamagui
  (estilos dinâmicos no DOM) — sem `unsafe-eval`.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
  `Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=(), usb=()`,
  `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`.
- Sem `Access-Control-Allow-Origin: *`. Cache `no-store` em HTML/fallback SPA;
  `immutable` apenas em assets com hash de 8+ hex no nome.

## Não medido / limites do PR-A

- Jornadas N1 completas ficam para o PR-B; o shell autenticado do PR-A é mínimo.
- Sem iPhone físico/Safari real; capturas em Chromium/WebKit headless.
- Sem staging integrado: a evidência usa servidor local com BFF sintético same-origin.
- Testes upstream fora do recorte focado (`src/v3/nexus` e `src/v3/__tests__`)
  não foram reexecutados após a poda da árvore v2.

## Publicação no staging (b8) sem tocar produção

O artefato é a build estática de `dist/` (348 KB no head do PR-A) ou a imagem
Docker construída pelo `Dockerfile` (`caddy:2.10-alpine`, porta `8080`, rede
interna do staging, sem egress). O `deploy/Caddyfile` já serve `/motorista/`
com CSP/headers e fallback SPA; `GET /motorista` redireciona 308 para
`/motorista/`.

1. **Serviço estático:** `docker build -t nexus-motorista-web:<sha> .` e subir
   na rede interna do staging como `b8-motorista-web` (porta 8080, sem publicar
   porta no host). Alternativa: montar `dist/` em `/srv/motorista` no container
   Caddy com o `deploy/Caddyfile`.
2. **Ingresso `/motorista/`:** no Caddyfile de ingresso do b8, antes do
   catch-all do `app:3000`:
   ```
   @motorista path /motorista /motorista/*
   handle @motorista { reverse_proxy b8-motorista-web:8080 }
   ```
   `/api/v1/**` continua indo para `app:3000`.
3. **Rotas BFF no head atual do Nexus (852774b7):** o contrato final é
   `/api/v1/expedicao-bff/motorista/**` (PR Nexus #1393). Enquanto o b8 não
   tiver esse PR, o ingresso pode mapear o prefixo para os handlers já
   existentes em `/api/v1/motorista-app/**` (mesmo handler, same-origin, sem
   mudar o app):
   ```
   @bff_motorista path /api/v1/expedicao-bff/motorista /api/v1/expedicao-bff/motorista/*
   handle @bff_motorista {
       uri strip_prefix /api/v1/expedicao-bff/motorista
       rewrite * /api/v1/motorista-app{uri}
       reverse_proxy app:3000
   }
   ```
4. **Login sintético (Supabase Auth):** o app envia `{ email, password }` para
   `POST /api/v1/expedicao-bff/motorista/drivers/login`; qualquer usuário
   sintético `.invalid` com senha no Supabase Auth, `user_organizations.role =
   'motorista'`, vínculo ativo em `fleet_drivers` e organização ativa funciona,
   sem MFA. Refs no `runner.env` do b8 (arquivo 0600, fora de Shared/chat):
   `G2_DRV05_APP_URL=http://127.0.0.1:8089/motorista/`,
   `G2_DRV05_LOGIN_EMAIL`, `G2_DRV05_LOGIN_PASSWORD`.
5. **Data-testids preservados:** `login-email`, `login-password`,
   `login-submit`, `login-error`, `nexus-home`. O inspetor ADV-DRV-05 mede
   `nexus-home` após o login e 0 tokens `flb_*` em storage/logs; a credencial
   `ndm_` fica só em memória/`sessionStorage`.
