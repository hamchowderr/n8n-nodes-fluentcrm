import type { INodeProperties } from 'n8n-workflow';
import { sequenceLocator } from '../../shared/descriptions';
import { getManyFields, operationRouting } from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['sequence'], operation });

export const sequenceOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['sequence'] } },
	options: [
		{
			name: 'Get',
			value: 'get',
			action: 'Get email sequence',
			description: 'Requires FluentCRM Pro. Retrieve an email sequence by ID.',
			routing: operationRouting({
				method: 'GET',
				path: '/sequences/{sequenceId}',
				pro: true,
				rootProperty: 'sequence',
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many email sequences',
			description: 'Requires FluentCRM Pro. List email sequences.',
			routing: operationRouting({
				method: 'GET',
				path: '/sequences',
				pro: true,
				rootProperty: 'sequences.data',
			}),
		},
	],
	default: 'get',
};

export const sequenceFields: INodeProperties[] = [
	{ ...sequenceLocator, displayOptions: { show: show(['get']) } },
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
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				placeholder: 'e.g. onboarding',
				description: 'Matches the sequence title',
				routing: { send: { type: 'query', property: 'search' } },
			},
		],
	},
];
