import type {
	IDataObject,
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	dashboardStats,
	dateRangeQuery,
	emailStatsItem,
	emailStatsPath,
	growthItems,
} from '../nodes/Fluentcrm/resources/report';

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

describe('report', () => {
	it('sends the date range as date_range[0] and [1]', async () => {
		const { ctx } = context({
			reportOptions: { from: '2026-12-01T00:00:00', to: '2026-12-05', list_id: 6 },
		});
		const out = await dateRangeQuery.call(ctx, { url: '/reports/subscribers', qs: { list_id: 6 } });
		expect(out.qs).toEqual({
			list_id: 6,
			'date_range[0]': '2026-12-01',
			'date_range[1]': '2026-12-05',
		});
	});

	it('leaves the query alone without dates', async () => {
		const { ctx } = context({ reportOptions: {} });
		const options = { url: '/reports/subscribers' };
		expect(await dateRangeQuery.call(ctx, options)).toBe(options);
	});

	it('picks the email stats route from Metric', async () => {
		const { ctx } = context({ metric: 'clicks' });
		const out = await emailStatsPath.call(ctx, { url: '/reports/email-sents' });
		expect(out.url).toBe('/reports/email-clicks');
	});

	it('totals per-day counts', async () => {
		const { ctx } = context({ metric: 'sent' });
		const out = await emailStatsItem.call(
			ctx,
			items({ stats: { '2026-12-01': 2, '2026-12-02': 3 } }),
			ok({}),
		);
		expect(out[0].json).toEqual({
			metric: 'sent',
			total: 5,
			by_day: { '2026-12-01': 2, '2026-12-02': 3 },
		});
	});

	it('outputs one growth item per date range', async () => {
		const { ctx } = context({});
		const out = await growthItems.call(
			ctx,
			items({
				data_sets: [
					{ label: 'Current Range', data: { a: 3, b: 2 }, range: ['2026-12-03', '2026-12-04'] },
					{ label: 'Compare Range', data: { c: 1 }, range: ['2026-12-01', '2026-12-02'] },
				],
			}),
			ok({}),
		);
		expect(out.map((item) => item.json)).toEqual([
			{
				label: 'Current Range',
				from: '2026-12-03',
				to: '2026-12-04',
				total: 5,
				by_day: { a: 3, b: 2 },
			},
			{ label: 'Compare Range', from: '2026-12-01', to: '2026-12-02', total: 1, by_day: { c: 1 } },
		]);
	});

	it('keeps only the dashboard counts', async () => {
		const { ctx } = context({});
		const out = await dashboardStats.call(
			ctx,
			items({
				stats: {
					total_subscribers: { title: 'Active Contacts', count: 6, route: {} },
					email_sent: { title: 'Emails Sent', count: 0 },
				},
				onboarding: { total: 5 },
			}),
			ok({}),
		);
		expect(out[0].json).toEqual({ total_subscribers: 6, email_sent: 0 });
	});
});
