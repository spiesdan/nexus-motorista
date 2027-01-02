# Modificações Nexus sobre o Fleetbase Navigator v3.0.10

Base limpa: `fleetbase/navigator-app` `v3.0.10` (`b928bfbf44c870980f29a160226705d46b0c1fcd`),
importada com scrub do token Mapbox histórico em `31b7695` (ver `UPSTREAM.md`).
A lista normativa de mudanças e o diff stat ficam em `MODIFICATIONS.md`.

## P5 — base nativa Android + iOS (`feat/p5-nativo-base`)

- `android/` e `ios/` restaurados a partir de `31b7695`, com identidade Nexus
  (`Nexus Motorista`, `br.com.nexus.motorista`, `nexusmotorista`), namespace Android
  renomeado e sem keystore/`google-services.json`/plist de terceiros no repo.
- Scrub de marca/URLs/segredos em configurações nativas, traduções, branding,
  ícones/splash (placeholders neutros temporários) e remoção de store-assets,
  fastlane, Maestro, workflows e docs internos herdados.
- Pré-login reduzido a boas-vindas + e-mail/senha; OTP/SMS, signup, self-hosted,
  login social e troca de organização fora do fluxo desta base.
- CI Linux com gates de segredo/licença/marca, typecheck/lint/testes, Android
  `assembleDebug` com artifact e iOS via xtool 2.0.0-beta.6: exige apenas o Xcode.xip
  do dono (`XCODE_XIP_URL` + `XCODE_XIP_SHA256`, token opcional para asset privado) e
  gera IPA **não assinado** para uso pessoal não comercial (sem Programa Apple Developer
  pago, App Store ou TestFlight; assinatura/instalação local pelo dono com Apple ID
  gratuito via xtool modo password ou certificado/adhoc próprio).
- E1 (marca/URL/deep-link legado): SDK patchado fail-closed sem host default,
  `NEXUS_BFF_ORIGIN` limitado ao prefixo `/api/v1/expedicao/motorista-app/**`,
  remoção dos fluxos self-hosted/link-instance/deep link configure e limpeza das
  chaves antigas de storage; marca visível limitada à atribuição legal em
  "Sobre e licenças"/Ajuda + "Código-fonte (AGPL)".
- Sem tag, release, deploy ou produção; sem build nativo local.
