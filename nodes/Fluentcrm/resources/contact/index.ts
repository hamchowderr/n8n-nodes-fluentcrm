import type {
	IDataObject,
	IExecuteSingleFunctions,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';
import {
	CONTACT_FIELDS,
	CONTACT_SIMPLE_FIELDS,
	EMAIL_FIELDS,
	EMAIL_SIMPLE_FIELDS,
	contactLocator,
	contactStatusOptions,
} from '../../shared/descriptions';
import {
	addToBody,
	addToQuery,
	applyLimit,
	localLimitFields,
	deletedCount,
	getManyFields,
	idListBody,
	operationRouting,
	simplify,
	outputFields,
} from '../../shared/routing';
import { contactFields } from './fields';
import { contactExportFields, contactExportOperations } from './export';
import { moreContactFields, moreContactOperations } from './more';
import {
	deletedMany,
	deleteManyBody,
	searchResults,
	sendEmailBody,
	setPropertyBody,
	syncSegments,
	trackEventContact,
	upsertResult,
} from './hooks';
import { movedIntoCollection } from '../../shared/versioning';

const show = (operation: string[]) => ({ resource: ['contact'], operation });

/**
 * postReceive for Get Purchase History: one item per order. Stores answer in
 * different shapes: `{orders:{orders:[],total}}` (WooCommerce) or `{orders:[]}` (FluentCart).
 */
export async function purchaseItems(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const orders = items[0]?.json.orders;
	const list = Array.isArray(orders)
		? orders
		: orders && typeof orders === 'object' && Array.isArray((orders as IDataObject).orders)
			? ((orders as IDataObject).orders as IDataObject[])
			: [];
	return list.map((json) => ({ json: json as IDataObject }));
}

/** Statuses FluentCRM lets you set on an existing contact (fluentcrm_subscriber_editable_statuses). */
const editableStatusOptions = contactStatusOptions.filter((o) =>
	['pending', 'subscribed', 'transactional', 'unsubscribed'].includes(o.value),
);

const EVENT_TRACKING_HINT =
	'Event tracking must be on: FluentCRM > Settings > Experimental Features > Event Tracking.';

/** Statuses FluentCRM accepts when a contact is created (no 'transactional'). */
const createStatusOptions = contactStatusOptions.filter((o) => o.value !== 'transactional');

const segmentPicker = (
	displayName: string,
	name: 'tags' | 'lists',
	method: string,
	operations: string[],
): INodeProperties => ({
	displayName,
	name,
	type: 'multiOptions',
	typeOptions: { loadOptionsMethod: method },
	required: true,
	default: [],
	displayOptions: { show: show(operations) },
	description:
		'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
});

/** FluentCRM only emails a confirmation when asked; off by default so no email goes out by surprise. */
const doubleOptIn = (key: string): INodeProperties => ({
	displayName: 'Send Double Opt-In Email',
	name: 'doubleOptIn',
	type: 'boolean',
	default: false,
	description:
		"Whether to email the contact a confirmation link. Use with 'Status' set to 'Pending'.",
	routing: { send: { type: 'body', property: key } },
});

export const contactOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['contact'] } },
	options: [
		{
			name: 'Add Tags',
			value: 'addTags',
			action: 'Add tags to contact',
			description: 'Add one or more tags to a contact',
			routing: operationRouting({
				method: 'POST',
				path: '/subscribers/sync-segments',
				rootProperty: 'subscribers',
				simplifyFields: CONTACT_SIMPLE_FIELDS,
				preSend: [syncSegments('tags', 'attach')],
			}),
		},
		{
			name: 'Add to Lists',
			value: 'addToLists',
			action: 'Add contact to lists',
			description: 'Add a contact to one or more lists',
			routing: operationRouting({
				method: 'POST',
				path: '/subscribers/sync-segments',
				rootProperty: 'subscribers',
				simplifyFields: CONTACT_SIMPLE_FIELDS,
				preSend: [syncSegments('lists', 'attach')],
			}),
		},
		{
			name: 'Create',
			value: 'create',
			action: 'Create contact',
			description: 'Add a new contact',
			routing: operationRouting({
				method: 'POST',
				path: '/subscribers',
				rootProperty: 'contact',
				simplifyFields: CONTACT_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Create or Update',
			value: 'upsert',
			action: 'Create or update contact',
			description: 'Create a new record, or update the current one if it already exists (upsert)',
			routing: operationRouting({
				method: 'POST',
				path: '/subscribers',
				preSend: [addToBody({ __force_update: 'yes' })],
				postReceive: [upsertResult, simplify(CONTACT_SIMPLE_FIELDS, ['action'])],
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete contact',
			description: 'Permanently remove a contact',
			routing: operationRouting({
				method: 'DELETE',
				path: '/subscribers/{contactId}',
				deleted: true,
			}),
		},
		{
			name: 'Delete Many',
			value: 'deleteMany',
			action: 'Delete many contacts',
			description: 'Permanently remove several contacts by ID',
			routing: operationRouting({
				method: 'DELETE',
				path: '/subscribers',
				preSend: [deleteManyBody],
				postReceive: [deletedMany],
			}),
		},
		{
			name: 'Delete Emails',
			value: 'deleteEmails',
			action: 'Delete contact emails',
			description: "Permanently remove emails from a contact's email history by ID",
			routing: operationRouting({
				method: 'DELETE',
				path: '/subscribers/{contactId}/emails',
				preSend: [idListBody('emailIds', 'Email IDs', 'email_ids')],
				postReceive: [deletedCount('emailIds')],
			}),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get contact',
			description: 'Retrieve a contact by ID or email',
			routing: operationRouting({
				method: 'GET',
				path: '/subscribers/{contactId}',
				rootProperty: 'subscriber',
				simplifyFields: CONTACT_SIMPLE_FIELDS,
				notFoundParameter: 'options.ifNotFound',
			}),
		},
		{
			name: 'Get Emails',
			value: 'getEmails',
			action: 'Get contact emails',
			description: 'List the emails FluentCRM sent a contact, newest first',
			routing: operationRouting({
				method: 'GET',
				path: '/subscribers/{contactId}/emails',
				rootProperty: 'emails.data',
				simplifyFields: EMAIL_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Form Submissions',
			value: 'getFormSubmissions',
			action: 'Get contact form submissions',
			description: "List a contact's Fluent Forms entries. Needs Fluent Forms.",
			routing: operationRouting({
				method: 'GET',
				path: '/subscribers/{contactId}/form-submissions',
				rootProperty: 'submissions.data',
				preSend: [addToQuery({ provider: 'fluentform' })],
				postReceive: [applyLimit],
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many contacts',
			description: 'List contacts, with optional filters',
			routing: operationRouting({
				method: 'GET',
				path: '/subscribers',
				rootProperty: 'subscribers.data',
				simplifyFields: CONTACT_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Purchase History',
			value: 'getPurchaseHistory',
			action: 'Get contact purchase history',
			description: "List a contact's orders from a store plugin such as WooCommerce or FluentCart",
			routing: operationRouting({
				method: 'GET',
				path: '/subscribers/{contactId}/purchase-history',
				postReceive: [purchaseItems, applyLimit],
			}),
		},
		{
			name: 'Get Tracking Events',
			value: 'getTrackingEvents',
			action: 'Get contact tracking events',
			description: 'List the events tracked for a contact with Track Event',
			routing: operationRouting({
				method: 'GET',
				path: '/subscribers/{contactId}/tracking-events',
				rootProperty: 'events.data',
			}),
		},
		{
			name: 'Get URL Clicks',
			value: 'getUrlClicks',
			action: 'Get contact URL clicks',
			description: 'List the links a contact clicked in emails',
			routing: operationRouting({
				method: 'GET',
				path: '/subscribers/{contactId}/url-metrics',
				rootProperty: 'urlMetrics.data',
			}),
		},
		{
			name: 'Remove From Lists',
			value: 'removeFromLists',
			action: 'Remove contact from lists',
			description: 'Remove a contact from one or more lists',
			routing: operationRouting({
				method: 'POST',
				path: '/subscribers/sync-segments',
				rootProperty: 'subscribers',
				simplifyFields: CONTACT_SIMPLE_FIELDS,
				preSend: [syncSegments('lists', 'detach')],
			}),
		},
		{
			name: 'Remove Tags',
			value: 'removeTags',
			action: 'Remove tags from contact',
			description: 'Remove one or more tags from a contact',
			routing: operationRouting({
				method: 'POST',
				path: '/subscribers/sync-segments',
				rootProperty: 'subscribers',
				simplifyFields: CONTACT_SIMPLE_FIELDS,
				preSend: [syncSegments('tags', 'detach')],
			}),
		},
		{
			name: 'Search',
			value: 'search',
			action: 'Search contacts',
			description: 'Find contacts whose name or email matches a search term',
			routing: operationRouting({
				method: 'GET',
				path: '/subscribers/search-contacts',
				pager: { sizeKey: 'limit', pageSize: 100, mode: 'offset', stepKey: 'offset' },
				postReceive: [searchResults, simplify(CONTACT_SIMPLE_FIELDS)],
			}),
		},
		{
			name: 'Send Double Opt-In',
			value: 'sendDoubleOptIn',
			action: 'Send double opt in email to contact',
			description: 'Email a contact a link to confirm their subscription',
			routing: operationRouting({
				method: 'POST',
				path: '/subscribers/{contactId}/send-double-optin',
				hint: "FluentCRM sends it only to contacts who aren't subscribed yet.",
			}),
		},
		{
			name: 'Send Email',
			value: 'sendEmail',
			action: 'Send email to contact',
			description: 'Send a one-off email to a subscribed or transactional contact',
			routing: operationRouting({
				method: 'POST',
				path: '/subscribers/{contactId}/emails/send',
				preSend: [sendEmailBody],
				hint: "The contact's status must be Subscribed or Transactional.",
			}),
		},
		{
			name: 'Set Property',
			value: 'setProperty',
			action: 'Set property on contacts',
			description: 'Set the status, type, photo or company of one or more contacts',
			routing: operationRouting({
				method: 'PUT',
				path: '/subscribers/subscribers-property',
				preSend: [setPropertyBody],
			}),
		},
		{
			name: 'Track Event',
			value: 'trackEvent',
			action: 'Track event for contact',
			description: 'Record a custom event on a contact, for example a page visit',
			routing: operationRouting({
				method: 'POST',
				path: '/subscribers/track-event',
				preSend: [trackEventContact],
				hint: EVENT_TRACKING_HINT,
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update contact',
			description: "Change a contact's details, tags and lists",
			routing: operationRouting({
				method: 'PUT',
				path: '/subscribers/{contactId}',
				rootProperty: 'contact',
				simplifyFields: CONTACT_SIMPLE_FIELDS,
			}),
		},
		...moreContactOperations,
		...contactExportOperations,
	].sort((a, b) => a.name.localeCompare(b.name)),
	default: 'create',
};

export const contactFieldsDescription: INodeProperties[] = [
	{
		...contactLocator,
		displayOptions: {
			show: show([
				'addTags',
				'addToLists',
				'delete',
				'deleteEmails',
				'get',
				'getEmails',
				'getFormSubmissions',
				'getPurchaseHistory',
				'getTrackingEvents',
				'getUrlClicks',
				'getDynamicItemView',
				'getEmailMock',
				'getInfoWidgets',
				'getProfileSection',
				'getSupportTickets',
				'saveProfileSection',
				'removeFromLists',
				'removeTags',
				'sendDoubleOptIn',
				'sendEmail',
				'trackEvent',
				'update',
			]),
		},
	},

	{
		displayName: 'Contact IDs',
		name: 'contactIds',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 12, 15, 40',
		description: 'IDs of the contacts, separated by commas',
		displayOptions: { show: show(['deleteMany', 'setProperty']) },
	},
	{
		displayName: 'Property',
		name: 'property',
		description: 'Which property to set on the contacts',
		type: 'options',
		required: true,
		default: 'status',
		options: [
			{ name: 'Company', value: 'company_id' },
			{ name: 'Contact Type', value: 'contact_type' },
			{ name: 'Photo URL', value: 'avatar' },
			{ name: 'SMS Status', value: 'sms_status' },
			{ name: 'Status', value: 'status' },
		],
		displayOptions: { show: show(['setProperty']) },
		routing: { send: { type: 'body', property: 'property' } },
	},
	{
		displayName: 'Status',
		name: 'statusValue',
		description: 'The subscription status to give the contacts',
		type: 'options',
		required: true,
		default: 'subscribed',
		options: editableStatusOptions,
		displayOptions: { show: { ...show(['setProperty']), property: ['status'] } },
		routing: { send: { type: 'body', property: 'value' } },
	},
	{
		displayName: 'Contact Type',
		name: 'contactTypeValue',
		description: 'Whether the contacts are leads or customers',
		type: 'options',
		required: true,
		default: 'lead',
		options: [
			{ name: 'Customer', value: 'customer' },
			{ name: 'Lead', value: 'lead' },
		],
		displayOptions: { show: { ...show(['setProperty']), property: ['contact_type'] } },
		routing: { send: { type: 'body', property: 'value' } },
	},
	{
		displayName: 'Company Name or ID',
		name: 'companyValue',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getCompanies' },
		required: true,
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: { ...show(['setProperty']), property: ['company_id'] } },
		routing: { send: { type: 'body', property: 'value' } },
	},
	{
		displayName: 'Value',
		name: 'textValue',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. https://example.com/photo.jpg',
		description: "The photo URL, or the SMS status (for example 'subscribed')",
		displayOptions: { show: { ...show(['setProperty']), property: ['avatar', 'sms_status'] } },
		routing: { send: { type: 'body', property: 'value' } },
	},
	{
		displayName: 'Search',
		name: 'search',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. nathan',
		description: 'Text to look for in contact names and emails',
		displayOptions: { show: show(['search']) },
		routing: { send: { type: 'query', property: 'search' } },
	},
	...localLimitFields(show(['search'])),
	{
		displayName: 'Subject',
		name: 'subject',
		description: 'The email subject line. Smart codes such as {{contact.first_name}} work here.',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Your quote is ready',
		displayOptions: { show: show(['sendEmail']) },
	},
	{
		displayName: 'Body (HTML)',
		name: 'emailBody',
		type: 'string',
		typeOptions: { rows: 6 },
		required: true,
		default: '',
		placeholder: 'e.g. <p>Hi {{contact.first_name}},</p>',
		description:
			'The email content. FluentCRM smart codes such as {{contact.first_name}} work here.',
		displayOptions: { show: show(['sendEmail']) },
	},
	{
		displayName: 'Options',
		name: 'emailOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show(['sendEmail']) },
		options: [
			{
				displayName: 'Preheader',
				name: 'preHeader',
				type: 'string',
				default: '',
				placeholder: 'e.g. Everything you asked about, in one place',
				description: 'The preview text shown after the subject in most inboxes',
			},
		],
	},
	{
		displayName: 'Event Key',
		name: 'eventKey',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. page_visit',
		description: 'Identifies the kind of event. Automations and segments filter on it.',
		displayOptions: { show: show(['trackEvent']) },
		routing: { send: { type: 'body', property: 'event_key' } },
	},
	{
		displayName: 'Title',
		name: 'eventTitle',
		description: 'A short name for the event, for example "Visited pricing page"',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Visited pricing page',
		displayOptions: { show: show(['trackEvent']) },
		routing: { send: { type: 'body', property: 'title' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'eventFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['trackEvent']) },
		options: [
			{
				displayName: 'Provider',
				name: 'provider',
				type: 'string',
				default: '',
				placeholder: 'e.g. n8n',
				description: 'Where the event came from',
				routing: { send: { type: 'body', property: 'provider' } },
			},
			{
				displayName: 'Repeatable',
				name: 'repeatable',
				type: 'boolean',
				default: true,
				description:
					'Whether to record the event every time. When off, only the first one is kept.',
				routing: { send: { type: 'body', property: 'repeatable' } },
			},
			{
				displayName: 'Value',
				name: 'value',
				type: 'string',
				default: '',
				placeholder: 'e.g. /pricing',
				routing: { send: { type: 'body', property: 'value' } },
			},
		],
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show(['get']) },
		options: [
			{
				displayName: 'If No Contact Found',
				name: 'ifNotFound',
				description: 'What to do when no contact matches',
				type: 'options',
				options: [
					{
						name: 'Return Nothing',
						value: 'returnNothing',
						description: 'Output no items and carry on',
					},
					{
						name: 'Stop With Message',
						value: 'error',
						description: "Stop and say the contact wasn't found",
					},
				],
				default: 'error',
			},
		],
	},

	// Create
	{
		displayName: 'Email',
		name: 'email',
		description: 'The email address of the new contact. It must not belong to another contact.',
		type: 'string',
		placeholder: 'e.g. nathan@example.com',
		required: true,
		default: '',
		displayOptions: { show: show(['create']) },
		routing: { send: { type: 'body', property: 'email' } },
	},
	{
		displayName: 'Status',
		name: 'status',
		type: 'options',
		options: createStatusOptions,
		required: true,
		default: 'subscribed',
		description: "The contact's subscription status",
		displayOptions: { show: show(['create']) },
		routing: { send: { type: 'body', property: 'status' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['create']) },
		options: [
			...contactFields('', { tags: 'tags', lists: 'lists' }, false),
			doubleOptIn('double_optin'),
		].sort((a, b) => a.displayName.localeCompare(b.displayName)),
	},

	// Create or Update
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		placeholder: 'e.g. nathan@example.com',
		required: true,
		default: '',
		description: 'The contact with this email is updated; if there is none, a contact is created',
		displayOptions: { show: show(['upsert']) },
		routing: { send: { type: 'body', property: 'email' } },
	},
	{
		displayName: 'Status',
		name: 'status',
		type: 'options',
		options: createStatusOptions,
		required: true,
		default: 'subscribed',
		description:
			"The contact's subscription status. FluentCRM never changes a subscribed contact's status here; any other contact, including an unsubscribed or bounced one, gets this status.",
		displayOptions: { show: show(['upsert']) },
		routing: { send: { type: 'body', property: 'status' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['upsert']) },
		options: [
			...contactFields('', { tags: 'tags', lists: 'lists' }, false),
			doubleOptIn('double_optin'),
		].sort((a, b) => a.displayName.localeCompare(b.displayName)),
	},

	// Update
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['update']) },
		options: [
			{
				displayName: 'Email',
				name: 'email',
				type: 'string',
				placeholder: 'e.g. nathan@example.com',
				default: '',
				routing: { send: { type: 'body', property: 'subscriber.email' } },
			} as INodeProperties,
			...contactFields('subscriber.', { tags: 'attach_tags', lists: 'attach_lists' }, true),
		].sort((a, b) => a.displayName.localeCompare(b.displayName)),
	},

	// Tags and lists
	segmentPicker('Tag Names or IDs', 'tags', 'getTags', ['addTags', 'removeTags']),
	segmentPicker('List Names or IDs', 'lists', 'getLists', ['addToLists', 'removeFromLists']),

	// Get Many
	...getManyFields(show(['getAll'])),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: show(['getAll']) },
		options: [
			{
				displayName: 'Company Names or IDs',
				name: 'companies',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getCompanies' },
				default: [],
				description:
					'Only contacts at these companies. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				routing: { send: { type: 'query', property: 'company_ids' } },
			},
			{
				displayName: 'List Names or IDs',
				name: 'lists',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getLists' },
				default: [],
				description:
					'Only contacts in these lists. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				routing: { send: { type: 'query', property: 'lists' } },
			},
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				placeholder: 'e.g. nathan',
				description: 'Matches first name, last name or email',
				routing: { send: { type: 'query', property: 'search' } },
			},
			{
				displayName: 'Statuses',
				name: 'statuses',
				description: 'Only contacts with one of these subscription statuses',
				type: 'multiOptions',
				options: contactStatusOptions,
				default: [],
				routing: { send: { type: 'query', property: 'statuses' } },
			},
			{
				displayName: 'Tag Names or IDs',
				name: 'tags',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getTags' },
				default: [],
				description:
					'Only contacts with these tags. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				routing: { send: { type: 'query', property: 'tags' } },
			},
		],
	},
	{
		displayName: 'Sort',
		name: 'sort',
		type: 'collection',
		placeholder: 'Add Sort',
		default: {},
		displayOptions: { show: show(['getAll']) },
		options: [
			{
				displayName: 'Sort By',
				name: 'sortBy',
				description: 'The field to sort the results by',
				type: 'options',
				options: [
					{ name: 'Created At', value: 'created_at' },
					{ name: 'Email', value: 'email' },
					{ name: 'First Name', value: 'first_name' },
					{ name: 'ID', value: 'id' },
					{ name: 'Last Name', value: 'last_name' },
					{ name: 'Updated At', value: 'updated_at' },
				],
				default: 'id',
				routing: { send: { type: 'query', property: 'sort_by' } },
			},
			{
				displayName: 'Sort Order',
				name: 'sortOrder',
				description: 'Whether to sort from lowest to highest or highest to lowest',
				type: 'options',
				options: [
					{ name: 'Ascending', value: 'ASC' },
					{ name: 'Descending', value: 'DESC' },
				],
				default: 'DESC',
				routing: { send: { type: 'query', property: 'sort_type' } },
			},
		],
	},
	...outputFields(
		show([
			'create',
			'get',
			'getAll',
			'update',
			'addTags',
			'addToLists',
			'removeTags',
			'removeFromLists',
			'search',
			'upsert',
		]),
		CONTACT_FIELDS,
	),

	// Contact activity
	{
		displayName: 'Email IDs',
		name: 'emailIds',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 120, 121',
		description: "IDs of the emails to delete, separated by commas. 'Get Emails' returns them.",
		displayOptions: { show: show(['deleteEmails']) },
	},
	{
		displayName: 'Store',
		name: 'provider',
		type: 'options',
		options: [
			{ name: 'Easy Digital Downloads', value: 'edd' },
			{ name: 'FluentCart', value: 'fluent_cart' },
			{ name: 'Paid Memberships Pro', value: 'pmpro' },
			{ name: 'WooCommerce', value: 'woocommerce' },
			{ name: 'WP Payment Form', value: 'payform' },
		],
		default: 'woocommerce',
		description: 'The store plugin to read orders from. It must be active on the site.',
		displayOptions: { show: show(['getPurchaseHistory']) },
		routing: { send: { type: 'query', property: 'provider' } },
	},
	...movedIntoCollection({
		collection: 'getEmailsFilters',
		displayName: 'Filters',
		placeholder: 'Add Filter',
		show: show(['getEmails']),
		moved: [
			{
				displayName: 'Email Filter',
				name: 'emailFilter',
				type: 'options',
				options: [
					{ name: 'All', value: '' },
					{ name: 'Clicked', value: 'click' },
					{ name: 'Opened', value: 'open' },
					{ name: 'Unopened', value: 'unopened' },
				],
				default: '',
				description: 'Only return emails the contact opened, clicked or did not open',
				displayOptions: { show: show(['getEmails']) },
				routing: { send: { type: 'query', property: 'filter' } },
			},
		],
	}),
	...getManyFields(show(['getEmails', 'getTrackingEvents', 'getUrlClicks'])),
	...localLimitFields(show(['getFormSubmissions', 'getPurchaseHistory'])),
	...outputFields(show(['getEmails']), EMAIL_FIELDS),
	...moreContactFields,
	...contactExportFields,
];
