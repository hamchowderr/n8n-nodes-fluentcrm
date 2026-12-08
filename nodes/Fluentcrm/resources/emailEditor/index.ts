import type { INodeProperties } from 'n8n-workflow';
import { buildResource, type BuiltOperation } from '../../shared/builder';

/**
 * The block email editor's own routes: saved block patterns (the same records as
 * email patterns, in WordPress block form), their categories and the FluentCart
 * product preview. Routes: GET/POST /editor-patterns, GET/PUT/DELETE /editor-patterns/{id},
 * GET/POST /editor-pattern-categories, GET /editor/cart-products.
 */

const PATTERN_ID = {
	displayName: 'Pattern ID',
	name: 'editorPatternId',
	type: 'number' as const,
	in: 'path' as const,
	required: true,
	description: "The pattern's ID. 'Get Patterns' lists them.",
};

const PATTERN_FIELDS = [
	{
		displayName: 'Content',
		name: 'patternContent',
		type: 'string' as const,
		key: 'content',
		rows: 6,
		description: 'The pattern as WordPress block markup',
	},
];

/** Optional pattern settings: top level on node version 1, in Options from version 2. */
const PATTERN_OPTIONS = [
	{
		displayName: 'Sync Status',
		name: 'patternSyncStatus',
		type: 'options' as const,
		key: 'meta.wp_pattern_sync_status',
		default: '',
		options: [
			{ name: 'Default', value: '' },
			{ name: 'Synced', value: 'synced' },
			{ name: 'Unsynced', value: 'unsynced' },
		],
		description: 'Whether copies of the pattern follow changes to it',
		moved: true,
	},
	{
		displayName: 'Category IDs',
		name: 'patternCategoryIds',
		type: 'string' as const,
		key: 'wp_pattern_category',
		list: true,
		placeholder: 'e.g. 3',
		description:
			"Pattern category IDs, comma-separated. FluentCRM keeps the first. 'Get Pattern Categories' lists them.",
		moved: true,
	},
];

const ops: BuiltOperation[] = [
	{
		value: 'getPatterns',
		name: 'Get Patterns',
		action: 'Get editor patterns',
		description: "List the block editor's saved patterns",
		method: 'GET',
		path: '/editor-patterns',
		list: 'local',
	},
	{
		value: 'getPattern',
		name: 'Get Pattern',
		action: 'Get editor pattern',
		description: 'Get one saved block pattern',
		method: 'GET',
		path: '/editor-patterns/{editorPatternId}',
		fields: [PATTERN_ID],
	},
	{
		value: 'createPattern',
		name: 'Create Pattern',
		action: 'Create editor pattern',
		description: 'Save block markup as a reusable pattern',
		method: 'POST',
		path: '/editor-patterns',
		fields: [
			{
				displayName: 'Title',
				name: 'patternTitle',
				type: 'string',
				default: '',
				key: 'title',
				required: true,
				description: 'The name of the pattern',
			},
			...PATTERN_FIELDS,
		],
		options: PATTERN_OPTIONS,
	},
	{
		value: 'updatePattern',
		name: 'Update Pattern',
		action: 'Update editor pattern',
		description: 'Change a saved block pattern. Fields left empty keep their value.',
		method: 'PUT',
		path: '/editor-patterns/{editorPatternId}',
		fields: [PATTERN_ID, ...PATTERN_FIELDS],
		options: [
			{
				displayName: 'Title',
				name: 'patternNewTitle',
				type: 'string',
				default: '',
				key: 'title',
				description: 'The new name of the pattern',
				moved: true,
			},
			...PATTERN_OPTIONS,
		],
	},
	{
		value: 'deletePattern',
		name: 'Delete Pattern',
		action: 'Delete editor pattern',
		description: 'Permanently remove a saved block pattern',
		method: 'DELETE',
		path: '/editor-patterns/{editorPatternId}',
		fields: [PATTERN_ID],
		deleted: true,
	},
	{
		value: 'getPatternCategories',
		name: 'Get Pattern Categories',
		action: 'Get editor pattern categories',
		description: 'List the categories block patterns can go in',
		method: 'GET',
		path: '/editor-pattern-categories',
		list: 'local',
	},
	{
		value: 'createPatternCategory',
		name: 'Create Pattern Category',
		action: 'Create editor pattern category',
		description:
			'Add a pattern category. An existing category with the same name is returned instead.',
		method: 'POST',
		path: '/editor-pattern-categories',
		fields: [
			{
				displayName: 'Name',
				name: 'patternCategoryName',
				type: 'string',
				default: '',
				key: 'name',
				required: true,
				description: 'The name of the category',
			},
		],
	},
	{
		value: 'getCartProducts',
		name: 'Get Cart Products',
		action: 'Get cart products',
		description:
			'List FluentCart products as the email editor previews them. Empty without FluentCart.',
		method: 'GET',
		path: '/editor/cart-products',
		cap: { sizeKey: 'per_page', max: 20 },
		options: [
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				in: 'query',
				description: "Text to search product titles for, or 'ID: 12' for one product",
			},
			{
				displayName: 'Product ID',
				name: 'product_id',
				type: 'number',
				default: 0,
				in: 'query',
				description: 'Get only this product',
			},
			{
				displayName: 'Per Page',
				name: 'per_page',
				type: 'number',
				in: 'query',
				default: 3,
				description: 'How many products to return, 1 to 20',
				v1Only: true,
			},
			{
				displayName: 'Order By',
				name: 'orderby',
				type: 'string',
				default: '',
				in: 'query',
				placeholder: 'e.g. date',
				description: 'The product field to sort by',
			},
			{
				displayName: 'Order',
				name: 'order',
				type: 'options',
				in: 'query',
				default: 'desc',
				options: [
					{ name: 'Ascending', value: 'asc' },
					{ name: 'Descending', value: 'desc' },
				],
				description: 'The sort direction',
			},
			{
				displayName: 'Category IDs',
				name: 'taxType',
				type: 'string',
				default: '',
				in: 'query',
				placeholder: 'e.g. 4',
				description: 'Product category IDs to filter by',
			},
		],
	},
];

const built = buildResource('emailEditor', ops);

export const emailEditorOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['emailEditor'] } },
	options: built.operations.sort((a, b) => a.name.localeCompare(b.name)),
	default: 'getPatterns',
};

export const emailEditorFields: INodeProperties[] = built.fields;
