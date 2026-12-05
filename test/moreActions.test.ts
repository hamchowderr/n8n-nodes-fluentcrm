import type {
	IDataObject,
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { purchaseItems } from '../nodes/Fluentcrm/resources/contact';
import { builtInSummary } from '../nodes/Fluentcrm/resources/template';
import { labelIdsBody, markSuccess } from '../nodes/Fluentcrm/shared/routing';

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

describe('labels on campaigns and automations', () => {
	it('sends label IDs as numbers with the extra keys', async () => {
		const { ctx } = context({ labelIds: ['1', '4'] });
		const out = await labelIdsBody('label_ids', { action: 'detach' }).call(ctx, {
			url: '/funnels/3/update-labels',
			method: 'PUT',
		});
		expect(out.body).toEqual({ action: 'detach', label_ids: [1, 4] });
	});

	it('stops when no label is chosen', async () => {
		const { ctx } = context({ labelIds: [] });
		await expect(labelIdsBody('labels').call(ctx, { url: '/x' })).rejects.toThrow(
			"'Label Names or IDs' is empty",
		);
	});

	it('answers success', async () => {
		const { ctx } = context({});
		const out = await markSuccess.call(ctx, items({ message: 'ok' }), ok({}));
		expect(out[0].json).toEqual({ success: true });
	});
});

describe('contact purchase history', () => {
	it('reads the WooCommerce shape', async () => {
		const { ctx } = context({});
		const out = await purchaseItems.call(
			ctx,
			items({ orders: { orders: [{ id: 1 }, { id: 2 }], total: 2 } }),
			ok({}),
		);
		expect(out.map((item) => item.json.id)).toEqual([1, 2]);
	});

	it('reads the FluentCart shape', async () => {
		const { ctx } = context({});
		const out = await purchaseItems.call(ctx, items({ orders: [{ id: 9 }] }), ok({}));
		expect(out.map((item) => item.json.id)).toEqual([9]);
	});
});

describe('library templates', () => {
	it('keeps id, title, description, file and link', async () => {
		const { ctx } = context({});
		const out = await builtInSummary.call(
			ctx,
			items({
				id: 5,
				title: 'Cross-sell',
				content: 'https://example.com/t.json',
				short_description: 'Short',
				link: 'https://example.com/t',
				media_url: 'https://example.com/i.png',
			}),
			ok({}),
		);
		expect(out[0].json).toEqual({
			id: 5,
			title: 'Cross-sell',
			description: 'Short',
			file: 'https://example.com/t.json',
			link: 'https://example.com/t',
		});
	});
});
