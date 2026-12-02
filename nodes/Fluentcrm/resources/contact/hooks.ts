import type {
	IDataObject,
	IExecuteSingleFunctions,
	JsonObject,
	IHttpRequestOptions,
	INodeExecutionData,
	PostReceiveAction,
	PreSendAction,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import { deletedCount, idListBody, resolveIdParameter } from '../../shared/routing';

/** Delete Many: 'Contact IDs' goes out as `{ subscribers: [ids] }`. */
export const deleteManyBody = idListBody('contactIds', 'Contact IDs', 'subscribers');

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
/** Delete Many: `{ deleted: true, count }`. */
export const deletedMany = deletedCount('contactIds');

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
