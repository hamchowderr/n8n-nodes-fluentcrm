import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
	INodePropertyOptions,
} from 'n8n-workflow';
import { operationRouting } from '../../shared/routing';
import { movedIntoCollection, optionalParameter } from '../../shared/versioning';

/**
 * Email patterns in the WordPress `wp_block` shape the block editor reads.
 * Routes: GET /email-patterns/wp-format, POST /email-patterns/wp-format.
 */

const show = (operation: string[]) => ({ resource: ['emailPattern'], operation });

/** postReceive for Get Many (Block Format): the answer is a bare array of blocks. */
export async function blockItems(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const first = items[0]?.json as unknown;
	if (Array.isArray(first)) return first.map((json) => ({ json: json as IDataObject }));
	if (first && typeof first === 'object' && Object.keys(first).every((k) => /^\d+$/.test(k))) {
		return Object.values(first as IDataObject).map((json) => ({ json: json as IDataObject }));
	}
	return items;
}

/** preSend for Create (Block Format): `{title, content, meta:{wp_pattern_sync_status}, wp_pattern_category}`. */
export async function blockBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const raw = optionalParameter(this, 'blockCategoryIds', 'createBlockFormatOptions', '');
	const categories = String(raw)
		.split(',')
		.map((id) => Number(id.trim()))
		.filter((id) => id > 0);
	const synced = optionalParameter(this, 'synced', 'createBlockFormatOptions', true);
	return {
		...requestOptions,
		body: {
			title: this.getNodeParameter('title'),
			content: this.getNodeParameter('content'),
			meta: { wp_pattern_sync_status: synced ? '' : 'unsynced' },
			wp_pattern_category: categories,
		},
	};
}

export const moreEmailPatternOperations: INodePropertyOptions[] = [
	{
		name: 'Create (Block Format)',
		value: 'createBlockFormat',
		action: 'Create email pattern in block format',
		description: 'Add an email pattern the way the WordPress block editor saves one',
		routing: operationRouting({
			method: 'POST',
			path: '/email-patterns/wp-format',
			preSend: [blockBody],
		}),
	},
	{
		name: 'Get Many (Block Format)',
		value: 'getAllBlockFormat',
		action: 'Get many email patterns in block format',
		description: 'List every email pattern in the WordPress block (wp_block) shape',
		routing: operationRouting({
			method: 'GET',
			path: '/email-patterns/wp-format',
			postReceive: [blockItems],
		}),
	},
];

export const moreEmailPatternFields: INodeProperties[] = [
	...movedIntoCollection({
		collection: 'createBlockFormatOptions',
		displayName: 'Options',
		placeholder: 'Add Option',
		show: show(['createBlockFormat']),
		moved: [
			{
				displayName: 'Synced',
				name: 'synced',
				type: 'boolean',
				default: true,
				description: 'Whether edits to the pattern update every email that uses it',
				displayOptions: { show: show(['createBlockFormat']) },
			},
			{
				displayName: 'Category IDs',
				name: 'blockCategoryIds',
				type: 'string',
				default: '',
				placeholder: 'e.g. 22',
				description: "IDs of categories from 'Create Category', separated by commas",
				displayOptions: { show: show(['createBlockFormat']) },
			},
		],
	}),
];
