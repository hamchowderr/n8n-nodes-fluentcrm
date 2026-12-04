# n8n-nodes-fluentcrm

This is an n8n community node. It lets you use [FluentCRM](https://fluentcrm.com/) in your n8n workflows.

FluentCRM is a self-hosted CRM and email marketing plugin for WordPress. This node talks to its REST API on your own WordPress site.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

[Installation](#installation)
[Operations](#operations)
[Credentials](#credentials)
[Compatibility](#compatibility)
[Usage](#usage)
[Resources](#resources)
[Version history](#version-history)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation. The package name is `n8n-nodes-fluentcrm`.

## Operations

**FluentCRM node**

| Resource | Operations |
|---|---|
| Contact | Create, Create or Update, Delete, Delete Many, Get (by ID or email), Get Many, Search, Update, Add Tags, Remove Tags, Add to Lists, Remove From Lists, Set Property, Send Double Opt-In, Send Email, Track Event |
| Contact Note | Create, Bulk Delete, Delete, Get Many, Update |
| Tag | Create, Bulk Create, Bulk Delete, Delete, Get, Get Many, Update |
| List | Create, Bulk Create, Bulk Delete, Delete, Get, Get Many, Update |
| Company | Create, Bulk Delete, Bulk Update (category or type), Delete, Get (by ID, name, email or phone), Get Many, Search, Update, Add Contacts, Remove Contacts, Set Property |
| Company Note | Create, Bulk Delete, Delete, Get Many, Update |
| Email Sequence (FluentCRM Pro) | Create, Delete, Duplicate, Get, Get Many, Update, Add Contacts, Remove Contacts, Get Contacts |
| Sequence Email (FluentCRM Pro) | Create, Delete, Duplicate, Get, Get Many, Update (subject, body, preheader, wait time) |

Creating a contact sends no double opt-in email unless you turn on **Send Double Opt-In Email**.

Contacts can be picked from a searchable list, by ID, or by email. Get, Get Many, Create and Update return a simplified contact by default; turn off **Simplify** for the full record.

The node can be used as a tool by n8n AI agents.

**FluentCRM Trigger** (polling)

- New Contact
- Updated Contact (leaves out contacts that were just added, unless you turn on **Include New Contacts**)

The trigger checks FluentCRM on the schedule you set and starts the workflow once for each new record. The first check after you activate the workflow only records where to start, so older records don't start it.

Operations marked FluentCRM Pro need the Pro add-on on your site. Without it, the node tells you so instead of failing with a 404.

Companies are an optional FluentCRM module. If it is off, FluentCRM refuses company requests and the node tells you where to turn it on; the node never turns it on itself.

## Credentials

You need a WordPress user that can manage FluentCRM (on the free plugin this must be an Administrator) and an application password for that user.

1. In WordPress, go to **Users > Profile > Application Passwords**, enter a name such as `n8n` and click **Add New Application Password**. Copy the password.
2. In n8n, create a **FluentCRM API** credential:
   - **WordPress URL**: your site address, such as `https://example.com`. A pasted `/wp-json/...` or `/wp-admin/...` address is fine; it's trimmed.
   - **Username**: the WordPress login name (not the email).
   - **Application Password**: the password from step 1.
3. Click **Test**. n8n calls FluentCRM's `reports/ping` endpoint.

Advanced settings, for sites that need them:

- **URL Style**: choose **Plain Permalinks** if the site uses plain permalinks (`?p=123`). Requests then go to `/?rest_route=/fluent-crm/v2/...`.
- **Send PUT, PATCH and DELETE as POST**: turn on if the host or a firewall blocks those methods. Requests are sent as POST with an `X-HTTP-Method-Override` header.
- **REST Namespace**: change only if the site sets `FLUENTCRM_REST_NAMESPACE`.

If the test fails with a 401 on Apache, the server may be dropping the `Authorization` header. Add this to `.htaccess`:

```
RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]
```

## Compatibility

- n8n 2.46.1 or later.
- Built against the FluentCRM 3.2 REST API. Email sequences need FluentCRM Pro.
- Tested with n8n-workflow 3.4.1.

## Usage

- **Create or Update** matches the contact by email. It returns `action` (`created`, `updated` or `unchanged`) with the contact's ID, email and status.
- **Custom Fields** on contact create and update are chosen from the fields defined in FluentCRM. For checkbox and multi-select fields, separate values with commas.
- **Add Tags**, **Remove Tags**, **Add to Lists** and **Remove From Lists** change only the tags or lists you pick; the contact's others stay as they are.
- **Get** for a contact or company has an **If No Contact Found** / **If No Company Found** option: stop with a message (the default) or output nothing and carry on.
- **Get Many** for contacts can be filtered by company.
- **Delete Many**, **Bulk Delete**, **Bulk Update**, **Add Contacts** and **Remove Contacts** take IDs separated by commas, e.g. `12, 15, 40`, and return how many records they acted on.
- **Send Email** sends a one-off email to one contact. FluentCRM only sends it to contacts whose status is Subscribed or Transactional.
- **Track Event** needs event tracking turned on in FluentCRM > Settings > Experimental Features.
- **Set Property** changes one field (status, contact type, photo, company or SMS status) on several contacts at once.
- **Add Contacts** on an email sequence starts it for everyone in the lists and tags you pick, minus any you exclude. Contacts already in the sequence are skipped.
- **Update** for a tag, list, company or email sequence changes only the fields you set. The node reads the current title or name first because FluentCRM requires it on every update.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [FluentCRM REST API](https://developers.fluentcrm.com/rest-api)
- [WordPress application passwords](https://make.wordpress.org/core/2020/11/05/application-passwords-integration-guide/)

## Version history

See [CHANGELOG.md](CHANGELOG.md).
