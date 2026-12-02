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

/**
 * preSend for Set Property: adds the chosen contacts to the `property` and
 * `value` that the fields put in the body, as `subscribers: [ids]`.
 */
export const setPropertyBody: PreSendAction = async function (
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const withIds = await deleteManyBody.call(this, requestOptions);
	return {
		...requestOptions,
		body: {
			...((requestOptions.body as IDataObject) ?? {}),
			subscribers: (withIds.body as IDataObject).subscribers,
		},
	};
};

/**
 * preSend for Send Email: FluentCRM sends a one-off email as a small campaign.
 * The subject doubles as the campaign's internal title.
 */
export const sendEmailBody: PreSendAction = async function (
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const subject = String(this.getNodeParameter('subject', ''));
	const options = this.getNodeParameter('emailOptions', {}) as IDataObject;
	return {
		...requestOptions,
		body: {
			campaign: {
				title: subject,
				email_subject: subject,
				email_pre_header: String(options.preHeader ?? ''),
				email_body: String(this.getNodeParameter('emailBody', '')),
				settings: {},
				design_template: String(options.designTemplate ?? 'simple'),
			},
		},
	};
};

/**
 * preSend for Track Event: a contact chosen by email is sent as `email`,
 * otherwise as `subscriber_id`.
 */
export const trackEventContact: PreSendAction = async function (
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const raw = this.getNodeParameter('contactId', undefined, { extractValue: false }) as
		| { mode?: string }
		| undefined;
	const body = { ...((requestOptions.body as IDataObject) ?? {}) };
	if (raw && typeof raw === 'object' && raw.mode === 'email') {
		body.email = String(this.getNodeParameter('contactId', '', { extractValue: true })).trim();
	} else {
		body.subscriber_id = Number(await resolveIdParameter.call(this, 'contactId'));
	}
	return { ...requestOptions, body };
};

/** postReceive for Search: `contacts` is an object keyed by ID; one item per contact. */
export const searchResults: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const contacts = (items[0]?.json?.contacts ?? {}) as IDataObject;
	const list = Array.isArray(contacts) ? contacts : Object.values(contacts);
	return list.map((json) => ({ json: json as IDataObject }));
};
