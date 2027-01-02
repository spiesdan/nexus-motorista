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
  em runner Linux (CocoaPods >= 1.16, Ruby >= 3.1), condicionado apenas ao Xcode.xip do dono
  (`XCODE_XIP_URL` + `XCODE_XIP_SHA256`); gera **IPA não assinado** para uso pessoal não comercial
  (sem App Store/TestFlight/Programa Apple Developer pago).
- Fora do primeiro build por decisão (P5/D-24): OTP/SMS, signup público, self-hosted/link de instância,
  login social (Google/Apple), troca de organização e extensões de terceiros. A árvore v3 permanece;
  os fluxos fora de escopo estão neutralizados no pré-login e o backend será ligado ao BFF Nexus nos próximos PRs.
- **Sem build nativo local** (máquina de 8 GB): builds rodam só no CI Linux (`.github/workflows/ci.yml`).
  O job iOS exige apenas o Xcode.xip do dono e registra `BLOQUEADO_INSUMO` sem ele; não é declarado verde sem o IPA.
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
- **Artefatos são instaláveis apenas para teste** (APK debug por sideload; **IPA não assinado** gerado pelo xtool
  para **uso pessoal não comercial**). **Sem App Store Connect/TestFlight, Google Play Console, Programa Apple
  Developer pago, lojas, tag, release ou deploy.**
  O IPA sai **não assinado**: a assinatura/instalação no iPhone é passo local do dono com Apple ID gratuito via
  xtool (modo password: Apple ID + senha + 2FA; validade 7 dias, re-assinar depois) ou certificado/adhoc próprio,
  se houver — ver "Assinatura e instalação locais" abaixo. Nenhum Apple ID, senha, UDID ou chave entra no CI,
  repo, PR, log ou artefato.
  O APK de teste é **debug** (`debuggable=true`, assinado com certificado de debug e `debug-overrides` confiando CAs
  do usuário) — aceito conscientemente para sideload de teste; a futura build de sideload de produção/release exigirá
  `debuggable=false`, assinatura própria e remoção desse `debug-overrides` (não é bloqueio desta base).
- **Integridade dos artefatos:** `android-apk.sha256` e `ios-ipa.sha256` usam caminho relativo (basename)
  ao diretório extraído do artifact; `sha256sum -c android-apk.sha256` / `sha256sum -c ios-ipa.sha256`
  validam o binário no mesmo diretório.

### Insumos iOS (2 obrigatórios + token opcional) — secrets do dono/DevOps, nunca no repo/PR/log/artefato

1. `XCODE_XIP_URL` — URL https privada de leitura do Xcode.xip 27.3 (presigned de longa duração, ou asset de release do GitHub, ex. `https://api.github.com/repos/spiesdan/nexus-ios-inputs/releases/assets/<id>`). Aceita também URL direta de bucket público.
2. `XCODE_XIP_SHA256` — sha256 esperado do Xcode.xip; o CI baixa com `curl -fL --proto '=https' --tlsv1.2`
   (URL e token passados por stdin via `-K -`, fora do argv), confere o hash (falha explícita se divergir),
   cacheia com `actions/cache` (`key: xcode-<sha256>`) e remove o `.xip` do runner após a extração.
   Esses dois secrets ficam no `env` apenas dos steps que baixam/verificam o `.xip` (nunca no job inteiro,
   nem em `yarn install`/`bundle install`/`pod install`).
   **`XCODE_XIP_TOKEN` (opcional):** para asset em repo privado do GitHub, o step de download envia
   `Authorization: Bearer <token>` + `Accept: application/octet-stream` via `-K -`; o token só é enviado a hosts
   `api.github.com`/`github.com` por https (nunca a URL direta de bucket pré-assinado). URL e token não são ecoados.

`APPLE_API_KEY_ID`, `APPLE_API_ISSUER_ID`, `APPLE_API_KEY_P8_BASE64`, `IOS_TEST_DEVICE_UDID` e
`IOS_TEST_DEVICE_NAME` **não são exigidos** pelo CI nem pelo gate — o job não fica vermelho nem
`BLOQUEADO_INSUMO` por causa deles (não há App Store Connect API key/Programa pago no fluxo). Se o dono
tiver algum cadastrado, ele entra apenas na redação de `ci-out/*.log` (incluindo base64/PEM) antes do upload.

Fluxo quando `XCODE_XIP_URL` + `XCODE_XIP_SHA256` existem: `pod install` (com shim de preflight) →
`scripts/normalize-pods-pbxproj.rb` (remove o token de visibilidade `Project` dos `.pbxproj` gerados pelo CocoaPods,
equivalente à visibilidade padrão de header, porque o XcodeProj 9.17.6 do xtool 2.0.0-beta.6 não o reconhece; log em
`ios-pods-pbxproj-normalize.log` e falha explícita em qualquer outro token desconhecido) → `xtool xcode install <Xcode.xip>` →
`xtool dev build --ipa --configuration release` em `ios/` (**sem `--sign`**) → artifact
`nexus-motorista-ios-<sha>-unsigned.ipa` + `ios-ipa.sha256` (basename relativo, gerado e conferido com
`sha256sum -c` dentro de `ci-out/`). O IPA sai **não assinado**. Antes do upload, `ios-xtool-logs` passa por
redação dos valores de secret (XIP + `XCODE_XIP_TOKEN` + eventuais Apple/UDID) e de blocos de chave privada em
`ci-out/*.log`; o upload do artifact só roda se a redação concluir com sucesso, pois o artifact não é mascarado
pelo runner.

Sem `XCODE_XIP_URL`/`XCODE_XIP_SHA256`, o job iOS termina vermelho explícito com
`BLOQUEADO_INSUMO: falta Xcode.xip do dono (XCODE_XIP_URL + XCODE_XIP_SHA256)` e nenhum IPA/artefato é publicado.
O shim de `xcodebuild -version`/`command -v ccache` é só de preflight do `pod install`, não compila nem assina.

### Assinatura e instalação locais (uso pessoal não comercial — passo do dono)

**Compatibilidade xtool 2.0.0-beta.6 / Xcode 27.3 (CI Linux):** o xtool não emula `ibtool`, então os
storyboards `LaunchScreen.storyboard`/`BootSplash.storyboard` foram retirados do target (o launch usa
`UILaunchScreen` no `Info.plist` com `UIColorName=BootSplashColor`, colorset `#04060B` em `Images.xcassets`
igual ao fundo sólido da `BootSplashBackground`, para não haver flash de cor antes da `LaunchCurtain` do JS;
o `AppDelegate` não injeta mais o storyboard nativo do RNBootSplash). O `Podfile` eleva o `IPHONEOS_DEPLOYMENT_TARGET` dos pods para `15.1`
(piso do app; o Xcode 27.3 só aceita de 15.0 a 27.3.x) e o `normalize-pods-pbxproj.rb` falha se sobrar target
abaixo de 15.0. O `HERMES_CLI_PATH` dos xcconfigs do CocoaPods (que aponta para `hermesc/osx-bin/hermesc`, binário
Mach-O) é trocado no runner Linux para `hermesc/linux64-bin/hermesc` (ELF do mesmo pacote `hermes-compiler`);
em falha do `xtool dev build`, o workflow roda um retry `--verbose` e sobe só o extrato de diagnóstico em
`ios-xtool-build-diagnostico.log` (o modo normal do xtool omite saída de tarefas). No runner Linux o `/bin/sh`
é apontado para `bash` antes do `pod install` (`sh-bash.log`), porque scripts do CocoaPods/RN usam bashisms
(`set -o pipefail`, `source`) que o `dash` não aceita; no macOS `/bin/sh` já é bash. A ferramenta `copypng` da
Apple não existe no xtool Linux (a tarefa `CopyPNGFile` falha com `unable to spawn process 'copypng'`); o job
instala shims em `PATH` para `copypng` (exige PNG válido, copia os bytes idênticos e ignora `-compress` e
`-strip-PNG-text`) e para `ditto` (alguns scripts de pods, como o `Copy generated compatibility header` do
`PromisesSwift`, chamam `ditto` sem `set -e`; sem o shim o modulemap fica só com o submodule Swift e quebra a
compilação de módulos Objective-C que importam `PromisesSwift`). O script `Pods-NavigatorApp-frameworks.sh`
gerado pelo CocoaPods chama o caminho absoluto `/usr/bin/codesign` do macOS para assinar ad-hoc os frameworks
embutidos; no Linux do xtool esse binário não existe. O job instala `/usr/bin/codesign` como wrapper que
delega ao `codesign` emulado do próprio xtool (`"$XTL_LOOPBACK_PATH" _emulate codesign "$@"`, disponível só no
ambiente do build); fora do build ele apenas registra e não assina, coerente com o IPA não assinado. As
chamadas ficam em `copypng-shim.log`, `ditto-shim.log` e `codesign-shim.log` no artifact `ios-xtool-logs`.
O toolchain Swift OSS do Linux não inclui `usr/include` no
search path padrão do Clang; o job copia `swift/bridging` do toolchain para `/usr/local/include/swift/` e para
um diretório dedicado exportado em `SWIFT_BRIDGING_INCLUDE`, prova que `SWIFT_COMPUTED_PROPERTY` expande para
`import_computed_property` (`swift-bridging.log`) e o `Podfile` adiciona esse diretório em
`HEADER_SEARCH_PATHS` dos pods (vira `-Xcc -I` no Swift e `-I` no C++, necessário porque o build usa
`-sdk iPhoneOS27.3.sdk`), caminho usado pelos getters C++ do `NitroModules` (`ArrayBuffer.data/size/isOwner`).

O CI não assina o IPA. Para instalar no iPhone real, o dono assina/instala localmente com o xtool 2.0.0-beta.6:

- **Apple ID gratuito (modo password):** `xtool auth login --mode password` (Apple ID + senha + 2FA; o modo
  password funciona com qualquer Apple ID e usa APIs privadas, conforme o próprio xtool). Depois, no projeto
  `ios/`, `xtool dev build --ipa --sign --configuration release` e `xtool install <ipa>` com o iPhone conectado
  via USB/usbmuxd. O perfil de desenvolvimento gratuito expira em **7 dias** — é preciso re-assinar depois.
- **Certificado/adhoc próprio:** se o dono já tiver certificado/perfil, use o fluxo local equivalente.

Nenhum Apple ID, senha, UDID ou chave entra no CI, repo, PR, log ou artefato. O objetivo é apenas uso pessoal
não comercial; sem App Store, TestFlight ou Programa Apple Developer pago.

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
