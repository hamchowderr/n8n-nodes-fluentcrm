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
import { fluentApiRequest } from '../../shared/transport';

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
	const saved = created[0] ?? updated[0];
	if (saved) {
		// The bulk endpoint answers with only id, email and status: read the whole contact back.
		const action = created.length > 0 ? 'created' : 'updated';
		const response = await fluentApiRequest.call(this, 'GET', `/subscribers/${String(saved.id)}`);
		const subscriber = (response as IDataObject).subscriber as IDataObject | undefined;
		return [{ json: { action, ...(subscriber ?? saved) } }];
	}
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
