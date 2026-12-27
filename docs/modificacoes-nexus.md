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
  `/api/v1/expedicao-bff/**`, envelope `{data}/{error}`, `credentials: 'omit'`,
  `cache: 'no-store'`, fila pausada em 401/403.
- Neutralização de marca visível em traduções/UI/defaults e remoção de URLs/keys
  Fleetbase do bundle; atribuição mantida só nos documentos de licença.
- Build `/motorista/` sem source maps, `Dockerfile` + `deploy/Caddyfile` com CSP,
  CI próprio com scans e actions pinadas por SHA, sem publish.
