# FluentCRM Pro (FluentCampaign Pro 3.3.5): REST routes

Source: `fluentcampaign-pro` 3.3.5 plugin zip, read on 2026-12-08. Route data: `fluentcrm-pro-routes.json` (135 routes, one object per method + path). Each entry gives the controller method, its `file:line`, the route line, the policy, params (`in`, `required`, `type`, sanitizer), the response shape and quirks. Paths are relative to `/wp-json/fluent-crm/v2`.

The free FluentCRM plugin was not part of this read, so a few things are marked unverified in the JSON:
- the capabilities checked by the free `CampaignPolicy`, `SettingsPolicy` and `TemplatePolicy`;
- the default HTTP status of `sendError` (probably 423);
- how the framework picks a policy method named after a controller method.

## Where routes are registered

| File | Routes | Loaded when |
|---|---|---|
| `app/Http/Routes/api.php` | 83 | Always, on `rest_api_init`, once Pro boots (FluentCRM core at or above `FLUENTCRM_MIN_PRO_VERSION`) |
| `app/Modules/Messaging/Http/messaging_api.php` | 52 | Only when the experimental setting `messaging_module` is `yes` (option `_fluentcrm_experimental_settings`). On first load it is set to `yes` if the old `_fc_sms_enable` or `_fc_whatsapp_enable` option was `yes`. |

**Licence gating:** routes do not depend on the licence. A missing or expired licence only adds admin notices, blocks updates and leaves the visual email builder without a hash. `/campaign-pro-settings/license` itself calls the vendor licence server.

## Routes by resource

| Resource | Count | Controller | Policy |
|---|---|---|---|
| `/sequences` | 19 | SequenceController, SequenceMailController | SequencePolicy |
| `/recurring-campaigns` | 14 | RecurringCampaignController | SequencePolicy |
| `/exports/*` (POST) | 9 | ExportController | ExportPolicy, CampaignPolicy, TemplatePolicy, DynamicSegmentPolicy |
| `/subscribers-export` (GET, POST) | 2 | ExportController | ExportPolicy |
| `/dynamic-segments` | 9 | DynamicSegmentController | DynamicSegmentPolicy |
| `/campaigns-pro` | 7 | CampaignsProController, DynamicPostDataController | CampaignPolicy |
| `/smart-links` | 5 | SmartLinksController | SmartLinksPolicy |
| `/campaign-pro-settings` license, sms, whatsapp-settings | 8 | LicenseController, MessageSettingsController | SettingsPolicy |
| `/campaign-pro-settings/managers` | 4 | ManagerController | ManagerPolicy |
| `/commerce-reports/{provider}` | 2 | CommerceReportsController | SettingsPolicy |
| `/reports/*` (top-campaigns, messaging-performance, messaging-stats, campaign-calendar) | 4 | ProReportController | SettingsPolicy / CampaignPolicy |
| `/messaging/campaigns`, `/messaging/subscribers`, `/messaging/messages` | 33 | MessageController | MessagePolicy |
| `/messaging/migration` | 2 | MessageMigrationController | SettingsPolicy |
| `/messaging/threads` | 8 | MessageThreadController | InboxPolicy |
| `/whatsapp` | 9 | WhatsAppTemplateController | MessagePolicy |

### Free routes, not Pro

The brief listed five routes that the free plugin registers. They are not in this file:
- `/editor-patterns`, `/editor-pattern-categories` and `/editor/cart-products`: block-editor internals from the free `FluentBlockEditorHandler`.
- `GET /funnels/subscriber/{id}/automations` and `GET /reports/automations/{id}/steps`: free `api.php`.

All five are covered in `fluentcrm-api.md`.

## Gating and permissions

- **Policy methods override the default check.** When a policy has a method named after the controller method, only that method runs, not `verifyRequest`:
  - `MessagePolicy`: `delete`, `deleteMessages` and `handleBulkAction` need `fcrm_manage_email_delete`. `updateConsent` needs `fcrm_manage_contacts`. These skip the "a channel is active" check.
  - `InboxPolicy`: thread consent needs only `fcrm_manage_contacts`. `GET /messaging/threads/recipients` needs `fcrm_manage_emails`.
  - `SequencePolicy`: the bulk-delete rules (`handleSequenceBulkDelete`, `handleRecurringBulkAction`) need `fcrm_manage_email_delete`.
- **MessagePolicy needs an active channel.** Its default check refuses when no SMS or WhatsApp channel is active. The `/messaging/threads` inbox routes work with every channel off.
- **Exports need a nonce.** The `exports/*` routes check a `_wpnonce` with `wp_verify_nonce(…, 'wp_rest')` and return 403 otherwise. A cookie-session nonce is likely to fail with Application Password auth (not tested live). `subscribers-export` needs no nonce.

## Quirks that matter for a node

**Write operations that replace data**
- `PUT /sequences/{id}/email/{email_id}` is a full write. Omitted `settings` drops the timings and `template_config`. `title` is reset from `email_subject`, and `template_id` falls back to 0.
- `POST /recurring-campaigns/{id}/update-settings` and `/update-campaign-data` replace the whole `settings` object. `update-settings` stores it unsanitized.
- `POST /recurring-campaigns/{id}/emails/update-email` with `step=edit` sets omitted `settings` and `design_template` to null.
- `PUT /messaging/campaigns/{id}` replaces `settings` unsanitized and ignores `sender_number`, `delay`, `scheduled_at` and `channel`.
- `PUT /smart-links/{id}` rebuilds `actions` from the request. Omitted tags, lists, `detach_actions` or `auto_login` are cleared.
- Saving SMS or WhatsApp settings rewrites every provider's block. An omitted credential is blanked unless the masked `****` value is sent back.

**Labels and defaults that act unexpectedly**
- The `update-labels` routes (recurring and messaging) detach labels unless `action=attach` is sent.
- `POST /recurring-campaigns/{id}/change-status` treats any status other than `active` as `draft`.
- `PATCH /sequences/{id}/email/{email_id}/delay` accepts the unit `Months` only with a capital M. Lowercase `months` silently becomes days.

**Wrong-target and misleading responses**
- `PUT /campaign-pro-settings/managers/{id}` ignores `{id}` and finds the user by `manager.email`.
- `DELETE /sequences/{id}/email/{email_id}` deletes campaign emails, metrics and meta for `campaign_id = email_id` even when the email does not belong to `{id}`.
- These calls return success even when nothing matched:
  - recurring `delete-bulk` and `do-bulk-action`;
  - smart-link DELETE;
  - `DELETE /sequences/{id}` for unknown ids.

**GET requests that write**
- `GET /recurring-campaigns/{id}/emails/{email_id}` and `GET /messaging/campaigns/{id}/status` move an overdue `scheduled` item to `working`.
- `GET /dynamic-segments/{slug}/subscribers/{id}` rewrites old-format custom segments.
- `GET /campaign-pro-settings/license` calls the licence server and rewrites the licence option.

**Calls that send immediately**
These send email, SMS or WhatsApp in the request, or queue it at once:
- `/campaigns-pro/{id}/resend-*`;
- `/messaging/campaigns/{id}/schedule`;
- `/messaging/subscribers/{id}/send` (SMS only, ignores `channel`);
- `/messaging/messages/{id}/resend`;
- `/messaging/threads/{id}/messages`;
- `/whatsapp/subscribers/{id}/send`.

Free-form WhatsApp needs an inbound message within the last 24 hours.

**Response shapes**
- `exports/*` write a CSV or JSON attachment and exit, so the response is not REST JSON. Missing ids return plain text with HTTP 200.
- `GET /whatsapp/templates` returns a paginator only when `channel`, `search`, `status`, `per_page` or `page` is in the query. Otherwise it returns a plain array.
- `GET /dynamic-segments/{slug}/subscribers/{id}` returns `false` with HTTP 200 for an unknown slug.

**Route constraints and crashes**
- No `->int()` constraint on:
  - `DELETE /dynamic-segments/{id}`;
  - smart-links PUT and DELETE;
  - `campaigns-pro/{id}/*`;
  - `POST /sequences/{id}/reapply`;
  - `PUT /messaging/campaigns/{id}`.
- `GET /sequences/{id}/email/{email_id}` returns a 500 on PHP 8 without `with` (an array).
- `GET /campaigns-pro/products` calls `wc_get_products` with no WooCommerce check.

**Secrets**
- The licence GET and POST mask the key, but the locally built `renew_url` can carry the full key in its query string.
- The SMS and WhatsApp settings return AWS `access_key_id`, Meta `verify_token` and the webhook hash in clear. Only password fields are masked.

## Pro changes to free routes

Pro does not override free controllers. It extends their data through filters and actions:

| Free area | Pro hooks | Effect |
|---|---|---|
| Contacts list, filters, segments | `fluentcrm_advanced_filter_options`, `fluentcrm_contacts_filter_{provider}`, `fluent_crm/contacts_filter_segment_*`, `fluentcrm_segment_paginate_contact_ids`, `fluentcrm_dynamic_segment_{slug}` | Adds Woo, EDD, LifterLMS, LearnPress, AffiliateWP, event-tracking and messaging-status filters. Campaigns can target dynamic segments. |
| Automations (`/funnels`) | `fluentcrm_funnel_blocks`, `fluentcrm_funnel_block_fields`, `fluentcrm_automation_condition_groups`, `fluentcrm_funnel_sequence_*`, `fluent_crm/funnel_privileged_actions` | Adds Pro triggers, actions, benchmarks, conditional splits and A/B tests. WP-user actions are guarded as privileged. |
| Campaigns and templates | `fluent_crm/update_campaign_compose`, `fluent_crm/campaign_data`, `fluent_crm/campaign_duplicated`, `fluent_crm/email_design_templates`, `fluent_crm/email_template_*` | Adds the visual-builder design config to campaign data and templates. |
| Contact profile | `fluentcrm_profile_sections`, `fluent_crm/subscriber_info_widgets`, `fluent_crm/subscriber_top_widgets`, `fluent_crm/purchase_history_providers`, `fluent_crm/contact_purchase_stat_*`, `fluent_crm/contact_lifetime_value` | Adds commerce, course and messaging profile sections, and purchase history (SureCart, Voxel and others). |
| Reports and dashboard | `fluent_crm/advanced_report_providers`, `fluent_crm/sales_stats`, `fluentcrm_commerce_provider` | Adds commerce report providers and sales stats. |
| Settings | `fluentcrm_deep_integration_providers`, `fluentcrm_deep_integration_sync_*` / `save_*`, `fluent_crm/double_optin_options`, `fluent_crm/audit_log_events`, `fluent_crm/experimental_settings_saved` | Adds deep-integration sync and save, double opt-in options and audit-log events. |
| Import, smart codes, ajax options | `fluent_crm/import_providers`, `fluent_crm/smartcode_groups`, `fluent_crm/extended_smart_codes`, `fluentcrm_ajax_options_*` | Adds import drivers, smart-code groups and option lists for coupons, products and WhatsApp templates. |
| MCP (Abilities API) | `fluent_crm/mcp_loaded`, `fluent_crm/mcp_ability_names` | Registers the abilities `fluent-crm/list-sequences`, `get-sequence` and `manage-sequence-subscribers` when `wp_register_ability` exists. |
