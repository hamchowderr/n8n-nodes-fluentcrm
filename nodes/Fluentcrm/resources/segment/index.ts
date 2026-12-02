import type { INodeProperties } from 'n8n-workflow';
import { listLocator, tagLocator } from '../../shared/descriptions';
import {
	getManyFields,
	keepCurrentValue,
	operationRouting,
	refetch,
} from '../../shared/routing';

/**
 * Tags and lists share one API shape (`/tags`, `/lists`), so both resources
 * are built here. Differences: a tag's Get wraps the record in `tag`, a
 * list's Get returns it bare.
 */
function segmentResource(kind: 'tag' | 'list'): {
	operations: INodeProperties;
	fields: INodeProperties[];
} {
	const lower = kind;
	const plural = `${kind}s`;
	const idName = `${kind}Id`;
	const getPath = `/${plural}/{${idName}}`;
	const getRoot = kind === 'tag' ? 'tag' : '';
	const show = (operation: string[]) => ({ resource: [kind], operation });
	const locator = kind === 'tag' ? tagLocator : listLocator;

	const operations: INodeProperties = {
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [kind] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				action: `Create ${lower}`,
				description: `Add a new ${lower}`,
				routing: operationRouting({ method: 'POST', path: `/${plural}`, rootProperty: 'item' }),
			},
			{
				name: 'Delete',
				value: 'delete',
				action: `Delete ${lower}`,
				description: `Permanently remove a ${lower}. Contacts keep their other ${plural}.`,
				routing: operationRouting({ method: 'DELETE', path: getPath, deleted: true }),
			},
			{
				name: 'Get',
				value: 'get',
				action: `Get ${lower}`,
				description: `Retrieve a ${lower} by ID`,
				routing: operationRouting({
					method: 'GET',
					path: getPath,
					...(getRoot ? { rootProperty: getRoot } : {}),
				}),
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: `Get many ${plural}`,
				description: `List ${plural}`,
				routing: operationRouting({ method: 'GET', path: `/${plural}`, rootProperty: `${plural}.data` }),
			},
			{
				name: 'Update',
				value: 'update',
				action: `Update ${lower}`,
				description: `Change a ${lower}'s title, slug or description`,
				routing: operationRouting({
					method: 'PUT',
					path: getPath,
					preSend: [keepCurrentValue(getPath, getRoot, '', 'title')],
					postReceive: [refetch(getPath, getRoot)],
				}),
			},
		],
		default: 'create',
	};

	const textField = (
		displayName: string,
		name: string,
		placeholder: string,
		description?: string,
	): INodeProperties => ({
		displayName,
		name,
		type: 'string',
		default: '',
		placeholder,
		...(description ? { description } : {}),
		routing: { send: { type: 'body', property: name } },
	});

	const examples = kind === 'tag' ? ['VIP', 'vip'] : ['Newsletter', 'newsletter'];

	const fields: INodeProperties[] = [
		{ ...locator, displayOptions: { show: show(['delete', 'get', 'update']) } },
		{
			...textField('Title', 'title', `e.g. ${examples[0]}`),
			required: true,
			displayOptions: { show: show(['create']) },
		},
		{
			displayName: 'Additional Fields',
			name: 'additionalFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			displayOptions: { show: show(['create']) },
			options: [
				textField('Description', 'description', 'e.g. Customers who bought twice'),
				textField('Slug', 'slug', `e.g. ${examples[1]}`, 'Made from the title when left empty'),
			],
		},
		{
			displayName: 'Update Fields',
			name: 'updateFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			displayOptions: { show: show(['update']) },
			options: [
				textField('Description', 'description', 'e.g. Customers who bought twice'),
				textField('Slug', 'slug', `e.g. ${examples[1]}`),
				textField('Title', 'title', `e.g. ${examples[0]}`),
			],
		},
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
					...textField('Search', 'search', `e.g. ${examples[1]}`, 'Matches title, slug or description'),
					routing: { send: { type: 'query', property: 'search' } },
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
						{ name: 'ID', value: 'id' },
						{ name: 'Slug', value: 'slug' },
						{ name: 'Title', value: 'title' },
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
					routing: { send: { type: 'query', property: 'sort_order' } },
				},
			],
		},
	];
	return { operations, fields };
}

export const tagResource = segmentResource('tag');
export const listResource = segmentResource('list');
