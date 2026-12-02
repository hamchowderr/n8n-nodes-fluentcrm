import type { INodeProperties } from 'n8n-workflow';
import {
	CONTACT_SIMPLE_FIELDS,
	contactLocator,
	contactStatusOptions,
} from '../../shared/descriptions';
import { addToBody, getManyFields, operationRouting, simplifyField } from '../../shared/routing';
import { contactFields } from './fields';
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

const show = (operation: string[]) => ({ resource: ['contact'], operation });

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
				path: '/subscribers/bulk-add-update',
				preSend: [addToBody({ force_update: true })],
				postReceive: [upsertResult],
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
				postReceive: [searchResults],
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
	],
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
				'get',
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
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: show(['search']) },
		routing: { send: { type: 'query', property: 'limit' } },
	},
	{
		displayName: 'Subject',
		name: 'subject',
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
		description: 'The email content. FluentCRM smart codes such as {{contact.first_name}} work here.',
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
				description: 'Whether to record the event every time. When off, only the first one is kept.',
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
		routing: { send: { type: 'body', property: 'contacts[0].email' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['upsert']) },
		options: [
			...contactFields('contacts[0].', { tags: 'tags', lists: 'lists' }, true),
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
	simplifyField(
		show([
			'create',
			'get',
			'getAll',
			'update',
			'addTags',
			'addToLists',
			'removeTags',
			'removeFromLists',
		]),
	),
];
