---
paths: ["nodes/**"]
---
# Node UX (n8n verification bar)

Source: https://docs.n8n.io/connect/create-nodes/build-your-node/reference/ux-guidelines. Adds to `.agents/nodes.md`; does not repeat it.

- Per resource aim for: Create, Create or Update, Delete, Get, Get Many, Update, where the API supports them.
- Operation `name` is Title Case without the resource ("Delete"). `action` is sentence case with the resource and no articles ("Delete contact"). `description` is sentence case and reworded ("Permanently remove a contact").
- Display names and dropdown titles are Title Case. Descriptions, hints and tooltips are sentence case and end with a period. Booleans start with "Whether". Placeholders start with "e.g.". Refer to other parameters in 'single quotes'. No emoji.
- Single-item pickers use `resourceLocator`: default mode `list` (with a `listSearch` method), plus an `id` mode, plus `url` when the service has item URLs.
- Get Many has `returnAll` and `limit` (shown when `returnAll` is false), handles pagination, and returns one n8n item per record.
- Responses with more than 10 fields get a `simplify` boolean ("Whether to return a simplified version of the response instead of the raw data") returning the 10 or fewer most-used fields.
- Delete returns `{ "deleted": true }`.
- `usableAsTool: true` on action nodes, never on triggers.
- Errors: the message says what happened, names the parameter's display name and the item (`[item N]`); the description says how to fix it. Use NodeApiError for API errors and NodeOperationError for validation. Avoid the words "error", "problem", "failure", "mistake" in messages.
- One internal name per concept across operations (for example `contactId`), shown with `displayOptions`.
- Icons: referenced with `file:`, light and dark variants, square canvas. Codex `<Name>.node.json` categories come from n8n's fixed list.
- After changing a `description`, restart `npm run dev`; hot reload does not pick it up.
