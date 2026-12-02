import type {
	IDataObject,
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { bulkCreateBody, createdIds } from '../nodes/Fluentcrm/resources/segment';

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

const items = (json: IDataObject): INodeExecutionData[] => [{ json }];
const ok = (body: unknown): IN8nHttpFullResponse => ({ statusCode: 200, headers: {}, body });

describe('tag and list Bulk Create', () => {
	it('sends titles and slugs, skipping empty rows', async () => {
		const { ctx } = context({
			'items.item': [
				{ title: 'VIP', slug: '' },
				{ title: ' ', slug: 'x' },
				{ title: 'Lead', slug: 'lead' },
			],
		});
		const out = await bulkCreateBody('tags').call(ctx, { url: '/tags/bulk', method: 'POST' });
		expect(out.body).toEqual({ tags: [{ title: 'VIP' }, { title: 'Lead', slug: 'lead' }] });
	});

	it('outputs one item per ID', async () => {
		const { ctx } = context({});
		const out = await createdIds.call(ctx, items({ ids: [4, 5] }), ok({}));
		expect(out.map((item) => item.json)).toEqual([{ id: 4 }, { id: 5 }]);
	});
});
