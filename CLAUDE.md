@AGENTS.md

# n8n-nodes-fluentcrm — project rules

## What this is

- n8n community node for FluentCRM, the WordPress CRM and email marketing plugin. It covers the whole REST API: 269 free-plugin operations and 92 Pro operations. Package `n8n-nodes-fluentcrm`, repo `hamchowderr/n8n-nodes-fluentcrm`, MIT.
- Target: verified community node, installable on n8n Cloud. Every change keeps `n8n.strict: true` lint passing.
- Shape: one action node (`nodes/Fluentcrm`, declarative with programmatic hooks where the research marks P), one trigger node (polling on Free, webhook on Pro), one credential (`credentials/FluentcrmApi.credentials.ts`).
- PRD: `2. Areas/Product Manager/PRDs/FluentCRM n8n Node.md` in the Obsidian vault.

## Read first

- `AGENTS.md` and `.agents/*.md`: n8n's own guidance on nodes, credentials, properties and versioning. Not repeated here; do not edit them.
- `.claude/rules/*.md`: vendor docs first, node UX, credentials and secrets, the build/lint/test gate, release and publish, branching.
- `docs/research/fluentcrm-api.md`: the build contract. §3 is the full endpoint inventory, §5 the gotchas, §6 the resource → operation map, §9 the items still to verify. `docs/research/fluentcrm-operations.json` has every operation's parameters and response keys.
- `docs/research/n8n-node-standards.md`: toolchain and verification research.

## Vendor ground truth

- Docs: https://developers.fluentcrm.com/rest-api (the old rest-api.fluentcrm.com site is unmaintained). Free routes verified against the plugin's `app/Http/Routes/api.php` (3.2.5).
- Auth: WordPress application password over HTTP Basic, against `{site}/wp-json/fluent-crm/v2`. The username is the WP login, not the email. On free FluentCRM the user must be an Administrator. Plain-permalink sites need `?rest_route=`. The namespace can be changed by `FLUENTCRM_REST_NAMESPACE`. Credential test: `GET /reports/ping`.
- Pagination: `page` + `per_page` in the query string (a JSON body `per_page` is ignored). Each resource wraps its list in a differently named key.
- Errors: 422 with a field → rule → message map; "not found" is often a 422; a few failures arrive inside a 200. No rate limits of its own.
- Verified quirks (add as found, with the date and how it was verified):
  - Contact upsert: use `POST /subscribers/bulk-add-update` with one contact. The single-create force-update path sends a double opt-in email regardless of `double_optin` (research, 2026-10-09).
  - `PUT /custom-fields/contacts` replaces every field definition: read, merge, write (research, 2026-10-09).
  - `sync-segments` matches by slug unless `find_by=id` (research, 2026-10-09).
- Vault notes: `FluentCRM Developer Reference` (endpoint counts out of date), `reference_fluentcrm_custom_fields_not_numeric`.

## Commands

`npm run dev` | `build` | `lint` | `lint:fix` | `test` | `release`. All go through `n8n-node`; never call `tsc`, `eslint` or `npm publish` directly. Start `npm run dev` in its own terminal.

## Work tracking

Beads (`bd`, prefix `fluentcrm`). Start with `bd list --status in_progress`, then `bd ready`. Milestones: Foundation → MVP → Pro → Release.
