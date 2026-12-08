import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
} from 'n8n-workflow';
import { buildResource, mapFields, type BuiltOperation } from '../../shared/builder';
import { fluentApiRequest } from '../../shared/transport';

/**
 * FluentCRM Pro contact export: POST /subscribers-export answers 500 rows a page
 * as arrays under `headers` (first page only). GET /subscribers-export is the
 * same handler; the node uses POST so long filters fit.
 */

const EXPORT_PATH = '/subscribers-export';

/** preSend: advanced filters switch FluentCRM to its advanced filter mode. */
export async function filterType(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const body = (requestOptions.body as IDataObject | undefined) ?? {};
	if (Array.isArray(body.advanced_filters) && body.advanced_filters.length > 0) {
		return { ...requestOptions, body: { ...body, filter_type: 'advanced' } };
	}
	return requestOptions;
}

function rowsToItems(headers: string[], rows: unknown[]): INodeExecutionData[] {
	return rows.map((row) => {
		const json: IDataObject = {};
		(row as string[]).forEach((value, index) => {
			json[headers[index] ?? `column_${index + 1}`] = value;
		});
		return { json };
	});
}

/**
 * postReceive for Export: one item per contact keyed by FluentCRM's column
 * headers, reading further pages while `has_more` is true and 'Max Rows' allows.
 */
export async function exportRows(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const first = items[0]?.json ?? {};
	const headers = (first.headers as string[] | undefined) ?? [];
	const out = rowsToItems(headers, (first.rows as unknown[] | undefined) ?? []);
	let hasMore = first.has_more === true;
	let page = Number(first.page ?? 1);
	if (!hasMore) return out;
	const mapped = await mapFields(exportOperation).call(this, { method: 'POST', url: EXPORT_PATH });
	const request = await filterType.call(this, mapped);
	const body = (request.body as IDataObject | undefined) ?? {};
	while (hasMore && page < 200) {
		page += 1;
		const next = (await fluentApiRequest.call(
			this,
			'POST',
			EXPORT_PATH,
			{},
			{
				...body,
				page,
			},
		)) as IDataObject;
		out.push(...rowsToItems(headers, (next.rows as unknown[] | undefined) ?? []));
		hasMore = next.has_more === true;
	}
	return out;
}

const exportOperation: BuiltOperation = {
	value: 'export',
	name: 'Export',
	action: 'Export contacts',
	description:
		'Read contacts as export rows with the columns you pick, one item per contact. Filters work like the contacts list.',
	method: 'POST',
	path: EXPORT_PATH,
	pro: true,
	preSend: [filterType],
	postReceive: [exportRows],
	fields: [
		{
			displayName: 'Columns',
			name: 'exportColumns',
			type: 'string',
			key: 'columns',
			list: true,
			required: true,
			default: 'id, email, first_name, last_name, status, tags, lists',
			description: 'Contact columns as FluentCRM keys, comma-separated. Besides the defaults: user_id, prefix, timezone, address_line_1, address_line_2, postal_code, city, state, country, ip, phone, contact_type, source, date_of_birth, last_activity, created_at, updated_at, companies, primary_company.',
		},
	],
	options: [
		{
			displayName: 'Contact IDs',
			name: 'contact_ids',
			type: 'string',
			list: true,
			default: '',
			placeholder: 'e.g. 12, 15',
			description: 'Export only these contacts, comma-separated',
		},
		{
			displayName: 'Custom Fields',
			name: 'custom_fields',
			type: 'string',
			list: true,
			default: '',
			placeholder: 'e.g. favorite_color',
			description: 'Custom field slugs to add as columns, comma-separated',
		},
		{
			displayName: 'Commerce Columns',
			name: 'commerce_columns',
			type: 'string',
			list: true,
			default: '',
			placeholder: 'e.g. total_order_value',
			description: 'Purchase data columns from the active store integration, comma-separated',
		},
		{
			displayName: 'Tag IDs',
			name: 'tags',
			type: 'string',
			list: true,
			default: '',
			placeholder: 'e.g. 3',
			description: 'Only contacts with these tags, comma-separated',
		},
		{
			displayName: 'List IDs',
			name: 'lists',
			type: 'string',
			list: true,
			default: '',
			placeholder: 'e.g. 1',
			description: 'Only contacts in these lists, comma-separated',
		},
		{
			displayName: 'Company IDs',
			name: 'company_ids',
			type: 'string',
			list: true,
			default: '',
			placeholder: 'e.g. 2',
			description: 'Only contacts in these companies, comma-separated',
		},
		{
			displayName: 'Statuses',
			name: 'statuses',
			type: 'string',
			list: true,
			default: '',
			placeholder: 'e.g. subscribed, pending',
			description: 'Only contacts with these statuses, comma-separated',
		},
		{
			displayName: 'Dynamic Segment',
			name: 'segment',
			type: 'string',
			default: '',
			placeholder: 'e.g. custom_segment:17',
			description: "Only contacts in this segment, as 'type:ID'",
		},
		{
			displayName: 'Search',
			name: 'search',
			type: 'string',
			default: '',
			description: 'Text to search contact names and emails for',
		},
		{
			displayName: 'Search Custom Fields',
			name: 'search_custom_fields',
			type: 'boolean',
			default: false,
			description: "Whether 'Search' also looks in custom fields",
		},
		{
			displayName: 'Advanced Filters',
			name: 'advanced_filters',
			type: 'json',
			jsonArray: true,
			default: '[]',
			description:
				'Filter groups as JSON, the same shape as dynamic segment filters. When set, the simple filters above are ignored.',
		},
		{
			displayName: 'Sort By',
			name: 'sort_by',
			type: 'string',
			default: 'id',
			description: 'The contact field to sort by',
		},
		{
			displayName: 'Sort Order',
			name: 'sort_type',
			type: 'options',
			default: 'DESC',
			options: [
				{ name: 'Ascending', value: 'ASC' },
				{ name: 'Descending', value: 'DESC' },
			],
			description: 'The sort direction',
		},
		{
			displayName: 'Max Rows',
			name: 'maxRows',
			key: 'limit',
			type: 'number',
			default: 1000,
			description: 'Stop after this many contacts, 1 to 100000',
		},
		{
			displayName: 'Skip',
			name: 'offset',
			type: 'number',
			default: 0,
			description: 'How many matching contacts to skip first',
		},
	],
};

const built = buildResource('contact', [exportOperation]);
export const contactExportOperations = built.operations;
export const contactExportFields = built.fields;
