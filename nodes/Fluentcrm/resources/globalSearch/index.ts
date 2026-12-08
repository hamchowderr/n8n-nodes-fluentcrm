import type {
	IDataObject,
	IExecuteSingleFunctions,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';
import { operationRouting } from '../../shared/routing';
import { movedIntoCollection } from '../../shared/versioning';

/** Global search: the admin search box. Route: GET /global-search. */

const TYPES: Record<string, string> = {
	subscribers: 'contact',
	campaigns: 'campaign',
	funnels: 'automation',
	companies: 'company',
};

/** postReceive: one item per match, with its `type`. */
export async function searchMatches(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const json = items[0]?.json ?? {};
	const out: INodeExecutionData[] = [];
	for (const [key, type] of Object.entries(TYPES)) {
		const list = json[key];
		if (!Array.isArray(list)) continue;
		for (const match of list as IDataObject[]) out.push({ json: { type, ...match } });
	}
	return out;
}

export const globalSearchOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['globalSearch'] } },
	options: [
		{
			name: 'Search',
			value: 'search',
			action: 'Search all records',
			description: 'Find contacts, campaigns, automations and companies by name or email',
			routing: operationRouting({
				method: 'GET',
				path: '/global-search',
				postReceive: [searchMatches],
			}),
		},
	],
	default: 'search',
};

export const globalSearchFields: INodeProperties[] = [
	{
		displayName: 'Search Term',
		name: 'searchTerm',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. jane@example.com',
		description: 'Text to find in names, titles and email addresses',
		displayOptions: { show: { resource: ['globalSearch'], operation: ['search'] } },
		routing: { send: { type: 'query', property: 'search' } },
	},
	...movedIntoCollection({
		collection: 'searchOptions',
		displayName: 'Options',
		placeholder: 'Add Option',
		show: { resource: ['globalSearch'], operation: ['search'] },
		moved: [
			{
				displayName: 'Search In',
				name: 'scope',
				type: 'options',
				options: [
					{ name: 'Automations', value: 'funnels' },
					{ name: 'Campaigns', value: 'campaigns' },
					{ name: 'Companies', value: 'companies' },
					{ name: 'Contacts', value: 'subscribers' },
					{ name: 'Everything', value: 'all' },
				],
				default: 'all',
				description: 'Which kinds of records to search',
				displayOptions: { show: { resource: ['globalSearch'], operation: ['search'] } },
				routing: { send: { type: 'query', property: 'scope' } },
			},
		],
	}),
];
