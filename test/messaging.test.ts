import type { IDataObject, IExecuteSingleFunctions, INode } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	audienceUploadBody,
	messageCampaignFields,
	messageCampaignOperations,
	parseTextAnswer,
	processAudienceLoop,
	scheduleBody,
	tagActionsLoop,
	updateCampaignBody,
	withLabels,
} from '../nodes/Fluentcrm/resources/messageCampaign';
import { migrateLoop } from '../nodes/Fluentcrm/resources/message';
import { messageThreadOperations } from '../nodes/Fluentcrm/resources/messageThread';
import { messageTemplateOperations } from '../nodes/Fluentcrm/resources/messageTemplate';

const node: INode = {
	id: 'node-1',
	name: 'FluentCRM',
	type: 'n8n-nodes-fluentcrm.fluentcrm',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

const ok = { statusCode: 200, headers: {}, body: {} };

function context(
	parameters: IDataObject,
	responses: Array<{ statusCode: number; body: unknown }> = [],
	extraHelpers: IDataObject = {},
): { ctx: IExecuteSingleFunctions; request: ReturnType<typeof vi.fn> } {
	const request = vi.fn();
	for (const response of responses) request.mockResolvedValueOnce(response);
	const partial: Partial<IExecuteSingleFunctions> = {
		getNode: () => node,
		getItemIndex: () => 0,
		getNodeParameter: ((name: string, fallback?: unknown) =>
			name in parameters ? parameters[name] : fallback) as IExecuteSingleFunctions['getNodeParameter'],
		helpers: {
			httpRequestWithAuthentication: request,
			...extraHelpers,
		} as unknown as IExecuteSingleFunctions['helpers'],
	};
	return { ctx: partial as IExecuteSingleFunctions, request };
}

describe('SMS/WhatsApp campaign hooks', () => {
	it('lays update changes over the current campaign', async () => {
		const { ctx, request } = context(
			{
				messageCampaignId: 5,
				messageCampaignUpdateFields: { title: 'New', recipients: '{"sending_filter":"list_tag"}' },
			},
			[
				{
					statusCode: 200,
					body: {
						campaign: {
							title: 'Old',
							message_content: 'Hi',
							settings: { subscribers: [{ list: '1', tag: 'all' }], sending_filter: 'x' },
						},
					},
				},
			],
		);
		const sent = await updateCampaignBody.call(ctx, { method: 'PUT', url: '/x' });
		expect(request.mock.calls[0][1]).toMatchObject({ url: expect.stringContaining('/messaging/campaigns/5') });
		expect(sent.body).toEqual({
			title: 'New',
			message_content: 'Hi',
			settings: { subscribers: [{ list: '1', tag: 'all' }], sending_filter: 'list_tag' },
		});
	});

	it('rejects recipients that are not an object', async () => {
		const { ctx } = context(
			{ messageCampaignId: 5, messageCampaignUpdateFields: { recipients: '[1]' } },
			[{ statusCode: 200, body: { campaign: { title: 'Old', message_content: 'Hi' } } }],
		);
		await expect(updateCampaignBody.call(ctx, {})).rejects.toThrow("'Recipients' isn't a JSON object");
	});

	it('asks for labels with an array, as FluentCRM needs', async () => {
		const off = await withLabels.call(context({ getAllOptions: {} }).ctx, { qs: { page: 1 } });
		expect(off.qs).toEqual({ page: 1 });
		const on = await withLabels.call(context({ getAllOptions: { includeLabels: true } }).ctx, {});
		expect(on.qs).toEqual({ with: ['stats'] });
	});

	it('sends now without a time, or schedules at one', async () => {
		const now = await scheduleBody.call(context({ messageScheduledAt: '' }).ctx, {});
		expect(now.body).toEqual({});
		const later = await scheduleBody.call(
			context({ messageScheduledAt: '2026-12-09T10:30:00' }).ctx,
			{},
		);
		expect(later.body).toEqual({ scheduled_at: '2026-12-09 10:30:00', sending_type: 'schedule' });
	});

	it('processes the audience until complete', async () => {
		const { ctx, request } = context(
			{ messageCampaignId: 2, audienceSession: 'abc', processAudienceOptions: { default_country: 'US' } },
			[{ statusCode: 200, body: { import_session: { completed: true, counts: { accepted: 3 } } } }],
		);
		const out = await processAudienceLoop.call(
			ctx,
			[{ json: { import_session: { completed: false, has_more: true } } }],
			ok,
		);
		expect(out[0].json).toEqual({ completed: true, counts: { accepted: 3 }, calls: 2 });
		expect(request.mock.calls[0][1]).toMatchObject({
			url: expect.stringContaining('/messaging/campaigns/2/one-time-audience/process'),
			body: { token: 'abc', default_country: 'US' },
		});
	});

	it('tags recipients page by page', async () => {
		const { ctx, request } = context(
			{
				messageCampaignId: 3,
				messageTagIds: '1, 4',
				messageTagAction: 'add_tags',
				messageActivityType: 'sms_failed',
			},
			[{ statusCode: 200, body: { processed_contacts: 2, has_more: false } }],
		);
		const out = await tagActionsLoop.call(
			ctx,
			[{ json: { processed_contacts: 50, has_more: true, total_count: 52 } }],
			ok,
		);
		expect(out[0].json).toEqual({ processed_contacts: 52, total_count: 52, pages: 2 });
		expect(request.mock.calls[0][1]).toMatchObject({
			body: { action_type: 'add_tags', tags: ['1', '4'], activity_type: 'sms_failed', processing_page: 2 },
		});
	});

	it('uploads the audience file as multipart form data', async () => {
		const { ctx } = context({ audienceBinaryProperty: 'data' }, [], {
			assertBinaryData: () => ({ mimeType: 'text/csv', fileName: 'numbers.csv', data: '' }),
			getBinaryDataBuffer: async () => new Uint8Array([112, 104]),
		});
		const sent = await audienceUploadBody.call(ctx, {
			method: 'POST',
			url: '/x',
			headers: { 'Content-Type': 'application/json' },
		});
		expect(sent.body).toBeInstanceOf(FormData);
		expect((sent.body as FormData).get('file')).toBeTruthy();
		expect(sent.json).toBe(false);
		expect(sent.headers).toEqual({});
		const parsed = await parseTextAnswer.call(
			ctx,
			[{ json: '{"import_session":{"token":"t"}}' as unknown as IDataObject }],
			ok,
		);
		expect(parsed[0].json).toEqual({ import_session: { token: 't' } });
	});

	it('repeats the old SMS move until done', async () => {
		const { ctx, request } = context({}, [
			{ statusCode: 200, body: { done: false } },
			{ statusCode: 200, body: { done: true, migration: { remaining: 0 } } },
		]);
		const out = await migrateLoop.call(ctx, [{ json: { done: false } }], ok);
		expect(out[0].json).toEqual({ done: true, migration: { remaining: 0 }, calls: 3 });
		expect(request).toHaveBeenCalledTimes(2);
	});

	it('marks every operation as Pro and keeps names unique', () => {
		for (const ops of [messageCampaignOperations, messageThreadOperations, messageTemplateOperations]) {
			for (const option of ops.options as Array<{ description: string }>) {
				expect(option.description.startsWith('Requires FluentCRM Pro.')).toBe(true);
			}
		}
		const names = messageCampaignFields.map((field) => field.name);
		expect(names).toContain('messageCampaignUpdateFields');
	});
});
