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
