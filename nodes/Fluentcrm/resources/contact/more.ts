import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
	INodePropertyOptions,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { contactStatusOptions, contactTypeOptions } from '../../shared/descriptions';
import { idList, operationRouting } from '../../shared/routing';
import { movedIntoCollection, optionalParameter } from '../../shared/versioning';

/**
 * Contact routes beyond the record itself: the bulk action endpoint, list
 * navigation, quick pins and the profile panels other plugins add.
 * Routes: POST /subscribers/do-bulk-action, POST /subscribers/bulk-add-update, GET /subscribers/prev-next-ids,
 * POST /subscribers/quick-pins, GET /subscribers/{id}/emails/template-mock,
 * GET /subscribers/{id}/support-tickets, GET|POST /subscribers/{id}/external_view,
 * GET /subscribers/{id}/info-widgets, GET /subscribers/{id}/dynamic-item-view.
 */

const show = (operation: string[]) => ({ resource: ['contact'], operation });

/** Bulk actions that send a single value in `new_status`. */
const VALUE_ACTIONS = [
	'add_to_automation',
	'add_to_company',
	'add_to_email_sequence',
	'change_contact_status',
	'change_contact_type',
	'remove_from_company',
];
/** Bulk actions that send IDs in `action_options`. */
const OPTION_ACTIONS = ['add_to_lists', 'add_to_tags', 'remove_from_lists', 'remove_from_tags'];

/** preSend for Bulk Action: `{action_name, subscriber_ids, …}` as `handleBulkActions` reads it. */
export async function bulkActionBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const action = this.getNodeParameter('bulkAction') as string;
	const body: IDataObject = {
		action_name: action,
		subscriber_ids: idList.call(this, 'contactIds', 'Contact IDs'),
	};
	if (OPTION_ACTIONS.includes(action)) {
		const raw = this.getNodeParameter(action.includes('tags') ? 'bulkTags' : 'bulkLists', []);
		body.action_options = (Array.isArray(raw) ? raw : String(raw).split(','))
			.map((id) => Number(String(id).trim()))
			.filter((id) => id > 0);
	}
	if (action === 'change_contact_status') body.new_status = this.getNodeParameter('bulkStatus');
	if (action === 'change_contact_type') body.new_status = this.getNodeParameter('bulkType');
	if (
		[
			'add_to_automation',
			'add_to_company',
			'add_to_email_sequence',
			'remove_from_company',
		].includes(action)
	) {
		body.new_status = String(this.getNodeParameter('bulkTargetId'));
	}
	if (action === 'send_double_optin') {
		body.pending_only = this.getNodeParameter('pendingOnly', true) ? 'yes' : 'no';
	}
	if (action === 'update_custom_fields') {
		const raw = this.getNodeParameter('customFieldValue', '') as string;
		let value: unknown = raw;
		try {
			value = raw.trim().startsWith('[') ? JSON.parse(raw) : raw;
		} catch {
			throw new NodeOperationError(this.getNode(), "'Value' isn't a valid JSON array", {
				description: 'Give a JSON array such as ["a","b"] for multi-select fields, or plain text.',
			});
		}
		body.custom_field = {
			key: this.getNodeParameter('customFieldKey'),
			value,
			operation: this.getNodeParameter('customFieldOperation', 'set'),
		};
	}
	return { ...requestOptions, body };
}

/** preSend for Get Adjacent Contact IDs: list filters FluentCRM uses to order the contacts. */
export async function adjacentQuery(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const options = this.getNodeParameter('adjacentOptions', {}) as IDataObject;
	const qs: IDataObject = {
		...(requestOptions.qs ?? {}),
		filter_type: 'simple',
		current_id: this.getNodeParameter('currentContactId'),
	};
	if (options.search) qs.search = options.search;
	if (options.sort_by) qs.sort_by = options.sort_by;
	if (options.sort_type) qs.sort_type = options.sort_type;
	return { ...requestOptions, qs };
}

/** preSend for Save Quick Pins: pinned lists and tags as `[{type, id}]`. */
export async function quickPinsBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const ids = (name: string) => {
		const raw = this.getNodeParameter(name, []);
		return (Array.isArray(raw) ? raw : String(raw).split(','))
			.map((id) => Number(String(id).trim()))
			.filter((id) => id > 0);
	};
	const pins = [
		...ids('pinnedLists').map((id) => ({ type: 'list', id })),
		...ids('pinnedTags').map((id) => ({ type: 'tag', id })),
	];
	return { ...requestOptions, body: { pins } };
}

/** preSend for Save Profile Section: `data` is the JSON the section's save handler expects. */
export async function profileSectionBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const raw = this.getNodeParameter('sectionData', '{}');
	let data: unknown = raw;
	if (typeof raw === 'string') {
		try {
			data = JSON.parse(raw || '{}');
		} catch {
			throw new NodeOperationError(this.getNode(), "'Data' isn't valid JSON", {
				description: 'Give a JSON object, e.g. {"field": "value"}.',
			});
		}
	}
	return {
		...requestOptions,
		body: { section_provider: this.getNodeParameter('sectionProvider'), data },
	};
}

/** postReceive for Get Adjacent Contact IDs: `{navigation:{next,prev}, has_next, has_prev}` flattened. */
export async function adjacentItem(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const json = items[0]?.json ?? {};
	const navigation = (json.navigation as IDataObject | undefined) ?? {};
	return [
		{
			json: {
				next: navigation.next ?? [],
				prev: navigation.prev ?? [],
				has_next: json.has_next ?? false,
				has_prev: json.has_prev ?? false,
			},
		},
	];
}

/** preSend for Bulk Create or Update: `{contacts, force_update, double_optin}`. */
export async function bulkUpsertBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const raw = this.getNodeParameter('bulkContacts', '[]');
	let contacts: unknown = raw;
	if (typeof raw === 'string') {
		try {
			contacts = JSON.parse(raw || '[]');
		} catch {
			contacts = undefined;
		}
	}
	if (!Array.isArray(contacts) || contacts.length === 0) {
		throw new NodeOperationError(this.getNode(), "'Contacts' isn't a list of contacts", {
			description: "Give a JSON array of contacts, each with at least an 'email'.",
		});
	}
	return {
		...requestOptions,
		body: {
			contacts,
			force_update: optionalParameter(this, 'bulkForceUpdate', 'bulkUpsertOptions', false),
			double_optin: optionalParameter(this, 'bulkDoubleOptin', 'bulkUpsertOptions', false),
		},
	};
}

/** postReceive for Bulk Create or Update: one item per contact, with what happened to it. */
export async function bulkUpsertItems(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const json = items[0]?.json ?? {};
	const out: INodeExecutionData[] = [];
	for (const result of ['created', 'updated', 'invalid'] as const) {
		const list = json[result === 'invalid' ? 'invalids' : result];
		if (!Array.isArray(list)) continue;
		for (const contact of list as IDataObject[]) out.push({ json: { result, ...contact } });
	}
	return out;
}

export const moreContactOperations: INodePropertyOptions[] = [
	{
		name: 'Bulk Create or Update',
		value: 'bulkUpsert',
		action: 'Bulk create or update contacts',
		description:
			'Create or update many contacts in one call, matched by email. Returns one item per contact.',
		routing: operationRouting({
			method: 'POST',
			path: '/subscribers/bulk-add-update',
			preSend: [bulkUpsertBody],
			postReceive: [bulkUpsertItems],
		}),
	},
	{
		name: 'Bulk Action',
		value: 'bulkAction',
		action: 'Run bulk action on contacts',
		description:
			'Change several contacts at once: status, type, tags, lists, company, sequence, automation or a custom field',
		routing: operationRouting({
			method: 'POST',
			path: '/subscribers/do-bulk-action',
			preSend: [bulkActionBody],
		}),
	},
	{
		name: 'Get Adjacent Contact IDs',
		value: 'getAdjacentIds',
		action: 'Get adjacent contact IDs',
		description:
			'List the IDs of up to 10 contacts before and after a contact in the contact list order',
		routing: operationRouting({
			method: 'GET',
			path: '/subscribers/prev-next-ids',
			preSend: [adjacentQuery],
			postReceive: [adjacentItem],
		}),
	},
	{
		name: 'Get Dynamic Item View',
		value: 'getDynamicItemView',
		action: 'Get contact dynamic item view',
		description:
			"Get the detail view a plugin adds for one of the contact's items, such as a form entry or order",
		routing: operationRouting({
			method: 'GET',
			path: '/subscribers/{contactId}/dynamic-item-view',
			rootProperty: 'data_view',
		}),
	},
	{
		name: 'Get Email Template Mock',
		value: 'getEmailMock',
		action: 'Get contact email template mock',
		description:
			'Get the empty email FluentCRM starts from when you write a custom email to a contact',
		routing: operationRouting({
			method: 'GET',
			path: '/subscribers/{contactId}/emails/template-mock',
			rootProperty: 'email_mock',
		}),
	},
	{
		name: 'Get Info Widgets',
		value: 'getInfoWidgets',
		action: 'Get contact info widgets',
		description: "Get the summary widgets shown on a contact's profile, such as purchase stats",
		routing: operationRouting({
			method: 'GET',
			path: '/subscribers/{contactId}/info-widgets',
		}),
	},
	{
		name: 'Get Profile Section',
		value: 'getProfileSection',
		action: 'Get contact profile section',
		description: 'Get a custom section another plugin adds to the contact profile',
		routing: operationRouting({
			method: 'GET',
			path: '/subscribers/{contactId}/external_view',
		}),
	},
	{
		name: 'Get Support Tickets',
		value: 'getSupportTickets',
		action: 'Get contact support tickets',
		description: "List a contact's tickets from a connected help desk plugin",
		routing: operationRouting({
			method: 'GET',
			path: '/subscribers/{contactId}/support-tickets',
			rootProperty: 'tickets.data',
		}),
	},
	{
		name: 'Save Profile Section',
		value: 'saveProfileSection',
		action: 'Save contact profile section',
		description: 'Save data through a custom section another plugin adds to the contact profile',
		routing: operationRouting({
			method: 'POST',
			path: '/subscribers/{contactId}/external_view',
			preSend: [profileSectionBody],
		}),
	},
	{
		name: 'Save Quick Pins',
		value: 'saveQuickPins',
		action: 'Save contact quick pins',
		description:
			'Set the lists and tags pinned above the contact list for the WordPress user in the credential',
		routing: operationRouting({
			method: 'POST',
			path: '/subscribers/quick-pins',
			preSend: [quickPinsBody],
			rootProperty: 'pins',
		}),
	},
];

export const moreContactFields: INodeProperties[] = [
	{
		displayName: 'Contacts',
		name: 'bulkContacts',
		type: 'json',
		required: true,
		default:
			'[\n  { "email": "jane@example.com", "first_name": "Jane", "lists": [1], "tags": [2] }\n]',
		description:
			"The contacts as a JSON array. Each needs 'email'; other keys are contact fields, plus 'lists' and 'tags' as ID arrays and 'custom_values'.",
		displayOptions: { show: { resource: ['contact'], operation: ['bulkUpsert'] } },
	},
	...movedIntoCollection({
		collection: 'bulkUpsertOptions',
		displayName: 'Options',
		placeholder: 'Add Option',
		show: show(['bulkUpsert']),
		moved: [
			{
				displayName: 'Update Existing Contacts',
				name: 'bulkForceUpdate',
				type: 'boolean',
				default: false,
				description: 'Whether contacts that already exist get the new values',
				displayOptions: { show: { resource: ['contact'], operation: ['bulkUpsert'] } },
			},
			{
				displayName: 'Send Double Opt-In Email',
				name: 'bulkDoubleOptin',
				type: 'boolean',
				default: false,
				description: 'Whether pending contacts get the confirmation email',
				displayOptions: { show: { resource: ['contact'], operation: ['bulkUpsert'] } },
			},
		],
	}),
	{
		displayName: 'Action',
		name: 'bulkAction',
		type: 'options',
		required: true,
		description: 'What to do with the contacts',
		default: 'add_to_tags',
		displayOptions: { show: show(['bulkAction']) },
		options: [
			{ name: 'Add Tags', value: 'add_to_tags' },
			{ name: 'Add to Automation', value: 'add_to_automation' },
			{ name: 'Add to Company', value: 'add_to_company' },
			{ name: 'Add to Email Sequence', value: 'add_to_email_sequence' },
			{ name: 'Add to Lists', value: 'add_to_lists' },
			{ name: 'Change Contact Type', value: 'change_contact_type' },
			{ name: 'Change Status', value: 'change_contact_status' },
			{ name: 'Delete Contacts', value: 'delete_contacts' },
			{ name: 'Remove From Company', value: 'remove_from_company' },
			{ name: 'Remove From Lists', value: 'remove_from_lists' },
			{ name: 'Remove Tags', value: 'remove_from_tags' },
			{ name: 'Send Double Opt-In Email', value: 'send_double_optin' },
			{ name: 'Update Custom Field', value: 'update_custom_fields' },
		],
	},
	{
		displayName: 'Contact IDs',
		name: 'contactIds',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 12, 15, 31',
		description: 'IDs of the contacts to change, separated by commas',
		displayOptions: { show: show(['bulkAction']) },
	},
	{
		displayName: 'Tag Names or IDs',
		name: 'bulkTags',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getTags' },
		required: true,
		default: [],
		description:
			'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: {
			show: { ...show(['bulkAction']), bulkAction: ['add_to_tags', 'remove_from_tags'] },
		},
	},
	{
		displayName: 'List Names or IDs',
		name: 'bulkLists',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getLists' },
		required: true,
		default: [],
		description:
			'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: {
			show: { ...show(['bulkAction']), bulkAction: ['add_to_lists', 'remove_from_lists'] },
		},
	},
	{
		displayName: 'Status',
		name: 'bulkStatus',
		type: 'options',
		description: 'The status the contacts get',
		options: contactStatusOptions,
		required: true,
		default: 'subscribed',
		displayOptions: { show: { ...show(['bulkAction']), bulkAction: ['change_contact_status'] } },
	},
	{
		displayName: 'Contact Type',
		name: 'bulkType',
		type: 'options',
		description: 'The contact type the contacts get',
		options: contactTypeOptions,
		required: true,
		default: 'lead',
		displayOptions: { show: { ...show(['bulkAction']), bulkAction: ['change_contact_type'] } },
	},
	{
		displayName: 'Target ID',
		name: 'bulkTargetId',
		type: 'number',
		required: true,
		default: 0,
		description: 'ID of the automation, company or email sequence the action uses',
		displayOptions: {
			show: {
				...show(['bulkAction']),
				bulkAction: VALUE_ACTIONS.filter((a) => !a.startsWith('change_')),
			},
		},
	},
	{
		displayName: 'Pending Contacts Only',
		name: 'pendingOnly',
		type: 'boolean',
		default: true,
		description: 'Whether to email only the contacts whose status is pending',
		displayOptions: { show: { ...show(['bulkAction']), bulkAction: ['send_double_optin'] } },
	},
	{
		displayName: 'Custom Field Key',
		name: 'customFieldKey',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. favorite_color',
		description: "The custom field's slug",
		displayOptions: { show: { ...show(['bulkAction']), bulkAction: ['update_custom_fields'] } },
	},
	{
		displayName: 'Value',
		name: 'customFieldValue',
		type: 'string',
		default: '',
		description:
			'New value. For multi-select and checkbox fields give a JSON array, e.g. ["Red","Blue"].',
		displayOptions: { show: { ...show(['bulkAction']), bulkAction: ['update_custom_fields'] } },
	},
	{
		displayName: 'Change',
		name: 'customFieldOperation',
		type: 'options',
		default: 'set',
		description: 'Add and Subtract work on number, multi-select and checkbox fields',
		options: [
			{ name: 'Add', value: 'add' },
			{ name: 'Set', value: 'set' },
			{ name: 'Subtract', value: 'subtract' },
		],
		displayOptions: { show: { ...show(['bulkAction']), bulkAction: ['update_custom_fields'] } },
	},
	{
		displayName: 'Contact ID',
		name: 'currentContactId',
		type: 'number',
		required: true,
		default: 0,
		description: 'ID of the contact to start from',
		displayOptions: { show: show(['getAdjacentIds']) },
	},
	{
		displayName: 'Options',
		name: 'adjacentOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show(['getAdjacentIds']) },
		options: [
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				description: 'Only count contacts that match this text',
			},
			{
				displayName: 'Sort By',
				name: 'sort_by',
				type: 'options',
				description: 'Field the contact list is ordered by',
				default: 'id',
				options: [
					{ name: 'Created At', value: 'created_at' },
					{ name: 'Email', value: 'email' },
					{ name: 'First Name', value: 'first_name' },
					{ name: 'ID', value: 'id' },
					{ name: 'Last Name', value: 'last_name' },
					{ name: 'Updated At', value: 'updated_at' },
				],
			},
			{
				displayName: 'Sort Order',
				name: 'sort_type',
				type: 'options',
				description: 'Direction the contact list is ordered in',
				default: 'DESC',
				options: [
					{ name: 'Ascending', value: 'ASC' },
					{ name: 'Descending', value: 'DESC' },
				],
			},
		],
	},
	{
		displayName: 'Provider',
		name: 'provider',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. fluent_support',
		description: 'Key of the help desk plugin that supplies the tickets',
		displayOptions: { show: show(['getSupportTickets']) },
		routing: { send: { type: 'query', property: 'provider' } },
	},
	{
		displayName: 'Provider',
		name: 'itemProvider',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. fluentform',
		description: 'Key of the plugin that owns the item, e.g. fluentform or fluent_cart',
		displayOptions: { show: show(['getDynamicItemView']) },
		routing: { send: { type: 'query', property: 'provider' } },
	},
	{
		displayName: 'Item ID',
		name: 'itemId',
		type: 'string',
		default: '',
		placeholder: 'e.g. 42',
		description: 'ID of the item, such as the form entry or order ID',
		displayOptions: { show: show(['getDynamicItemView']) },
		routing: { send: { type: 'query', property: 'params[id]' } },
	},
	...movedIntoCollection({
		collection: 'getInfoWidgetsOptions',
		displayName: 'Options',
		placeholder: 'Add Option',
		show: show(['getInfoWidgets']),
		moved: [
			{
				displayName: 'Widget',
				name: 'byWidget',
				type: 'string',
				default: '',
				placeholder: 'e.g. event_tracking',
				description: 'Key of one widget to get. Leave empty for all widgets.',
				displayOptions: { show: show(['getInfoWidgets']) },
				routing: { send: { type: 'query', property: 'by_widget' } },
			},
		],
	}),
	{
		displayName: 'Section',
		name: 'sectionProvider',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. my_plugin_section',
		description: 'Key the plugin registered the profile section under',
		displayOptions: { show: show(['getProfileSection', 'saveProfileSection']) },
		routing: { send: { type: 'query', property: 'section_provider' } },
	},
	{
		displayName: 'Data',
		name: 'sectionData',
		type: 'json',
		default: '{}',
		description: 'The values the section saves, as JSON',
		displayOptions: { show: show(['saveProfileSection']) },
	},
	{
		displayName: 'Pinned List Names or IDs',
		name: 'pinnedLists',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getLists' },
		default: [],
		description:
			'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: show(['saveQuickPins']) },
	},
	{
		displayName: 'Pinned Tag Names or IDs',
		name: 'pinnedTags',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getTags' },
		default: [],
		description:
			'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: show(['saveQuickPins']) },
	},
];
