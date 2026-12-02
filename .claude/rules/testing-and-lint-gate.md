---
paths: ["**/*.ts", "package.json", "eslint.config.mjs", "vitest.config.ts", ".github/**"]
---
# Gate: build, lint and test pass before work is called done

Run `npm run build && npm run lint && npm test`. These go through `n8n-node`; never call `tsc` or `eslint` directly. Fix every warning. Disabling a rule needs a written reason on that line.

The full n8n requirement list, with each item's status, is `docs/n8n-node-checklist.md`. Check it before a pull request is merged.

## Toolchain traps (verified 2026-10-08 with @n8n/node-cli 0.51.3; rechecked 2026-12-02 with 1.4.1)

- `package.json` has `"n8n": { "strict": true }`. Never edit `eslint.config.mjs`; lint fails with "Strict mode violation". Never run `n8n-node cloud-support disable`, even if lint suggests it.
- Never add an `"overrides"` field (lint rule `no-overrides-field`), any runtime `dependencies`, or lifecycle scripts (`prepare`, `postinstall`).
- Keep `eslint` at the exact 9.x version the CLI template ships (9.32.0 today). The old ESLint 10 crash is fixed in `eslint-plugin-n8n-nodes-base` 2.x, which node-cli 1.4.1 uses; move to ESLint 10 only when the template does.
- `@types/node` must be a direct devDependency; do not rely on the transitive copy.
- `IHttpRequestOptions` has no `redirect` field. Use `disableFollowRedirect` or `maxRedirects`, with `returnFullResponse` and `ignoreHttpStatusErrors` to read a 3xx `Location`.
- Banned in node code: `setTimeout`, `setInterval`, `process`, `globalThis` (use `sleep` from `n8n-workflow`), `eval`, `child_process`, `fs`.

## Tests

- vitest. Tests live only in top-level `test/`; anything under `nodes/` or `credentials/` compiles into `dist/` and ships.
- Tests are linted with the full rule set: no `any` (type mocks as `Partial<IExecuteFunctions>` and so on), no restricted globals.
- Declarative operations: table-driven tests that assert each operation's `routing` (method, URL, body/query mapping) against `docs/research/`. Unit-test every custom preSend, postReceive, listSearch and loadOptions function with a mocked `this` whose `helpers.httpRequestWithAuthentication` is `vi.fn()`.
- Programmatic and trigger code: the same mocked context; cover continueOnFail, pairedItem, NodeApiError wrapping, the webhook lifecycle (checkExists, create and delete must not swallow errors) and signature checks.
- `npm test` makes no live network calls. Live checks run in `npm run dev` against a test account (see `credentials-and-secrets.md`).
- "Done" means the behaviour was seen working in a running n8n (`npm run dev`, started in its own terminal), not only green tests. From n8n 3.0, `npm run dev` runs n8n in a container (Docker or Podman), or use `--external-n8n`; development needs Node.js 24.
- Tests may not import `node:*` modules or use `__dirname`; the lint rules apply to `test/` too. Import JSON fixtures directly instead.
- Before an n8n verification submission: `npx @n8n/scan-community-package <package-name>` passes.
