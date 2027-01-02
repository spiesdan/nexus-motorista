# Upstream

- Repository: https://github.com/fleetbase/navigator-app
- Remote name: `upstream` (read-only for this fork)
- Base tag: `v3.0.10`
- Base commit (upstream): `b928bfbf44c870980f29a160226705d46b0c1fcd` (2026-12-13)
- Base commit (this fork, after import scrub): `31b7695` — same tree content as upstream `v3.0.10`; commit hashes differ because of the scrub note below.
- License: AGPL-3.0-or-later (`LICENSE.md` preserved from upstream)

## Import scrub (2026-12-26)

The upstream history had a leaked Mapbox secret access token in a commented
line of `android/gradle.properties` in an old commit (`15df17e8`, no longer
present in v3.0.10). On import, that token was redacted from the fork's history
so the public repository does not republish a secret. All commit hashes in this
fork differ from upstream from that point on; upstream tags were not imported.
The clean base of this branch is commit `31b7695` (tree identical to upstream
v3.0.10).

## History policy

- The legacy N1 adaptation (`fd0fa9e2`, old `/api/v1/motorista-app/*`
  namespace) is preserved only as branch `legado/n1-20261226` and tag
  `legado-n1-20261226` for audit. It is NOT an ancestor of the rebuild branches.
- Rebuild branches start at `31b7695` and list every change in MODIFICATIONS.md.
- The web-only branches (`feat/base-limpa-navigator-v3.0.10`, `feat/motorista-pr-b1-rodape`,
  `feat/motorista-pr-b-n1`) are frozen as reference/contract; the native target
  continues from `feat/p5-nativo-base` (restores `android/` and `ios/`).
- Future sync with upstream: fetch upstream tags and merge with
  `git merge --no-ff --allow-unrelated-histories <tag>`; never rebase or squash
  upstream history.
