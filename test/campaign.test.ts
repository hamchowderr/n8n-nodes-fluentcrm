import type { IDataObject, IExecuteSingleFunctions, INode } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	bulkDeleteCampaignsBody,
	campaignContent,
	createAndSendPreSend,
	createCampaignPreSend,
	recipientsBody,
	scheduledCampaign,
	schedulePreSend,
	scheduleTime,
	segmentRows,
	sendTestBody,
	withStats,
} from '../nodes/Fluentcrm/resources/campaign';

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
		if (options?.extractValue && value && typeof value === 'object' && '__rl' in value) {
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

const rl = (value: string) => ({ __rl: true, mode: 'id', value });
const call = (request: ReturnType<typeof vi.fn>, n: number) =>
	request.mock.calls[n][1] as IDataObject;

describe('recipients', () => {
	it('turns lists and tags into list/tag rows', () => {
		expect(segmentRows(['3'], '5, 6')).toEqual([
			{ list: '3', tag: 'all' },
			{ list: 'all', tag: '5' },
			{ list: 'all', tag: '6' },
		]);
	});

	it('builds the draft-recipients body with exclusions', () => {
		expect(recipientsBody({ sendTo: 'listsTags', lists: ['7'], excludeTags: ['6'] })).toEqual({
			sending_filter: 'list_tag',
			subscribers: [{ list: '7', tag: 'all' }],
			excludedSubscribers: [{ list: 'all', tag: '6' }],
		});
	});

	it('sends to everyone with All Contacts', () => {
		expect(recipientsBody({ sendTo: 'all' }).subscribers).toEqual([{ list: 'all', tag: 'all' }]);
	});

	it('refuses an empty selection', () => {
		expect(() => recipientsBody({ sendTo: 'listsTags', lists: [], tags: [] })).toThrow(
			'at least one list or tag',
		);
	});
});

describe('scheduleTime', () => {
	it('keeps the written time and drops any offset', () => {
		expect(scheduleTime('2027-01-31T09:00:00.000+02:00')).toBe('2027-01-31 09:00:00');
		expect(scheduleTime('2027-01-31 09:30')).toBe('2027-01-31 09:30:00');
	});

	it('refuses something that is not a date', () => {
		expect(() => scheduleTime('tomorrow')).toThrow('Send At');
	});
});

describe('campaignContent', () => {
	it('maps node fields to campaign keys and skips empty ones', () => {
		expect(campaignContent({ title: 'T', subject: 'S', body: '', preheader: 'P' })).toEqual({
			title: 'T',
			email_subject: 'S',
			email_pre_header: 'P',
		});
	});
});

describe('schedulePreSend', () => {
	it('sends no date for Send Now', async () => {
		const { ctx } = context({ when: 'now' });
		const out = await schedulePreSend.call(ctx, { url: '/campaigns/1/schedule' });
		expect(out.body).toEqual({});
	});

	it('sends scheduled_at for Schedule', async () => {
		const { ctx } = context({ when: 'later', sendAt: '2027-01-31T09:00:00' });
		const out = await schedulePreSend.call(ctx, { url: '/campaigns/1/schedule' });
		expect(out.body).toEqual({ scheduled_at: '2027-01-31 09:00:00' });
	});
});

describe('createCampaignPreSend', () => {
	it('creates, saves content, then reads the campaign back', async () => {
		const { ctx, request } = context(
			{ title: 'News', additionalFields: { subject: 'Hi', body: '<p>x</p>', design: 'plain' } },
			[
				{ statusCode: 200, body: { id: 12 } },
				{ statusCode: 200, body: { campaign: { id: 12 } } },
			],
		);
		const out = await createCampaignPreSend.call(ctx, { url: '/campaigns', method: 'POST' });
		expect(call(request, 0).body).toEqual({ title: 'News', design_template: 'plain' });
		expect(String(call(request, 1).url)).toContain('/campaigns/12');
		expect(call(request, 1).body).toEqual({
			title: 'News',
			email_subject: 'Hi',
			email_body: '<p>x</p>',
		});
		expect(out).toMatchObject({ method: 'GET', url: '/campaigns/12' });
	});

	it('makes no second call without content', async () => {
		const { ctx, request } = context({ title: 'News', additionalFields: {} }, [
			{ statusCode: 200, body: { id: 3 } },
		]);
		await createCampaignPreSend.call(ctx, { url: '/campaigns', method: 'POST' });
		expect(request).toHaveBeenCalledTimes(1);
	});
});

describe('createAndSendPreSend', () => {
	const params = {
		title: 'News',
		subject: 'Hi',
		body: '<p>x</p>',
		sendTo: 'listsTags',
		lists: ['7'],
		tags: [],
		recipientOptions: {},
		when: 'now',
		additionalFields: {},
	};

	it('runs create, content and recipients in order, then schedules', async () => {
		const { ctx, request } = context(params, [
			{ statusCode: 200, body: { id: 9 } },
			{ statusCode: 200, body: { campaign: { id: 9 } } },
			{ statusCode: 200, body: { count: 2 } },
		]);
		const out = await createAndSendPreSend.call(ctx, { url: '/campaigns', method: 'POST' });
		const urls = request.mock.calls.map((c) => String((c[1] as IDataObject).url));
		expect(urls[0]).toMatch(/\/campaigns$/);
		expect(urls[1]).toMatch(/\/campaigns\/9$/);
		expect(urls[2]).toMatch(/\/campaigns\/9\/draft-recipients$/);
		expect(out).toMatchObject({ url: '/campaigns/9/schedule', body: {} });
	});

	it('names the step and the draft when no contact matches', async () => {
		const { ctx } = context(params, [
			{ statusCode: 200, body: { id: 9 } },
			{ statusCode: 200, body: { campaign: { id: 9 } } },
			{ statusCode: 200, body: { count: 0 } },
		]);
		await expect(
			createAndSendPreSend.call(ctx, { url: '/campaigns', method: 'POST' }),
		).rejects.toMatchObject({
			description: 'The run stopped while setting the recipients. The draft campaign (ID 9) is still in FluentCRM.',
		});
	});
});

describe('other request bodies', () => {
	it('sendTestBody sends one address', async () => {
		const { ctx } = context({ campaignId: rl('4'), email: ' a@example.com ' });
		const out = await sendTestBody.call(ctx, { url: '/campaigns/send-test-email' });
		expect(out.body).toEqual({ campaign_id: 4, email: 'a@example.com', test_campaign: 'yes' });
	});

	it('bulkDeleteCampaignsBody sends delete_campaigns', async () => {
		const { ctx } = context({ campaignIds: '1,2' });
		const out = await bulkDeleteCampaignsBody.call(ctx, { url: '/campaigns/do-bulk-action' });
		expect(out.body).toEqual({ campaign_ids: [1, 2], action_name: 'delete_campaigns' });
	});
});

describe('postReceive', () => {
	it('scheduledCampaign returns the campaign and the message', async () => {
		const { ctx } = context({});
		const out = await scheduledCampaign.call(ctx, [
			{ json: { campaign: { id: 1, status: 'scheduled' }, message: 'ok' } },
		]);
		expect(out).toEqual([{ json: { id: 1, status: 'scheduled', message: 'ok' } }]);
	});

	it('withStats adds the link report and status', async () => {
		const { ctx } = context({ campaignId: rl('6') }, [
			{ statusCode: 200, body: { links: [{ url: 'https://example.com', total: 2 }] } },
			{ statusCode: 200, body: { campaign: { status: 'archived', recipients_count: 3 }, stat: [] } },
		]);
		const out = await withStats.call(ctx, [{ json: { sent_count: 3 } }]);
		expect(out[0].json).toEqual({
			id: 6,
			status: 'archived',
			recipients_count: 3,
			sent_count: 3,
			links: [{ url: 'https://example.com', total: 2 }],
		});
	});
});
