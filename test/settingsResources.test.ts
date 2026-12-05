import type {
	IDataObject,
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { categoryItems, patternBody } from '../nodes/Fluentcrm/resources/emailPattern';
import { flatLabels, labelBody } from '../nodes/Fluentcrm/resources/label';
import { applyLimit } from '../nodes/Fluentcrm/shared/routing';
import {
	createdWebhook,
	updatedWebhook,
	webhookUpdateBody,
} from '../nodes/Fluentcrm/resources/webhook';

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

describe('label', () => {
	it('Create sends title, slug and color under label', async () => {
		const { ctx, request } = context({
			operation: 'create',
			title: ' Black Friday ',
			labelFields: { color: '#7742e6', slug: '' },
		});
		const out = await labelBody.call(ctx, { url: '/labels', method: 'POST' });
		expect(out.body).toEqual({ label: { title: 'Black Friday', color: '#7742e6' } });
		expect(request).not.toHaveBeenCalled();
	});

	it('Update keeps the current slug and color', async () => {
		const { ctx, request } = context(
			{ operation: 'update', labelId: '1', labelFields: { title: 'Renamed' } },
			[
				ok({
					labels: [
						{ id: 1, title: 'Lab Label', slug: 'lab-label', settings: { color: '#7742e6' } },
					],
				}),
			],
		);
		const out = await labelBody.call(ctx, { url: '/labels/1', method: 'PUT' });
		expect(request).toHaveBeenCalledTimes(1);
		expect(out.body).toEqual({
			label: { title: 'Renamed', slug: 'lab-label', color: '#7742e6' },
		});
	});

	it('lifts the color out of settings', async () => {
		const { ctx } = context({});
		const out = await flatLabels.call(
			ctx,
			items({ id: 1, title: 'A', slug: 'a', settings: { color: '#000' }, position: 0 }),
			ok({}),
		);
		expect(out[0].json).toMatchObject({ id: 1, color: '#000', description: null });
	});
});

describe('webhook', () => {
	const row = {
		id: 21,
		key: 'k-1',
		value: { name: 'Lab inbound', status: 'subscribed', lists: [6], tags: [5], url: 'https://x' },
	};

	it('Update resends lists, tags and companies left out', async () => {
		const { ctx } = context({ webhookId: '21', updateFields: { name: 'New' } }, [
			ok({ webhooks: [row] }),
		]);
		const out = await webhookUpdateBody.call(ctx, { url: '/webhooks/21', method: 'PUT' });
		expect(out.body).toEqual({ name: 'New', status: 'subscribed', lists: [6], tags: [5] });
	});

	it('Update clears a field added with nothing chosen', async () => {
		const { ctx } = context({ webhookId: '21', updateFields: { tags: [] } }, [
			ok({ webhooks: [row] }),
		]);
		const out = await webhookUpdateBody.call(ctx, { url: '/webhooks/21', method: 'PUT' });
		expect((out.body as IDataObject).tags).toEqual([]);
	});

	it('Create and Update output one flat webhook', async () => {
		const { ctx } = context({ webhookId: '21' });
		const created = await createdWebhook.call(
			ctx,
			items({ id: 21, webhook: row.value, webhooks: [row] }),
			ok({}),
		);
		expect(created[0].json).toMatchObject({
			id: 21,
			name: 'Lab inbound',
			url: 'https://x',
			key: 'k-1',
		});
		const updated = await updatedWebhook.call(ctx, items({ webhooks: [row] }), ok({}));
		expect(updated[0].json).toMatchObject({ id: 21, lists: [6], companies: [] });
	});
});

describe('email pattern', () => {
	it('Create sends title, content and set fields', async () => {
		const { ctx } = context({
			operation: 'create',
			title: 'Footer',
			content: '<p>x</p>',
			patternFields: { category: 'Footers', sync_status: 'unsynced' },
		});
		const out = await patternBody.call(ctx, { url: '/email-patterns', method: 'POST' });
		expect(out.body).toEqual({
			title: 'Footer',
			content: '<p>x</p>',
			category: 'Footers',
			sync_status: 'unsynced',
		});
	});

	it('Update sends only the added fields', async () => {
		const { ctx } = context({ operation: 'update', updateFields: { description: '' } });
		const out = await patternBody.call(ctx, { url: '/email-patterns/23', method: 'PUT' });
		expect(out.body).toEqual({ description: '' });
	});

	it('Get Categories outputs one item per name', async () => {
		const { ctx } = context({});
		const out = await categoryItems.call(ctx, items({ categories: ['A', 'B'] }), ok({}));
		expect(out.map((item) => item.json)).toEqual([{ name: 'A' }, { name: 'B' }]);
	});
});

describe('applyLimit', () => {
	it('cuts to Limit unless Return All is on', async () => {
		const list = [1, 2, 3].map((id) => ({ json: { id } }));
		const limited = await applyLimit.call(
			context({ returnAll: false, limit: 2 }).ctx,
			list,
			ok({}),
		);
		expect(limited).toHaveLength(2);
		const all = await applyLimit.call(context({ returnAll: true }).ctx, list, ok({}));
		expect(all).toHaveLength(3);
	});
});
