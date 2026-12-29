# nexus-motorista — app do motorista (Nexus)

App web do motorista do Nexus, refeito do zero sobre a base limpa do
**Fleetbase Navigator v3.0.10** (`b928bfbf44c870980f29a160226705d46b0c1fcd`),
distribuído em `/motorista/` na mesma origem do Nexus e falando **somente** com o
BFF `/api/v1/expedicao/motorista-app/**` (PR #1393).

- **Licença:** GNU Affero General Public License v3.0 ou posterior (AGPL-3.0-or-later) — [LICENSE.md](LICENSE.md).
- **Código-fonte (AGPL):** https://github.com/spiesdan/nexus-motorista (link também visível no app, sem login).
- **Atribuição e mudanças:** [NOTICE](NOTICE), [UPSTREAM.md](UPSTREAM.md), [MODIFICATIONS.md](MODIFICATIONS.md), [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES), [docs/licencas.md](docs/licencas.md), [docs/modificacoes-nexus.md](docs/modificacoes-nexus.md).
- **Este repositório é AGPL e isolado:** nenhum arquivo, asset ou dependência deste fork entra em `spiesdan/nexus` (MIT).

## Estado desta fatia (PR-B — jornadas N1 sobre o shell mínimo)

- Base: branch `feat/motorista-pr-b-n1` parte de `feat/base-limpa-navigator-v3.0.10` (`65c0dd26`, PR #12), que parte de `31b7695` (árvore idêntica ao upstream v3.0.10, com o import scrub documentado em `UPSTREAM.md`). A `main` antiga (`fd0fa9e2`, N1 legado) fica só em `legado/n1-20261226` / tag `legado-n1-20261226`.
- Árvore web-only: sem `android/`, `ios/`, `.bundle`, assets de loja, workflows herdados; árvore v2 removida.
- App Nexus em `src/v3/nexus/**` falando somente o BFF do motorista em `/api/v1/expedicao/motorista-app/**` (PR #1393): login `ndm_` só em memória/`sessionStorage`, white-label/LGPD pelo config público, ciência de aviso com versão+hash+data/hora.
- Jornadas N1: Turno, Minhas entregas com Ativas/Histórico, detalhe da carga com rota/paradas em SVG, confirmação de versão publicada (CAS/409), Cheguei, Entregue com foto opcional online (re-codificada sem EXIF/GPS), Devolver e Não entregue com os 6 motivos do Nexus, fila offline durável com retry idempotente e GPS somente em carga `em_rota`.
- Rodapé AGPL único e legível nos temas claro/escuro (fallback `#boot-source` não é fixo e some no primeiro frame; `#root` pinta o tema).
- Fixture determinística em `src/v3/nexus/fixture.ts` cobre todo o contrato N1 em desenvolvimento/testes (produção força `fixture=false`).
- **Fora desta fase (aguardando liberação do CTO):** build web, testes/typecheck/lint no host e capturas 390x844/1440x900 claro/escuro.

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
