---
paths: ["package.json", "CHANGELOG.md", ".github/workflows/**", "README.md"]
---
# Release and publish

npm provenance through GitHub Actions is required for n8n verification (since 2026-05-01).

- Never run `npm publish`, `npm version` or `n8n-node release --publish` locally. A local publish has no provenance, and `prepublishOnly` blocks it anyway.
- Flow: PRs merged to main, then on main with a clean tree `npm run release` (lint, build, version bump, changelog, commit, tag, push, GitHub release; it does not publish). The tag push runs `.github/workflows/publish.yml`, which builds, lints, tests and publishes to npm with provenance.
- `npm run release` commits and pushes to `main`. This is the only permitted direct push to main, and only when Chowderr explicitly says to release (decided 2026-10-09).
- `publish.yml` keeps `permissions: { id-token: write, contents: read }` and runs `npm test` before publishing. `ci.yml` runs lint, build and test.
- Package: `n8n-nodes-fluentcrm` on the npm account `chowderr`. npm auth uses Trusted Publishing for GitHub repo `hamchowderr/n8n-nodes-fluentcrm`, workflow `publish.yml`. Confirm how npm authorises the first publish of a new package before the first release.
- Release in batches, not one per fix. Never edit CHANGELOG.md by hand around a release.
- Before the n8n Creator Portal submission (https://creators.n8n.io/nodes): the repo is public and its URL matches npm `repository`; npm author matches; MIT; README covers operations, credential setup, minimum n8n version and examples; English only; no runtime dependencies; lint and `scan-community-package` are clean.
