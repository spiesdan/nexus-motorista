# Modifications

AGPL-3.0-or-later requires the modified version's source and a notice of
modifications. This file lists the changes made by the Nexus project on top of
the upstream base.

## Base

- Upstream: fleetbase/navigator-app
- Tag: v3.0.10
- Upstream commit: b928bfbf44c870980f29a160226705d46b0c1fcd
- Clean base in this fork (import scrub, same tree): 31b7695

## Nexus modifications — P5 base nativa Android + iOS (`feat/p5-nativo-base`)

- **Base e árvore:** parte de `31b7695` com `android/` e `ios/` restaurados. Documentos de
  conformidade preservados (`LICENSE.md`, `NOTICE`, `UPSTREAM.md`, `MODIFICATIONS.md`,
  `THIRD_PARTY_NOTICES`, `docs/licencas.md`, `docs/modificacoes-nexus.md`).
- **Identidade white-label Nexus:** `APP_NAME=Nexus Motorista`, `APP_IDENTIFIER=br.com.nexus.motorista`,
  `APP_LINK_PREFIX=nexusmotorista` (`.env.example`, `android/`, `ios/Config.xcconfig`, `app.json`,
  componente JS `NexusMotorista`). Namespace/pacote Android renomeado de `io.fleetbase.navigator`
  para `br.com.nexus.motorista` (Kotlin, manifest, Gradle, ProGuard).
- **Scrub de segredos/configuração de terceiros:** removidos keystore de debug, bundle JS pré-gerado,
  workflows/fastlane/store-assets herdados, `google-services.json`/`GoogleService-Info.plist` não
  existem no repo; o plugin `com.google.gms.google-services` só é aplicado se o arquivo for fornecido
  pelo CI/cofre; `android/app/build.gradle` usa assinatura debug gerada pelo Gradle e segredos de
  release só por ambiente/local.properties. `network_security_config.xml` sem domínios Fleetbase e
  cleartext desligado no release; `Info.plist` sem exceções `fleetbase.io`/`fleetbase.engineering`,
  sem Google Sign-In/Apple Sign-In e sem `GIDClientID`; entitlements sem `com.apple.developer.applesignin`;
  permissões iOS em PT-BR.
- **Marca visível neutralizada:** traduções (7 locales), defaults de branding, preset `fleetbase`→`standard`,
  URLs de privacidade/termos Fleetbase removidas, `LaunchCurtain` com Nexus/MOTORISTA, links/ícones
  Fleetbase removidos (`assets/brand`, `_BUCK`, `store-assets`, `fastlane`, `.maestro`, docs internos
  de redesign). Ícones/splash atuais são placeholders neutros temporários para o build; o tema final
  vem do guia de Design UX. Atribuição Fleetbase permanece apenas em LICENSE/NOTICE/UPSTREAM/
  MODIFICATIONS/THIRD_PARTY_NOTICES/docs de licença.
- **Escopo do primeiro build (D-24 revisada / P5):** OTP/SMS, signup público, self-hosted/link de
  instância, login social (Google/Apple), troca de organização e extensões de terceiros ficam fora
  do fluxo; `PreAuthFlow` reduzido a boas-vindas + e-mail/senha, métodos de auth por telefone
  desligados e árvore v3 como padrão (`App.tsx` sem fallback v2). O código upstream ainda contém
  adaptadores/rotas legadas que serão migrados/removidos nos próximos PRs; não há contrato BFF Nexus
  conectado nesta base.
- **Build e CI:** nova `.github/workflows/ci.yml` (Linux, actions pinadas por SHA): gates de
  segredo/licença/marca, instalação imutável, typecheck/lint/testes, Android
  `./gradlew assembleDebug` (compileSdk/target 36, buildTools 36.0.0, NDK 27.1.12297006, Gradle 8.13,
  minSdk 24, RN 0.86.3, JDK 21) com artifact APK, e job iOS com **xtool 2.0.0-beta.6** + CocoaPods
  >=1.16/Ruby >=3.1 em runner Linux que executa até o bloqueio de insumo Xcode.xip/Apple Developer
  Program (não é declarado verde sem o insumo). Sem build nativo local, sem tag/release/deploy.
- **Remoção da árvore web herdada desta base:** `App.web.tsx`, `index.web.tsx`, `webpack.config.js`,
  `web/`, `preview/sample-data` e scripts web saem do recorte nativo (o shell web congelado
  #12/#14/#13 permanece como referência em suas branches). `docs/web.md` removido.

- **Endurecimento alinhado à régua de Segurança P5 (2026-12-31):** `android:allowBackup="false"` e remoção de
  `WRITE_EXTERNAL_STORAGE`/`RECEIVE_BOOT_COMPLETED`/`VIBRATE` do manifesto; `Info.plist` sem
  `NSAllowsLocalNetworking`/exceções ATS, sem `UIBackgroundModes` e sem usage strings de localização
  em background/microfone/movimento (GPS background e chat ficam para quando aprovados); entitlements
  iOS vazios (sem `aps-environment`/Apple Sign-In); oferta literal **"Código-fonte (AGPL)"** visível
  sem login na tela de boas-vindas; CI roda o gate de licença após o install, verifica licenças
  transitivas bloqueadas sob `node_modules`, e publica APK com nome/sha256/badging (`nexus-motorista-android-<sha>.apk`);
  `THIRD_PARTY_NOTICES`/`docs/licencas.md` registram xtool 2.0.0-beta.6 (MIT), Swift 6.4.0 (Apache-2.0
  com Runtime Library Exception) e Xcode.xip como insumo do dono (não distribuído no repo).

- **E1 (marca/URL/deep-link legado) — 2026-12-31:** `@fleetbase/sdk` recebe patch Yarn fail-closed
  (`host` HTTPS explícito obrigatório, sem default externo; mensagens de erro neutras);
  `NEXUS_BFF_ORIGIN` é a única origem do build, limitada a `/api/v1/expedicao/motorista-app/**`
  (`NavigatorAdapter` rejeita host/URL fora desse prefixo). Foram removidos `LinkFlow`, `JoinFlow`,
  `InstanceLinkScreen`/`Handler`, `SelfHostedConnectionScreen`, `instanceLink`/`probeHost` e o
  tratamento de deep link de configuração; chaves antigas `INSTANCE_LINK_*` são limpas no boot.
  A UI mantém apenas a linha legal de atribuição e a oferta "Código-fonte (AGPL)"
  em "Sobre e licenças"/Ajuda e boas-vindas. CI valida a árvore (`check-brand`) e o bundle Hermes
  do APK (`check-e1-bundle`, UTF-8 + UTF-16LE). Detalhe: o arquivo de patch Yarn cita as linhas
  antigas removidas por natureza do diff; o pacote instalado e o bundle não as contêm.

## Diff stat da base nativa

`git diff 31b7695..HEAD --stat` (medido antes deste parágrafo): `255 files changed, 1348 insertions(+), 44564 deletions(-)`; reproduzível no head exato do PR.

## Escopo de lint e typecheck

- `yarn typecheck` usa `tsconfig.p5.json`, escopado à superfície P5 alterada (flag, branding default/resolve/schema/legacy-env, paleta, LaunchCurtain, versionPolicy). A árvore v3/v2 herdada do upstream v3.0.10 ainda tem erros de tipo e lint pré-existentes fora desse recorte (medição no CI: `CameraCapture`, `DocumentsScreen`, `OfferDeck`, `useVehicleRecords`, `use-app-theme`, telas de chat/hoje/detalhe etc.); ficam para a migração módulo a módulo, sem `@ts-nocheck` em arquivo herdado. `yarn lint` cobre a superfície P5 alterada (`App.tsx`, `navigator.brand.ts`, `navigator.extensions.ts`, `PreAuthFlow.tsx`, `flag.ts`).
- A árvore v2 legada (contextos usados pela ponte v3) ainda contém código Fleetbase/SDK que será
  removido/migrado na jornada de auth/BFF; o gate de marca cobre superfícies visíveis, não
  identificadores internos.
