import type {
	IDataObject,
	IExecuteFunctions,
	IExecuteSingleFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IN8nHttpFullResponse,
	IPollFunctions,
	JsonObject,
} from 'n8n-workflow';
import { failureInSuccess, fluentApiError, type ErrorContext } from './errors';
import { NodeApiError } from 'n8n-workflow';

export const CREDENTIAL_TYPE = 'fluentcrmApi';

type RequestContext =
	| IExecuteFunctions
	| IExecuteSingleFunctions
	| IHookFunctions
	| ILoadOptionsFunctions
	| IPollFunctions;

export interface RequestExtras extends ErrorContext {
	/** Top-level key the response must contain; a 200 without it is treated as a failure. */
	expectKey?: string;
}

/**
 * The one request helper for code paths outside declarative routing (list search,
 * load options, the polling trigger, preSend lookups). `endpoint` is a path under
 * the plugin namespace, e.g. `/subscribers`; the credential turns it into the
 * site URL in the right URL style.
 */
export async function fluentApiRequest<T = IDataObject>(
	this: RequestContext,
	method: IHttpRequestMethods,
	endpoint: string,
	qs: IDataObject = {},
	body?: IDataObject,
	extras: RequestExtras = {},
): Promise<T> {
	const options: IHttpRequestOptions = {
		method,
		url: endpoint,
		qs,
		json: true,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
		headers: { Accept: 'application/json' },
	};
	if (body !== undefined) options.body = body;

	const response = (await this.helpers.httpRequestWithAuthentication.call(
		this,
		CREDENTIAL_TYPE,
		options,
	)) as IN8nHttpFullResponse;

	if (response.statusCode >= 300) {
		throw fluentApiError(this.getNode(), response.statusCode, response.body, extras);
	}
	const failure = failureInSuccess(response.body, extras.expectKey);
	if (failure) {
		throw new NodeApiError(this.getNode(), (response.body ?? {}) as JsonObject, {
			message: failure,
			description: 'Check the node parameters and run the node again.',
			itemIndex: extras.itemIndex,
		});
	}
	return response.body as T;
}

/** Reads `a.b.c` from an object. */
export function getPath(source: unknown, path: string): unknown {
	if (!path) return source;
	let current: unknown = source;
	for (const key of path.split('.')) {
		if (current === null || current === undefined || typeof current !== 'object') return undefined;
		current = (current as IDataObject)[key];
	}
	return current;
}

/**
 * Reads the records at `path`. WPFluent lists come either as an array
 * (`{ lists: [...], pagination }`, verified on FluentCRM 3.3.5) or as a
 * paginator (`{ tags: { data: [...], last_page } }`); both give the array.
 */
export function recordsAt(source: unknown, path: string): IDataObject[] {
	const value = getPath(source, path);
	if (Array.isArray(value)) return value as IDataObject[];
	const data = value && typeof value === 'object' ? (value as IDataObject).data : undefined;
	return Array.isArray(data) ? (data as IDataObject[]) : [];
}

/**
 * Pages through a WPFluent list endpoint with `page` + `per_page` in the query
 * string. `dataPath` is where the records sit, e.g. `subscribers.data`.
 */
export async function fluentApiRequestAllItems(
	this: RequestContext,
	endpoint: string,
	dataPath: string,
	qs: IDataObject = {},
	limit = 0,
	extras: RequestExtras = {},
	pageSize = 100,
): Promise<IDataObject[]> {
	const results: IDataObject[] = [];
	for (let page = 1; page <= 10_000; page++) {
		const perPage = limit > 0 ? Math.min(pageSize, limit - results.length) : pageSize;
		const response = await fluentApiRequest.call(
			this,
			'GET',
			endpoint,
			{ ...qs, page, per_page: perPage },
			undefined,
			extras,
		);
		const pageItems = recordsAt(response, dataPath);
		results.push(...pageItems);
		if (pageItems.length < perPage) break;
		if (limit > 0 && results.length >= limit) break;
	}
	return limit > 0 ? results.slice(0, limit) : results;
}
