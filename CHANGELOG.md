# Changelog

## Unreleased

- FluentCRM node: Contact, Contact Note, Tag, List, Company, Company Note, Email Sequence (Pro) and Sequence Email (Pro) resources. Company Bulk Update changes the category or type of several companies.
- Custom Field resource: create, update, delete and list contact or company custom fields, and rename a field group. Other fields are kept.
- Template resource: create, update, duplicate, delete and list email templates, and list smart codes.
- Campaign resource: create, update, schedule, pause, resume, test, preview, stats and bulk delete for email campaigns, plus Create and Send, which does the whole flow in one step.
- Automation resource: create, clone, publish, rename, change trigger, save steps from JSON, import, reports, and the contacts in an automation.
- AI agents: every operation that returns a record with more than 10 fields has an **Output** option: Simplified (default), Raw, or Selected Fields, which always keeps the ID. This covers Create or Update, Search, campaign sends and automation runs. Every required or choice field has a description a model can read.
- Contact Create or Update uses FluentCRM's documented upsert (`POST /subscribers` with `__force_update`) and returns the saved contact. It needs FluentCRM 3.2.6 or later and has a required Status field. Automation Save Steps sends its JSON unchanged; use `funnel_settings` for the trigger settings.
- FluentCRM Trigger: polling for new and updated contacts.
- FluentCRM API credential: application password, plain-permalink sites, method override, custom REST namespace.
