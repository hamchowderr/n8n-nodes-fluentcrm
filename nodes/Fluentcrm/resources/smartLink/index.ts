import type { INodeProperties } from 'n8n-workflow';
import { buildResource, type BuiltOperation, type FieldSpec } from '../../shared/builder';

/**
 * FluentCRM Pro smart links: short links that tag, list or log in the contact
 * who clicks them. Routes: GET/POST /smart-links, PUT/DELETE /smart-links/{id},
 * POST /smart-links/activate.
 */

const LINK_ID: FieldSpec = {
	displayName: 'Smart Link ID',
	name: 'smartLinkId',
	type: 'number',
	in: 'path',
	required: true,
	default: 0,
	description: "The smart link's ID. 'Get Many' lists them.",
};

const LINK_FIELDS: FieldSpec[] = [
	{
		displayName: 'Title',
		name: 'smartLinkTitle',
		type: 'string',
		key: 'link.title',
		required: true,
		default: '',
		description: 'The name of the link',
	},
	{
		displayName: 'Target URL',
		name: 'smartLinkTargetUrl',
		type: 'string',
		key: 'link.target_url',
		required: true,
		default: '',
		placeholder: 'e.g. https://example.com/offer',
		description: 'Where the link sends the contact. Smart codes such as {{contact.email}} work.',
	},
];

const LINK_OPTIONS: FieldSpec[] = [
	{
		displayName: 'Add Tag IDs',
		name: 'addTagIds',
		type: 'string',
		key: 'link.actions.tags',
		list: true,
		default: '',
		placeholder: 'e.g. 3, 7',
		description: 'Tags added to the contact on click, comma-separated',
	},
	{
		displayName: 'Add List IDs',
		name: 'addListIds',
		type: 'string',
		key: 'link.actions.lists',
		list: true,
		default: '',
		placeholder: 'e.g. 1',
		description: 'Lists the contact is added to on click, comma-separated',
	},
	{
		displayName: 'Remove Tag IDs',
		name: 'removeTagIds',
		type: 'string',
		key: 'link.detach_actions.tags',
		list: true,
		default: '',
		placeholder: 'e.g. 4',
		description: 'Tags removed from the contact on click, comma-separated',
	},
	{
		displayName: 'Remove List IDs',
		name: 'removeListIds',
		type: 'string',
		key: 'link.detach_actions.lists',
		list: true,
		default: '',
		placeholder: 'e.g. 2',
		description: 'Lists the contact is removed from on click, comma-separated',
	},
	{
		displayName: 'Auto Login',
		name: 'autoLogin',
		type: 'options',
		key: 'link.auto_login',
		default: 'no',
		options: [
			{ name: 'No', value: 'no' },
			{ name: 'Yes', value: 'yes' },
		],
		description:
			"Whether a click logs the contact in to their WordPress account. Not for administrators' links.",
	},
	{
		displayName: 'Notes',
		name: 'smartLinkNotes',
		type: 'string',
		key: 'link.notes',
		default: '',
		description: 'Internal notes about the link',
	},
];

const ops: BuiltOperation[] = [
	{
		value: 'getAll',
		name: 'Get Many',
		action: 'Get many smart links',
		description: 'List smart links with their short URL and click counts',
		method: 'GET',
		path: '/smart-links',
		pro: true,
		rootProperty: 'action_links',
		list: 'paged',
		options: [
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				in: 'query',
				default: '',
				description: 'Text to search titles, target URLs and notes for',
			},
			{
				displayName: 'Sort By',
				name: 'orderBy',
				type: 'options',
				in: 'query',
				default: 'id',
				options: [
					{ name: 'All Clicks', value: 'all_clicks' },
					{ name: 'Contact Clicks', value: 'contact_clicks' },
					{ name: 'Created At', value: 'created_at' },
					{ name: 'ID', value: 'id' },
					{ name: 'Title', value: 'title' },
				],
				description: 'The field to sort by',
			},
			{
				displayName: 'Order',
				name: 'order',
				type: 'options',
				in: 'query',
				default: 'descending',
				options: [
					{ name: 'Ascending', value: 'ascending' },
					{ name: 'Descending', value: 'descending' },
				],
				description: 'The sort direction',
			},
		],
	},
	{
		value: 'create',
		name: 'Create',
		action: 'Create smart link',
		description: 'Make a short link that tags or lists the contact who clicks it',
		method: 'POST',
		path: '/smart-links',
		pro: true,
		rootProperty: 'link',
		fields: LINK_FIELDS,
		options: LINK_OPTIONS,
	},
	{
		value: 'update',
		name: 'Update',
		action: 'Update smart link',
		description:
			'Replace a smart link. Actions and options you leave out are cleared; the short URL and click counts stay.',
		method: 'PUT',
		path: '/smart-links/{smartLinkId}',
		pro: true,
		rootProperty: 'link',
		fields: [LINK_ID, ...LINK_FIELDS],
		options: LINK_OPTIONS,
	},
	{
		value: 'delete',
		name: 'Delete',
		action: 'Delete smart link',
		description: 'Permanently remove a smart link. Copies already sent stop working.',
		method: 'DELETE',
		path: '/smart-links/{smartLinkId}',
		pro: true,
		deleted: true,
		fields: [LINK_ID],
	},
	{
		value: 'activate',
		name: 'Turn On',
		action: 'Turn on smart links',
		description: 'Set up the smart links feature on the site. Safe to run again.',
		method: 'POST',
		path: '/smart-links/activate',
		pro: true,
	},
];

const built = buildResource('smartLink', ops);

export const smartLinkOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['smartLink'] } },
	options: built.operations.sort((a, b) => a.name.localeCompare(b.name)),
	default: 'getAll',
};

export const smartLinkFields: INodeProperties[] = built.fields;
