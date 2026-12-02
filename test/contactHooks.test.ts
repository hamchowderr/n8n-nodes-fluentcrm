import type {
	IDataObject,
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	deletedMany,
	deleteManyBody,
	syncSegments,
	upsertResult,
} from '../nodes/Fluentcrm/resources/contact/hooks';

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

describe('syncSegments', () => {
	it('syncSegments builds an ID-matched body', async () => {
		const { ctx } = context({ contactId: rl('id', '9'), tags: ['5', 6] });
		const out = await syncSegments('tags', 'detach').call(ctx, {
			url: '/subscribers/sync-segments',
		});
		expect(out.body).toEqual({ subscribers: [9], type: 'tags', detach: [5, 6], find_by: 'id' });
	});
});

describe('upsertResult', () => {
	it('reports a created contact', async () => {
		const { ctx } = context({ email: 'n@example.com' });
		const out = await upsertResult.call(
			ctx,
			items({ created: [{ id: 1, email: 'n@example.com' }], updated: [], invalids: [] }),
			ok({}),
		);
		expect(out[0].json).toMatchObject({ action: 'created', id: 1 });
	});

	it('throws when the contact was rejected', async () => {
		const { ctx } = context({ email: 'bad' });
		await expect(
			upsertResult.call(
				ctx,
				items({ created: [], updated: [], invalids: [{ email: 'bad' }] }),
				ok({}),
			),
		).rejects.toBeInstanceOf(NodeApiError);
	});
});

describe('Delete Many', () => {
	it('sends the IDs as numbers', async () => {
		const { ctx } = context({ contactIds: ' 12, 15,40 ' });
		const out = await deleteManyBody.call(ctx, { url: '/subscribers', method: 'DELETE' });
		expect(out.body).toEqual({ subscribers: [12, 15, 40] });
	});

	it('accepts an array from an expression', async () => {
		const { ctx } = context({ contactIds: [3, '4'] });
		const out = await deleteManyBody.call(ctx, { url: '/subscribers', method: 'DELETE' });
		expect(out.body).toEqual({ subscribers: [3, 4] });
	});

	it('names a value that is not an ID', async () => {
		const { ctx } = context({ contactIds: '12, abc' });
		await expect(deleteManyBody.call(ctx, { url: '/subscribers' })).rejects.toThrow(/'abc'/);
	});

	it('reports the count', async () => {
		const { ctx } = context({ contactIds: '12, 15' });
		expect((await deletedMany.call(ctx, [], ok({})))[0].json).toEqual({ deleted: true, count: 2 });
	});
});
