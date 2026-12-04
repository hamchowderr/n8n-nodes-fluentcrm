# n8n reference snapshot

Copies of n8n's own node-building guidance, kept in the repo so every node we build is checked against the same text. Read these before changing anything under `nodes/` or `credentials/`. The checklist built from them is `docs/n8n-node-checklist.md`.

| Folder | What it is | Source | Taken |
|---|---|---|---|
| `pages/` | All 36 pages of n8n's "Create nodes" docs, as the Markdown n8n publishes for each page. File names follow the URL path under `/connect/create-nodes/`, with `/` turned into `_`. | https://docs.n8n.io/llms.txt (index), each page's `.md` twin | 2026-12-02 |
| `lint-rules/` | The rule list (`README.md`) and one page per rule of the n8n node linter, `@n8n/eslint-plugin-community-nodes` 1.4.1, the version bundled with `@n8n/node-cli` 1.4.1. | npm package `@n8n/eslint-plugin-community-nodes@1.4.1`, `docs/rules/` | 2026-12-02 |
| `lint-rules/n8n-nodes-base-rules.md` | The older `eslint-plugin-n8n-nodes-base` rules that `n8n-node lint` also runs (package.json, credential and node files), with the level the CLI sets. | generated from `eslint-plugin-n8n-nodes-base` 2.0.0 and `@n8n/node-cli` 1.4.1 `dist/configs/eslint.js` | 2026-12-02 |

The pages most often needed:

- `pages/build-your-node_using-the-n8n-node-tool.md`: the `n8n-node` CLI (new, build, dev, lint, release).
- `pages/test-your-node_node-linter.md`: the linter; never edit `eslint.config.mjs`.
- `pages/build-your-node_reference_verification-guidelines.md`: what n8n checks before verifying a node.
- `pages/build-your-node_reference_ux-guidelines.md`: naming, copy, Simplify, delete output, errors.
- `pages/plan-your-node_node-ui-design.md`: field order, hints, tooltips, IDs, dates, icons.
- `pages/build-your-node_reference_error-handling.md`: `NodeApiError`, `NodeOperationError`, failure causes.
- `pages/deploy-your-node_submit-community-nodes.md`: npm provenance and the Creator Portal.

## Refreshing

Before starting a new node, or at least monthly, refresh both folders and diff them:

```sh
curl -s https://docs.n8n.io/llms.txt | grep -o 'https://docs.n8n.io/connect/create-nodes[^)]*\.md' | sort -u
npm view @n8n/node-cli version
npm view @n8n/node-cli dependencies   # shows the bundled eslint-plugin-community-nodes version
npm pack @n8n/eslint-plugin-community-nodes@<that version>
```

Anything that changed goes into `docs/n8n-node-checklist.md`, with the date.
