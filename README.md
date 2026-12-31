# nexus-motorista — app nativo do motorista (Nexus)

Base do aplicativo **nativo Android + iOS** do motorista do Nexus, refeita sobre a
base limpa do **Fleetbase Navigator v3.0.10** (`b928bfbf44c870980f29a160226705d46b0c1fcd`,
árvore equivalente neste fork em `31b7695`), com identidade white-label Nexus e
o BFF previsto em `/api/v1/expedicao/motorista-app/**` (endpoints faltantes entram
em PRs próprios no `spiesdan/nexus`).

- **Licença:** GNU Affero General Public License v3.0 ou posterior (AGPL-3.0-or-later) — [LICENSE.md](LICENSE.md).
- **Código-fonte (AGPL):** https://github.com/spiesdan/nexus-motorista
- **Atribuição e mudanças:** [NOTICE](NOTICE), [UPSTREAM.md](UPSTREAM.md), [MODIFICATIONS.md](MODIFICATIONS.md), [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES), [docs/licencas.md](docs/licencas.md), [docs/modificacoes-nexus.md](docs/modificacoes-nexus.md).
- **Isolamento:** este repositório é AGPL e nenhum arquivo, asset ou dependência dele entra em `spiesdan/nexus` (MIT).

## Estado da base (P5 — `feat/p5-nativo-base`)

- Branch nativa parte de `31b7695` (upstream v3.0.10 com scrub histórico do token Mapbox documentado em `UPSTREAM.md`).
- `android/` e `ios/` restaurados e limpos: `applicationId`/bundle id `br.com.nexus.motorista`,
  app **Nexus Motorista**, deep link `nexusmotorista`, zero segredo/config de terceiro no repo
  (`google-services.json`, `GoogleService-Info.plist`, keystore de debug e `.env` fora do git).
- Build mínimo: Android `./gradlew assembleDebug` (compileSdk/target 36, buildTools 36.0.0,
  NDK 27.1.12297006, Gradle 8.13, RN 0.86.3, minSdk 24) em runner Linux; iOS via **xtool 2.0.0-beta.6**
  em runner Linux (CocoaPods >= 1.16, Ruby >= 3.1), condicionado a Xcode.xip/Apple Developer Program do dono.
- Fora do primeiro build por decisão (P5/D-24): OTP/SMS, signup público, self-hosted/link de instância,
  login social (Google/Apple), troca de organização e extensões de terceiros. A árvore v3 permanece;
  os fluxos fora de escopo estão neutralizados no pré-login e o backend será ligado ao BFF Nexus nos próximos PRs.
- **Sem build nativo local** (máquina de 8 GB): builds rodam só no CI Linux (`.github/workflows/ci.yml`).
  O job iOS roda até o limite de insumos e registra o bloqueio de Xcode.xip/Apple; não é declarado verde sem o insumo.

## Desenvolvimento local (JS)

Requisitos: Node 22, Corepack e Yarn 3.6.4.

```bash
corepack enable && corepack prepare yarn@3.6.4 --activate
yarn install --immutable
yarn typecheck
yarn lint
yarn test --ci --runInBand
node scripts/check-secrets.mjs
node scripts/check-licenses.mjs
node scripts/check-brand.mjs
```

Identidade e configuração pública: copie `.env.example` para `.env` (nunca commite `.env`).
Chaves de mapas, push, assinatura e Sentry entram por secret/variável no CI ou cofre do dono.

## Evidência e limites

Plano e inventário de módulos: `Shared/nexus-expedicao/gates/p5-nativo-plano-inventario-20261231.md`.
Guia de Design: `Shared/nexus-expedicao/gates/p5-guia-design-nativo-mobile-20261231.md`.
O PR desta base é **draft** e não faz merge, tag, release ou deploy.
