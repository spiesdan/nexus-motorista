# Licenças — nexus-motorista

Resumo operacional dos avisos de terceiros do app web do motorista. O texto integral dos
avisos está em `THIRD_PARTY_NOTICES`, e a licença do próprio fork está em `LICENSE.md`
(AGPL-3.0-or-later).

## Matriz principal

| Componente | Licença | Observação |
|---|---|---|
| Fleetbase Navigator (upstream v3.0.10) | AGPL-3.0-or-later | Copyright Fleetbase Pte Ltd e contribuidores; modificações Nexus em `MODIFICATIONS.md` |
| React, React DOM | MIT | Build web N1 |
| Leaflet | BSD-2-Clause | Mapa de fallback |
| Archivo, JetBrains Mono, Geist/Geist Mono | SIL OFL 1.1 | Textos em `assets/font-licenses/` |
| OpenStreetMap / OpenFreeMap | ODbL / atribuição | Dados © contribuidores do OpenStreetMap |
| Google Maps JavaScript API | Termos Google Maps Platform | Chave pública via config runtime, restrita por referrer/API |

Os pacotes `@fleetbase/sdk` e `@fleetbase/storefront` (AGPL-3.0-or-later) existiam no upstream
e foram removidos do build web N1; o fork continua AGPL e o namespace Nexus é chamado
diretamente pelo `NavigatorAdapter`.

## Papéis

- **Fornecedor do software:** Nexus. O Nexus não decide como os dados dos motoristas são tratados.
- **Controlador:** operador da instalação, indicado em `GET /api/v1/motorista-app/config`
  (`controller.name`, `cnpj?`, `privacy_url`, `terms_url`, `dpo_email`, `dpo_name?`,
  `contact_channel?` só para agente de pequeno porte, `support_url?`).
- O app não é afiliado, endossado ou patrocinado pela Fleetbase Pte Ltd.

## Scan automatizado

O CI roda `yarn check:licenses` (falha em GPL/AGPL/SSPL novo fora de `@fleetbase/*`),
`yarn check:secrets` e `yarn check:brand` no tree e em `dist/`.
