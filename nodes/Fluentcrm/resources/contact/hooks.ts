import type {
	IDataObject,
	IExecuteSingleFunctions,
	JsonObject,
	IHttpRequestOptions,
	INodeExecutionData,
	PostReceiveAction,
	PreSendAction,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { resolveIdParameter } from '../../shared/routing';

/**
 * preSend for Delete Many: 'Contact IDs' accepts a comma-separated list or an
 * array from an expression, and goes out as `{ subscribers: [ids] }`.
 */
export const deleteManyBody: PreSendAction = async function (
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const raw = this.getNodeParameter('contactIds', '') as string | Array<string | number>;
	const parts = Array.isArray(raw) ? raw.map(String) : String(raw).split(',');
	const ids = parts.map((part) => part.trim()).filter((part) => part !== '');
	const bad = ids.find((id) => !/^[0-9]+$/.test(id));
	if (ids.length === 0 || bad !== undefined) {
		throw new NodeOperationError(
			this.getNode(),
			bad === undefined ? "'Contact IDs' is empty" : `'${bad}' in 'Contact IDs' isn't a contact ID`,
			{
				description: 'Enter contact IDs separated by commas, e.g. 12, 15, 40.',
				itemIndex: this.getItemIndex(),
			},
		);
	}
	return { ...requestOptions, body: { subscribers: ids.map(Number) } };
};

/**
 * preSend factory for Add Tags, Remove Tags, Add to Lists and Remove from
 * Lists. They all go through `POST /subscribers/sync-segments`, matched by ID
 * (`find_by=id`; the default matches by slug).
 */
export function syncSegments(
	type: 'tags' | 'lists',
	direction: 'attach' | 'detach',
): PreSendAction {
	return async function (
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const contactId = await resolveIdParameter.call(this, 'contactId');
		const ids = this.getNodeParameter(type, []) as Array<string | number>;
		return {
			...requestOptions,
			body: {
				subscribers: [Number(contactId)],
				type,
				[direction]: ids.map((id) => Number(id)),
				find_by: 'id',
			},
		};
	};
}

/**
 * postReceive for Create or Update: `bulk-add-update` answers with `created`,
 * `updated` and `invalids` lists. This turns it into one item, or an error
 * when the contact was rejected. A contact in no list was left as it was.
 */
/** postReceive for Delete Many: `{ deleted: true, count }`. */
export const deletedMany: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
): Promise<INodeExecutionData[]> {
	const raw = this.getNodeParameter('contactIds', '') as string | unknown[];
	const count = Array.isArray(raw)
		? raw.length
		: String(raw)
				.split(',')
				.filter((part) => part.trim() !== '').length;
	return [{ json: { deleted: true, count } }];
};

export const upsertResult: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const body = (items[0]?.json ?? {}) as IDataObject;
	const created = Array.isArray(body.created) ? (body.created as IDataObject[]) : [];
	const updated = Array.isArray(body.updated) ? (body.updated as IDataObject[]) : [];
	if (created.length > 0) return [{ json: { action: 'created', ...created[0] } }];
	if (updated.length > 0) return [{ json: { action: 'updated', ...updated[0] } }];
	const email = String(this.getNodeParameter('email', ''));
	const invalids = Array.isArray(body.invalids) ? body.invalids : [];
	if (invalids.length === 0) return [{ json: { action: 'unchanged', email } }];
	let itemIndex = 0;
	try {
		itemIndex = this.getItemIndex();
	} catch {
		itemIndex = 0;
	}
	throw new NodeApiError(this.getNode(), body as JsonObject, {
		message: `FluentCRM didn't accept the contact '${email}' [item ${itemIndex}]`,
		description: "Check that 'Email' is a valid email address and isn't blocked in FluentCRM.",
		itemIndex,
	});
};
