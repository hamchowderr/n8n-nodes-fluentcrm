import type { ICredentialDataDecryptedObject, IDataObject, IHttpRequestOptions } from 'n8n-workflow';

/**
 * Connection rules shared by every WPManageNinja plugin API (WPFluent framework).
 * Template: when copying this file to another Fluent plugin package, change only
 * PLUGIN_NAMESPACE and PLUGIN_VERSION.
 */
export const PLUGIN_NAMESPACE = 'fluent-crm';
export const PLUGIN_VERSION = 'v2';

const METHOD_OVERRIDE_METHODS = ['PUT', 'PATCH', 'DELETE'];

export type UrlStyle = 'pretty' | 'plain';

/**
 * Turns what a user pastes as the site address into the bare site URL.
 * Accepts a trailing slash, a pasted `/wp-json/...` or `/wp-admin/...` path,
 * and a missing scheme (assumes https, which application passwords need).
 */
export function normaliseSiteUrl(raw: unknown): string {
	let url = String(raw ?? '').trim();
	if (url === '') return url;
	if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
	url = url.replace(/[?#].*$/, '');
	url = url.replace(/\/(wp-json|wp-admin|index\.php)(\/.*)?$/i, '');
	return url.replace(/\/+$/, '');
}

/** Builds the REST route for an endpoint path, e.g. `/fluent-crm/v2/subscribers`. */
export function restRoute(path: string, namespace = PLUGIN_NAMESPACE): string {
	const ns = (namespace || PLUGIN_NAMESPACE).replace(/^\/+|\/+$/g, '');
	const cleanPath = path.startsWith('/') ? path : `/${path}`;
	return `/${ns}/${PLUGIN_VERSION}${cleanPath === '/' ? '' : cleanPath}`;
}

/**
 * Rewrites a request whose `url` is an endpoint path (`/subscribers`) into a
 * request to the WordPress REST API on the credential's site, in the URL style
 * the site needs. Absolute URLs (for example from the HTTP Request node) are
 * left as they are. Also applies the PUT/PATCH/DELETE method override.
 */
export function resolveRequest(
	credentials: ICredentialDataDecryptedObject,
	requestOptions: IHttpRequestOptions,
): IHttpRequestOptions {
	const options: IHttpRequestOptions = { ...requestOptions };
	const url = String(options.url ?? '');

	if (!/^https?:\/\//i.test(url)) {
		const site = normaliseSiteUrl(credentials.url);
		const route = restRoute(url, credentials.namespace as string | undefined);
		if ((credentials.urlStyle as UrlStyle) === 'plain') {
			options.url = `${site}/`;
			options.qs = { rest_route: route, ...((options.qs as IDataObject) ?? {}) };
		} else {
			options.url = `${site}/wp-json${route}`;
		}
		delete options.baseURL;
	}

	const method = (options.method ?? 'GET').toUpperCase();
	if (credentials.methodOverride === true && METHOD_OVERRIDE_METHODS.includes(method)) {
		options.method = 'POST';
		options.headers = {
			...((options.headers as IDataObject) ?? {}),
			'X-HTTP-Method-Override': method,
		};
	}

	return options;
}

/**
 * Encodes one URL path segment the way n8n's `toPathSegment()` does (available in
 * expressions from n8n 2.46.1, but not exported to node code before 2.49).
 */
export function pathSegment(id: unknown): string {
	if (id === null || id === undefined) {
		throw new TypeError('A value is required');
	}
	const value = String(id).trim();
	if (value === '' || /(^|[/\\])\.{1,2}([/\\]|$)/.test(value)) {
		throw new TypeError(`"${value}" isn't a valid ID`);
	}
	return encodeURIComponent(value);
}
