# Modificações do Nexus neste fork

Este arquivo acompanha `MODIFICATIONS.md` na raiz: cada mudança feita pelo
projeto Nexus sobre o Navigator v3.0.10 é listada aqui com data e arquivos.

- **2026-12-26 — conformidade inicial:** criação do repositório público
  `spiesdan/nexus-motorista` a partir da tag `v3.0.10`
  (`b928bfbf44c870980f29a160226705d46b0c1fcd`) do upstream
  `fleetbase/navigator-app`; `LICENSE.md` preservado; `NOTICE`, `UPSTREAM.md`,
  `MODIFICATIONS.md`, cabeçalho de fork no `README.md`.

- **2026-12-26 — F-0 higiene web:** remoção dos workflows herdados
  (`release.yml`, `react-native-ci.yml`, `store-release.yml`, `store-assets.yml`,
  `create-release.yml`) e da árvore nativa (`android/`, `ios/`, `.maestro/`,
  `store-assets/`, `Gemfile*`, assets de loja/marca); `.env.example` só com chaves
  Nexus; `package.json` renomeado para `nexus-motorista-app` com Yarn 3.6.4 e
  scripts apenas web; CI `ci.yml` sem secrets com Actions fixadas por SHA,
  `check:secrets`, `check:licenses`, typecheck/lint/test e `web:build` com
  `publicPath=/motorista/`; `THIRD_PARTY_NOTICES`, `docs/licencas.md` e OFL das
  fontes Geist/GeistMono; README reescrito para o fork Nexus.

- **2026-12-26 — N1 web-only:** remoção da árvore legada React Native/v2 e das
  dependências nativas; nova superfície web React+CSS em `src/v3/nexus/**`;
  `NavigatorAdapter` para o envelope Nexus `{data}/{error}` com Bearer `ndm_` e
  `Idempotency-Key`; `tokenStore` em `sessionStorage`/memória; fila offline por
  org+motorista com expiração local de 7 dias e pausa em 401/403; config
  pública de runtime com allowlist (maps/branding/controller/source/api_base);
  controlador/DPO/política/termos e oferta “Código-fonte (AGPL)” sem login;
  avisos LGPD com ciência local (“Entendi e continuar”) e limpeza no logout;
  telas N1 (turno, rota, paradas, entregas, chegar/entregar/devolver, foto
  opcional, fila, conta, ajuda, Sobre/Licenças) e cortes N2 sem botão; GPS só
  com app aberto e carga em rota; Google Maps JS via config + fallback Leaflet;
  imagem estática/Caddy/CSP, workflow de publicação por tag+digest, testes
  unitários/render, README e docs atualizados.

- **2026-12-26 — S-1 (carga multi-motorista):** o app conta progresso/paradas apenas do que o backend devolver para o motorista autenticado após o detalhe carregar (resumo só como fallback de carregamento), mostra estado vazio explicando que só as paradas atribuídas aparecem e ganhou fixture/teste de carga compartilhada (`manifest-multi-motorista.json`).

- **2026-12-26 — A1/A2 (achados do QA ponta a ponta):** probe/API com `cache:'no-store'`, listener `online` + retorno de alcance drenando automaticamente a fila com a mesma Idempotency-Key, atualização das consultas após sucesso da fila para limpar o aviso offline de Minhas entregas e botão de retry no erro; docs atualizadas para o contrato #1370 integrado à `nexus/main af1a3729`.
