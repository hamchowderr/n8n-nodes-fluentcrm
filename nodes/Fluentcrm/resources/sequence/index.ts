import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	IN8nHttpFullResponse,
	INodeExecutionData,
	INodeProperties,
	JsonObject,
	PostReceiveAction,
	PreSendAction,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import { sequenceLocator } from '../../shared/descriptions';
import {
	getManyFields,
	idList,
	idListBody,
	keepCurrentValue,
	operationRouting,
	resolvePath,
	outputFields,
} from '../../shared/routing';
import { fluentApiRequest } from '../../shared/transport';
import { CAMPAIGN_FIELDS } from '../campaign';
import { proSequenceFields, proSequenceLocatorOperations, proSequenceOperations } from './pro';

const show = (operation: string[]) => ({ resource: ['sequence'], operation });
const GET_PATH = '/sequences/{sequenceId}';

/** Fields kept by 'Simplify' (an email sequence is a campaign record). */
export const SEQUENCE_SIMPLE_FIELDS = [
	'id',
	'title',
	'slug',
	'status',
	'recipients_count',
	'created_by',
	'created_at',
	'updated_at',
];

const ids = (value: unknown): number[] =>
	(Array.isArray(value) ? value : []).map((id) => Number(id)).filter((id) => !Number.isNaN(id));

/** FluentCRM's targeting rows: one `{list, tag}` per list and per tag, the other side 'all'. */
const rows = (lists: unknown, tags: unknown): IDataObject[] => [
	...ids(lists).map((list) => ({ list: String(list), tag: 'all' })),
	...ids(tags).map((tag) => ({ list: 'all', tag: String(tag) })),
];

/**
 * preSend for Add Contacts: contacts in the chosen lists or tags
 * (`sending_filter: list_tag`), minus the excluded ones, starting at page 1.
 */
export const addContactsBody: PreSendAction = async function (
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const exclude = this.getNodeParameter('exclude', {}) as IDataObject;
	return {
		...requestOptions,
		body: {
			sending_filter: 'list_tag',
			subscribers: rows(this.getNodeParameter('lists', []), this.getNodeParameter('tags', [])),
			excludedSubscribers: rows(exclude.lists, exclude.tags),
			page: 1,
		},
	};
};

const MAX_PAGES = 10_000;

/**
 * postReceive for Add Contacts: FluentCRM adds contacts in batches. While
 * `remaining` is above 0, the same request is sent again with `next_page`.
 */
export const finishAddContacts: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
	_items: INodeExecutionData[],
	response: IN8nHttpFullResponse,
): Promise<INodeExecutionData[]> {
	const first = (response.body ?? {}) as IDataObject;
	let body = first;
	let itemIndex = 0;
	try {
		itemIndex = this.getItemIndex();
	} catch {
		itemIndex = 0;
	}
	const request = await addContactsBody.call(this, { url: '' });
	const { url } = await resolvePath.call(this, `${GET_PATH}/subscribers`, 'POST');
	for (let round = 0; Number(body.remaining ?? 0) > 0; round++) {
		if (round >= MAX_PAGES || body.next_page === undefined) {
			throw new NodeApiError(this.getNode(), body as JsonObject, {
				message: `FluentCRM didn't finish adding the contacts [item ${itemIndex}]`,
				description: 'Run the node again; contacts already in the sequence are skipped.',
				itemIndex,
			});
		}
		body = (await fluentApiRequest.call(
			this,
			'POST',
			url,
			{},
			{ ...(request.body as IDataObject), page: body.next_page },
			{ pro: true, itemIndex },
		)) as IDataObject;
	}
	return [{ json: { added: Number(first.total ?? 0), matched: Number(first.in_total ?? 0) } }];
};

/** postReceive for Remove Contacts: `{ removed: true, count }`. */
export const removedContacts: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
): Promise<INodeExecutionData[]> {
	return [
		{ json: { removed: true, count: idList.call(this, 'contactIds', 'Contact IDs').length } },
	];
};

export const sequenceOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['sequence'] } },
	options: [
		{
			name: 'Add Contacts',
			value: 'addContacts',
			action: 'Add contacts to email sequence',
			description:
				'Requires FluentCRM Pro. Start the sequence for every contact in the chosen lists or tags.',
			routing: operationRouting({
				method: 'POST',
				path: `${GET_PATH}/subscribers`,
				pro: true,
				preSend: [addContactsBody],
				postReceive: [finishAddContacts],
			}),
		},
		{
			name: 'Create',
			value: 'create',
			action: 'Create email sequence',
			description: 'Requires FluentCRM Pro. Add a new email sequence, with no emails yet.',
			routing: operationRouting({
				method: 'POST',
				path: '/sequences',
				pro: true,
				rootProperty: 'sequence',
				simplifyFields: SEQUENCE_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete email sequence',
			description: 'Requires FluentCRM Pro. Permanently remove an email sequence.',
			routing: operationRouting({ method: 'DELETE', path: GET_PATH, pro: true, deleted: true }),
		},
		{
			name: 'Duplicate',
			value: 'duplicate',
			action: 'Duplicate email sequence',
			description: 'Requires FluentCRM Pro. Copy an email sequence and its emails.',
			routing: operationRouting({
				method: 'POST',
				path: `${GET_PATH}/duplicate`,
				pro: true,
				rootProperty: 'sequence',
				simplifyFields: SEQUENCE_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get email sequence',
			description: 'Requires FluentCRM Pro. Retrieve an email sequence by ID.',
			routing: operationRouting({
				method: 'GET',
				path: GET_PATH,
				pro: true,
				rootProperty: 'sequence',
				simplifyFields: SEQUENCE_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Contacts',
			value: 'getContacts',
			action: 'Get contacts in email sequence',
			description:
				'Requires FluentCRM Pro. List the contacts in an email sequence and where each one is.',
			routing: operationRouting({
				method: 'GET',
				path: `${GET_PATH}/subscribers`,
				pro: true,
				rootProperty: 'data',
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
				simplifyFields: SEQUENCE_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Remove Contacts',
			value: 'removeContacts',
			action: 'Remove contacts from email sequence',
			description: 'Requires FluentCRM Pro. Stop the sequence for contacts, by contact ID.',
			routing: operationRouting({
				method: 'DELETE',
				path: `${GET_PATH}/subscribers`,
				pro: true,
				preSend: [idListBody('contactIds', 'Contact IDs', 'subscriber_ids')],
				postReceive: [removedContacts],
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update email sequence',
			description: 'Requires FluentCRM Pro. Rename an email sequence.',
			routing: operationRouting({
				method: 'PUT',
				path: GET_PATH,
				pro: true,
				rootProperty: 'sequence',
				simplifyFields: SEQUENCE_SIMPLE_FIELDS,
				preSend: [keepCurrentValue(GET_PATH, 'sequence', '', 'title')],
			}),
		},
		...proSequenceOperations,
	].sort((a, b) => a.name.localeCompare(b.name)),
	default: 'get',
};

const segmentOptions = (
	displayName: string,
	name: 'lists' | 'tags',
	method: string,
): INodeProperties => ({
	displayName,
	name,
	type: 'multiOptions',
	typeOptions: { loadOptionsMethod: method },
	default: [],
	description:
		'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
});

export const sequenceFields: INodeProperties[] = [
	{
		...sequenceLocator,
		displayOptions: {
			show: show([
				...proSequenceLocatorOperations,
				'addContacts',
				'delete',
				'duplicate',
				'get',
				'getContacts',
				'removeContacts',
				'update',
			]),
		},
	},
	{
		displayName: 'Title',
		name: 'title',
		description: 'The email sequence name. Contacts never see it.',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. New customer onboarding',
		displayOptions: { show: show(['create']) },
		routing: { send: { type: 'body', property: 'title' } },
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['update']) },
		options: [
			{
				displayName: 'Title',
				name: 'title',
				description: 'The email sequence name. Contacts never see it.',
				type: 'string',
				default: '',
				placeholder: 'e.g. New customer onboarding',
				routing: { send: { type: 'body', property: 'title' } },
			},
		],
	},
	{
		...segmentOptions('List Names or IDs', 'lists', 'getLists'),
		displayOptions: { show: show(['addContacts']) },
	},
	{
		...segmentOptions('Tag Names or IDs', 'tags', 'getTags'),
		displayOptions: { show: show(['addContacts']) },
	},
	{
		displayName: 'Exclude',
		name: 'exclude',
		type: 'collection',
		placeholder: 'Add Exclusion',
		default: {},
		displayOptions: { show: show(['addContacts']) },
		options: [
			segmentOptions('List Names or IDs', 'lists', 'getLists'),
			segmentOptions('Tag Names or IDs', 'tags', 'getTags'),
		],
	},
	{
		displayName: 'Contact IDs',
		name: 'contactIds',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 12, 15, 40',
		description: 'IDs of the contacts, separated by commas',
		displayOptions: { show: show(['removeContacts']) },
	},
	...getManyFields(show(['getAll', 'getContacts'])),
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
	{
		displayName: 'Filters',
		name: 'contactFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: show(['getContacts']) },
		options: [
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				placeholder: 'e.g. nathan',
				description: 'Matches the contact name or email',
				routing: { send: { type: 'query', property: 'search' } },
			},
		],
	},
	...outputFields(show(['create', 'duplicate', 'get', 'getAll', 'update']), CAMPAIGN_FIELDS),
	...proSequenceFields,
];
