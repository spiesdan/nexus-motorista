# Licenças — nexus-motorista (app nativo do motorista Nexus)

- **Este repositório:** GNU Affero General Public License v3.0 ou posterior (AGPL-3.0-or-later), ver [LICENSE.md](../LICENSE.md).
- **Base:** fork modificado de Fleetbase Navigator v3.0.10 (`b928bfbf44c870980f29a160226705d46b0c1fcd`), AGPL-3.0-or-later. Atribuição em [NOTICE](../NOTICE), [UPSTREAM.md](../UPSTREAM.md) e [MODIFICATIONS.md](../MODIFICATIONS.md).
- **Oferta de código-fonte:** o repositório público do fork é a Corresponding Source; a tela Sobre/Ajuda do app exibirá o link literal "Código-fonte (AGPL)" (jornada de UI do próximo PR).
- **Terceiros:** ver [THIRD_PARTY_NOTICES](../THIRD_PARTY_NOTICES). Fontes em `assets/fonts` mantêm suas licenças OFL em `assets/font-licenses/`.
- **Gate:** `yarn check:licenses` falha se LICENSE/NOTICE/UPSTREAM/MODIFICATIONS/THIRD_PARTY_NOTICES sumirem ou se alguma dependência de produção declarar licença bloqueada (UNLICENSED/proprietária/BUSL/SSPL/Elastic/Commons-Clause).
- **Isolamento:** nenhum arquivo, asset ou dependência deste fork entra em `spiesdan/nexus` (MIT).
- **Insumos de CI (não embutidos no app):** xtool 2.0.0-beta.6 (MIT), toolchain Swift 6.4.0 Linux (Apache-2.0 + Runtime Library Exception) e Xcode.xip/SDK Apple fornecido pelo dono (não armazenado nem redistribuído no repo; uso pessoal não comercial em Linux conforme decisão do dono em 02/01/2027).
- **Insumos de terceiros não incluídos:** Xcode.xip, chaves Mapbox/Google Maps, FCM/APNs e keystore de release são do dono e entram por cofre/CI; nada disso vive no repositório. O fluxo iOS é uso pessoal não comercial, sem App Store Connect API key/Programa Apple Developer pago.
