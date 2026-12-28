# nexus-motorista — app do motorista (Nexus)

App web do motorista do Nexus, refeito do zero sobre a base limpa do
**Fleetbase Navigator v3.0.10** (`b928bfbf44c870980f29a160226705d46b0c1fcd`),
distribuído em `/motorista/` na mesma origem do Nexus e falando **somente** com o
BFF `/api/v1/motorista-app/**`.

- **Licença:** GNU Affero General Public License v3.0 ou posterior (AGPL-3.0-or-later) — [LICENSE.md](LICENSE.md).
- **Código-fonte (AGPL):** https://github.com/spiesdan/nexus-motorista (link também visível no app, sem login).
- **Atribuição e mudanças:** [NOTICE](NOTICE), [UPSTREAM.md](UPSTREAM.md), [MODIFICATIONS.md](MODIFICATIONS.md), [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES), [docs/licencas.md](docs/licencas.md), [docs/modificacoes-nexus.md](docs/modificacoes-nexus.md).
- **Este repositório é AGPL e isolado:** nenhum arquivo, asset ou dependência deste fork entra em `spiesdan/nexus` (MIT).

## Estado desta fatia (PR-A — base limpa + shell mínimo)

- Branch `feat/base-limpa-navigator-v3.0.10` parte de `31b7695` (árvore idêntica ao upstream v3.0.10, com o import scrub documentado em `UPSTREAM.md`). A `main` antiga (`fd0fa9e2`, N1 legado) fica só em `legado/n1-20261226` / tag `legado-n1-20261226`.
- Árvore web-only: sem `android/`, `ios/`, `.bundle`, assets de loja, workflows herdados; árvore v2 removida.
- Shell mínimo Nexus em `src/v3/nexus/**`: login do motorista via BFF da main do Nexus (`/api/v1/motorista-app/{config,drivers/login,drivers/me,drivers/logout}`), `ndm_` só em memória/`sessionStorage`, white-label e LGPD vindos do config público, oferta "Código-fonte (AGPL)" visível sem login.
- Adapter BFF em `src/v3/api/NavigatorAdapter.ts` (envelope `{data}/{error}`, same-origin, `credentials: 'omit'`, `cache: 'no-store'`, 401/403 pausam a fila) e fila em `src/v3/api/queue.ts`.
- **PR-B (próximo):** jornadas N1 (home/turno, Minhas entregas, rota/paradas, confirmação de versão publicada, Cheguei, Entregar/Devolver com 6 motivos, Não entregue, comprovante por foto opcional, ciência de aviso, fila offline visível/retry, GPS só em rota) atrás do mesmo adapter, com fixture determinística em desenvolvimento.

## Desenvolvimento

Requisitos: Node 22, Corepack e Yarn 3.6.4.

```bash
corepack enable && corepack prepare yarn@3.6.4 --activate
yarn install --immutable
yarn typecheck
yarn lint
yarn test --ci --runInBand src/v3/nexus
yarn web:build --env publicPath=/motorista/
node scripts/check:secrets # não existe assim; use os três abaixo
node scripts/check-secrets.mjs
node scripts/check-licenses.mjs
node scripts/check-brand.mjs
```

Saída em `dist/`, sem source maps. O `Dockerfile` gera a imagem estática servida pelo `deploy/Caddyfile` com CSP/headers; **sem publish, tag ou release nesta fatia**.

Detalhes de build, runtime config, privacidade e limites: [docs/web.md](docs/web.md).
