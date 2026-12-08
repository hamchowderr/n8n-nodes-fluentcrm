import type { Failure, IDataObject, INode, JsonObject } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

/**
 * Error mapper shared by every WPManageNinja plugin API (WPFluent framework).
 * Template: when copying to another Fluent plugin package, change PLUGIN_LABEL.
 */
export const PLUGIN_LABEL = 'FluentCRM';

export interface ErrorContext {
	/** The operation needs the Pro add-on; a missing route then means "Pro isn't active". */
	pro?: boolean;
	/** The operation belongs to an optional module; a 403 may then mean the module is off. */
	module?: string;
	itemIndex?: number;
	/** Added to the description of a 400 or 422 answer. */
	hint?: string;
}

function asObject(body: unknown): IDataObject {
	if (body && typeof body === 'object' && !Array.isArray(body)) return body as IDataObject;
	if (typeof body === 'string' && body.trim().startsWith('{')) {
		try {
			return JSON.parse(body) as IDataObject;
		} catch {
			return { message: body };
		}
	}
	return typeof body === 'string' && body !== '' ? { message: body } : {};
}

/**
 * Flattens the validation shapes WPFluent returns:
 * `{ field: { rule: message } }`, `{ message, errors: { field: { rule: message } } }`
 * and `{ errors: { field: [message] } }`.
 */
export function validationMessages(body: IDataObject): string[] {
	const source =
		body.errors && typeof body.errors === 'object' ? (body.errors as IDataObject) : body;
	const messages: string[] = [];
	for (const [field, value] of Object.entries(source)) {
		if (['message', 'code', 'error_code', 'data', 'errors', 'status'].includes(field)) continue;
		if (typeof value === 'string') {
			messages.push(`${field}: ${value}`);
		} else if (Array.isArray(value)) {
			for (const item of value) messages.push(`${field}: ${String(item)}`);
		} else if (value && typeof value === 'object') {
			// A saved record sent with the failure (e.g. Messaging's `sent_message`), not field rules.
			if ('id' in (value as IDataObject)) continue;
			for (const message of Object.values(value as IDataObject)) {
				messages.push(`${field}: ${String(message)}`);
			}
		}
	}
	return messages;
}

function withItem(message: string, itemIndex?: number): string {
	return itemIndex === undefined ? message : `${message} [item ${itemIndex}]`;
}

/**
 * Builds the NodeApiError for a FluentCRM response that isn't a success.
 * Message says what happened; description says how to fix it (n8n UX guidelines).
 */
export function fluentApiError(
	node: INode,
	statusCode: number,
	responseBody: unknown,
	context: ErrorContext = {},
): NodeApiError {
	const body = asObject(responseBody);
	const vendorMessage = typeof body.message === 'string' ? body.message : '';
	const code = typeof body.code === 'string' ? body.code : '';
	const { itemIndex } = context;
	const errorResponse = { ...body, httpCode: String(statusCode) } as JsonObject;
	const build = (message: string, description: string, failure?: Failure) =>
		new NodeApiError(node, errorResponse, {
			message: withItem(message, itemIndex),
			description,
			httpCode: String(statusCode),
			itemIndex,
			...(failure ? { failure } : {}),
		});

	if (statusCode === 401) {
		return build(
			`${PLUGIN_LABEL} didn't accept the username or application password`,
			"Check 'Username' (the WordPress login, not the email) and 'Application Password' in the credential. If both are right, the server may be removing the Authorization header: see the note at the bottom of the credential.",
			{ cause: 'credential-invalid' },
		);
	}

	if (statusCode === 403 && context.module) {
		return build(
			`${PLUGIN_LABEL} refused the ${context.module.toLowerCase()} request`,
			`Turn on ${context.module} in ${PLUGIN_LABEL} > Settings > Experimental Features. If it is on, give the user in the credential the ${PLUGIN_LABEL} permission this action needs.`,
			{ cause: 'configuration-invalid' },
		);
	}

	if (statusCode === 403) {
		return build(
			"The WordPress user doesn't have permission for this action",
			`${vendorMessage ? `${PLUGIN_LABEL} said: ${vendorMessage}. ` : ''}Give the user in the credential the ${PLUGIN_LABEL} permission this action needs. On free ${PLUGIN_LABEL} the user must be an Administrator.`,
			{ cause: 'configuration-invalid' },
		);
	}

	if (statusCode === 404 && code === 'rest_no_route') {
		if (context.pro) {
			return build(
				`This operation needs ${PLUGIN_LABEL} Pro`,
				`The site doesn't have ${PLUGIN_LABEL} Pro active. Activate ${PLUGIN_LABEL} Pro on the site, or choose an operation that works on the free plugin.`,
				{ cause: 'configuration-invalid' },
			);
		}
		return build(
			`The ${PLUGIN_LABEL} API wasn't found on this site`,
			`Check that ${PLUGIN_LABEL} is active and that 'WordPress URL' in the credential is right. If the site uses plain permalinks, set 'URL Style' to Plain Permalinks.`,
			{ cause: 'configuration-invalid' },
		);
	}

	if (statusCode === 404 || (statusCode === 422 && /not found/i.test(vendorMessage))) {
		// Laravel's findOrFail text ("No query results for model [...]") isn't for people.
		const readable = vendorMessage && !/^No query results for model/i.test(vendorMessage);
		return build(
			readable ? vendorMessage : `${PLUGIN_LABEL} couldn't find that record`,
			'Check the ID or email in the node parameters. The record may have been deleted.',
		);
	}

	if (statusCode === 422 || statusCode === 400) {
		const details = validationMessages(body);
		return build(
			vendorMessage && details.length === 0
				? vendorMessage
				: `${PLUGIN_LABEL} didn't accept the data sent`,
			[
				details.length > 0
					? `Fix these fields and run the node again: ${details.join('; ')}`
					: 'Check the values in the node parameters and run the node again.',
				context.hint,
			]
				.filter(Boolean)
				.join(' '),
		);
	}

	if (statusCode === 429) {
		return build(
			'The WordPress site is limiting requests',
			"Wait and run the node again, or slow the workflow down with the node's batching settings.",
			{ cause: 'rate-limited' },
		);
	}

	if (statusCode >= 500) {
		return build(
			`The WordPress site couldn't complete the request (HTTP ${statusCode})`,
			[context.hint, 'Check the site is up and the PHP log for details, then run the node again.']
				.filter(Boolean)
				.join(' '),
			{ cause: 'temporarily-unavailable' },
		);
	}

	return build(
		vendorMessage || `${PLUGIN_LABEL} returned HTTP ${statusCode}`,
		'Check the node parameters and the credential, then run the node again.',
	);
}

/**
 * Some WPFluent endpoints report a failure as HTTP 200 with only `message`,
 * or `status: false`. Returns the message when the body looks like that.
 */
export function failureInSuccess(body: unknown, expectedKey?: string): string | undefined {
	const data = asObject(body);
	if (data.status === false) {
		return typeof data.message === 'string'
			? data.message
			: `${PLUGIN_LABEL} reported that the action didn't run`;
	}
	if (expectedKey && data[expectedKey] === undefined) {
		return typeof data.message === 'string'
			? data.message
			: `${PLUGIN_LABEL} returned a response without '${expectedKey}'`;
	}
	return undefined;
}
