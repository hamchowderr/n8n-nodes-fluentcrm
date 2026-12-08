import type { INodeProperties } from 'n8n-workflow';
import { buildResource, type BuiltOperation, type FieldSpec } from '../../shared/builder';

/**
 * FluentCRM Pro message templates: WhatsApp templates (submitted to the
 * provider for approval) and SMS templates. Routes: GET/POST /whatsapp/templates,
 * DELETE /whatsapp/templates/{id}, POST /whatsapp/templates/sync,
 * POST /whatsapp/templates/validate.
 */

const NOTE = ' Needs the channel turned on.';

const BODY_FIELDS: FieldSpec[] = [
	{
		displayName: 'Name',
		name: 'messageTemplateName',
		type: 'string',
		key: 'name',
		required: true,
		default: '',
		placeholder: 'e.g. order_update',
		description: 'For WhatsApp: lowercase letters, numbers and underscores only',
	},
	{
		displayName: 'Body',
		name: 'messageTemplateBody',
		type: 'string',
		key: 'body_text',
		required: true,
		rows: 4,
		default: '',
		description:
			'The message. For WhatsApp: up to 1024 characters, variables numbered {{1}}, {{2}} … in order, not at the start or end.',
	},
];

const WHATSAPP_OPTIONS: FieldSpec[] = [
	{
		displayName: 'Header',
		name: 'header_text',
		type: 'string',
		default: '',
		description: 'WhatsApp only: a text header, up to 60 characters',
	},
	{
		displayName: 'Footer',
		name: 'footer_text',
		type: 'string',
		default: '',
		description: 'WhatsApp only: a footer, up to 60 characters',
	},
	{
		displayName: 'Buttons',
		name: 'buttons',
		type: 'json',
		jsonArray: true,
		default: '[{ "type": "QUICK_REPLY", "text": "Yes" }]',
		description:
			"WhatsApp only: rows with 'type' (QUICK_REPLY, URL or PHONE_NUMBER), 'text' (up to 20 characters) and 'URL' or 'phone_number'",
	},
	{
		displayName: 'Sample Values',
		name: 'variables',
		type: 'json',
		default: '{ "1": "Sam" }',
		description: "WhatsApp only: an example value for each body variable, for the provider's review",
	},
];

const ops: BuiltOperation[] = [
	{
		value: 'getAll',
		name: 'Get Many',
		action: 'Get many message templates',
		description: 'List WhatsApp or SMS templates saved in FluentCRM.' + NOTE,
		method: 'GET',
		path: '/whatsapp/templates',
		pro: true,
		rootProperty: 'templates',
		list: 'paged',
		options: [
			{
				displayName: 'Channel',
				name: 'channel',
				type: 'options',
				in: 'query',
				default: 'whatsapp',
				options: [
					{ name: 'All', value: 'all' },
					{ name: 'SMS', value: 'sms' },
					{ name: 'WhatsApp', value: 'whatsapp' },
				],
				description: 'Which templates to list',
			},
			{
				displayName: 'Approved Only',
				name: 'approved_only',
				type: 'boolean',
				in: 'query',
				default: false,
				description: "Whether to list only approved WhatsApp templates of the current provider",
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				in: 'query',
				default: 'APPROVED',
				options: [
					{ name: 'Approved', value: 'APPROVED' },
					{ name: 'Disabled', value: 'DISABLED' },
					{ name: 'Paused', value: 'PAUSED' },
					{ name: 'Pending', value: 'PENDING' },
					{ name: 'Rejected', value: 'REJECTED' },
				],
				description: 'Only templates with this status',
			},
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				in: 'query',
				default: '',
				description: 'Text to search names, categories and bodies for',
			},
		],
	},
	{
		value: 'create',
		name: 'Create',
		action: 'Create message template',
		description:
			'Save an SMS template, or submit a WhatsApp template to the provider for approval.' + NOTE,
		method: 'POST',
		path: '/whatsapp/templates',
		pro: true,
		rootProperty: 'template',
		fields: [
			{
				displayName: 'Channel',
				name: 'messageTemplateChannel',
				type: 'options',
				key: 'channel',
				default: 'whatsapp',
				options: [
					{ name: 'SMS', value: 'sms' },
					{ name: 'WhatsApp', value: 'whatsapp' },
				],
				description: 'Whether the template is for SMS or WhatsApp',
			},
			...BODY_FIELDS,
		],
		options: [
			{
				displayName: 'Category',
				name: 'category',
				type: 'options',
				default: 'MARKETING',
				options: [
					{ name: 'Authentication', value: 'AUTHENTICATION' },
					{ name: 'Marketing', value: 'MARKETING' },
					{ name: 'Utility', value: 'UTILITY' },
				],
				description: "WhatsApp only: the template's category",
			},
			{
				displayName: 'Language',
				name: 'language',
				type: 'string',
				default: 'en_US',
				description: 'WhatsApp only: the language code',
			},
			...WHATSAPP_OPTIONS,
		],
	},
	{
		value: 'validate',
		name: 'Check',
		action: 'Check message template',
		description:
			"Check a WhatsApp template against WhatsApp's rules without saving it. Answers 'errors' and 'warnings'.",
		method: 'POST',
		path: '/whatsapp/templates/validate',
		pro: true,
		fields: BODY_FIELDS,
		options: WHATSAPP_OPTIONS,
	},
	{
		value: 'sync',
		name: 'Sync',
		action: 'Sync message templates',
		description:
			"Fetch the WhatsApp provider's templates and their approval status into FluentCRM",
		method: 'POST',
		path: '/whatsapp/templates/sync',
		pro: true,
	},
	{
		value: 'delete',
		name: 'Delete',
		action: 'Delete message template',
		description:
			'Remove a template, at the WhatsApp provider too (every language of that name). One used by sent messages is kept as disabled.',
		method: 'DELETE',
		path: '/whatsapp/templates/{messageTemplateId}',
		pro: true,
		deleted: true,
		fields: [
			{
				displayName: 'Template ID',
				name: 'messageTemplateId',
				type: 'number',
				in: 'path',
				required: true,
				default: 0,
				description: "The template's ID in FluentCRM. 'Get Many' lists them.",
			},
		],
	},
];

const built = buildResource('messageTemplate', ops);

export const messageTemplateOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['messageTemplate'] } },
	options: built.operations.sort((a, b) => a.name.localeCompare(b.name)),
	default: 'getAll',
};

export const messageTemplateFields: INodeProperties[] = built.fields;
