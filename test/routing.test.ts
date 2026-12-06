import type {
	DeclarativeRestApiSettings,
	IExecutePaginationFunctions,
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	IN8nHttpFullResponse,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	addToBody,
	checkResponse,
	keepCurrentValue,
	markDeleted,
	paginateAll,
	resolvePathParameters,
	simplify,
	unwrap,
} from '../nodes/Fluentcrm/shared/routing';

const node: INode = {
	id: 'node-1',
	name: 'FluentCRM',
	type: 'n8n-nodes-fluentcrm.fluentcrm',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

function context(
	parameters: IDataObject,
	responses: Array<{ statusCode: number; body: unknown }> = [],
): { ctx: IExecuteSingleFunctions; request: ReturnType<typeof vi.fn> } {
	const request = vi.fn();
	for (const response of responses) request.mockResolvedValueOnce(response);
	const getNodeParameter = (name: string, fallback?: unknown, options?: IDataObject) => {
		const value = name in parameters ? parameters[name] : fallback;
		if (
			options?.extractValue &&
			value !== null &&
			typeof value === 'object' &&
			'__rl' in (value as IDataObject)
		) {
			return (value as IDataObject).value;
		}
		return value;
	};
	const partial: Partial<IExecuteSingleFunctions> = {
		getNode: () => node,
		getItemIndex: () => 0,
		getNodeParameter: getNodeParameter as IExecuteSingleFunctions['getNodeParameter'],
		helpers: {
			httpRequestWithAuthentication: request,
		} as unknown as IExecuteSingleFunctions['helpers'],
	};
	return { ctx: partial as IExecuteSingleFunctions, request };
}

const rl = (mode: string, value: string) => ({ __rl: true, mode, value });
const items = (json: IDataObject): INodeExecutionData[] => [{ json }];
const ok = (body: unknown): IN8nHttpFullResponse => ({ statusCode: 200, headers: {}, body });

describe('resolvePathParameters', () => {
	it('fills ID tokens', async () => {
		const { ctx } = context({ contactId: rl('id', '7'), noteId: '3' });
		const out = await resolvePathParameters.call(ctx, {
			url: '/subscribers/{contactId}/notes/{noteId}',
			method: 'PUT',
		});
		expect(out.url).toBe('/subscribers/7/notes/3');
	});

	it('uses get_by_email for a contact Get by email, with no extra request', async () => {
		const { ctx, request } = context({ contactId: rl('email', ' a@example.com ') });
		const out = await resolvePathParameters.call(ctx, {
			url: '/subscribers/{contactId}',
			method: 'GET',
		});
		expect(out.url).toBe('/subscribers/0');
		expect(out.qs).toEqual({ get_by_email: 'a@example.com' });
		expect(request).not.toHaveBeenCalled();
	});

	it('looks the email up for other requests', async () => {
		const { ctx, request } = context({ contactId: rl('email', 'a@example.com') }, [
			{ statusCode: 200, body: { subscriber: { id: 42 } } },
		]);
		const out = await resolvePathParameters.call(ctx, {
			url: '/subscribers/{contactId}',
			method: 'DELETE',
		});
		expect(out.url).toBe('/subscribers/42');
		expect(request).toHaveBeenCalledOnce();
	});

	it('says clearly when no contact has the email', async () => {
		const { ctx } = context({ contactId: rl('email', 'nobody@example.com') }, [
			{ statusCode: 422, body: { message: 'Subscriber not found' } },
		]);
		await expect(
			resolvePathParameters.call(ctx, { url: '/subscribers/{contactId}', method: 'DELETE' }),
		).rejects.toThrow(/No contact has the email/);
	});

	it('rejects a path-traversal ID', async () => {
		const { ctx } = context({ contactId: rl('id', '../x') });
		await expect(
			resolvePathParameters.call(ctx, { url: '/subscribers/{contactId}', method: 'GET' }),
		).rejects.toBeInstanceOf(NodeOperationError);
	});
});

describe('postReceive helpers', () => {
	it('checkResponse maps a Pro 404', async () => {
		const { ctx } = context({});
		const check = checkResponse({ pro: true, rootProperty: 'sequences.data' });
		await expect(
			check.call(ctx, [], { statusCode: 404, headers: {}, body: { code: 'rest_no_route' } }),
		).rejects.toThrow(/FluentCRM Pro/);
	});

	it('checkResponse returns nothing for a not-found answer when asked', async () => {
		const { ctx } = context({ 'options.ifNotFound': 'returnNothing' });
		const check = checkResponse({
			rootProperty: 'subscriber',
			notFoundParameter: 'options.ifNotFound',
		});
		expect(
			await check.call(ctx, items({}), {
				statusCode: 422,
				headers: {},
				body: { message: 'Not found' },
			}),
		).toEqual([]);
	});

	it('checkResponse still reports a missing route when asked for nothing', async () => {
		const { ctx } = context({ 'options.ifNotFound': 'returnNothing' });
		const check = checkResponse({
			rootProperty: 'subscriber',
			notFoundParameter: 'options.ifNotFound',
		});
		await expect(
			check.call(ctx, [], { statusCode: 404, headers: {}, body: { code: 'rest_no_route' } }),
		).rejects.toBeInstanceOf(NodeApiError);
	});

	it('checkResponse catches a failure inside a 200', async () => {
		const { ctx } = context({});
		const check = checkResponse({ rootProperty: 'company' });
		await expect(check.call(ctx, [], ok({ message: 'Company not found' }))).rejects.toBeInstanceOf(
			NodeApiError,
		);
	});

	it('unwrap returns one item per record', async () => {
		const { ctx } = context({});
		const out = await unwrap('tags.data').call(
			ctx,
			items({ tags: { data: [{ id: 1 }, { id: 2 }] } }),
			ok({}),
		);
		expect(out).toHaveLength(2);
	});

	it('unwrap reads a paginator or a plain array at the same path', async () => {
		const { ctx } = context({});
		const paged = await unwrap('tags').call(ctx, items({ tags: { data: [{ id: 1 }] } }), ok({}));
		const plain = await unwrap('lists').call(
			ctx,
			items({ lists: [{ id: 1 }, { id: 2 }], pagination: { total: 2 } }),
			ok({}),
		);
		expect(paged.map((item) => item.json.id)).toEqual([1]);
		expect(plain.map((item) => item.json.id)).toEqual([1, 2]);
	});

	it('unwrap turns a list of plain values into { value } items', async () => {
		const { ctx } = context({});
		const out = await unwrap('codes').call(ctx, items({ codes: ['SAVE10', 7] }), ok({}));
		expect(out.map((item) => item.json)).toEqual([{ value: 'SAVE10' }, { value: 7 }]);
	});

	it('simplify follows the Output option', async () => {
		const input = items({ id: 1, email: 'a@example.com', noise: true, extra: 2 });
		const simplified = context({ output: 'simplified' }).ctx;
		expect((await simplify(['id', 'email']).call(simplified, input, ok({})))[0].json).toEqual({
			id: 1,
			email: 'a@example.com',
		});
		const raw = context({ output: 'raw' }).ctx;
		expect((await simplify(['id']).call(raw, input, ok({})))[0].json).toHaveProperty('noise');
		const selected = context({ output: 'selected', fields: ['extra'] }).ctx;
		expect((await simplify(['email']).call(selected, input, ok({})))[0].json).toEqual({
			id: 1,
			extra: 2,
		});
	});

	it('markDeleted returns deleted: true', async () => {
		const { ctx } = context({});
		expect((await markDeleted.call(ctx, [], ok({})))[0].json).toEqual({ deleted: true });
	});
});

describe('preSend helpers', () => {
	it('addToBody merges fixed values', async () => {
		const { ctx } = context({});
		const out = await addToBody({ force_update: true }).call(ctx, { url: '/x', body: { a: 1 } });
		expect(out.body).toEqual({ a: 1, force_update: true });
	});

	it('keepCurrentValue reads the title when it is missing', async () => {
		const { ctx, request } = context({ tagId: rl('id', '4') }, [
			{ statusCode: 200, body: { tag: { id: 4, title: 'VIP' } } },
		]);
		const out = await keepCurrentValue('/tags/{tagId}', 'tag', '', 'title').call(ctx, {
			url: '/tags/4',
			body: { description: 'x' },
		});
		expect(out.body).toEqual({ description: 'x', title: 'VIP' });
		expect(request).toHaveBeenCalledOnce();
	});

	it('keepCurrentValue does nothing when the title is set', async () => {
		const { ctx, request } = context({ tagId: rl('id', '4') });
		const options: IHttpRequestOptions = { url: '/tags/4', body: { title: 'New' } };
		expect(await keepCurrentValue('/tags/{tagId}', 'tag', '', 'title').call(ctx, options)).toBe(
			options,
		);
		expect(request).not.toHaveBeenCalled();
	});
});

describe('paginateAll', () => {
	it('reads every page once and stops on a short page', async () => {
		const pageSizes = [100, 100, 7];
		const makeRoutingRequest = vi.fn(async (request: DeclarativeRestApiSettings.ResultOptions) => {
			const page = Number((request.options.qs as IDataObject).page);
			return Array.from({ length: pageSizes[page - 1] ?? 0 }, (_, i) => ({
				json: { id: (page - 1) * 100 + i + 1 },
			}));
		});
		const partial: Partial<IExecutePaginationFunctions> = {
			makeRoutingRequest:
				makeRoutingRequest as unknown as IExecutePaginationFunctions['makeRoutingRequest'],
		};
		const out = await paginateAll.call(
			partial as IExecutePaginationFunctions,
			{
				options: { url: '/subscribers', qs: { search: 'x' } },
				paginate: true,
				maxResults: '',
			} as unknown as DeclarativeRestApiSettings.ResultOptions,
		);
		expect(out).toHaveLength(207);
		expect(new Set(out.map((item) => item.json.id)).size).toBe(207);
		expect(makeRoutingRequest).toHaveBeenCalledTimes(3);
		expect(makeRoutingRequest.mock.calls[2][0].options.qs).toEqual({
			search: 'x',
			page: 3,
			per_page: 100,
		});
	});
});

describe('keepCurrentValue with several keys', () => {
	it('fills every missing key from one read, and keeps what the user set', async () => {
		const { ctx, request } = context({ tagId: rl('id', '4') }, [
			{
				statusCode: 200,
				body: { tag: { id: 4, title: 'VIP', slug: 'vip', description: 'Top buyers' } },
			},
		]);
		const out = await keepCurrentValue('/tags/{tagId}', 'tag', '', [
			'title',
			'slug',
			'description',
		]).call(ctx, { url: '/tags/4', body: { title: 'VIP Gold' } });
		expect(out.body).toEqual({ title: 'VIP Gold', slug: 'vip', description: 'Top buyers' });
		expect(request).toHaveBeenCalledOnce();
	});
});
