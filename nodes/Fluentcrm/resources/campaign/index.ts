import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { locator } from '../../shared/descriptions';
import {
	deletedCount,
	getManyFields,
	idListBody,
	keepCurrentValue,
	labelIdsBody,
	markSuccess,
	operationRouting,
	resolveIdParameter,
	simplify,
	outputFields,
} from '../../shared/routing';
import { moreCampaignFields, moreCampaignOperations } from './more';
import { proCampaignFields, proCampaignLocatorOperations, proCampaignOperations } from './pro';
import { fluentApiRequest, getPath } from '../../shared/transport';

type PreSendAction = (
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
) => Promise<IHttpRequestOptions>;

export const campaignLocator = locator('Campaign', 'campaignId', 'searchCampaigns');

/** Fields kept by 'Simplify'. */
export const CAMPAIGN_SIMPLE_FIELDS = [
	'id',
	'title',
	'status',
	'email_subject',
	'email_pre_header',
	'recipients_count',
	'design_template',
	'scheduled_at',
	'created_at',
	'updated_at',
];

/** Every campaign field (email sequences and their emails share it). */
export const CAMPAIGN_FIELDS = [
	'id',
	'parent_id',
	'type',
	'title',
	'available_urls',
	'slug',
	'status',
	'template_id',
	'email_subject',
	'email_pre_header',
	'email_body',
	'recipients_count',
	'delay',
	'utm_status',
	'utm_source',
	'utm_medium',
	'utm_campaign',
	'utm_term',
	'utm_content',
	'design_template',
	'scheduled_at',
	'settings',
	'created_by',
	'created_at',
	'updated_at',
];

/** Fields kept by 'Simplify' on Get Emails (one row per recipient). */
export const CAMPAIGN_EMAIL_SIMPLE_FIELDS = [
	'id',
	'campaign_id',
	'subscriber_id',
	'email_address',
	'email_subject',
	'status',
	'is_open',
	'click_counter',
	'scheduled_at',
	'updated_at',
];

/** Every field of a campaign email row. */
export const CAMPAIGN_EMAIL_FIELDS = [
	'id',
	'campaign_id',
	'email_type',
	'subscriber_id',
	'email_subject_id',
	'email_address',
	'email_subject',
	'email_body',
	'email_headers',
	'is_open',
	'is_parsed',
	'click_counter',
	'status',
	'note',
	'scheduled_at',
	'email_hash',
	'created_at',
	'updated_at',
];

export const campaignDesignOptions = [
	{ name: 'Classic', value: 'classic' },
	{ name: 'Plain', value: 'plain' },
	{ name: 'Raw HTML', value: 'raw_html' },
	{ name: 'Simple', value: 'simple' },
];

export const campaignStatusOptions = [
	{ name: 'Archived', value: 'archived' },
	{ name: 'Draft', value: 'draft' },
	{ name: 'Paused', value: 'paused' },
	{ name: 'Scheduled', value: 'scheduled' },
	{ name: 'Scheduled (Preparing)', value: 'pending-scheduled' },
	{ name: 'Sending', value: 'working' },
];

/** Node field name → campaign key on `PUT /campaigns/{id}`. */
const CONTENT_MAP: Record<string, string> = {
	title: 'title',
	subject: 'email_subject',
	body: 'email_body',
	preheader: 'email_pre_header',
	design: 'design_template',
};

/** Copies the node's content fields that are set into a campaign update body. */
export function campaignContent(fields: IDataObject): IDataObject {
	const body: IDataObject = {};
	for (const [name, key] of Object.entries(CONTENT_MAP)) {
		const value = fields[name];
		if (value !== undefined && value !== '') body[key] = value;
	}
	return body;
}

function ids(value: unknown): string[] {
	const raw = Array.isArray(value) ? value : String(value ?? '').split(',');
	return raw.map((id) => String(id).trim()).filter((id) => id !== '');
}

/**
 * FluentCRM's recipient rows are list + tag pairs. "In list 3 or tagged 5" is
 * two rows: `{ list: '3', tag: 'all' }` and `{ list: 'all', tag: '5' }`.
 */
export function segmentRows(lists: unknown, tags: unknown): IDataObject[] {
	return [
		...ids(lists).map((list) => ({ list, tag: 'all' })),
		...ids(tags).map((tag) => ({ list: 'all', tag })),
	];
}

/** Builds the recipients body FluentCRM's draft-recipients and estimate routes take. */
export function recipientsBody(params: {
	sendTo: string;
	lists?: unknown;
	tags?: unknown;
	excludeLists?: unknown;
	excludeTags?: unknown;
}): IDataObject {
	const subscribers =
		params.sendTo === 'all'
			? [{ list: 'all', tag: 'all' }]
			: segmentRows(params.lists, params.tags);
	if (subscribers.length === 0) {
		throw new Error("Choose at least one list or tag in 'Lists' or 'Tags'");
	}
	return {
		sending_filter: 'list_tag',
		subscribers,
		excludedSubscribers: segmentRows(params.excludeLists, params.excludeTags),
	};
}

/**
 * `scheduled_at` is `Y-m-d H:i:s` in the WordPress site's time zone. The date
 * is taken as written: an offset or a 'Z' suffix is dropped, not converted.
 */
export function scheduleTime(value: unknown): string {
	const match = String(value ?? '')
		.trim()
		.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?/);
	if (!match) throw new Error("'Send At' is not a date and time, e.g. 2027-01-31 09:00");
	return `${match[1]} ${match[2]}:${match[3] ?? '00'}`;
}

function itemIndex(context: IExecuteSingleFunctions): number {
	try {
		return context.getItemIndex();
	} catch {
		return 0;
	}
}

function fail(context: IExecuteSingleFunctions, error: unknown, description?: string): never {
	if (error instanceof NodeOperationError) throw error;
	throw new NodeOperationError(context.getNode(), (error as Error).message, {
		itemIndex: itemIndex(context),
		description,
	});
}

function readRecipients(context: IExecuteSingleFunctions): IDataObject {
	const extra = context.getNodeParameter('recipientOptions', {}) as IDataObject;
	try {
		return recipientsBody({
			sendTo: context.getNodeParameter('sendTo', 'listsTags') as string,
			lists: context.getNodeParameter('lists', []),
			tags: context.getNodeParameter('tags', []),
			excludeLists: extra.excludeLists,
			excludeTags: extra.excludeTags,
		});
	} catch (error) {
		fail(context, error);
	}
}

function readSchedule(context: IExecuteSingleFunctions): IDataObject {
	if ((context.getNodeParameter('when', 'now') as string) === 'now') return {};
	try {
		return { scheduled_at: scheduleTime(context.getNodeParameter('sendAt', '')) };
	} catch (error) {
		fail(context, error);
	}
}

/** preSend for Set Recipients and Estimate Recipients. */
export const recipientsPreSend: PreSendAction = async function (requestOptions) {
	return { ...requestOptions, body: readRecipients(this) };
};

/** preSend for Schedule: no `scheduled_at` sends now. */
export const schedulePreSend: PreSendAction = async function (requestOptions) {
	return { ...requestOptions, body: readSchedule(this) };
};

/** preSend for Update: the changed content fields. */
export const updateCampaignBody: PreSendAction = async function (requestOptions) {
	const fields = this.getNodeParameter('updateFields', {}) as IDataObject;
	return { ...requestOptions, body: campaignContent(fields) };
};

/** preSend for Send Test. */
export const sendTestBody: PreSendAction = async function (requestOptions) {
	const id = Number(await resolveIdParameter.call(this, 'campaignId'));
	const email = String(this.getNodeParameter('email', '') ?? '').trim();
	return { ...requestOptions, body: { campaign_id: id, email, test_campaign: 'yes' } };
};

/** preSend for Preview HTML. */
export const previewBody: PreSendAction = async function (requestOptions) {
	const id = Number(await resolveIdParameter.call(this, 'campaignId'));
	return { ...requestOptions, body: { campaign_id: id } };
};

/** preSend for Bulk Delete. */
export const bulkDeleteCampaignsBody: PreSendAction = async function (requestOptions) {
	const withIds = await idListBody('campaignIds', 'Campaign IDs', 'campaign_ids').call(
		this,
		requestOptions,
	);
	return {
		...withIds,
		body: { ...((withIds.body as IDataObject) ?? {}), action_name: 'delete_campaigns' },
	};
};

/**
 * preSend for Create: FluentCRM's create takes only a title and a design, so a
 * subject, body or preheader is saved by a second call before the node
 * returns. The routed request then reads the campaign back.
 */
export const createCampaignPreSend: PreSendAction = async function (requestOptions) {
	const title = String(this.getNodeParameter('title', '') ?? '').trim();
	const extra = this.getNodeParameter('additionalFields', {}) as IDataObject;
	const created = await fluentApiRequest.call(
		this,
		'POST',
		'/campaigns',
		{},
		{ title, design_template: (extra.design as string) || 'simple' },
		{ itemIndex: itemIndex(this) },
	);
	const id = String(getPath(created, 'id') ?? '');
	const content = campaignContent({ ...extra, design: undefined });
	if (Object.keys(content).length > 0) {
		await fluentApiRequest.call(
			this,
			'PUT',
			`/campaigns/${id}`,
			{},
			{ title, ...content },
			{ itemIndex: itemIndex(this) },
		);
	}
	return { ...requestOptions, method: 'GET', url: `/campaigns/${id}`, body: undefined };
};

/** The steps Create and Send runs, in order; the name is used in error messages. */
export const CREATE_AND_SEND_STEPS = ['create', 'content', 'recipients', 'send'] as const;

const STEP_NAMES: Record<(typeof CREATE_AND_SEND_STEPS)[number], string> = {
	create: 'creating the campaign',
	content: 'saving the subject and body',
	recipients: 'setting the recipients',
	send: 'sending or scheduling',
};

/**
 * preSend for Create and Send: create, save content, set recipients, then the
 * routed request sends or schedules. A step that fails stops the run and is
 * named in the message; the draft campaign stays in FluentCRM.
 */
export const createAndSendPreSend: PreSendAction = async function (requestOptions) {
	const title = String(this.getNodeParameter('title', '') ?? '').trim();
	const extra = this.getNodeParameter('additionalFields', {}) as IDataObject;
	const content = campaignContent({
		...extra,
		design: undefined,
		title,
		subject: this.getNodeParameter('subject', ''),
		body: this.getNodeParameter('body', ''),
	});
	const recipients = readRecipients(this);
	const schedule = readSchedule(this);
	let step: (typeof CREATE_AND_SEND_STEPS)[number] = 'create';
	let id = '';
	try {
		const created = await fluentApiRequest.call(
			this,
			'POST',
			'/campaigns',
			{},
			{ title, design_template: (extra.design as string) || 'simple' },
			{ itemIndex: itemIndex(this) },
		);
		id = String(getPath(created, 'id') ?? '');
		step = 'content';
		await fluentApiRequest.call(this, 'PUT', `/campaigns/${id}`, {}, content, {
			itemIndex: itemIndex(this),
		});
		step = 'recipients';
		const drafted = await fluentApiRequest.call(
			this,
			'POST',
			`/campaigns/${id}/draft-recipients`,
			{},
			recipients,
			{ itemIndex: itemIndex(this) },
		);
		if (Number(getPath(drafted, 'count') ?? 0) === 0) {
			throw new Error('No subscribed contacts match the chosen lists and tags');
		}
	} catch (error) {
		const where = id ? ` The draft campaign (ID ${id}) is still in FluentCRM.` : '';
		fail(this, error, `The run stopped while ${STEP_NAMES[step]}.${where}`);
	}
	return { ...requestOptions, url: `/campaigns/${id}/schedule`, body: schedule };
};

/** postReceive for Get Stats: adds link clicks and the sending status to the overview. */
export async function withStats(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const id = await resolveIdParameter.call(this, 'campaignId');
	const links = await fluentApiRequest.call(
		this,
		'GET',
		`/campaigns/${id}/link-report`,
		{},
		undefined,
		{
			itemIndex: itemIndex(this),
		},
	);
	const status = await fluentApiRequest.call(
		this,
		'GET',
		`/campaigns/${id}/status`,
		{},
		undefined,
		{
			itemIndex: itemIndex(this),
		},
	);
	return [
		{
			json: {
				id: Number(id),
				status: getPath(status, 'campaign.status') as string,
				recipients_count: getPath(status, 'campaign.recipients_count') as number,
				...(items[0]?.json ?? {}),
				links: getPath(links, 'links') as IDataObject[],
			},
		},
	];
}

/** postReceive for Schedule and Create and Send: the campaign plus FluentCRM's message. */
export async function scheduledCampaign(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const json = items[0]?.json ?? {};
	const campaign = (json.campaign as IDataObject | undefined) ?? {};
	return [{ json: { ...campaign, message: json.message } }];
}

const show = (operation: string[]) => ({ resource: ['campaign'], operation });
const byId = '/campaigns/{campaignId}';

/** preSend for Add Labels: the one campaign as `campaign_ids` (the route is a bulk action). */
async function campaignIdsBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const id = Number(await resolveIdParameter.call(this, 'campaignId'));
	return {
		...requestOptions,
		body: { ...((requestOptions.body as IDataObject) ?? {}), campaign_ids: [id] },
	};
}

export const campaignOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['campaign'] } },
	options: [
		{
			name: 'Add Labels',
			value: 'addLabels',
			action: 'Add labels to campaign',
			description: 'Add labels to a campaign. Its other labels stay.',
			routing: operationRouting({
				method: 'POST',
				path: '/campaigns/do-bulk-action',
				preSend: [campaignIdsBody, labelIdsBody('labels', { action_name: 'apply_labels' })],
				postReceive: [markSuccess],
			}),
		},
		{
			name: 'Bulk Delete',
			value: 'bulkDelete',
			action: 'Bulk delete campaigns',
			description: 'Permanently remove several email campaigns by ID',
			routing: operationRouting({
				method: 'POST',
				path: '/campaigns/do-bulk-action',
				preSend: [bulkDeleteCampaignsBody],
				postReceive: [deletedCount('campaignIds')],
			}),
		},
		{
			name: 'Create',
			value: 'create',
			action: 'Create campaign',
			description: 'Add a draft email campaign. Nothing is sent.',
			routing: operationRouting({
				method: 'POST',
				path: '/campaigns',
				preSend: [createCampaignPreSend],
				rootProperty: 'campaign',
				simplifyFields: CAMPAIGN_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Create and Send',
			value: 'createAndSend',
			action: 'Create and send campaign',
			description:
				'Create an email campaign, set its content and recipients, and send it now or schedule it, in one step',
			routing: operationRouting({
				method: 'POST',
				path: '/campaigns',
				preSend: [createAndSendPreSend],
				postReceive: [scheduledCampaign, simplify(CAMPAIGN_SIMPLE_FIELDS, ['message'])],
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete campaign',
			description: 'Permanently remove an email campaign and its report',
			routing: operationRouting({ method: 'DELETE', path: byId, deleted: true }),
		},
		{
			name: 'Duplicate',
			value: 'duplicate',
			action: 'Duplicate campaign',
			description: 'Copy an email campaign as a new draft',
			routing: operationRouting({
				method: 'POST',
				path: '/campaigns/{campaignId}/duplicate',
				rootProperty: 'campaign',
				simplifyFields: CAMPAIGN_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Estimate Recipients',
			value: 'estimateRecipients',
			action: 'Estimate campaign recipients',
			description: 'Count the subscribed contacts in the chosen lists and tags',
			routing: operationRouting({
				method: 'POST',
				path: '/campaigns/estimated-contacts',
				preSend: [recipientsPreSend],
			}),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get campaign',
			description: 'Retrieve an email campaign by ID',
			routing: operationRouting({
				method: 'GET',
				path: byId,
				rootProperty: 'campaign',
				simplifyFields: CAMPAIGN_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Emails',
			value: 'getEmails',
			action: 'Get campaign emails',
			description: 'List the emails a campaign sent, one per recipient',
			routing: operationRouting({
				method: 'GET',
				path: '/campaigns/{campaignId}/emails',
				rootProperty: 'emails',
				simplifyFields: CAMPAIGN_EMAIL_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Link Report',
			value: 'getLinkReport',
			action: 'Get campaign link report',
			description: 'List the links in a campaign with total and unique clicks',
			routing: operationRouting({
				method: 'GET',
				path: '/campaigns/{campaignId}/link-report',
				rootProperty: 'links',
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many campaigns',
			description: 'List email campaigns',
			routing: operationRouting({
				method: 'GET',
				path: '/campaigns',
				rootProperty: 'campaigns',
				simplifyFields: CAMPAIGN_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Revenue',
			value: 'getRevenue',
			action: 'Get campaign revenue',
			description: 'List the orders a campaign brought in. Needs a supported store plugin.',
			routing: operationRouting({
				method: 'GET',
				path: '/campaigns/{campaignId}/revenues',
				rootProperty: 'orders',
			}),
		},
		{
			name: 'Get Share URL',
			value: 'getShareUrl',
			action: 'Get campaign share URL',
			description: 'Get the public web link to view a campaign email',
			routing: operationRouting({
				method: 'GET',
				path: '/campaigns/{campaignId}/share-url',
			}),
		},
		{
			name: 'Get Stats',
			value: 'getStats',
			action: 'Get campaign stats',
			description: 'Get sent, open and click numbers and the link report for a campaign',
			routing: operationRouting({
				method: 'GET',
				path: '/campaigns/{campaignId}/overview_stats',
				postReceive: [withStats],
			}),
		},
		{
			name: 'Get Unsubscribes',
			value: 'getUnsubscribes',
			action: 'Get campaign unsubscribes',
			description: 'List the contacts who unsubscribed from a campaign',
			routing: operationRouting({
				method: 'GET',
				path: '/campaigns/{campaignId}/unsubscribers',
				rootProperty: 'unsubscribes.data',
			}),
		},
		{
			name: 'Pause',
			value: 'pause',
			action: 'Pause campaign',
			description: 'Stop a campaign that is sending. Resume carries on where it stopped.',
			routing: operationRouting({
				method: 'POST',
				path: '/campaigns/{campaignId}/pause',
				rootProperty: 'campaign',
				simplifyFields: CAMPAIGN_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Preview HTML',
			value: 'previewHtml',
			action: 'Preview campaign HTML',
			description: 'Get the full HTML of the campaign email',
			routing: operationRouting({
				method: 'POST',
				path: '/campaigns/email-preview-html',
				preSend: [previewBody],
			}),
		},
		{
			name: 'Remove Labels',
			value: 'removeLabels',
			action: 'Remove labels from campaign',
			description: 'Take labels off a campaign',
			routing: operationRouting({
				method: 'PUT',
				path: '/campaigns/{campaignId}/update-labels',
				preSend: [labelIdsBody('label_ids', { action: 'detach' })],
				postReceive: [markSuccess],
			}),
		},
		{
			name: 'Resume',
			value: 'resume',
			action: 'Resume campaign',
			description: 'Carry on sending a paused campaign',
			routing: operationRouting({
				method: 'POST',
				path: '/campaigns/{campaignId}/resume',
				rootProperty: 'campaign',
				simplifyFields: CAMPAIGN_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Schedule',
			value: 'schedule',
			action: 'Schedule campaign',
			description:
				'Send a campaign now or at a set time. Set its subject, body and recipients first.',
			routing: operationRouting({
				method: 'POST',
				path: '/campaigns/{campaignId}/schedule',
				preSend: [schedulePreSend],
				postReceive: [scheduledCampaign, simplify(CAMPAIGN_SIMPLE_FIELDS, ['message'])],
			}),
		},
		{
			name: 'Send Test',
			value: 'sendTest',
			action: 'Send campaign test email',
			description: 'Send the campaign email to one address only. Smart codes may not be filled in.',
			routing: operationRouting({
				method: 'POST',
				path: '/campaigns/send-test-email',
				preSend: [sendTestBody],
			}),
		},
		{
			name: 'Set Recipients',
			value: 'setRecipients',
			action: 'Set campaign recipients',
			description: 'Choose the lists and tags a draft campaign goes to',
			routing: operationRouting({
				method: 'POST',
				path: '/campaigns/{campaignId}/draft-recipients',
				preSend: [recipientsPreSend],
			}),
		},
		{
			name: 'Unschedule',
			value: 'unschedule',
			action: 'Unschedule campaign',
			description: 'Turn a scheduled campaign back into a draft',
			routing: operationRouting({
				method: 'POST',
				path: '/campaigns/{campaignId}/un-schedule',
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update campaign',
			description: "Change a campaign's title, subject, body, preheader or design",
			routing: operationRouting({
				method: 'PUT',
				path: byId,
				preSend: [updateCampaignBody, keepCurrentValue(byId, 'campaign', '', 'title')],
				rootProperty: 'campaign',
				simplifyFields: CAMPAIGN_SIMPLE_FIELDS,
			}),
		},
		...moreCampaignOperations,
		...proCampaignOperations,
	].sort((a, b) => a.name.localeCompare(b.name)),
	default: 'get',
};

const contentOptions: INodeProperties[] = [
	{
		displayName: 'Body',
		name: 'body',
		type: 'string',
		typeOptions: { rows: 6 },
		default: '',
		placeholder: 'e.g. <p>Hi {{contact.first_name}},</p>',
		description:
			'The email content, in HTML. Smart codes such as {{contact.first_name}} work here.',
	},
	{
		displayName: 'Design',
		name: 'design',
		type: 'options',
		options: campaignDesignOptions,
		default: 'simple',
		description: 'The email layout FluentCRM wraps the body in',
	},
	{
		displayName: 'Preheader',
		name: 'preheader',
		type: 'string',
		default: '',
		description: 'The preview text email clients show after the subject',
	},
	{
		displayName: 'Subject',
		name: 'subject',
		description: 'The email subject line. Smart codes such as {{contact.first_name}} work here.',
		type: 'string',
		default: '',
		placeholder: 'e.g. News for {{contact.first_name}}',
	},
	{
		displayName: 'Title',
		name: 'title',
		type: 'string',
		default: '',
		placeholder: 'e.g. December Newsletter',
	},
];

const recipientOps = ['createAndSend', 'setRecipients', 'estimateRecipients'];

export const campaignFields: INodeProperties[] = [
	{
		...campaignLocator,
		displayOptions: {
			show: show([
				...proCampaignLocatorOperations,
				'deleteEmails',
				'getProcessingStat',
				'getRecipientCount',
				'getRecipients',
				'getStatus',
				'resyncRevenue',
				'setStep',
				'updateTitle',
				'addLabels',
				'delete',
				'duplicate',
				'get',
				'getEmails',
				'getLinkReport',
				'getRevenue',
				'getShareUrl',
				'getStats',
				'getUnsubscribes',
				'pause',
				'previewHtml',
				'removeLabels',
				'resume',
				'schedule',
				'sendTest',
				'setRecipients',
				'unschedule',
				'update',
			]),
		},
	},
	{
		displayName: 'Title',
		name: 'title',
		type: 'string',
		required: true,
		displayOptions: { show: show(['create', 'createAndSend']) },
		default: '',
		placeholder: 'e.g. December Newsletter',
		description: 'The campaign name shown in FluentCRM. Contacts do not see it.',
	},
	{
		displayName: 'Subject',
		name: 'subject',
		description: 'The email subject line. Smart codes such as {{contact.first_name}} work here.',
		type: 'string',
		required: true,
		displayOptions: { show: show(['createAndSend']) },
		default: '',
		placeholder: 'e.g. News for {{contact.first_name}}',
	},
	{
		displayName: 'Body',
		name: 'body',
		type: 'string',
		typeOptions: { rows: 6 },
		required: true,
		displayOptions: { show: show(['createAndSend']) },
		default: '',
		placeholder: 'e.g. <p>Hi {{contact.first_name}},</p>',
		description:
			'The email content, in HTML. Smart codes such as {{contact.first_name}} work here.',
	},
	{
		displayName: 'Send To',
		name: 'sendTo',
		type: 'options',
		displayOptions: { show: show(recipientOps) },
		options: [
			{ name: 'Lists and Tags', value: 'listsTags' },
			{ name: 'All Contacts', value: 'all' },
		],
		default: 'listsTags',
		description: 'FluentCRM sends only to subscribed contacts',
	},
	{
		displayName: 'List Names or IDs',
		name: 'lists',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getLists' },
		displayOptions: { show: { ...show(recipientOps), sendTo: ['listsTags'] } },
		default: [],
		description:
			'Contacts in any of these lists. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Tag Names or IDs',
		name: 'tags',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getTags' },
		displayOptions: { show: { ...show(recipientOps), sendTo: ['listsTags'] } },
		default: [],
		description:
			'Contacts with any of these tags. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Recipient Options',
		name: 'recipientOptions',
		type: 'collection',
		placeholder: 'Add Option',
		displayOptions: { show: show(recipientOps) },
		default: {},
		options: [
			{
				displayName: 'Exclude List Names or IDs',
				name: 'excludeLists',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getLists' },
				default: [],
				description:
					'Leave out contacts in these lists. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Exclude Tag Names or IDs',
				name: 'excludeTags',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getTags' },
				default: [],
				description:
					'Leave out contacts with these tags. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
		],
	},
	{
		displayName: 'When',
		name: 'when',
		description: 'Whether to send now or at a set time',
		type: 'options',
		displayOptions: { show: show(['createAndSend', 'schedule']) },
		options: [
			{ name: 'Send Now', value: 'now' },
			{ name: 'Schedule', value: 'later' },
		],
		default: 'now',
	},
	{
		displayName: 'Send At',
		name: 'sendAt',
		type: 'dateTime',
		required: true,
		displayOptions: { show: { ...show(['createAndSend', 'schedule']), when: ['later'] } },
		default: '',
		description:
			"When to send, in the WordPress site's time zone. The time is used as written; a time zone offset is ignored.",
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		displayOptions: { show: show(['create', 'createAndSend']) },
		default: {},
		options: contentOptions.filter((field) =>
			['body', 'design', 'preheader', 'subject'].includes(field.name),
		),
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		displayOptions: { show: show(['update']) },
		default: {},
		options: contentOptions,
	},
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		placeholder: 'name@email.com',
		required: true,
		displayOptions: { show: show(['sendTest']) },
		default: '',
		description: 'The address to send the test email to',
	},
	{
		displayName: 'Campaign IDs',
		name: 'campaignIds',
		type: 'string',
		required: true,
		displayOptions: { show: show(['bulkDelete']) },
		default: '',
		placeholder: 'e.g. 12, 15, 40',
		description: 'The IDs of the campaigns to delete, separated by commas',
	},
	...getManyFields(show(['getAll', 'getEmails'])),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		displayOptions: { show: show(['getAll']) },
		default: {},
		options: [
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				description: 'Only campaigns whose title contains this text',
				routing: { send: { type: 'query', property: 'searchBy' } },
			},
			{
				displayName: 'Sort By',
				name: 'sortBy',
				description: 'The field to sort the results by',
				type: 'options',
				options: [
					{ name: 'Created', value: 'created_at' },
					{ name: 'Scheduled', value: 'scheduled_at' },
					{ name: 'Title', value: 'title' },
					{ name: 'Updated', value: 'updated_at' },
				],
				default: 'created_at',
				routing: { send: { type: 'query', property: 'sort_by' } },
			},
			{
				displayName: 'Sort Order',
				name: 'sortType',
				description: 'Whether to sort from lowest to highest or highest to lowest',
				type: 'options',
				options: [
					{ name: 'Ascending', value: 'ASC' },
					{ name: 'Descending', value: 'DESC' },
				],
				default: 'DESC',
				routing: { send: { type: 'query', property: 'sort_type' } },
			},
			{
				displayName: 'Statuses',
				name: 'statuses',
				description: 'Only campaigns with one of these statuses',
				type: 'multiOptions',
				options: campaignStatusOptions,
				default: [],
				routing: { send: { type: 'query', property: 'statuses' } },
			},
		],
	},
	{
		displayName: 'Filters',
		name: 'emailFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		displayOptions: { show: show(['getEmails']) },
		default: {},
		options: [
			{
				displayName: 'Only',
				name: 'filterType',
				description: 'Only emails that were opened, clicked, unopened or failed',
				type: 'options',
				options: [
					{ name: 'Clicked', value: 'click' },
					{ name: 'Failed', value: 'failed' },
					{ name: 'Opened', value: 'view' },
					{ name: 'Unopened', value: 'unopened' },
				],
				default: 'view',
				routing: { send: { type: 'query', property: 'filter_type' } },
			},
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				description: 'Only emails to addresses containing this text',
				routing: { send: { type: 'query', property: 'search' } },
			},
		],
	},
	...outputFields(
		show([
			'create',
			'createAndSend',
			'duplicate',
			'get',
			'getAll',
			'pause',
			'resume',
			'schedule',
			'update',
		]),
		CAMPAIGN_FIELDS,
	),
	...outputFields(show(['getEmails']), CAMPAIGN_EMAIL_FIELDS),

	{
		displayName: 'Label Names or IDs',
		name: 'labelIds',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getLabels' },
		required: true,
		default: [],
		description:
			'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: show(['addLabels', 'removeLabels']) },
	},
	...getManyFields(show(['getRevenue', 'getUnsubscribes'])),
	...moreCampaignFields,
	...proCampaignFields,
];
