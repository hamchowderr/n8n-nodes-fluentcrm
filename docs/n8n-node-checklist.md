# n8n community node checklist

The full list of what n8n asks of a community node that is meant to be verified (listed in the nodes panel on every n8n, including Cloud). Built on 2026-12-02 from n8n's current docs and the current linter, both copied into `docs/n8n/`. Every WPManageNinja node package (FluentCRM, FluentCart, FluentCommunity, FluentBoards and later ones) is checked against this list before a pull request is merged and again before submission.

How to use it:

- **Source** names the page in `docs/n8n/pages/` (or the lint rule in `docs/n8n/lint-rules/`) the item comes from. "Ours" marks a rule we add on top of n8n's.
- **Check** says how the item is enforced: `lint` (fails `npm run lint`), `lint-warn` (warning, still has to be fixed), `test` (a vitest test in `test/`), `scan` (`npx @n8n/scan-community-package`), or `review` (a person checks it; tick it in the PR).
- Status in this repo is in the last column. ✅ done, ⬜ not yet, ➖ does not apply.

Versions this list was checked against: `@n8n/node-cli` 1.4.1, `@n8n/eslint-plugin-community-nodes` 1.4.1, `n8n-workflow` 3.4.1, n8n stable 2.49.9 (n8n 3.x is in release candidate). Minimum n8n for this package: **2.46.1**. The node no longer depends on a 2.46.1 feature (see C7), but that is the oldest version we plan to test, so it is what the README promises.

---

## A. Toolchain and project setup

| # | Requirement | Source | Check | FluentCRM |
|---|---|---|---|---|
| A1 | Project created with the `n8n-node` CLI (`npm create @n8n/node@latest`), and built, linted, run and released only through it (`npm run build`, `lint`, `lint:fix`, `dev`, `release`). Never call `tsc`, `eslint` or `npm publish` directly. | using-the-n8n-node-tool, verification-guidelines, submit-community-nodes | review | ✅ |
| A2 | Node.js 24 or later for development (the docs' minimum). CI uses `lts/*`. | set-up-your-development-environment | review | ✅ CI; local dev on 22 works |
| A3 | `eslint.config.mjs` is byte-for-byte the CLI template. Never edit it. `n8n.strict: true` makes `n8n-node lint` fail on any change. | test-your-node_node-linter, lint `n8n-object-validation` | lint | ✅ |
| A4 | `n8n.strict: true` stays on and `n8n-node cloud-support` stays enabled. Never run `cloud-support disable`, even when lint suggests it. | using-the-n8n-node-tool, ours | lint | ✅ |
| A5 | Template files kept in step with the CLI: `AGENTS.md`, `.agents/*.md`, `.github/workflows/{ci,publish}.yml`, `.github/dependabot.yml`, `.vscode/*`, `.prettierrc.js`. Compare with `npm pack @n8n/node-cli` after each CLI release. | ours | review | ✅ synced to 1.4.1 |
| A6 | `@n8n/node-cli` is a devDependency at 0.23.0 or later (provenance support). Template pins it as `"*"`; the lockfile pins the real version. | submit-community-nodes | review | ✅ 1.4.1 |
| A7 | `eslint` stays the exact 9.x devDependency the template ships (9.32.0). | ours (template) | review | ✅ |
| A8 | Lint exceptions only for a real reason, one line at a time, with the reason in a comment. | test-your-node_node-linter | review | ✅ none |
| A9 | Recommended editor setup: VS Code with ESLint, EditorConfig and Prettier. | set-up-your-development-environment | review | ✅ `.vscode/extensions.json` |
| A10 | `npm run lint` runs three rule sets, all must pass: `@n8n/eslint-plugin-community-nodes` (53 rules, `lint-rules/README.md`), `eslint-plugin-n8n-nodes-base` 2.0.0 (132 rules for package.json, credentials and nodes, `lint-rules/n8n-nodes-base-rules.md`), and typescript-eslint recommended plus `no-console`. | node-linter, node-cli `configs/eslint.js` | lint | ✅ |

## B. package.json

| # | Requirement | Source | Check | FluentCRM |
|---|---|---|---|---|
| B1 | Name is `n8n-nodes-<name>` or `@<scope>/n8n-nodes-<name>`. | submit-community-nodes, lint `package-name-convention` | lint | ✅ |
| B2 | `keywords` includes `n8n-community-node-package`. | submit-community-nodes | scan, review | ✅ |
| B3 | Every node and credential is registered under `n8n.nodes` / `n8n.credentials` with `dist/` paths, `n8nNodesApiVersion: 1`. | submit-community-nodes, lint `n8n-object-validation`, `node-registration-complete` | lint | ✅ |
| B4 | Each registered file exports a class named after the file. | lint `class-name-matches-filename` | lint | ✅ |
| B5 | No runtime `dependencies`. | verification-guidelines, lint `no-runtime-dependencies` | lint | ✅ |
| B6 | `peerDependencies` holds only `"n8n-workflow": "*"` (plus `@n8n/ai-node-sdk` for AI nodes). | lint `valid-peer-dependencies` | lint | ✅ |
| B7 | No `overrides` field. | lint `no-overrides-field` | lint | ✅ |
| B8 | No lifecycle scripts (`prepare`, `preinstall`, `postinstall` and so on). `prepublishOnly: n8n-node prerelease` from the template is allowed. | lint `no-forbidden-lifecycle-scripts` | lint | ✅ |
| B9 | No unresolved template placeholders. | lint `no-template-placeholders` | lint | ✅ |
| B10 | Non-empty `description`, valid `version`, `author` with name and email, `homepage` URL, non-empty `files` (`["dist"]`). | lint `valid-description`, `require-version`, `valid-author`, `require-homepage`, `require-files-array` | lint | ✅ |
| B11 | `license` is `MIT`. | verification-guidelines | review | ✅ |
| B12 | `repository.url` is the public GitHub repo, and the npm author matches the repo owner. | verification-guidelines | review | ⬜ repo is private today |

## C. Node description (base file)

| # | Requirement | Source | Check | FluentCRM |
|---|---|---|---|---|
| C1 | Declarative style for the action node. Programmatic only for triggers, non-REST APIs, heavy transforms or feature-based versioning, and the reason is written down. | choose-a-node-building-style, code-standards | review | ✅ action node declarative; trigger programmatic |
| C2 | One third-party service per package; at most one action node plus one trigger node for that service. Not a duplicate of an existing node. Not a logic or flow-control node. | verification-guidelines | review | ✅ |
| C3 | `displayName` in Title Case, no "Node" in it. Trigger display name ends in " Trigger". | node-ui-design, lint `trigger-node-conventions` | lint, review | ✅ |
| C4 | `icon` set, `file:` protocol, file exists, square SVG (or 60×60 PNG). Light and dark variants, each readable on its background. No Font Awesome and no `defaults.color` (removed in n8n 3.0). | standard-parameters, node-ui-design, troubleshooting, lint `icon-validation`, `icon-prefer-themed-variants`, `icon-contrast` | lint, lint-warn | ✅ |
| C5 | `subtitle` set from the main parameters, e.g. `={{$parameter["operation"] + ": " + $parameter["resource"]}}`. | node-ui-design, lint `require-node-description-fields` | lint | ✅ |
| C6 | `inputs`/`outputs` use `NodeConnectionTypes`, never string literals or type-erasing casts. | standard-parameters, lint `node-connection-type-literal`, `no-unsafe-connection-type-cast` | lint | ✅ |
| C7 | `requestDefaults.baseURL` set. Every path segment that comes from a parameter is wrapped in `toPathSegment()` (n8n 2.46.1+). Query values go through `routing.send` with `type: 'query'`, never into the URL. | standard-parameters, `.agents/nodes-declarative.md` | test | ✅ with two deliberate differences: no `baseURL` in `requestDefaults`, because the credential builds the site URL (pretty or plain permalinks) for every request, including the credential test; and path IDs go through the `resolvePathParameters` preSend, which applies `pathSegment()` (the same encoding and dot-segment check as `toPathSegment()`) and also resolves a contact chosen by email. Tested in `test/hooks.test.ts` and `test/operations.test.ts`. |
| C8 | Action nodes set `usableAsTool: true` (false only for binary-heavy nodes). Triggers never set it. | lint `node-usable-as-tool`, `.agents/nodes.md` | lint | ✅ |
| C9 | Exactly one credential per node. Credentials referenced exist in this package. | lint `single-credential-per-node`, `valid-credential-references`, `no-credential-reuse` | lint | ✅ |
| C10 | `version` set; changes after release use light versioning (`version: [1, 1.1]` + `@version` in `displayOptions`). Declarative nodes never use full versioning. | versioning, `.agents/versioning.md` | review | ✅ v1 |
| C11 | Codex file `<Name>.node.json` next to the base file: `node` is `<package-name>.<node name>`, `nodeVersion` matches, `codexVersion: "1.0"`, `categories` only from the fixed list (Data & Storage, Finance & Accounting, Marketing & Content, Productivity, Miscellaneous, Sales, Development, Analytics, Communication, Utility), `resources` links to the docs. Never `trigger` or `output` as a category. | codex-files, `.agents/nodes.md`, lint `valid-node-categories` | lint, test | ✅ |
| C12 | No `builderHint` text with `={{…}}` or connection-type strings. | lint `no-builder-hint-leakage` | lint | ➖ none used |

## D. Resources, operations and parameters

| # | Requirement | Source | Check | FluentCRM |
|---|---|---|---|---|
| D1 | First field `Resource` (`name: 'resource'`), second `Operation` (`name: 'operation'`), both `noDataExpression: true`. More than 5 operations means they must be grouped under resources. | node-ui-design, standard-parameters, code-standards, lint `resource-operation-pattern` | lint, test | ✅ |
| D2 | Every operation has `name` (Title Case, without the resource when the object is the resource), `value`, `action` (sentence case, includes the resource, no articles) and `description` (sentence case, reworded, more detail than the name). | ux-guidelines, lint `operation-name-repeats-resource`, `resource-operation-pattern` | lint, test | ✅ |
| D3 | Standard vocabulary: Create, Create or Update (upsert, always a separate operation), Delete, Get, Get Many, Update; Clear, Insert, Append where they fit. `getAll` action starts with "Get many", `upsert` with "Create or update". Descriptions follow the vocabulary templates (e.g. "Create a new contact or update an existing one (upsert)"). | ux-guidelines, node-ui-design, lint `operation-standard-action` | lint-warn, test | ✅ |
| D4 | Aim for full CRUD per resource where the API allows it. | ux-guidelines | review | ✅ for MVP resources |
| D5 | When the object is inside the resource, name it ("Get Notes", "Add Tags"). | ux-guidelines | review | ✅ |
| D6 | Single-record pickers use a Resource Locator, default mode `list` (with a searchable `listSearch` method), plus an ID mode (and URL mode if the service has record URLs). Accept extra input gracefully (a full URL, an email). | ux-guidelines, node-ui-design, node-ui-elements | test, review | ✅ |
| D7 | Reuse one internal name per concept across operations (`contactId`, `tagId`, …), shown with `displayOptions` so only one is visible at a time. | code-standards | review | ✅ |
| D8 | Required fields shown up front, most important first, broad to narrow. Optional fields under an "Additional Fields" / "Update Fields" collection, alphabetical, with defaults stated in the description. | node-ui-design, standard-parameters | test, review | ✅ |
| D9 | No optional top-level JSON fields; use typed parameters in a collection. JSON inputs accept both typed JSON and an expression. | lint `open-ended-node-fields`, node-ui-design | lint-warn | ✅ |
| D10 | Get Many has `Return All` (boolean) and `Limit` (shown when Return All is off, `maxResults`), handles pagination, and outputs one item per record. Sorting, if offered, sits in its own collection below "Options". | `.agents/nodes.md`, ux-guidelines | test | ✅ |
| D11 | Responses with more than 10 fields get `Simplify` (boolean), description exactly "Whether to return a simplified version of the response instead of the raw data", at most 10 fields, most used first, flattened. | ux-guidelines, node-ui-design | test | ✅ contacts and companies |
| D12 | AI tools (`usableAsTool`) with large outputs: an `Output` option (Simplified, Raw, Selected fields, always including the ID) is recommended. | ux-guidelines | review | ⬜ planned; Simplify ships first |
| D13 | Delete returns a single item `{ "deleted": true }`. | ux-guidelines | test | ✅ |
| D14 | Dates accept any ISO 8601 string and are converted to the format the service needs. | node-ui-design | test | ✅ date of birth |
| D15 | Boolean operators: offer all-AND or all-OR choices, not mixed. | node-ui-design | review | ➖ |
| D16 | Binary fields are named "Input Data Field Name" / "Output Data Field Name". | node-ui-design | review | ➖ |
| D17 | Trigger event parameter is named "Trigger On" with no tooltip. | node-ui-design | test | ✅ |
| D18 | Validate input before sending where possible (email format, required IDs). | node-ui-design | test | ✅ |

## E. Copy (all user-visible text)

| # | Requirement | Source | Check | FluentCRM |
|---|---|---|---|---|
| E1 | Title Case: node name, parameter display names, dropdown option names, subtitle. Sentence case: actions, descriptions, tooltips, hints, option descriptions. | ux-guidelines, node-ui-design | test | ✅ |
| E2 | Tooltips and info boxes: no full stop for one sentence, full stops when more than one. | node-ui-design | review | ✅ |
| E3 | Booleans start with "Whether". | ux-guidelines | test | ✅ |
| E4 | Placeholders start with "e.g." and use n8n's sample values (`e.g. nathan@example.com`, `e.g. Nathan`, `e.g. Smith`). | ux-guidelines | test | ✅ |
| E5 | Refer to other parameters in 'single quotes'. | ux-guidelines | review | ✅ |
| E6 | The service's UI terms, not API terms ("Contact", not "Subscriber"; "Automation", not "Funnel"). No jargon ("field", not "key"). One term per concept. | ux-guidelines, node-ui-design | review | ✅ |
| E7 | ID pickers without a Resource Locator are named "<Record> Name or ID" with the tooltip "Choose from the list, or specify an ID using an expression". | node-ui-design | review | ➖ all use Resource Locators |
| E8 | Hints are at most 120 characters; longer text goes in the description. | lint `hint-max-length` | lint-warn | ✅ |
| E9 | No emoji in option names. | lint `no-emoji-in-options` | lint | ✅ |
| E10 | Dropdown options sorted alphabetically, default is the most used option, use "All" not "*". | node-ui-design | test | ✅ |
| E11 | Info boxes (`notice`) only for essential information. | node-ui-design | review | ✅ |
| E12 | English only: UI, errors, README. | verification-guidelines | review | ✅ |

## F. Credentials

| # | Requirement | Source | Check | FluentCRM |
|---|---|---|---|---|
| F1 | `name` matches what the node references; `displayName` in Title Case. | troubleshooting, credentials-files | lint | ✅ |
| F2 | `icon` set (file exists, `file:` protocol). | lint `cred-class-field-icon-missing`, `icon-validation` | lint | ✅ |
| F3 | `documentationUrl` is a valid URL (points at the README's credential section). | lint `credential-documentation-url` | lint | ✅ |
| F4 | Secrets are password fields; non-secret fields are not. | ux-guidelines, lint `credential-password-field`, `credential-unnecessary-password` | lint | ✅ |
| F5 | A `test` request against a cheap endpoint the lowest permission level can call. | credentials-files, lint `credential-test-required` | lint | ✅ `GET /reports/ping` |
| F6 | Authentication added only by the credential's `authenticate` (generic or a function), never by node code. No `httpRequest` in a function that also calls `getCredentials()`. | credentials-files, code-standards, lint `no-http-request-with-manual-auth` | lint, test | ✅ |
| F7 | Offer OAuth2 when the service has it. OAuth2 classes have `OAuth2` in class name, `name` and `displayName`, and extend `oAuth2Api`. | ux-guidelines, lint `cred-class-oauth2-naming` | lint, review | ➖ WordPress has no OAuth for this API |
| F8 | No hard-coded secrets anywhere in source. | lint `no-hardcoded-secrets` | lint | ✅ |

## G. Code, requests and errors

| # | Requirement | Source | Check | FluentCRM |
|---|---|---|---|---|
| G1 | TypeScript, proper types, no `any`. | code-standards, AGENTS.md | lint | ✅ |
| G2 | HTTP only through declarative routing or `this.helpers.httpRequestWithAuthentication`. No vendor SDK, no axios/fetch. Imports only from `n8n-workflow`, `lodash`, `moment`, `p-limit`, `luxon`, `zod`, `crypto` or relative paths. | code-standards, http-request-helpers, lint `no-restricted-imports` | lint | ✅ |
| G3 | No environment variables or file system: no `process`, `fs`, `__dirname`, `__filename`, `global(This)`, timers (`setTimeout` etc.; use `sleep`/`sleepWithAbort` from `n8n-workflow`). | verification-guidelines, lint `no-restricted-globals` | lint | ✅ |
| G4 | No `eval`, `Function` constructor or `child_process`. No MCP protocol clients. | lint `no-dangerous-functions`, `no-mcp-protocol-client` | lint | ✅ |
| G5 | No deprecated `n8n-workflow` functions (e.g. `this.helpers.request`). | http-request-helpers, lint `no-deprecated-workflow-functions` | lint | ✅ |
| G6 | Never mutate `this.getInputData()`; clone first. | code-standards | review | ✅ |
| G7 | Programmatic code sets `pairedItem` on every returned item. | item-linking, lint `missing-paired-item` | lint, test | ➖ the only programmatic code is the polling trigger, which has no input items to pair with |
| G8 | Caught errors are wrapped in `NodeApiError` (API) or `NodeOperationError` (validation/config), with `itemIndex`. Raw errors are not re-thrown. | error-handling, lint `require-node-api-error` | lint, test | ✅ |
| G9 | Error message says what happened, names the parameter's display name and `[item N]`; description says how to fix it. Neither uses "error", "problem", "failure" or "mistake". Only the main message in the red title, the rest in details. | ux-guidelines, node-ui-design | test | ✅ |
| G10 | Declare a failure cause only when the response proves it: `credential-invalid` (401), `rate-limited` (429), `configuration-invalid` (route/record no longer exists or not allowed), `temporarily-unavailable` (5xx). Node states the cause, never what to do. Needs n8n 3.37 to take effect; older versions ignore it. | error-handling | test | ✅ |
| G11 | `continueOnFail()` honoured in programmatic loops. | programmatic-style-execute-method, error-handling | test | ➖ no execute(); RoutingNode handles it |
| G12 | Webhook triggers implement `checkExists`, `create`, `delete`, and never swallow errors in them. | lint `webhook-lifecycle-complete`, `no-silent-error-swallowing` | lint | ➖ polling trigger only for now |
| G13 | No leftover backup, editor or test files under `nodes/` or `credentials/`. Tests live in top-level `test/`. | lint `no-dead-files`, ours | lint | ✅ |

## H. Testing

| # | Requirement | Source | Check | FluentCRM |
|---|---|---|---|---|
| H1 | `npm run lint` clean, including warnings. | test-your-node_node-linter, AGENTS.md | lint | ✅ |
| H2 | `npm run build` clean. | using-the-n8n-node-tool | CI | ✅ |
| H3 | Node runs in a real n8n with `npm run dev` (container from n8n 3.0; Docker or Podman, or `--external-n8n`). Restart `dev` after changing a description. | run-your-node-locally, troubleshooting | review | ⬜ needs Chowderr's machine and a FluentCRM site |
| H4 | `npx @n8n/scan-community-package n8n-nodes-<name>` passes (runs against the published npm package). | verification-guidelines | scan | ⬜ after first publish |
| H5 | Unit tests (ours): every operation's method, URL, query and body keys match the vendor OpenAPI; every custom preSend/postReceive/pagination/listSearch/poll function; the error mapper per status. | ours | test | ✅ |
| H6 | End-to-end (ours): the built node executed by n8n's own routing engine against a mock FluentCRM server. | ours | review | ✅ run by hand on 2026-12-02 (17 cases, n8n-core 3.4.1 `RoutingNode`, pretty and plain URLs, method override, email lookup, pagination, Pro 404, 422, failure inside a 200). Not in `npm test`: `n8n-core` is about 400 MB, too heavy for a devDependency. |

## I. Documentation

| # | Requirement | Source | Check | FluentCRM |
|---|---|---|---|---|
| I1 | README with: what the node does, install steps, the operations list, credential setup (all auth details), compatibility (minimum n8n version), usage examples / example workflows, links to the service's API docs. | verification-guidelines, submit-community-nodes | review | ✅ |
| I2 | CHANGELOG.md updated whenever the version changes (the release command writes it). | AGENTS.md | review | ✅ |
| I3 | The codex `resources` and credential `documentationUrl` point at real pages. | codex-files | test | ✅ |

## J. Publishing and submission

| # | Requirement | Source | Check | FluentCRM |
|---|---|---|---|---|
| J1 | Published only from GitHub Actions (`publish.yml` from the template) with an npm provenance statement. Release by running `npm run release` locally on main (bumps, tags, pushes); the tag runs the workflow. Never `npm publish` from a laptop. Required for every community node since 2026-05-01. | verification-guidelines, submit-community-nodes, using-the-n8n-node-tool | review | ⬜ |
| J2 | npm Trusted Publishing set up for the package (owner, repo, workflow file `publish.yml`), or an `NPM_TOKEN` granular token as fallback. | submit-community-nodes | review | ⬜ needs Chowderr on npmjs.com |
| J3 | Repo public, URL matches npm `repository`, npm author matches the repo owner, link works. | verification-guidelines | review | ⬜ |
| J4 | Submitted through the Creator Portal (https://creators.n8n.io/nodes). Review takes up to four weeks. n8n can reject nodes that compete with its paid features. | submit-community-nodes | review | ⬜ |

## K. WPManageNinja rules that apply to every Fluent node (ours)

| # | Requirement | Source | Check | FluentCRM |
|---|---|---|---|---|
| K1 | Credential: WordPress site URL, username (the login, not the email), application password (password field), URL style (pretty `/wp-json/` or plain `?rest_route=`), and "send PUT/PATCH/DELETE as POST" (method override). Help text covers HTTPS and the Apache `Authorization` header fix. | API pack §2 | test | ✅ |
| K2 | One request helper, one paginator (`page` + `per_page` in the query, each list's own wrapper key), one error mapper (401, 403, 404, 422 shapes, "failure inside a 200"), and Pro-route detection that turns WordPress `rest_no_route` on a Pro operation into "needs <Plugin> Pro". | API pack §2, §4 | test | ✅ |
| K3 | Every Pro operation's description starts with "Requires <Plugin> Pro." | API pack §2, `.claude/rules/fluentcrm-api.md` | test | ✅ |
| K4 | Name the plugin, not the company; write "WPManageNinja" exactly. No superlatives or invented numbers. Not presented as official; no WPManageNinja logos. | API pack §3 | review | ✅ icon is our own |
| K5 | No tracking or phone-home. | API pack §3 | review | ✅ |
| K6 | One package per plugin (`n8n-nodes-fluentcart`, …). The shared code is copied, not imported, because verified nodes can't have runtime dependencies. | API pack §3, §4 | review | ✅ |

---

## Differences from `docs/research/n8n-node-standards.md` (written 2026-10-08)

What changed in n8n's docs and tools in the eight weeks since, and what that means for our rules:

1. **`@n8n/node-cli` went from 0.51.3 to 1.4.1.** It now bundles `eslint-plugin-n8n-nodes-base` ^2.0.0, which no longer calls `context.getFilename()`. The ESLint 10 crash that made us pin ESLint 9 is fixed upstream, but the template still ships `eslint` 9.32.0, so we keep the template's pin (A7) rather than our own reason for it.
2. **Linter went from 0.35.0 (45 rules) to 1.4.1 (53 rules).** New since October: `class-name-matches-filename`, `single-credential-per-node`, `no-mcp-protocol-client` (errors) and `operation-name-repeats-resource`, `operation-standard-action`, `open-ended-node-fields`, `hint-max-length`, `icon-contrast` (warnings). The October doc did not list rules such as `require-node-description-fields` (subtitle required), `no-hardcoded-secrets` or `node-connection-type-literal`, which already existed; all are in section C–G now. The repo had two `operation-standard-action` warnings before this work.
3. **`npm run dev` runs n8n in a container from n8n 3.0** (Docker or Podman), with `--n8n-image`, `--n8n-url` and `--external-n8n`. The October doc said it ran `npx n8n@latest`. Node.js minimum for development is now 24.
4. **`toPathSegment()` for path parameters** (`.agents/nodes-declarative.md`, new): wrap every parameter in a routing URL with it; needs n8n 2.46.1+. Not in the October doc.
5. **Failure causes on errors** (error-handling page, new): `failure: { cause }` on `NodeApiError` / `NodeOperationError`, used by n8n 3.37+ for things like polling back-off. Not in the October doc.
6. **`defaults.color` is deprecated and removed in n8n 3.0.** Use file icons only.
7. **Codex categories**: the AGENTS.md template now tells agents to check the community category list; the October doc already listed the same ten values.
8. **New template file** `.github/dependabot.yml` (weekly npm, monthly Actions updates). Added.
9. **Publishing**: unchanged in substance. Provenance from GitHub Actions is now required for *all* community nodes from 2026-05-01 (the verification page wording), not only verified ones. The docs page for `n8n-node release` still says it publishes to npm; the CLI source says it only publishes in CI. Our release rule (local `npm run release` on main, CI publishes) still matches the CLI's actual behaviour.
10. **Unchanged and still correct** in the October doc: strict mode locks `eslint.config.mjs`; no `overrides`; no runtime dependencies; `IHttpRequestOptions` has no `redirect`; tests outside `nodes/`; triggers must be programmatic; credential test required.
