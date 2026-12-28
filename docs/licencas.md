# Licenças — nexus-motorista (app do motorista Nexus)

- **Este repositório:** GNU Affero General Public License v3.0 ou posterior (AGPL-3.0-or-later), ver [LICENSE.md](../LICENSE.md).
- **Base:** fork modificado de Fleetbase Navigator v3.0.10 (`b928bfbf44c870980f29a160226705d46b0c1fcd`), AGPL-3.0-or-later. Atribuição em [NOTICE](../NOTICE), [UPSTREAM.md](../UPSTREAM.md) e [MODIFICATIONS.md](../MODIFICATIONS.md).
- **Oferta de código-fonte:** o app web mostra o link literal "Código-fonte (AGPL)" apontando para o repositório público do fork, inclusive sem login.
- **Terceiros:** ver [THIRD_PARTY_NOTICES](../THIRD_PARTY_NOTICES). Fontes em `assets/fonts` mantêm suas licenças OFL em `assets/font-licenses/`.
- **Gate:** `yarn check:licenses` falha se LICENSE/NOTICE/UPSTREAM/MODIFICATIONS/THIRD_PARTY_NOTICES sumirem ou se alguma dependência de produção declarar licença bloqueada (UNLICENSED/proprietária/BUSL/SSPL/Elastic/Commons-Clause).
- **Isolamento:** nenhum arquivo, asset ou dependência deste fork entra em `spiesdan/nexus` (MIT).
