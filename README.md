# nexus-motorista — app web do motorista do Nexus

> **Fork AGPL-3.0-or-later do Fleetbase Navigator v3.0.10**, adaptado pelo projeto Nexus
> como app **web** servido same-origin em `/motorista/` e falando somente com
> `/api/v1/motorista-app/*` do Nexus.
>
> - **Licença:** AGPL-3.0-or-later — veja `LICENSE.md`.
> - **Código-fonte desta versão modificada (AGPL §13):** repositório público
>   `https://github.com/spiesdan/nexus-motorista`, no tag/commit correspondente à build publicada.
> - **Modificações:** `MODIFICATIONS.md` e `docs/modificacoes-nexus.md`.
> - **Origem upstream:** `fleetbase/navigator-app`, tag `v3.0.10`
>   (`b928bfbf44c870980f29a160226705d46b0c1fcd`) — veja `UPSTREAM.md`.
> - **Avisos de terceiros:** `THIRD_PARTY_NOTICES` e `docs/licencas.md`.
> - **Sem afiliação, endosso ou patrocínio da Fleetbase.** O nome Fleetbase é usado apenas
>   para atribuição da obra original.

## O que é o N1

Build **web** (sem árvore nativa React Native) do app do motorista:

- login só por e-mail e senha em `POST /api/v1/motorista-app/drivers/login`, credencial `ndm_`
  guardada em `sessionStorage`/memória (nunca cookie/`localStorage`/URL), TTL conforme servidor,
  logout revoga e limpa dados;
- Home do turno, rota/waypoints com confirmação de versão publicada, Minhas entregas,
  chegar/entregar/devolver (6 motivos do Nexus), comprovante **só por foto e opcional**,
  GPS com o app aberto e carga em rota, troca de carga e fila offline mínima com idempotência;
- marca Nexus/white-label em runtime, controlador LGPD/DPO/política/termos vindos do config
  público, avisos com ciência local (“Entendi e continuar”, não consentimento), tela Sobre e
  Licenças e link **Código-fonte (AGPL)** visível sem login;
- Google Maps JavaScript API pela chave browser do config + fallback Leaflet com tiles
  configuráveis (OpenFreeMap/URL do controlador), sem `tile.openstreetmap.org` padrão em produção;
- cortes do N1 sem tela/botão: ofertas, ganhos/payouts, criar pedido, combustível, caixa/COD,
  chat, inspeções, turnos, veículos, documentos, ocorrências, assinatura/scan/multi-POD,
  reotimizar/editar item, tracker e compartilhar viagem.

## Como buildar

Requisitos: Node.js 22 e Corepack/Yarn 3.6.4.

```bash
corepack enable
corepack prepare yarn@3.6.4 --activate
yarn install --immutable
yarn typecheck
yarn lint
yarn test --ci --runInBand
yarn web:build --env publicPath=/motorista/
```

A build de produção sai em `dist/` (sem source maps; ~1 MB). Imagem estática: `Dockerfile` +
`deploy/Caddyfile` (cabeçalhos CSP/segurança e fallback SPA) + `deploy/entrypoint.sh`
(`MOTORISTA_API_BASE` no meta). O CI (`ci.yml`) roda varredura de segredos/licenças/marca,
typecheck, lint, testes e build web sem secrets; `publish-image.yml` publica por tag + digest.
Veja `docs/web.md`.
