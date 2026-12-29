# Modificações Nexus sobre o Fleetbase Navigator v3.0.10

Base limpa: `fleetbase/navigator-app` `v3.0.10` (`b928bfbf44c870980f29a160226705d46b0c1fcd`),
importada com scrub do token Mapbox histórico em `31b7695` (ver `UPSTREAM.md`).
A lista normativa de mudanças e o diff stat ficam em `MODIFICATIONS.md`.

## PR-A — base limpa + shell mínimo Nexus

- Remoção da árvore nativa (`android/`, `ios/`, `.bundle`, `store-assets/`, `.maestro/`,
  arquivos de build nativo), da árvore v2 e dos workflows herdados do upstream.
- Entrada web própria (`index.web.tsx`, `App.web.tsx`, `src/v3/nexus/**`):
  shell mínimo white-label, login `ndm_` via BFF, rodapé LGPD/controlador e
  link literal "Código-fonte (AGPL)" sempre visível.
- `src/v3/config/runtime.ts`: config público normalizado (white-label/LGPD), sem segredo.
- `src/v3/session/nexusSession.ts`: credencial só em memória/`sessionStorage`.
- `src/v3/api/NavigatorAdapter.ts` e `src/v3/api/queue.ts`: transporte same-origin
  `/api/v1/motorista-app/**`, envelope `{data}/{error}`, `credentials: 'omit'`,
  `cache: 'no-store'`, fila pausada em 401/403.
- Neutralização de marca visível em traduções/UI/defaults e remoção de URLs/keys
  Fleetbase do bundle; atribuição mantida só nos documentos de licença.
- Build `/motorista/` sem source maps, `Dockerfile` + `deploy/Caddyfile` com CSP,
  CI próprio com scans e actions pinadas por SHA, sem publish.

## PR-B — jornadas N1, fila offline, GPS em rota e rodapé

- **Contrato e cliente:** o app fala somente
  `/api/v1/expedicao/motorista-app/**` (fachada do PR #1393), envelope
  `{data}/{error}`, `credentials: 'omit'`, `cache: 'no-store'` e
  `Idempotency-Key` gerada uma vez por mutação e reutilizada no replay.
- **Telas:** Turno, Minhas entregas (Ativas/Histórico), detalhe da carga com rota
  salva em SVG e paradas, confirmação da versão publicada (CAS/409), Cheguei,
  Entregue com foto opcional online (JPEG até 1600 px sem EXIF/GPS), Devolver e
  Não entregue com os 6 motivos do Nexus, histórico de pedidos finalizados.
- **Ciência de aviso:** `NoticeGate` no primeiro login por sessão envia
  `versao` + `hash` + `ocorrido_em` ao BFF; ack local em `sessionStorage` é
  limpo no logout/encerramento.
- **Fila offline:** `src/v3/nexus/offlineQueue.ts` persistida em
  `localStorage` por motorista, ordem estrita, pausa em 401/403 e retry/remover
  no painel visível; sem token no item.
- **GPS:** `GpsControl` só no detalhe de carga `em_rota`, ativação explícita,
  `watchPosition` com app aberto, para ao sair/trocar carga/ocultar aba.
- **Rodapé:** oferta "Código-fonte (AGPL)" única no `LegalFooter`; fallback de
  pré-boot deixa de ser fixo e é removido pelo bootstrap; tokens de tema no
  `#root`, `.nexus-app` e `.nexus-legal` para contraste claro/escuro.
- **Testes:** `src/v3/nexus/__tests__/` cobre fixture/contrato, cliente HTTP,
  fila offline, aviso e regressão do rodapé. Build/typecheck/lint/prints ficam
  para a janela liberada pelo CTO após o G2.
