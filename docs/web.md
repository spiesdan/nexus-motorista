# Build web do app do motorista (N1)

O build web é a superfície N1 do fork AGPL `spiesdan/nexus-motorista`. Ele é servido em
`/motorista/`, fala somente com `/api/v1/motorista-app/*` no Nexus e usa React + CSS próprio
com Leaflet como fallback de mapa e Google Maps JavaScript API quando o config público traz
uma chave de navegador.

## Rodando localmente

Requisitos: Node 22, Corepack e Yarn 3.6.4.

```bash
corepack enable
corepack prepare yarn@3.6.4 --activate
yarn install --immutable
yarn typecheck
yarn lint
yarn test --ci --runInBand
yarn web:build --env publicPath=/motorista/
```

Saída em `dist/` (sem source maps). `dist/index.html` contém
`<meta name="nexus-api-base" content="">`; o container substitui pelo valor de
`MOTORISTA_API_BASE` na inicialização, sem segredo.

## Runtime config

`GET /api/v1/motorista-app/config` é público e tem allowlist fechada:

- `maps { provider, browser_key?, fallback_tiles { light, dark } }`
- `branding { name, logo_url, primary }`
- `controller { name, cnpj?, privacy_url, privacy_policy_url, terms_url, dpo_email, dpo_name?, contact_channel?, support_url? }`
- `api_base` (vazio = same-origin) e `source { url, version, commit }`

Sem `controller` completo (nome, política, termos e DPO ou canal de agente de pequeno porte) o
login é bloqueado em produção. O app nunca tem link padrão de terceiros; os links vêm do
controlador.

## Privacidade e segurança

- Credencial `ndm_` apenas em `sessionStorage`/memória; nunca cookie, `localStorage` ou URL.
- Fila offline por org+motorista, limpa no logout, com expiração local em 7 dias; foto nunca
  entra na fila; `GET` nunca enfileira; 401/403 pausa o dreno sem apagar a fila em silêncio.
- GPS só com app aberto, autenticado e carga em rota (`status_carga=em_rota`), payload mínimo
  `{ shipment_id, latitude, longitude, precisao_m? }`; para em logout, 401/403 e aba oculta.
- Sem OTP/SMS, platform token, SocketCluster, push ou background.
- Sem `unsafe-eval` na CSP do app; Google Maps é carregado por script externo com callback. `style-src 'unsafe-inline'` é necessário por Google Maps/Leaflet; `img-src https:` cobre logo do controlador, tiles configurados e URL assinada do comprovante; `connect-src` inclui a base exata de `MOTORISTA_API_BASE` (modo subdomínio). Os cabeçalhos ficam no Caddy do container (fonte única; Traefik só roteia). Justificativa N0-1 para `style-src 'unsafe-inline'`: Google Maps JavaScript API e Leaflet injetam `style`/dimensões dinâmicas no DOM durante pan/zoom; não há `unsafe-eval` nem script inline nosso.
- `Cache-Control: no-store` vale para `/motorista/`, `/motorista/index.html` e deep links SPA; assets com hash são `immutable`.
- Requisições do adapter e do probe usam `credentials: 'omit'` (sem cookie same-origin). Em 401/403 definitivo o app limpa token/sessão e caches efêmeros, mantém a fila escopada pausada e só a drena se o mesmo motorista (mesma org/driver) reentrar; outro motorista tem a fila anterior descartada.
- Imagem estática publicada por tag + digest; cabeçalhos no Caddy do container e exemplo de
  middleware Traefik em `deploy/`.

## Não medido / limites

- Fora do N1: ofertas, ganhos/payouts, criar pedido, combustível, caixa/COD, chat, inspeções,
  turnos, veículos, documentos, ocorrências, assinatura/scan/multi-POD, reotimizar/editar item,
  tracker, compartilhar viagem e push.
- Rastreamento em segundo plano não existe no web: ao fechar/suspender a aba o envio para.
- Google Maps real só é exercitado quando o ambiente entrega `maps.provider=google` com chave
  restrita por referrer/API; sem chave o app degrada para Leaflet/OpenFreeMap/URL configurada.

## Escopo por motorista dentro da carga (S-1)

Cargas podem ter mais de um motorista (`shipment_orders.motorista_id` e veículo do motorista no snapshot ativo). O backend deve devolver em manifests, detalhe/paradas, `GET orders`, `GET orders/:id`, `proofs` e aceitar em toda mutação **somente pedidos atribuídos ao motorista autenticado**; pedido de outro motorista responde 404 uniforme. O app não presume que a carga inteira é sua: quando o detalhe chega, o progresso e as paradas são contados apenas do que foi devolvido para o motorista (`manifestProgressCounts` em `api.ts`), com o resumo usado somente como fallback durante o carregamento; paradas/pedidos de outros motoristas não aparecem e a lista vazia explica que só as paradas atribuídas ao motorista são mostradas. Fixture de regressão: `src/v3/nexus/__tests__/fixtures/manifest-multi-motorista.json` + `multi-driver-scope.test.ts`. O contrato/PR #1370 do Backend foi corrigido para S-1/S-2/S-3 e integrado à `nexus/main` (`af1a3729`); a validação ponta a ponta local passou (PR do fork `404c8fd0`).

## Reconexão e fila offline (A1/A2)

- O probe `GET config` e as requisições do adapter usam `cache: 'no-store'` e `credentials: 'omit'`; o navegador não reaproveita a resposta cacheada de `/config` (max-age=60) para fingir que há rede.
- Ao voltar a rede, `online` e a volta de alcance drenam a fila automaticamente com a mesma `Idempotency-Key` por item; fila pausada por 401/403 não drena (o mesmo motorista reentra e retoma; outro motorista descarta a fila anterior).
- Quando um envio da fila conclui com sucesso (manual ou automático), as consultas abertas são atualizadas: o aviso de erro de “Minhas entregas” some sem recarregar/navegar; erro real persiste com “Tentar novamente”.
- Logout explícito limpa a fila e os dados locais do motorista.
