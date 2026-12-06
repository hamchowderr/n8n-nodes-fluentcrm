---
paths: ["nodes/**", "credentials/**", "test/**", "docs/research/**"]
---
# FluentCRM API facts

The facts every request has to respect. Full detail and sources: `docs/research/`. Add each newly verified quirk to the list below, with the date and how it was verified.

- Docs: https://developers.fluentcrm.com/rest-api (the old rest-api.fluentcrm.com site is unmaintained). Free routes verified against the plugin's `app/Http/Routes/api.php` (3.2.5).
- Auth: WordPress application password over HTTP Basic, against `{site}/wp-json/fluent-crm/v2`. The username is the WP login, not the email. On free FluentCRM the user must be an Administrator. Plain-permalink sites need `?rest_route=`. The namespace can be changed by `FLUENTCRM_REST_NAMESPACE`. Credential test: `GET /reports/ping`.
- Pagination: `page` + `per_page` in the query string (a JSON body `per_page` is ignored). Each resource wraps its list in a differently named key.
- Follow the API as it is; no workarounds. When FluentCRM misbehaves or its docs are wrong: verify (source + live), record it below, and report it upstream on the plugin's WordPress.org support forum (wordpress.org/support/plugin/fluent-crm), grouping related findings in one topic. Chowderr's rule, 2026-12-04.
- Errors: 422 with a field → rule → message map; "not found" is often a 422; a few failures arrive inside a 200. No rate limits of its own.
- Verified quirks (add each one as it is found, with the date and how it was verified):
  - Contact upsert: the documented `POST /subscribers` with `__force_update: yes` returns the contact record: `tags` only when tags were sent, never `lists` or `stats` (its docs list all three). It never changes a subscribed contact's status; any other status is overwritten. Up to 3.2.5 it sent a double opt-in email whatever `double_optin` said; fixed in 3.2.6 (source 3.2.5/3.2.6/3.3.5 and live 3.3.5, 2026-12-04). The bulk endpoint answers with only `id`, `email`, `status`.
  - `PUT /custom-fields/contacts` replaces every field definition: read, merge, write (research, 2026-10-09).
  - `sync-segments` matches by slug unless `find_by=id` (research, 2026-10-09).
  - `/subscribers` sorts by `updated_at` (allow-listed in `ContactsQuery::SORTABLE_COLUMNS`), with `id` as the tie-break (plugin source 3.3.5, 2026-12-02).
  - `GET /lists` returns `{ lists: [...], pagination }`, not a paginator; tags still use `tags.data` (live, 3.3.5, 2026-12-02).
  - Companies off: company routes answer 403, not 404 (live and source, 3.3.5, 2026-12-02).
  - Tag and list changes don't touch a contact's `updated_at` (live, 3.3.5, 2026-12-02).
  - `PUT /tags/{id}` and `PUT /lists/{id}` clear an omitted `description`. An omitted tag `slug` is rebuilt from the title; an omitted list `slug` is kept. Both answer with the saved record under `lists` (docs say `lists: 0`). The node sends the current values for unset fields and outputs that record (live, 3.3.5, 2026-12-04).
  - Company bulk category/type: `do-bulk-action` with `change_company_category` / `change_company_type`, value in `new_status`; choices from `/reports/ajax-options?option_key=company_industries|company_types` (source and live, 3.3.5, 2026-12-03).
  - Custom field definitions (contacts and companies) store `field_key` (UI key, e.g. `single-select`) and `type` (`select-one`); company fields use `slug` like contacts. `update_group_name` matches `old_name` against each field's `group` (live, 3.3.5, 2026-12-04).
  - `PUT /templates/{id}` resets `email_subject` to "Email template created at …" when the body leaves it out: send the full current template. Templates are WP posts: list items use `ID`, `GET /templates/{id}` has no ID. Bulk delete is `do-bulk-action` with `action_name: delete_templates` (live, 3.3.5, 2026-12-04).
  - Campaigns: `PUT /campaigns/{id}` needs `title` but keeps other omitted fields. Recipients are list/tag rows (`[{list:'7',tag:'all'}]`, `'all'` for any). `schedule` with no `scheduled_at` sends without polling `processing-stat`; `scheduled_at` `Y-m-d H:i:s` gives status `pending-scheduled`. Bulk delete: `action_name: delete_campaigns`. `DELETE /campaigns/{id}` answers `{success}` (live, 3.3.5, 2026-12-04).
  - Automations (`/funnels`): `POST /funnels/{id}/sequences` reads the trigger settings from `funnel_settings` (`FunnelHelper.php:472`); the documented `settings` key is ignored. The node passes the user's JSON through unchanged. `change-trigger` clears settings and conditions. Contacts added by REST (`sync-segments`, `PUT /subscribers`) did not enter a published list-trigger automation on the lab (live, 3.3.5, 2026-12-04).
  - Labels: `PUT /labels/{id}` clears an omitted `slug` and `color`; create/update take `{label:{title,slug,color}}` and return the color in `settings.color`. `GET /labels` is `{labels:[]}` with no pagination and no single-label GET (live, 3.3.5, 2026-12-05).
  - Incoming webhooks: `PUT /webhooks/{id}` clears omitted `lists`, `tags`, `companies` (keeps name/status) and answers with the whole `webhooks` list. Rows are `{id,key,value:{name,status,lists,tags,url,companies}}`; `GET /webhooks` is not paginated (source `Webhook::saveChanges` + live, 3.3.5, 2026-12-05).
  - Email patterns: `PUT /email-patterns/{id}` changes only the keys sent. Bulk delete `action_name` is `delete_patterns`. `GET /email-patterns/categories` lists the category names used by patterns (strings), not the category records `POST` creates (source + live, 3.3.5, 2026-12-05).
  - Reports: date filters are `date_range[0]`/`date_range[1]` (`Y-m-d`, site time); empty means the last 30 days. Growth and email stats answer `{date: count}` maps; `contacts-by-lists|tags`, `campaigns-list`, `automations`, `emails` are paginators (live, 3.3.5, 2026-12-05).
  - Labels on campaigns: `PUT /campaigns/{id}/update-labels` only handles `action: detach`; `attach` answers 200 and does nothing (source `CampaignController::updateLabels`). Add labels with `do-bulk-action` `apply_labels` (`campaign_ids`, `labels`). Automations' `update-labels` handles attach, detach and sync. Not yet reported upstream (live, 3.3.5, 2026-12-05).
  - Purchase history shape depends on the store: WooCommerce `{orders:{orders,total}}`, FluentCart `{orders:[]}` (live, 3.3.5, 2026-12-05).
  - `GET /users` reads `roles` with `getSafe(..., 'sanitize_text_field')`, so the documented `roles[]` array filters to nothing (total 0); only a single string works. The node has no role filter on Get Many. `POST /import/users` takes `roles` as a JSON array fine and pages 100 users per call until `has_more` is false (live + source, 3.3.5, 2026-12-05). Not yet reported upstream.
  - Abandoned cart routes answer 500 `plugin_exception` while the feature is off in settings (live, 3.3.5, 2026-12-05).
  - `POST /setting/auto_subscribe_settings` empties every group it isn't sent; `POST /setting/abandon-cart` keeps only the keys it is sent. The node reads the current settings and merges the changes in (source `SettingsController::saveAutoSubscribeSettings`, `AbandonCart\SettingsController::saveSettings`, 3.3.5, 2026-12-06).
  - CSV import is two steps: multipart `POST /import/csv-upload` (`file`, `delimiter`, `type`) returns the stored `file` and a suggested `map` of `{csv, table}`; `POST /import/csv-import` takes them and imports 100 rows per `importing_page` until `has_more` is false. `update` must be the string `'true'` (live, 3.3.5, 2026-12-06).
  - `/setting/system-logs/export` and `POST /setting/audit-logs/export` stream CSV, not JSON. Audit log routes answer 422 until the audit log has been turned on once (live, 3.3.5, 2026-12-06).
  - `POST /forms` needs at least one tag and an existing list (422 otherwise); template keys are `inline_subscribe`, `simple_optin`, `with_name_subscribe` (live, 3.3.5, 2026-12-05).
- Vault notes: `FluentCRM Developer Reference` (endpoint counts out of date), `reference_fluentcrm_custom_fields_not_numeric`.

- Pro operations: every operation that needs FluentCRM Pro says so at the start of its description ("Requires FluentCRM Pro."), and a 404 on a Pro route becomes "This operation needs FluentCRM Pro".
