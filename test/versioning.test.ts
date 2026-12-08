import type {
	DeclarativeRestApiSettings,
	IDataObject,
	IExecutePaginationFunctions,
	IExecuteSingleFunctions,
	INode,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { Fluentcrm } from '../nodes/Fluentcrm/Fluentcrm.node';
import { buildResource, mapFields, type BuiltOperation } from '../nodes/Fluentcrm/shared/builder';
import { productCount } from '../nodes/Fluentcrm/resources/campaign/pro';
import { pagedBy } from '../nodes/Fluentcrm/shared/routing';
import {
	FROM_V2,
	V1_ONLY,
	movedIntoCollection,
	optionalParameter,
} from '../nodes/Fluentcrm/shared/versioning';

function nodeAt(typeVersion: number): INode {
	return {
		id: 'node-1',
		name: 'FluentCRM',
		type: 'n8n-nodes-fluentcrm.fluentcrm',
		typeVersion,
		position: [0, 0],
		parameters: {},
	};
}

function context(typeVersion: number, parameters: IDataObject): IExecuteSingleFunctions {
	const partial: Partial<IExecuteSingleFunctions> = {
		getNode: () => nodeAt(typeVersion),
		getItemIndex: () => 0,
		getNodeParameter: ((name: string, fallback?: unknown) =>
			name in parameters
				? parameters[name]
				: fallback) as IExecuteSingleFunctions['getNodeParameter'],
	};
	return partial as IExecuteSingleFunctions;
}

const properties = new Fluentcrm().description.properties;

/** Every property with this name, with how it shows. */
function named(name: string): INodeProperties[] {
	return properties.filter((property) => property.name === name);
}

function inV2Collection(name: string, resource: string, operation: string): boolean {
	return properties.some(
		(property) =>
			property.type === 'collection' &&
			JSON.stringify(property.displayOptions?.show?.['@version']) ===
				JSON.stringify(FROM_V2['@version']) &&
			(property.displayOptions?.show?.resource as string[] | undefined)?.includes(resource) &&
			(property.displayOptions?.show?.operation as string[] | undefined)?.includes(operation) &&
			(property.options as INodeProperties[]).some((entry) => entry.name === name),
	);
}

describe('node version 2', () => {
	it('offers versions 1 and 2, defaulting to 2', () => {
		const description = new Fluentcrm().description;
		expect(description.version).toEqual([1, 2]);
		expect(description.defaultVersion).toBe(2);
	});

	// The optional fields n8n's review named (0.5.0), as [resource, operation, name].
	const moved: Array<[string, string, string]> = [
		['contact', 'getEmails', 'emailFilter'],
		['contact', 'bulkUpsert', 'bulkForceUpdate'],
		['contact', 'bulkUpsert', 'bulkDoubleOptin'],
		['contact', 'getInfoWidgets', 'byWidget'],
		['campaign', 'updateTitle', 'newScheduledAt'],
		['campaign', 'getRecipients', 'recipientSearch'],
		['automation', 'sendTestWebhook', 'webhookSettings'],
		['webhook', 'create', 'lists'],
		['webhook', 'create', 'tags'],
		['webhook', 'create', 'companies'],
		['recurringCampaign', 'updateSettings', 'recurringNewTitle'],
		['emailEditor', 'createPattern', 'patternSyncStatus'],
		['emailEditor', 'createPattern', 'patternCategoryIds'],
		['emailEditor', 'updatePattern', 'patternSyncStatus'],
		['emailEditor', 'updatePattern', 'patternCategoryIds'],
		['emailEditor', 'updatePattern', 'patternNewTitle'],
		['emailPattern', 'getAll', 'search'],
		['emailPattern', 'createBlockFormat', 'synced'],
		['emailPattern', 'createBlockFormat', 'blockCategoryIds'],
		['report', 'getLookupOptions', 'optionSearch'],
		['report', 'getTaxonomyTerms', 'optionSearch'],
		['report', 'getCampaignOptions', 'optionSearch'],
		['form', 'create', 'double_optin'],
		['form', 'getAll', 'search'],
		['form', 'getEntries', 'search'],
		['globalSearch', 'search', 'scope'],
		['doc', 'getAll', 'docSearch'],
		['doc', 'getAll', 'includeContent'],
		['ai', 'generate', 'aiTone'],
		['import', 'uploadCsv', 'delimiter'],
		['import', 'importContactCsv', 'delimiter'],
		['import', 'importCompanyCsv', 'delimiter'],
		['import', 'importContactCsv', 'lists'],
		['import', 'importContactCsv', 'tags'],
		['import', 'importCompanyCsv', 'updateCompanies'],
		['import', 'importCompanyCsv', 'createOwner'],
		['import', 'getSource', 'sourceQuery'],
		['setting', 'getDbIndexHealth', 'freshCheck'],
		['setting', 'getArchiveCampaigns', 'archiveCampaignSearch'],
		['setting', 'getSystemLogs', 'logSearch'],
		['setting', 'exportSystemLogs', 'logSearch'],
		['setting', 'exportSystemLogs', 'exportRange'],
		['wpUser', 'import', 'lists'],
		['wpUser', 'import', 'tags'],
	];

	it.each(moved)('%s → %s: %s is in a collection on version 2', (resource, operation, name) => {
		expect(inV2Collection(name, resource, operation)).toBe(true);
		const topLevel = named(name).filter(
			(property) =>
				(property.displayOptions?.show?.resource as string[] | undefined)?.includes(resource) &&
				(property.displayOptions?.show?.operation as string[] | undefined)?.includes(operation),
		);
		for (const property of topLevel) {
			expect(property.displayOptions?.show?.['@version']).toEqual(V1_ONLY['@version']);
		}
	});

	it('marks the conditionally needed fields required and shows them only when they apply', () => {
		const segmentId = named('segmentContactsId').find((property) => property.type === 'number');
		expect(segmentId?.required).toBe(true);
		expect(segmentId?.displayOptions?.show?.segmentSlug).toEqual(['custom_segment']);
		const whatsApp = named('whatsAppText')[0];
		expect(whatsApp.required).toBe(true);
		expect(whatsApp.displayOptions?.show?.whatsAppType).toEqual(['session']);
		const thread = named('threadMessageText')[0];
		expect(thread.required).toBe(true);
		expect(thread.displayOptions?.show?.threadMessageType).toEqual(['text']);
		const text = named('aiContent');
		expect(text.find((property) => property.required)?.displayOptions?.hide?.aiAction).toEqual([
			'custom',
		]);
	});
});

describe('movedIntoCollection', () => {
	const show = { resource: ['x'], operation: ['y'] };
	const field: INodeProperties = {
		displayName: 'Search',
		name: 'search',
		type: 'string',
		default: '',
		displayOptions: { show },
	};
	const kept: INodeProperties = {
		displayName: 'Other',
		name: 'other',
		type: 'string',
		default: '',
	};

	it('keeps the old field and collection on version 1 and joins them on version 2', () => {
		const out = movedIntoCollection({
			collection: 'yOptions',
			show,
			moved: [field],
			existing: [kept],
		});
		expect(out).toHaveLength(3);
		expect(out[0].displayOptions?.show).toEqual({ ...show, ...V1_ONLY });
		expect(out[1].displayOptions?.show).toEqual({ ...show, ...V1_ONLY });
		expect((out[1].options as INodeProperties[]).map((entry) => entry.name)).toEqual(['other']);
		expect(out[2].displayOptions?.show).toEqual({ ...show, ...FROM_V2 });
		expect((out[2].options as INodeProperties[]).map((entry) => entry.name)).toEqual([
			'other',
			'search',
		]);
		expect((out[2].options as INodeProperties[])[1].displayOptions).toBeUndefined();
	});
});

describe('optionalParameter', () => {
	it('reads the top-level value on version 1 and the collection entry on version 2', () => {
		const v1 = context(1, { search: 'old', yOptions: { search: 'new' } });
		expect(optionalParameter(v1, 'search', 'yOptions', '')).toBe('old');
		const v2 = context(2, { search: 'old', yOptions: { search: 'new' } });
		expect(optionalParameter(v2, 'search', 'yOptions', '')).toBe('new');
		expect(optionalParameter(context(2, {}), 'search', 'yOptions', 'none')).toBe('none');
	});
});

describe('builder moved options', () => {
	const op: BuiltOperation = {
		value: 'find',
		name: 'Find',
		action: 'Find thing',
		description: 'Find a thing',
		method: 'GET',
		path: '/things',
		options: [
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				in: 'query',
				description: 'Text',
				moved: true,
			},
			{ displayName: 'Order', name: 'order', type: 'string', in: 'query', description: 'Order' },
		],
	};

	it('sends the version 1 top-level value or the version 2 option', async () => {
		const send = mapFields(op);
		const v1 = await send.call(context(1, { search: 'a', findOptions: { order: 'asc' } }), {});
		expect(v1.qs).toEqual({ search: 'a', order: 'asc' });
		const v2 = await send.call(context(2, { search: 'a', findOptions: { search: 'b' } }), {});
		expect(v2.qs).toEqual({ search: 'b' });
	});

	it('emits a version 1 field and collection, and one version 2 collection', () => {
		const { fields } = buildResource('thing', [op]);
		expect(
			fields.map(
				(field) => `${field.name}:${JSON.stringify(field.displayOptions?.show?.['@version'])}`,
			),
		).toEqual([
			`search:${JSON.stringify(V1_ONLY['@version'])}`,
			`findOptions:${JSON.stringify(V1_ONLY['@version'])}`,
			`findOptions:${JSON.stringify(FROM_V2['@version'])}`,
		]);
	});
});

describe('pagedBy', () => {
	function pager(parameters: IDataObject, pages: INodeExecutionData[][], typeVersion = 2) {
		const makeRoutingRequest = vi.fn();
		for (const page of pages) makeRoutingRequest.mockResolvedValueOnce(page);
		const ctx = {
			...context(typeVersion, parameters),
			makeRoutingRequest,
		} as unknown as IExecutePaginationFunctions;
		const request = {
			options: { qs: { search: 'x' } },
		} as unknown as DeclarativeRestApiSettings.ResultOptions;
		return { ctx, request, makeRoutingRequest };
	}
	const items = (count: number, start = 1) =>
		Array.from({ length: count }, (_, index) => ({ json: { id: start + index } }));

	it('pages by offset until a page comes back short', async () => {
		const { ctx, request, makeRoutingRequest } = pager({ returnAll: true }, [
			items(2),
			items(1, 3),
		]);
		const out = await pagedBy({
			sizeKey: 'limit',
			pageSize: 2,
			mode: 'offset',
			stepKey: 'offset',
		}).call(ctx, request);
		expect(out).toHaveLength(3);
		expect(makeRoutingRequest.mock.calls[0][0].options.qs).toEqual({
			search: 'x',
			limit: 2,
			offset: 0,
		});
		expect(makeRoutingRequest.mock.calls[1][0].options.qs).toEqual({
			search: 'x',
			limit: 2,
			offset: 2,
		});
	});

	it('stops at the limit, asking only for what is still needed', async () => {
		const { ctx, request, makeRoutingRequest } = pager({ returnAll: false, limit: 3 }, [
			items(2),
			items(1, 3),
		]);
		const out = await pagedBy({
			sizeKey: 'limit',
			pageSize: 2,
			mode: 'offset',
			stepKey: 'offset',
		}).call(ctx, request);
		expect(out.map((item) => item.json.id)).toEqual([1, 2, 3]);
		expect(makeRoutingRequest.mock.calls[1][0].options.qs.limit).toBe(1);
	});

	it('pages by page number with a fixed size', async () => {
		const { ctx, request, makeRoutingRequest } = pager({ returnAll: false, limit: 3 }, [
			items(2),
			items(2, 3),
		]);
		const out = await pagedBy({
			sizeKey: 'per_page',
			pageSize: 2,
			mode: 'page',
			stepKey: 'page',
		}).call(ctx, request);
		expect(out).toHaveLength(3);
		expect(makeRoutingRequest.mock.calls[1][0].options.qs).toEqual({
			search: 'x',
			per_page: 2,
			page: 2,
		});
	});

	it('follows a cursor taken from the last page', async () => {
		const { ctx, request, makeRoutingRequest } = pager({ returnAll: true }, [
			items(2, 10),
			items(1, 5),
		]);
		const out = await pagedBy({
			sizeKey: 'per_page',
			pageSize: 2,
			mode: 'cursor',
			stepKey: 'before',
			cursorOf: (page) => page[0]?.json.id,
		}).call(ctx, request);
		expect(out).toHaveLength(3);
		expect(makeRoutingRequest.mock.calls[0][0].options.qs.before).toBeUndefined();
		expect(makeRoutingRequest.mock.calls[1][0].options.qs.before).toBe(10);
	});

	it('makes the old single request on version 1 when paging starts at version 2', async () => {
		const { ctx, request, makeRoutingRequest } = pager({ returnAll: true }, [items(2)], 1);
		const out = await pagedBy({
			sizeKey: 'per_page',
			pageSize: 2,
			mode: 'offset',
			stepKey: 'offset',
			fromV2: true,
		}).call(ctx, request);
		expect(out).toHaveLength(2);
		expect(makeRoutingRequest).toHaveBeenCalledTimes(1);
		expect(makeRoutingRequest.mock.calls[0][0]).toBe(request);
	});
});

describe('review paging operations', () => {
	function operation(resource: string, value: string) {
		const ops = properties.find(
			(property) =>
				property.name === 'operation' &&
				(property.displayOptions?.show?.resource as string[] | undefined)?.includes(resource),
		);
		return (ops?.options as Array<{ value: string; routing?: IDataObject }>).find(
			(option) => option.value === value,
		);
	}
	function showsFor(name: string, resource: string, value: string) {
		return named(name).filter(
			(property) =>
				(property.displayOptions?.show?.resource as string[] | undefined)?.includes(resource) &&
				(property.displayOptions?.show?.operation as string[] | undefined)?.includes(value),
		);
	}

	it.each([
		['contact', 'search', false],
		['messageThread', 'getMessages', true],
		['campaign', 'getLatestPosts', true],
		['campaign', 'getProducts', true],
		['report', 'getTopProducts', false],
	])('%s %s has Return All and Limit', (resource, value, fromV2) => {
		for (const name of ['returnAll', 'limit']) {
			const [property] = showsFor(name, resource, value);
			expect(property).toBeDefined();
			const version = property.displayOptions?.show?.['@version'];
			expect(version === undefined ? undefined : JSON.stringify(version)).toBe(
				fromV2 ? JSON.stringify(FROM_V2['@version']) : undefined,
			);
		}
	});

	it('Get Top Products pages /commerce-reports/{provider} with top_products_only', () => {
		const option = operation('report', 'getTopProducts');
		const routing = option?.routing as { request: IDataObject; send: IDataObject };
		expect(routing.request).toMatchObject({
			method: 'GET',
			url: '/commerce-reports/{commerceProvider}',
		});
		expect(routing.send.paginate).toBe(true);
	});

	it('Get Cart Products has a Limit (max 20) sent as per_page and no Return All', () => {
		const [limit] = showsFor('limit', 'emailEditor', 'getCartProducts');
		expect(limit.typeOptions?.maxValue).toBe(20);
		expect(limit.routing?.send).toMatchObject({ type: 'query', property: 'per_page' });
		expect(showsFor('returnAll', 'emailEditor', 'getCartProducts')).toHaveLength(0);
	});

	it('old paging options stay on version 1 only', () => {
		for (const [resource, value, name] of [
			['messageThread', 'getMessages', 'per_page'],
			['campaign', 'getLatestPosts', 'offset'],
			['campaign', 'getProducts', 'per_page'],
			['emailEditor', 'getCartProducts', 'per_page'],
		]) {
			expect(inV2Collection(name, resource, value)).toBe(false);
		}
	});
});

describe('productCount', () => {
	const request = { url: '/campaigns-pro/products', qs: { taxType: '3' } };
	it('asks for every product (-1) with Return All', async () => {
		const out = await productCount.call(context(2, { returnAll: true }), { ...request });
		expect(out.qs).toEqual({ taxType: '3', per_page: -1 });
	});
	it('asks for the limit otherwise', async () => {
		const out = await productCount.call(context(2, { returnAll: false, limit: 7 }), {
			...request,
		});
		expect(out.qs).toEqual({ taxType: '3', per_page: 7 });
	});
	it('leaves version 1 requests alone', async () => {
		const out = await productCount.call(context(1, { per_page: 10 }), { ...request });
		expect(out.qs).toEqual({ taxType: '3' });
	});
});
