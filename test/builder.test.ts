import type { IDataObject, IExecuteSingleFunctions, INode } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	buildResource,
	entriesAt,
	mapFields,
	type BuiltOperation,
} from '../nodes/Fluentcrm/shared/builder';
import { managerItems, messagingSettingsBody } from '../nodes/Fluentcrm/resources/setting/pro';
import { segmentBody } from '../nodes/Fluentcrm/resources/dynamicSegment';
import { saveEmailBody } from '../nodes/Fluentcrm/resources/sequenceEmail/pro';
import { selectionLoop, selectionPreSend } from '../nodes/Fluentcrm/resources/campaign/pro';
import {
	emailDataBody,
	generatedEmailBody,
	settingsBody,
} from '../nodes/Fluentcrm/resources/recurringCampaign';
import { exportRows, filterType } from '../nodes/Fluentcrm/resources/contact/export';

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
	const partial: Partial<IExecuteSingleFunctions> = {
		getNode: () => node,
		getItemIndex: () => 0,
		getNodeParameter: ((name: string, fallback?: unknown, options?: IDataObject) => {
			const value = name in parameters ? parameters[name] : fallback;
			if (
				options?.extractValue &&
				value &&
				typeof value === 'object' &&
				'__rl' in (value as IDataObject)
			) {
				return (value as IDataObject).value;
			}
			return value;
		}) as IExecuteSingleFunctions['getNodeParameter'],
		helpers: {
			httpRequestWithAuthentication: request,
		} as unknown as IExecuteSingleFunctions['helpers'],
	};
	return { ctx: partial as IExecuteSingleFunctions, request };
}

const op: BuiltOperation = {
	value: 'save',
	name: 'Save',
	action: 'Save thing',
	description: 'Save a thing',
	method: 'POST',
	path: '/things',
	fixedBody: { kind: 'x' },
	fields: [
		{ name: 'thingId', displayName: 'Thing ID', type: 'number', in: 'path', description: 'ID' },
		{ name: 'title', displayName: 'Title', type: 'string', description: 'Title' },
		{
			name: 'email',
			displayName: 'Email',
			type: 'string',
			key: 'manager.email',
			description: 'Email',
		},
		{
			name: 'perms',
			displayName: 'Permissions',
			type: 'string',
			key: 'manager.permissions',
			list: true,
			description: 'Perms',
		},
		{ name: 'active', displayName: 'Active', type: 'boolean', description: 'Whether' },
		{ name: 'note', displayName: 'Note', type: 'string', description: 'Note' },
		{ name: 'meta', displayName: 'Meta', type: 'json', description: 'Meta' },
		{ name: 'page', displayName: 'Page', type: 'number', in: 'query', description: 'Page' },
	],
	options: [{ name: 'tag', displayName: 'Tag', type: 'string', description: 'Tag' }],
};

describe('table builder', () => {
	it('maps fields into nested body keys, lists, JSON and the query', async () => {
		const { ctx } = context({
			thingId: 5,
			title: 'Hi',
			email: 'a@b.c',
			perms: 'one, two,,',
			active: false,
			note: '',
			meta: '{"a":1}',
			page: 2,
			saveOptions: { tag: 'vip' },
		});
		const out = await mapFields(op).call(ctx, { url: '/things', method: 'POST' });
		expect(out.body).toEqual({
			kind: 'x',
			title: 'Hi',
			manager: { email: 'a@b.c', permissions: ['one', 'two'] },
			active: false,
			meta: { a: 1 },
			tag: 'vip',
		});
		expect(out.qs).toEqual({ page: 2 });
	});

	it('rejects JSON that is not an object', async () => {
		const { ctx } = context({ meta: '[1]' });
		await expect(mapFields(op).call(ctx, { url: '/things', method: 'POST' })).rejects.toThrow(
			"'Meta' isn't a JSON object",
		);
	});

	it('sends no body on GET and wraps the body when asked', async () => {
		const { ctx } = context({ title: 'Hi' });
		const get = await mapFields({ ...op, method: 'GET', fixedBody: undefined }).call(ctx, {});
		expect(get.body).toBeUndefined();
		const wrapped = await mapFields({ ...op, bodyWrap: 'settings', fixedBody: undefined }).call(
			ctx,
			{},
		);
		expect(wrapped.body).toEqual({ settings: { title: 'Hi', active: false } });
	});

	it('merges identical fields across operations and refuses clashes', () => {
		const field = { name: 'x', displayName: 'X', type: 'string' as const, description: 'X' };
		const a = { ...op, value: 'a', fields: [field], options: undefined };
		const b = { ...op, value: 'b', fields: [field], options: undefined };
		const built = buildResource('thing', [a, b]);
		expect(built.fields).toHaveLength(1);
		expect(built.fields[0].displayOptions?.show?.operation).toEqual(['a', 'b']);
		expect(() =>
			buildResource('thing', [a, { ...b, fields: [{ ...field, description: 'Other' }] }]),
		).toThrow(/defined twice/);
	});

	it('marks Pro operations in the description', () => {
		const built = buildResource('thing', [{ ...op, pro: true }]);
		expect(built.operations[0].description).toBe('Requires FluentCRM Pro. Save a thing');
	});

	it('turns a map into one item per entry', async () => {
		const { ctx } = context({});
		const out = await entriesAt('rows', 'slug').call(
			ctx,
			[{ json: { rows: { a: { n: 1 }, b: 2 } } }],
			{
				statusCode: 200,
				headers: {},
				body: {},
			},
		);
		expect(out.map((item) => item.json)).toEqual([
			{ slug: 'a', n: 1 },
			{ slug: 'b', value: 2 },
		]);
	});
});

describe('Pro settings', () => {
	it('merges SMS changes over the current settings', async () => {
		const { ctx, request } = context(
			{ smsSettings: '{"enabled":"yes","twilio":{"from_number":"+100"}}' },
			[
				{
					statusCode: 200,
					body: {
						settings: {
							enabled: 'no',
							sms_provider: 'twilio',
							twilio: { account_sid: 'AC1', auth_token: '****', from_number: '' },
						},
					},
				},
			],
		);
		const out = await messagingSettingsBody('/campaign-pro-settings/sms', 'smsSettings').call(ctx, {
			url: '/campaign-pro-settings/sms',
			method: 'POST',
		});
		expect(request.mock.calls[0][1]).toMatchObject({
			method: 'GET',
			url: '/campaign-pro-settings/sms',
		});
		expect(out.body).toEqual({
			settings: {
				enabled: 'yes',
				sms_provider: 'twilio',
				twilio: { account_sid: 'AC1', auth_token: '****', from_number: '+100' },
			},
		});
	});

	it('refuses settings that are not a JSON object', async () => {
		const { ctx } = context({ smsSettings: 'nope' });
		await expect(
			messagingSettingsBody('/campaign-pro-settings/sms', 'smsSettings').call(ctx, {}),
		).rejects.toThrow("'Settings' isn't a JSON object");
	});

	it('returns one item per manager', async () => {
		const { ctx } = context({});
		const out = await managerItems.call(
			ctx,
			[{ json: { managers: { data: [{ id: 1 }, { id: 2 }] } } }],
			{ statusCode: 200, headers: {}, body: {} },
		);
		expect(out.map((item) => item.json.id)).toEqual([1, 2]);
	});
});

describe('dynamic segments and contact export', () => {
	it('sends the segment as a JSON string', async () => {
		const { ctx } = context({
			segmentTitle: ' Austin ',
			segmentFilters: '[[{"source":["subscriber","city"],"operator":"=","value":"Austin"}]]',
		});
		const out = await segmentBody.call(ctx, { url: '/dynamic-segments', method: 'POST' });
		expect(JSON.parse((out.body as IDataObject).segment as string)).toEqual({
			title: 'Austin',
			filters: [[{ source: ['subscriber', 'city'], operator: '=', value: 'Austin' }]],
		});
	});

	it('refuses filters that are not an array', async () => {
		const { ctx } = context({ segmentTitle: 'A', segmentFilters: '{}' });
		await expect(segmentBody.call(ctx, {})).rejects.toThrow("'Filters' isn't a JSON array");
	});

	it('switches to advanced filters when they are given', async () => {
		const { ctx } = context({});
		const out = await filterType.call(ctx, { body: { advanced_filters: [[{ a: 1 }]] } });
		expect((out.body as IDataObject).filter_type).toBe('advanced');
		const plain = await filterType.call(ctx, { body: { advanced_filters: [] } });
		expect((plain.body as IDataObject).filter_type).toBeUndefined();
	});

	it('turns export rows into items and reads further pages', async () => {
		const { ctx, request } = context({ exportColumns: 'id, email', exportOptions: { tags: '1' } }, [
			{ statusCode: 200, body: { page: 2, rows: [['3', 'c@x.io']], has_more: false } },
		]);
		const out = await exportRows.call(
			ctx,
			[
				{
					json: {
						page: 1,
						headers: ['ID', 'Email'],
						rows: [
							['1', 'a@x.io'],
							['2', 'b@x.io'],
						],
						has_more: true,
					},
				},
			],
			{ statusCode: 200, headers: {}, body: {} },
		);
		expect(out.map((item) => item.json)).toEqual([
			{ ID: '1', Email: 'a@x.io' },
			{ ID: '2', Email: 'b@x.io' },
			{ ID: '3', Email: 'c@x.io' },
		]);
		expect(request.mock.calls[0][1]).toMatchObject({
			method: 'POST',
			url: '/subscribers-export',
			body: { columns: ['id', 'email'], tags: ['1'], page: 2 },
		});
	});
});

describe('Pro campaign actions and recurring campaigns', () => {
	it('builds a matching selection and loops over batches', async () => {
		const { ctx, request } = context(
			{
				campaignId: 9,
				tagAction: 'add_tags',
				tagIdsToChange: '3, 7',
				recipientFilter: 'click',
				tagRecipientsOptions: { linkIds: '4', recipientSearch: 'lab' },
			},
			[{ statusCode: 200, body: { processed_count: 1, skipped_count: 1, has_more: false } }],
		);
		const sent = await selectionPreSend('tagRecipients').call(ctx, { method: 'POST', url: '/x' });
		expect(sent.body).toEqual({
			selection: { mode: 'matching', filter_type: 'click', search: 'lab', link_ids: [4] },
			action_type: 'add_tags',
			tags: [3, 7],
		});
		const out = await selectionLoop('tagRecipients').call(
			ctx,
			[
				{
					json: {
						processed_count: 2,
						skipped_count: 0,
						has_more: true,
						next_after_id: 50,
						max_email_id: 90,
					},
				},
			],
			{ statusCode: 200, headers: {}, body: {} },
		);
		expect(out[0].json).toEqual({ processed_count: 3, skipped_count: 1, batches: 2 });
		expect(request.mock.calls[0][1]).toMatchObject({
			url: '/campaigns-pro/9/tag-actions',
			body: { after_id: 50, max_email_id: 90, tags: [3, 7] },
		});
	});

	it('picks emails by ID when given', async () => {
		const { ctx } = context({
			recipientFilter: 'all',
			resendEmailsOptions: { emailIds: '101, x, 102' },
		});
		const sent = await selectionPreSend('resendEmails').call(ctx, {});
		expect(sent.body).toEqual({ selection: { mode: 'ids', email_ids: [101, 102] } });
	});

	it('merges recurring settings over the current campaign', async () => {
		const { ctx } = context(
			{
				recurringCampaignId: 4,
				recurringNewTitle: '',
				recurringSettingsChanges: '{"scheduling_settings":{"time":"10:00"}}',
			},
			[
				{
					statusCode: 200,
					body: {
						campaign: {
							title: 'Digest',
							settings: {
								scheduling_settings: { type: 'weekly', day: 'mon', time: '09:00' },
								sending_conditions: [],
							},
						},
					},
				},
			],
		);
		const out = await settingsBody.call(ctx, {});
		expect(out.body).toEqual({
			campaign: {
				title: 'Digest',
				settings: {
					scheduling_settings: { type: 'weekly', day: 'mon', time: '10:00' },
					sending_conditions: [],
				},
			},
		});
	});

	it('keeps current email content that is not set', async () => {
		const { ctx } = context(
			{
				recurringCampaignId: 4,
				recurringSubject: 'New subject',
				recurringBody: '',
				updateEmailContentOptions: {},
			},
			[
				{
					statusCode: 200,
					body: {
						campaign: {
							title: 'Digest',
							email_subject: 'Old',
							email_body: '<p>Hi</p>',
							settings: { a: 1 },
						},
					},
				},
			],
		);
		const out = await emailDataBody.call(ctx, {});
		expect(out.body).toMatchObject({
			campaign_id: 4,
			campaign: {
				title: 'Digest',
				email_subject: 'New subject',
				email_body: '<p>Hi</p>',
				settings: { a: 1 },
			},
		});
	});

	it('sends the current settings with a recurring email change', async () => {
		const { ctx } = context(
			{
				recurringCampaignId: 4,
				recurringEmailId: 8,
				recurringEmailStep: 'review',
				recurringEmailSubject: '',
				recurringEmailScheduledAt: '2026-12-09T08:30:00',
				recurringEmailStatus: 'draft',
			},
			[
				{
					statusCode: 200,
					body: {
						email: { email_subject: 'Week 49', settings: { s: 1 }, design_template: 'simple' },
					},
				},
			],
		);
		const out = await generatedEmailBody.call(ctx, {});
		expect(out.body).toEqual({
			step: 'review',
			email: {
				id: 8,
				settings: { s: 1 },
				design_template: 'simple',
				email_subject: 'Week 49',
				scheduled_at: '2026-12-09 08:30:00',
				status: 'draft',
			},
		});
	});
});

describe('sequence email save through the POST route', () => {
	it('updates an existing email from its current record', async () => {
		const { ctx, request } = context(
			{
				sequenceId: { __rl: true, mode: 'id', value: '5' },
				saveEmailId: 8,
				saveSubject: 'New',
				saveBody: '',
				saveOptions: { delay: 2, delayUnit: 'weeks' },
			},
			[
				{
					statusCode: 200,
					body: {
						email: {
							id: 8,
							email_subject: 'Old',
							email_body: '<p>x</p>',
							settings: { timings: { delay: '1', is_anytime: 'yes' } },
						},
					},
				},
			],
		);
		const out = await saveEmailBody.call(ctx, {});
		expect(request.mock.calls[0][1]).toMatchObject({ method: 'GET', url: '/sequences/5/email/8' });
		expect(out.body).toEqual({
			route_method: 'update',
			sequence_id: 5,
			mail_id: 8,
			email: {
				email_subject: 'New',
				title: 'New',
				email_body: '<p>x</p>',
				settings: { timings: { delay: '2', delay_unit: 'weeks', is_anytime: 'yes' } },
				design_template: 'simple',
			},
		});
	});
});
