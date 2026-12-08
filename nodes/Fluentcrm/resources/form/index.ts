import type {
	IDataObject,
	IExecuteSingleFunctions,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';
import { getManyFields, operationRouting } from '../../shared/routing';
import { movedIntoCollection } from '../../shared/versioning';

/**
 * Forms: FluentCRM's opt-in forms, built on Fluent Forms (which must be active).
 * Routes: GET/POST /forms, GET /forms/templates, GET /forms/{id}/entries.
 */

const show = (operation: string[]) => ({ resource: ['form'], operation });

const FORMS_HINT = 'Forms need the Fluent Forms plugin to be active on the site.';

/** postReceive for Get Templates: `{templates:{key:{label,…}}}` → one item per template. */
export async function formTemplates(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const templates = (items[0]?.json.templates as IDataObject | undefined) ?? {};
	return Object.entries(templates).map(([key, value]) => ({
		json: { id: (value as IDataObject)?.id ?? key, label: (value as IDataObject)?.label ?? key },
	}));
}

export const formOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['form'] } },
	options: [
		{
			name: 'Create',
			value: 'create',
			action: 'Create form',
			description: 'Add an opt-in form that adds contacts to a list and tags. Needs Fluent Forms.',
			routing: operationRouting({
				method: 'POST',
				path: '/forms',
				rootProperty: 'created_form',
				hint: FORMS_HINT,
			}),
		},
		{
			name: 'Get Entries',
			value: 'getEntries',
			action: 'Get form entries',
			description: 'List the submissions of a form, newest first',
			routing: operationRouting({
				method: 'GET',
				path: '/forms/{formId}/entries',
				rootProperty: 'entries.data',
				hint: FORMS_HINT,
			}),
		},
		{
			name: 'Get Entry',
			value: 'getEntry',
			action: 'Get form entry',
			description: 'Get one submission of a form, as the contact profile shows it',
			routing: operationRouting({
				method: 'GET',
				path: '/forms/{formId}/entries/{entryId}',
				rootProperty: 'entry',
				hint: FORMS_HINT,
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many forms',
			description: 'List opt-in forms',
			routing: operationRouting({ method: 'GET', path: '/forms', rootProperty: 'forms.data' }),
		},
		{
			name: 'Get Templates',
			value: 'getTemplates',
			action: 'Get form templates',
			description: 'List the form layouts Create can start from',
			routing: operationRouting({
				method: 'GET',
				path: '/forms/templates',
				postReceive: [formTemplates],
			}),
		},
	],
	default: 'getAll',
};

export const formFields: INodeProperties[] = [
	{
		displayName: 'Form ID',
		name: 'formId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 4',
		description: 'The numeric ID of the form. Get Many returns it.',
		displayOptions: { show: show(['getEntries', 'getEntry']) },
	},
	{
		displayName: 'Entry ID',
		name: 'entryId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 12',
		description: "The numeric ID of the submission: the 'ID' from 'Get Entries'",
		displayOptions: { show: show(['getEntry']) },
	},
	{
		displayName: 'Title',
		name: 'title',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Newsletter signup',
		description: 'The form name',
		displayOptions: { show: show(['create']) },
		routing: { send: { type: 'body', property: 'title' } },
	},
	{
		displayName: 'Template',
		name: 'template_id',
		type: 'options',
		options: [
			{ name: 'Inline Opt-in Form', value: 'inline_subscribe' },
			{ name: 'Simple Opt-in Form', value: 'simple_optin' },
			{ name: 'Subscription Form (With Name)', value: 'with_name_subscribe' },
		],
		default: 'inline_subscribe',
		description: "The form layout. 'Get Templates' lists the site's layouts.",
		displayOptions: { show: show(['create']) },
		routing: { send: { type: 'body', property: 'template_id' } },
	},
	{
		displayName: 'List Name or ID',
		name: 'selected_list',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getLists' },
		required: true,
		default: '',
		description:
			'The list new contacts join. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: show(['create']) },
		routing: { send: { type: 'body', property: 'selected_list' } },
	},
	{
		displayName: 'Tag Names or IDs',
		name: 'selected_tags',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getTags' },
		required: true,
		default: [],
		description:
			'Tags new contacts get. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: show(['create']) },
		routing: { send: { type: 'body', property: 'selected_tags' } },
	},
	...movedIntoCollection({
		collection: 'createOptions',
		displayName: 'Options',
		placeholder: 'Add Option',
		show: show(['create']),
		moved: [
			{
				displayName: 'Double Opt-In',
				name: 'double_optin',
				type: 'boolean',
				default: true,
				description:
					'Whether new contacts must confirm by email before they are subscribed. Not added means no.',
				displayOptions: { show: show(['create']) },
				routing: { send: { type: 'body', property: 'double_optin' } },
			},
		],
	}),
	...movedIntoCollection({
		collection: 'formFilters',
		displayName: 'Filters',
		placeholder: 'Add Filter',
		show: show(['getAll', 'getEntries']),
		moved: [
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				placeholder: 'e.g. newsletter',
				description: 'Only return forms or entries containing this text',
				displayOptions: { show: show(['getAll', 'getEntries']) },
				routing: { send: { type: 'query', property: 'search' } },
			},
		],
	}),
	...getManyFields(show(['getAll', 'getEntries'])),
];
