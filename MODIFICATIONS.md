# Modifications

AGPL-3.0-or-later requires the modified version's source and a notice of
modifications. This file lists the changes made by the Nexus project on top of
the upstream base.

## Base

- Upstream: fleetbase/navigator-app
- Tag: v3.0.10
- Commit: b928bfbf44c870980f29a160226705d46b0c1fcd

## Nexus modifications

| Date (UTC) | Change | Files | Reason |
|---|---|---|---|
| 2026-12-26 | Repository metadata: NOTICE, UPSTREAM.md, MODIFICATIONS.md, fork header in README.md, docs/modificacoes-nexus.md | NOTICE, UPSTREAM.md, MODIFICATIONS.md, README.md, docs/modificacoes-nexus.md | AGPL compliance for the fork (source offer, attribution, change tracking) |
| 2026-12-26 | F-0 hygiene: removed inherited Fleetbase/native workflows (A-GH1, A-GH2), native iOS/Android/store assets, cleaned `.env.example` (A-GH3), renamed package to `nexus-motorista-app` with Yarn 3.6.4, added secret/license scans, third-party notices and OFL Geist; added web-only CI with actions pinned by commit SHA | `.github/workflows/*`, `.env.example`, `package.json`, `yarn.lock`, `webpack.config.js`, `web/index.html`, `README.md`, `NOTICE`, `THIRD_PARTY_NOTICES`, `docs/licencas.md`, `scripts/check-*.mjs`, removed native tree/assets | Fork N1 must be web-only, AGPL-compliant and free of third-party secrets |

| 2026-12-26 | N1 web-only adaptation: removed the legacy React Native/v2 tree and native dependencies, new React+CSS surface (`src/v3/nexus/**`), runtime config/controller/LGPD legal notices and source offer, `NavigatorAdapter` for the Nexus `{data}/{error}` envelope with `ndm_` sessionStorage, per-driver queue, Google Maps JS + Leaflet fallback, N1 capabilities/screens and offline queue; static image/Caddy headers/publish workflow; tests/README/docs updated | `package.json`, `yarn.lock`, `webpack.config.js`, `babel.config.js`, `tsconfig.v3.json`, `jest.config.js`, `index.web.tsx`, `App.web.tsx`, `web/**`, `src/v3/**`, `Dockerfile`, `deploy/**`, `.github/workflows/**`, `README.md`, `docs/web.md`, `THIRD_PARTY_NOTICES`, `docs/licencas.md` | N1 adaptation to Nexus APIs, web build in `/motorista/`, AGPL/LGPD compliance, removal of legacy Fleetbase marks and native surface |

| 2026-12-26 | N1 multi-driver scoping (S-1): manifest progress computed from the driver's returned stops once detail loads; empty state explains only assigned stops/orders; regression fixture for a shared load | `src/v3/nexus/api.ts`, `src/v3/nexus/screens/Today.tsx`, `src/v3/nexus/screens/Route.tsx`, `src/v3/nexus/Shell.tsx`, `src/v3/nexus/__tests__/multi-driver-scope.test.ts`, `src/v3/nexus/__tests__/fixtures/manifest-multi-motorista.json`, `docs/web.md` | Spec binding rule §1 “Escopo por motorista dentro da carga” (Segurança S-1) |

| 2026-12-26 | A1/A2 QA fixes: network recovery drains the offline queue automatically on `online`/reachability return with the same Idempotency-Key (probe/API `cache: no-store`, `credentials: omit`); successful flush refreshes open queries so stale offline errors clear; Orders error banner keeps retry | `src/v3/nexus/networkRecovery.ts`, `src/v3/nexus/session.tsx`, `src/v3/api/NavigatorAdapter.ts`, `src/v3/config/runtime.ts`, `src/v3/nexus/screens/Orders.tsx`, tests, `docs/web.md` | QA ponta-a-ponta A1/A2 |
