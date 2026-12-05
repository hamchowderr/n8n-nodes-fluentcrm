import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';
import { applyLimit, localLimitFields, operationRouting } from '../../shared/routing';
import { fluentApiRequest, getPath } from '../../shared/transport';

/**
 * Labels group campaigns and automations in the FluentCRM admin.
 * Routes: GET/POST /labels, PUT/DELETE /labels/{id}. There is no single-label GET.
 */

const show = (operation: string[]) => ({ resource: ['label'], operation });

/** A label as returned by FluentCRM, with its color lifted out of `settings`. */
export function flattenLabel(label: IDataObject): IDataObject {
	const settings = (label.settings as IDataObject | null) ?? {};
	return {
		id: label.id,
		title: label.title,
		slug: label.slug,
		color: settings.color ?? null,
		description: label.description ?? null,
		position: label.position,
		created_at: label.created_at,
		updated_at: label.updated_at,
	};
}

/**
 * preSend for Create and Update: `{ label: { title, slug, color } }`.
 * FluentCRM's PUT clears every label field it is not sent, so Update first
 * reads the current label and keeps the values left empty here.
 */
export async function labelBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const operation = this.getNodeParameter('operation') as string;
	const values: IDataObject = {
		title: String(this.getNodeParameter('title', '') ?? '').trim(),
		...(this.getNodeParameter('labelFields', {}) as IDataObject),
	};
	const label: IDataObject = {};
	for (const key of ['title', 'slug', 'color']) {
		const value = values[key];
		if (value !== undefined && value !== '') label[key] = value;
	}
	if (operation === 'update') {
		const id = String(this.getNodeParameter('labelId'));
		const response = await fluentApiRequest.call(this, 'GET', '/labels');
		const labels = (getPath(response, 'labels') as IDataObject[] | undefined) ?? [];
		const current = labels.find((item) => String(item.id) === id);
		if (current) {
			const flat = flattenLabel(current);
			for (const key of ['title', 'slug', 'color']) {
				if (label[key] === undefined && flat[key] !== null && flat[key] !== undefined) {
					label[key] = flat[key];
				}
			}
		}
	}
	return { ...requestOptions, body: { label } };
}

/** postReceive: one flat label per item. */
export async function flatLabels(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	return items.map((item) => ({ ...item, json: flattenLabel(item.json) }));
}

export const labelOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['label'] } },
	options: [
		{
			name: 'Create',
			value: 'create',
			action: 'Create label',
			description: 'Add a label for grouping campaigns and automations',
			routing: operationRouting({
				method: 'POST',
				path: '/labels',
				preSend: [labelBody],
				rootProperty: 'label',
				postReceive: [flatLabels],
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete label',
			description: 'Permanently remove a label. Campaigns and automations keep working.',
			routing: operationRouting({ method: 'DELETE', path: '/labels/{labelId}', deleted: true }),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many labels',
			description: 'List labels',
			routing: operationRouting({
				method: 'GET',
				path: '/labels',
				rootProperty: 'labels',
				postReceive: [flatLabels, applyLimit],
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update label',
			description: "Change a label's title, slug or color. Fields left empty keep their value.",
			routing: operationRouting({
				method: 'PUT',
				path: '/labels/{labelId}',
				preSend: [labelBody],
				rootProperty: 'label',
				postReceive: [flatLabels],
			}),
		},
	],
	default: 'getAll',
};

export const labelFields: INodeProperties[] = [
	{
		displayName: 'Label ID',
		name: 'labelId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 3',
		description: 'The numeric ID of the label. Get Many returns it.',
		displayOptions: { show: show(['delete', 'update']) },
	},
	{
		displayName: 'Title',
		name: 'title',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Black Friday',
		description: 'The label name shown in FluentCRM',
		displayOptions: { show: show(['create']) },
	},
	{
		displayName: 'Fields',
		name: 'labelFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['create', 'update']) },
		options: [
			{
				displayName: 'Color',
				name: 'color',
				type: 'color',
				default: '',
				description: 'The label color, as a hex code such as #7742e6',
			},
			{
				displayName: 'Slug',
				name: 'slug',
				type: 'string',
				default: '',
				placeholder: 'e.g. black-friday',
				description: 'Made from the title when left empty',
			},
			{
				displayName: 'Title',
				name: 'title',
				type: 'string',
				default: '',
				description: 'A new label name (Update only; on Create use the Title field above)',
			},
		],
	},
	...localLimitFields(show(['getAll'])),
];
