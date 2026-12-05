import type { INodeProperties } from 'n8n-workflow';
import { deletedCount, getManyFields, idListBody, operationRouting } from '../../shared/routing';
import { dateRangeQuery } from '../report';

/**
 * Abandoned carts captured from the store (WooCommerce or FluentCart).
 * Routes: GET /abandon-carts, GET /abandon-carts/report-summary,
 * POST /abandon-carts/bulk-delete.
 */

const show = (operation: string[]) => ({ resource: ['abandonedCart'], operation });

const CART_HINT =
	'Abandoned cart tracking must be on: FluentCRM > Settings > Abandoned Cart, with a store connected.';

const dateOptions: INodeProperties[] = [
	{
		displayName: 'From',
		name: 'from',
		type: 'dateTime',
		default: '',
		description: 'Only carts created on or after this day',
	},
	{
		displayName: 'To',
		name: 'to',
		type: 'dateTime',
		default: '',
		description: 'Only carts created on or before this day',
	},
];

export const abandonedCartOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['abandonedCart'] } },
	options: [
		{
			name: 'Bulk Delete',
			value: 'bulkDelete',
			action: 'Bulk delete abandoned carts',
			description: 'Permanently remove several abandoned carts by ID',
			routing: operationRouting({
				method: 'POST',
				path: '/abandon-carts/bulk-delete',
				preSend: [idListBody('cartIds', 'Cart IDs', 'cart_ids')],
				postReceive: [deletedCount('cartIds')],
				hint: CART_HINT,
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many abandoned carts',
			description: 'List abandoned carts, newest first',
			routing: operationRouting({
				method: 'GET',
				path: '/abandon-carts',
				rootProperty: 'carts.data',
				preSend: [dateRangeQuery],
				hint: CART_HINT,
			}),
		},
		{
			name: 'Get Summary',
			value: 'getSummary',
			action: 'Get abandoned cart summary',
			description: 'Recovered, lost and pending revenue, and the recovery rate',
			routing: operationRouting({
				method: 'GET',
				path: '/abandon-carts/report-summary',
				rootProperty: 'widgets',
				preSend: [dateRangeQuery],
				hint: CART_HINT,
			}),
		},
	],
	default: 'getAll',
};

export const abandonedCartFields: INodeProperties[] = [
	{
		displayName: 'Cart IDs',
		name: 'cartIds',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 12, 15',
		description: 'IDs of the carts to delete, separated by commas',
		displayOptions: { show: show(['bulkDelete']) },
	},
	{
		displayName: 'Filters',
		name: 'reportOptions',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: show(['getAll']) },
		options: [
			...dateOptions,
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				placeholder: 'e.g. jane@example.com',
				description: 'Only carts whose email or name contains this text',
				routing: { send: { type: 'query', property: 'query.search' } },
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: [
					{ name: 'Draft', value: 'draft' },
					{ name: 'Lost', value: 'lost' },
					{ name: 'Opted Out', value: 'opt_out' },
					{ name: 'Processing', value: 'processing' },
					{ name: 'Recovered', value: 'recovered' },
				],
				default: 'processing',
				description: 'Only carts with this status',
				routing: { send: { type: 'query', property: 'query.status' } },
			},
		],
	},
	{
		displayName: 'Options',
		name: 'reportOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show(['getSummary']) },
		options: dateOptions,
	},
	...getManyFields(show(['getAll'])),
];
