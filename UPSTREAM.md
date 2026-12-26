# Upstream

- Repository: https://github.com/fleetbase/navigator-app
- Remote name: `upstream` (read-only for this fork)
- Base tag: `v3.0.10`
- Base commit (upstream): `b928bfbf44c870980f29a160226705d46b0c1fcd` (2026-12-13)
- Base commit (this fork, after import scrub): `31b7695` — same tree content as
  upstream `v3.0.10`; the commit hashes differ because of the scrub note below.
- License: AGPL-3.0-or-later (`LICENSE.md` preserved from upstream)

## Import scrub (2026-12-26)

The upstream history had a leaked Mapbox secret access token in a commented line
of `android/gradle.properties` in an old commit (`15df17e8`, no longer present in
v3.0.10). On import, that token was redacted from the fork's history so the
public repository does not republish a secret. All commit hashes from that point
on differ from upstream; the tree content of the base is the upstream v3.0.10.
Upstream tags were not imported.

## How to sync with upstream

- Fetch upstream tags and merge them with
  `git merge --no-ff --allow-unrelated-histories <upstream-tag>` (the scrub
  removed the shared ancestry); never rebase or squash upstream history.
- Keep the list of Nexus modifications in `MODIFICATIONS.md` and
  `docs/modificacoes-nexus.md` up to date.
- Attach `git diff <base>..HEAD --stat` to each release as evidence of the
  modifications.

```bash
git remote add upstream https://github.com/fleetbase/navigator-app.git   # if absent
git fetch upstream --tags
git merge --no-ff --allow-unrelated-histories <tag>
```
