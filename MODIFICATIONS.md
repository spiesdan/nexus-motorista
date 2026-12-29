# Modifications

AGPL-3.0-or-later requires the modified version's source and a notice of
modifications. This file lists the changes made by the Nexus project on top of
the upstream base.

## Base

- Upstream: fleetbase/navigator-app
- Tag: v3.0.10
- Upstream commit: b928bfbf44c870980f29a160226705d46b0c1fcd
- Clean base in this fork (import scrub, same tree): 31b7695

## Nexus modifications (PR-A — base limpa v3.0.10)

- **Árvore enxuta web-only:** removidos `android/`, `ios/`, `.bundle`, `store-assets/`, `.maestro/`, `Gemfile*`, arquivos de build nativo (Metro/Buck/Flow/app.json, entradas nativas) e a árvore v2 (`src/components`, `src/contexts`, `src/hooks`, `src/layouts`, `src/navigation`, `src/screens`, `src/services`, `src/constants`, entradas `App.tsx`/`App.v2.tsx`/`App.v3.tsx` e testes v2). Workflows herdados do upstream removidos.
- **Host web Nexus (`index.web.tsx`, `App.web.tsx`, `src/v3/nexus/**`, `src/v3/nexus/nexus.css`):** shell mínimo same-origin `/motorista/` com login do motorista via BFF (`/api/v1/motorista-app/drivers/login`), credencial `ndm_` só em memória/`sessionStorage`, white-label e LGPD vindos do config público (`src/v3/config/runtime.ts`), link literal "Código-fonte (AGPL)" visível sem login (HTML inicial e rodapé), fixture determinística atrás do mesmo caminho (somente dev/teste).
- **Adapter BFF (`src/v3/api/NavigatorAdapter.ts`, `src/v3/api/queue.ts`):** base same-origin `/api/v1/motorista-app/**` (host padrão vazio), envelope Nexus `{data}/{error}` desempacotado, `credentials: 'omit'`, `cache: 'no-store'`, zero URL absoluta externa; 401/403 pausam a fila e mantêm itens pendentes escopados ao mesmo motorista.
- **Sem marca visível:** traduções (7 locales), tela de conexão self-hosted, tela de abertura (LaunchCurtain), defaults de branding e URL de versão neutralizados; preset padrão renomeado de `fleetbase` para `standard`; título/favicon/HTML inicial neutros. Atribuição Fleetbase mantida só em LICENSE/NOTICE/UPSTREAM/MODIFICATIONS/THIRD_PARTY_NOTICES/docs.
- **Build web (`webpack.config.js`):** `publicPath=/motorista/`, sem source maps em produção, allowlist pública de env sem chaves/URLs Fleetbase, sem favicon de terceiros; `index.html` sem splash/logo herdado e com oferta AGPL estática.
- **Pacote e CI:** `package.json` renomeado para `nexus-motorista-app`, Yarn 3.6.4, scripts web/checks; removida dependência nativa `react-native-nitro-sound` (sem uso no web) e CLIs nativos; CI próprio `.github/workflows/ci.yml` com actions pinadas por SHA (secret/license/brand scan + install imutável + typecheck + lint + test + web:build + scans do dist), sem publish.
- **Deploy estático:** `Dockerfile` multi-stage (build → Caddy), `deploy/Caddyfile` com CSP estrita (sem `unsafe-eval`, `connect-src 'self'`, `frame-ancestors 'none'`, XCTO, Referrer-Policy, Permissions-Policy), cache `no-store` no HTML e `immutable` só em assets com hash; sem CORS aberto.
- **Documentação:** `README.md`, `UPSTREAM.md`, `NOTICE`, `THIRD_PARTY_NOTICES`, `MODIFICATIONS.md`, `docs/web.md`, `docs/licencas.md`, `docs/modificacoes-nexus.md`, `.env.example` sem segredos.

## Nexus modifications (PR-B — jornadas N1 e rodapé)

- **BFF do motorista (`/api/v1/expedicao/motorista-app/**`, PR #1393):** endpoints, runtime config, cliente HTTP (`src/v3/nexus/api.ts`, `endpoints.ts`, `contract.ts`) e fixture determinística migrados para o novo prefixo; envelope `{data}/{error}`, `credentials: 'omit'`, `cache: 'no-store'` e `Idempotency-Key` em toda mutação.
- **Telas N1 (`src/v3/nexus/**`):** Turno, Minhas entregas (Ativas/Histórico), detalhe da carga com rota/paradas em SVG, confirmação de versão publicada CAS/409, parada com Cheguei, Entregue (foto opcional online re-codificada em JPEG até 1600 px sem EXIF/GPS), Devolver e Não entregue com os 6 motivos do Nexus, ciência de aviso do primeiro login, fila offline durável por motorista com retry idempotente e GPS somente em carga `em_rota` com ativação explícita e sem segundo plano.
- **Rodapé AGPL:** um único link "Código-fonte (AGPL)" no rodapé React; fallback `#boot-source` de pré-boot não é mais fixo e é removido no primeiro frame; `#root`, `.nexus-app` e `.nexus-legal` usam tokens de tema com contraste AA claro/escuro.
- **Privacidade:** credencial `ndm_` só em memória/`sessionStorage`; fila offline em `localStorage` sem token/segredo, escopada por driver e limpa no logout; ack local de aviso em `sessionStorage` limpo no logout/encerramento; caches e stores limpos na saída.
- **Testes e docs:** testes focados em `src/v3/nexus/__tests__/` (fixture/contrato, cliente HTTP, fila offline, ciência de aviso, rodapé/regressão visual) e `docs/web.md`, `README.md`, `docs/modificacoes-nexus.md` atualizados. Build, typecheck/lint e capturas ficam para a janela liberada após o G2.

## Diff stat da base limpa até este head

Resumo de `git diff 31b7695..HEAD --stat` (estado no PR-A, antes do commit que atualiza este arquivo): `511 files changed, 2561 insertions(+), 40340 deletions(-)`.
A lista completa de arquivos e o stat são anexados no PR #12 e reproduzíveis com `git diff 31b7695..HEAD --stat`.

## Escopo de lint e typecheck

- `yarn lint` roda ESLint sobre a superfície Nexus e o transporte BFF; a árvore v3 herdada do upstream tem erros de lint pré-existentes (hooks condicionais, `no-undef` em scripts web, `jest` sem global no `jest.setup.js`).
- `yarn typecheck` usa `tsconfig.nexus.json` pelo mesmo motivo: o upstream v3 não mantinha a árvore `src/v3` sem erros de TypeScript.

## Transporte sem SDK externo

- `src/v3/api/NavigatorAdapter.ts` não herda mais do `BrowserAdapter` do `@fleetbase/sdk`: o bundle do shell não carrega `https://api.fleetbase.io` nem strings do SDK; o transporte é sempre same-origin `/api/v1/motorista-app/**` (base padrão do app é o BFF do motorista já na main do Nexus).
