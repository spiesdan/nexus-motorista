# nexus-motorista — app nativo do motorista (Nexus)

Base do aplicativo **nativo Android + iOS** do motorista do Nexus, refeita sobre a
árvore upstream v3.0.10 (`b928bfbf44c870980f29a160226705d46b0c1fcd`,
árvore equivalente neste fork em `31b7695`; atribuição e licença em
`LICENSE.md`/`NOTICE`/`UPSTREAM.md`), com identidade white-label Nexus e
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
- **Android standalone:** `assembleDebug` embute o JS bundle (`assets/index.android.bundle`), sem cleartext
  (`network_security_config` e manifesto mesclado sem `usesCleartextTraffic`) e com poda de permissões herdadas
  (só INTERNET, ACCESS_NETWORK_STATE, localização fina/aproximada, CAMERA e POST_NOTIFICATIONS).
- **Componentes exportados (hardening):** `TSLocationManagerActivity` (activity transitória de diálogos de
  localização, sem intent-filter) e `FcmInstanceIdListenerService` (serviço FCM do `react-native-notifications`)
  vinham `exported=true` sem `android:permission` nas libs; o `AndroidManifest.xml` do app força
  `android:exported="false"` via `tools:replace`, mantendo os componentes e os intent-filters do FCM (a doc do
  `FirebaseMessagingService` recomenda `exported=false` com `MESSAGING_EVENT`). O gate `scripts/check-android-exported.mjs`
  roda no manifesto mesclado (`android-exported-check.txt` no artifact): só `MainActivity` (launcher) e componentes
  com `android:permission` podem ficar exportados.
- **Rede/BFF (E1):** `NEXUS_BFF_ORIGIN` é a única origem HTTPS aceita no build; o cliente monta
  `/api/v1/expedicao/motorista-app/**` e rejeita host/rota fora do prefixo. Vazio = app inicia sem rede
  (sem default externo). `@fleetbase/sdk` é patchado via `yarn patch` (host explícito/fail-closed);
  fluxos self-hosted/link-instance/deep link `configure` e telas legadas foram removidos, e chaves antigas
  de storage são limpas no boot. A tela Ajuda traz "Sobre e licenças" com a atribuição AGPL e
  "Código-fonte (AGPL)".
- **Artefatos são instaláveis apenas para teste** (APK debug por sideload; IPA assinado para iPhone real via xtool).
  **Sem App Store Connect/TestFlight, Google Play Console, lojas, tag, release ou deploy.**
  O APK de teste é **debug** (`debuggable=true`, assinado com certificado de debug e `debug-overrides` confiando CAs
  do usuário) — aceito conscientemente para sideload de teste; a futura build de sideload de produção/release exigirá
  `debuggable=false`, assinatura própria e remoção desse `debug-overrides` (não é bloqueio desta base).
- **Integridade dos artefatos:** `android-apk.sha256` e `ios-ipa.sha256` usam caminho relativo (basename)
  ao diretório extraído do artifact; `sha256sum -c android-apk.sha256` / `sha256sum -c ios-ipa.sha256`
  validam o binário no mesmo diretório.

### Insumos iOS (7 + token opcional) — secrets do dono/DevOps, nunca no repo/PR/log/artefato

1. `XCODE_XIP_URL` — URL https privada de leitura do Xcode.xip 27.3 (presigned de longa duração, ou asset de release do GitHub, ex. `https://api.github.com/repos/spiesdan/nexus-ios-inputs/releases/assets/<id>`). Aceita também URL direta de bucket público.
2. `XCODE_XIP_SHA256` — sha256 esperado do Xcode.xip; o CI baixa com `curl -fL --proto '=https' --tlsv1.2`
   (URL e token passados por stdin via `-K -`, fora do argv), confere o hash (falha explícita se divergir),
   cacheia com `actions/cache` (`key: xcode-<sha256>`) e remove o `.xip` do runner após a extração.
   Esses dois secrets ficam no `env` apenas dos steps que baixam/verificam o `.xip` (nunca no job inteiro,
   nem em `yarn install`/`bundle install`/`pod install`).
   **`XCODE_XIP_TOKEN` (opcional, 8º secret):** para asset em repo privado do GitHub, o step de download envia
   `Authorization: Bearer <token>` + `Accept: application/octet-stream` via `-K -`; o token só é enviado a hosts
   `api.github.com`/`github.com` por https (nunca a URL direta de bucket pré-assinado). URL e token não são ecoados.
   Antes do upload, `ios-xtool-logs` passa por redação dos valores de secret (7 insumos + `XCODE_XIP_TOKEN`, quando
   existirem) e de blocos de chave privada em `ci-out/*.log`; o upload do artifact só roda se a redação concluir com sucesso,
   pois o artifact não é mascarado pelo runner.
3. `APPLE_API_KEY_P8_BASE64` — chave `.p8` da App Store Connect API Key em base64.
4. `APPLE_API_KEY_ID` — Key ID da API Key.
5. `APPLE_API_ISSUER_ID` — Issuer ID da API Key.
6. `IOS_TEST_DEVICE_UDID` — UDID do iPhone real de teste (mascarado em logs/relatórios; instalação é passo manual do dono via `xtool install`/usbmuxd).
7. `IOS_TEST_DEVICE_NAME` — nome do iPhone de teste.

Fluxo quando os 7 existem: `xtool auth login --mode key` (stdin, sem eco) → `xtool xcode install <Xcode.xip>` →
`xtool dev build --ipa --sign --configuration release` em `ios/` → artifact `nexus-motorista-ios-<sha>-signed.ipa` + `ios-ipa.sha256`
(checksum com basename relativo, gerado e conferido com `sha256sum -c` dentro de `ci-out/`).
Sem os insumos, o job iOS termina vermelho explícito com `BLOQUEADO_INSUMO: falta Xcode.xip do dono (e Apple ID/UDID para IPA assinado)`
e nenhum IPA/artefato é publicado. O shim de `xcodebuild -version`/`command -v ccache` é só de preflight do `pod install`, não compila nem assina.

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
