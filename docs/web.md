# Build web do app do motorista (Nexus)

Este fork entrega o app web em `/motorista/` (same-origin com o Nexus), falando
**somente** com o BFF do motorista em `/api/v1/expedicao/motorista-app/**`
(PR #1393). O prefixo antigo `/api/v1/motorista-app/**` continua no Nexus só
para o fork legado; o app novo não fala o prefixo antigo. Sem árvore nativa, sem
OTP/SMS, sem signup/join, sem chamada direta à zona/Fleetbase.

## Comandos

```bash
corepack enable && corepack prepare yarn@3.6.4 --activate
yarn install --immutable
yarn typecheck
yarn lint
yarn test --ci --runInBand src/v3/nexus
yarn web:build --env publicPath=/motorista/
node scripts/check-secrets.mjs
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

`GET /api/v1/expedicao/motorista-app/config` é público, same-origin, sem
segredo (fachada do BFF do motorista, PR #1393). O app lê e normaliza
(`src/v3/config/runtime.ts`) apenas:

- `branding { name, logo_url?, primary? }`
- `controller { name, cnpj?, dpo_email?, dpo_name?, contact_channel?, privacy_url?, terms_url?, support_url? }`
- `maps { provider?, browser_key?, fallback_tiles? { light, dark } }`
- `source { url?, version?, commit? }` -> normalizado como `app { name, version?, commit?, source_url }`
- `aviso { versao, hash, retencao? }` (versão validada pelo Jurídico em 26/12/2026)
- `api_base` (sempre vazio = same-origin) e `fixture` (só vale em `__DEV__`)

Sem controlador configurado, o rodapé mostra "Controlador não configurado pela
instalação" — nunca inventa controlador/DPO. Links só são renderizados se forem
`http(s)`. A marca do tenant vira `setRuntimeBranding(...)` antes do primeiro
render (tema/tokens do Navigator).

## Jornadas N1 (PR-B)

Divisão em drafts no fork: o PR-B1 (#14, branch `feat/motorista-pr-b1-rodape`)
entrega o rodapé AGPL único com contraste claro/escuro; o PR-B2 (#13, branch
`feat/motorista-pr-b-n1`) empilha as jornadas N1 sobre o PR-B1, mantendo o PR
#12 congelado em `65c0dd26`.

- **Ciência de aviso:** no primeiro login por sessão, `NoticeGate` mostra o
  contexto do controlador/DPO, a retenção técnica e os links de privacidade/termos
  e envia `POST /api/v1/expedicao/motorista-app/avisos/ciencia` com
  `{ versao, hash, ocorrido_em }` e `Idempotency-Key`. É ciência técnica, não
  consentimento. O ack local fica em `sessionStorage` por motorista/versão/hash e
  é limpo no logout/encerramento de sessão.
- **Turno e Minhas entregas:** `GET drivers/:driverId/manifests` alimenta a carga
  ativa (em rota tem prioridade; montando aparece quando não há rota) e as abas
  Ativas/Histórico, com progresso, pendentes, paradas e veículo.
- **Detalhe, rota e paradas:** `GET manifests/:id` + `GET manifests/:id/route`;
  mapa esquemático em SVG da geometria salva (sem tiles externos), paradas
  numeradas com endereço/itens/pedidos e histórico de pedidos finalizados.
- **Versão publicada (CAS/409):** `POST manifests/:id/route/confirm` envia
  `{ versao: manifest.revision }` com `Idempotency-Key`; se a transportadora
  publicar outra versão, o BFF responde 409 `state_conflict`, o app atualiza
  carga/rota e pede nova confirmação.
- **Cheguei:** `PATCH manifest-stops/:stopId` com `{ status: "arrived", ocorrido_em }`.
- **Entregue:** `POST orders/:orderId/update-activity` `{ activity: "entregue" }`;
  foto é opcional e só online: o arquivo é reduzido para até 1600 px e
  re-codificado em JPEG no canvas (remove EXIF/GPS), enviado em base64 sem data
  URI em `POST orders/:orderId/capture-photo`, e o `proof_id` vai na atividade.
  Sem foto, a entrega entra na fila offline se faltar sinal.
- **Devolver / Não entregue:** `POST orders/:orderId/fail` (devolução) e
  `POST orders/:orderId/update-activity` `{ activity: "devolvido", motivo }`
  (não entregue), ambos com um dos **6 motivos** do Nexus
  (`cliente_ausente`, `endereco_incorreto`, `recusado`,
  `estabelecimento_fechado`, `problema_no_pedido`, `outro`).
- **Histórico:** filtro de cargas concluídas em Minhas entregas e pedidos
  finalizados dentro da parada; nada de ação em carga fora de `em_rota` (o BFF
  também responde 409).
- **Fila offline:** `src/v3/nexus/offlineQueue.ts` guarda em `localStorage`
  mutações sem foto com a mesma `Idempotency-Key` desde o enfileiramento,
  envia em ordem, pausa em 401/403 preservando os itens do mesmo motorista,
  marca 4xx permanentes como falha e oferece retry/remover no `QueuePanel`.
  Itens de outro motorista (`stranded`) não são enviados. Logout limpa a fila.
- **GPS só em rota:** `GpsControl` só aparece no detalhe de carga `em_rota`,
  exige ativação explícita, usa `watchPosition` com o app aberto (sem segundo
  plano), para ao sair/trocar de carga/ocultar a aba e envia amostras para
  `POST drivers/:driverId/track` com `shipment_id` da carga ativa e
  `Idempotency-Key` (também entram na fila se faltar sinal).
- **Rodapé AGPL:** um único link literal "Código-fonte (AGPL)" no `LegalFooter`
  (o fallback estático de pré-boot `#boot-source` não é fixo e é removido no
  primeiro frame do React); `#root` e `.nexus-app` usam os tokens de tema, com
  contraste AA no claro e no escuro.

## Contrato BFF do motorista (D-24 / #1393)

| Uso | Caminho |
|---|---|
| Config público | `GET /api/v1/expedicao/motorista-app/config` |
| Login | `POST /api/v1/expedicao/motorista-app/drivers/login` |
| Logout | `POST /api/v1/expedicao/motorista-app/drivers/logout` |
| Motorista/org | `GET /api/v1/expedicao/motorista-app/drivers/me` |
| Ciência de aviso | `POST /api/v1/expedicao/motorista-app/avisos/ciencia` |
| Minhas cargas | `GET /api/v1/expedicao/motorista-app/drivers/:driverId/manifests` |
| Detalhe / rota | `GET /api/v1/expedicao/motorista-app/manifests/:id`, `.../:id/route` |
| Confirmar versão | `POST /api/v1/expedicao/motorista-app/manifests/:id/route/confirm` |
| Cheguei | `PATCH /api/v1/expedicao/motorista-app/manifest-stops/:stopId` |
| Pedido | `GET orders`, `GET orders/:orderId`, `POST .../update-activity`, `POST .../fail`, `POST .../capture-photo`, `GET .../proofs` |
| GPS em rota | `POST /api/v1/expedicao/motorista-app/drivers/:driverId/track` |

O login envia `{ email, password }` e recebe `{ data: { token, token_type, expires_at, driver, organization } }`;
login válido responde 201. O bearer `ndm_` vai só no header Authorization e vive
em memória/`sessionStorage` do app.

A fixture `src/v3/nexus/fixture.ts` responde os mesmos caminhos atrás do mesmo
fetch, **somente** quando `config.fixture === true` e `__DEV__` (produção força
`fixture=false`); dados sintéticos.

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

## Privacidade e limites do PR-B

- A credencial `ndm_` vive só em memória e `sessionStorage`
  (`nexus.motorista.credencial.v1`); nunca `localStorage`, cookie, URL/query ou
  log. Sem refresh silencioso: expirou (expires_at) ou o BFF respondeu 401/403,
  a credencial sai e o app volta ao login com aviso.
- A fila offline usa `localStorage` (`nexus.motorista.fila.v1`) só com método,
  caminho, corpo operacional (sem token/segredo), label, tentativas e ownerId
  (driver id do token). É limpa no logout; em 401/403 fica pausada e escopada ao
  mesmo motorista.
- Logout limpa credencial, fila, caches de resposta, `orderStore`,
  `manifestStore` e os acks locais de aviso.
- Não medido no PR-B: iPhone físico/Safari real; capturas 390x844 e 1440x900
  claro/escuro e execução de build/testes ficam para a janela liberada pelo CTO
  (pós-G2); staging real depende do merge/deploy do #1393; o `capture-photo` do
  servidor ainda não reaplica a limpeza de EXIF/GPS (hardening declarado no
  contrato do Nexus; o cliente já remove).
- Testes upstream fora do recorte focado (`src/v3/nexus`) não foram
  reexecutados após a poda da árvore v2.

## Publicação no staging (b8) sem tocar produção

O artefato é a build estática de `dist/` ou a imagem Docker construída pelo
`Dockerfile` (`caddy:2.10-alpine`, porta `8080`, rede interna do staging, sem
egress). O `deploy/Caddyfile` já serve `/motorista/` com CSP/headers e fallback
SPA; `GET /motorista` redireciona 308 para `/motorista/`.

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
3. **Rotas BFF na main do Nexus:** o app chama
   `/api/v1/expedicao/motorista-app/**` (PR #1393). O prefixo exige o merge do
   #1393 e o deploy correspondente no Nexus antes das jornadas N1 funcionarem de
   ponta a ponta; nenhum shim de Caddy é necessário e `/api/v1/**` continua indo
   para `app:3000`.
4. **Login sintético (Supabase Auth):** o app envia `{ email, password }` para
   `POST /api/v1/expedicao/motorista-app/drivers/login`; qualquer usuário
   sintético `.invalid` com senha no Supabase Auth, `user_organizations.role =
   'motorista'`, vínculo ativo em `fleet_drivers` e organização ativa funciona,
   sem MFA. Refs no `runner.env` do b8 (arquivo 0600, fora de Shared/chat):
   `G2_DRV05_APP_URL=http://127.0.0.1:8089/motorista/`,
   `G2_DRV05_LOGIN_EMAIL`, `G2_DRV05_LOGIN_PASSWORD`.
5. **Data-testids preservados:** `login-email`, `login-password`,
   `login-submit`, `login-error`, `nexus-home`. O inspetor ADV-DRV-05 mede
   `nexus-home` após o login e 0 tokens `flb_*` em storage/logs; a credencial
   `ndm_` fica só em memória/`sessionStorage`.
