import type {
	IDataObject,
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { formTemplates } from '../nodes/Fluentcrm/resources/form';
import { searchMatches } from '../nodes/Fluentcrm/resources/globalSearch';
import { cronItems } from '../nodes/Fluentcrm/resources/setting';
import { importAllPages, importBody, roleItems } from '../nodes/Fluentcrm/resources/wpUser';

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
const page = (body: IDataObject) => ({ statusCode: 200, headers: {}, body });

describe('form', () => {
	it('lists templates by key and label', async () => {
		const { ctx } = context({});
		const out = await formTemplates.call(
			ctx,
			items({ templates: { inline_subscribe: { id: 'inline_subscribe', label: 'Inline' } } }),
			ok({}),
		);
		expect(out[0].json).toEqual({ id: 'inline_subscribe', label: 'Inline' });
	});
});

describe('global search', () => {
	it('outputs one item per match with its type', async () => {
		const { ctx } = context({});
		const out = await searchMatches.call(
			ctx,
			items({ subscribers: [{ id: 1 }], campaigns: [], funnels: [{ id: 3 }] }),
			ok({}),
		);
		expect(out.map((item) => item.json)).toEqual([
			{ type: 'contact', id: 1 },
			{ type: 'automation', id: 3 },
		]);
	});
});

describe('setting', () => {
	it('outputs one item per cron job', async () => {
		const { ctx } = context({});
		const out = await cronItems.call(
			ctx,
			items({ cron_events: [{ hook: 'a' }, { hook: 'b' }], server: { has_server_cron: false } }),
			ok({}),
		);
		expect(out.map((item) => item.json)).toEqual([
			{ hook: 'a', has_server_cron: false },
			{ hook: 'b', has_server_cron: false },
		]);
	});
});

describe('WordPress user', () => {
	it('lists roles without capabilities', async () => {
		const { ctx } = context({});
		const out = await roleItems.call(
			ctx,
			items({ roles: { editor: { name: 'Editor', capabilities: { x: true } } } }),
			ok({}),
		);
		expect(out[0].json).toEqual({ role: 'editor', name: 'Editor' });
	});

	it('builds the import body', async () => {
		const { ctx } = context({
			roles: 'customer, subscriber',
			tags: ['5'],
			lists: [],
			status: 'pending',
			importOptions: { double_optin_email: true },
		});
		const out = await importBody.call(ctx, { url: '/import/users', method: 'POST' });
		expect(out.body).toEqual({
			roles: ['customer', 'subscriber'],
			tags: ['5'],
			lists: [],
			new_status: 'pending',
			update: 'yes',
			double_optin_email: 'yes',
			import_silently: 'no',
			page: 1,
		});
	});

	it('imports page after page until has_more is false', async () => {
		const { ctx, request } = context({ roles: 'subscriber', status: 'subscribed' }, [
			page({ has_more: true, record_total: 250 }),
			page({ has_more: false, record_total: 250 }),
		]);
		const out = await importAllPages.call(
			ctx,
			items({ has_more: true, record_total: 250 }),
			ok({}),
		);
		expect(request).toHaveBeenCalledTimes(2);
		expect(out[0].json).toEqual({ imported: true, users: 250, pages: 3 });
	});
});
