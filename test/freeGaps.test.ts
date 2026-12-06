import type {
	IDataObject,
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	adjacentItem,
	bulkActionBody,
	bulkUpsertBody,
	bulkUpsertItems,
	profileSectionBody,
	quickPinsBody,
} from '../nodes/Fluentcrm/resources/contact/more';
import { companyIdQuery } from '../nodes/Fluentcrm/resources/company';
import { campaignTitleBody, emailPreviewItem } from '../nodes/Fluentcrm/resources/campaign/more';
import {
	automationTemplateItems,
	emailActionBody,
	fromTemplateBody,
	testWebhookBody,
} from '../nodes/Fluentcrm/resources/automation/more';
import {
	globalStyleBody,
	publishedTemplateItems,
} from '../nodes/Fluentcrm/resources/template/more';
import { blockBody, blockItems } from '../nodes/Fluentcrm/resources/emailPattern/more';
import { fieldOptionsQuery, optionItems } from '../nodes/Fluentcrm/resources/report/more';
import { addonItems, docItems, docOrError } from '../nodes/Fluentcrm/resources/doc';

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

describe('contact bulk action', () => {
	it('sends tag IDs in action_options', async () => {
		const { ctx } = context({ bulkAction: 'add_to_tags', contactIds: '3, 4', bulkTags: ['7', 8] });
		const out = await bulkActionBody.call(ctx, { url: '' });
		expect(out.body).toEqual({
			action_name: 'add_to_tags',
			subscriber_ids: [3, 4],
			action_options: [7, 8],
		});
	});

	it('sends a status in new_status', async () => {
		const { ctx } = context({
			bulkAction: 'change_contact_status',
			contactIds: '3',
			bulkStatus: 'unsubscribed',
		});
		const out = await bulkActionBody.call(ctx, { url: '' });
		expect(out.body).toEqual({
			action_name: 'change_contact_status',
			subscriber_ids: [3],
			new_status: 'unsubscribed',
		});
	});

	it('sends the target ID as text for company actions', async () => {
		const { ctx } = context({ bulkAction: 'add_to_company', contactIds: '3', bulkTargetId: 6 });
		const out = await bulkActionBody.call(ctx, { url: '' });
		expect((out.body as IDataObject).new_status).toBe('6');
	});

	it('parses a JSON array custom field value', async () => {
		const { ctx } = context({
			bulkAction: 'update_custom_fields',
			contactIds: '3',
			customFieldKey: 'colors',
			customFieldValue: '["Red"]',
			customFieldOperation: 'add',
		});
		const out = await bulkActionBody.call(ctx, { url: '' });
		expect((out.body as IDataObject).custom_field).toEqual({
			key: 'colors',
			value: ['Red'],
			operation: 'add',
		});
	});

	it('rejects a broken JSON array', async () => {
		const { ctx } = context({
			bulkAction: 'update_custom_fields',
			contactIds: '3',
			customFieldKey: 'c',
			customFieldValue: '[x',
		});
		await expect(bulkActionBody.call(ctx, { url: '' })).rejects.toThrow("isn't a valid JSON array");
	});
});

describe('contact extras', () => {
	it('flattens adjacent IDs', async () => {
		const { ctx } = context({});
		const out = await adjacentItem.call(
			ctx,
			items({ navigation: { next: [2], prev: [] }, has_next: false, has_prev: false }),
			ok({}),
		);
		expect(out[0].json).toEqual({ next: [2], prev: [], has_next: false, has_prev: false });
	});

	it('builds quick pins from lists and tags', async () => {
		const { ctx } = context({ pinnedLists: [1], pinnedTags: '5' });
		const out = await quickPinsBody.call(ctx, { url: '' });
		expect(out.body).toEqual({
			pins: [
				{ type: 'list', id: 1 },
				{ type: 'tag', id: 5 },
			],
		});
	});

	it('sends profile section data as an object', async () => {
		const { ctx } = context({ sectionProvider: 'crm_extra', sectionData: '{"a":1}' });
		const out = await profileSectionBody.call(ctx, { url: '' });
		expect(out.body).toEqual({ section_provider: 'crm_extra', data: { a: 1 } });
	});

	it('puts the company in company_id', async () => {
		const { ctx } = context({ companyId: { __rl: true, mode: 'id', value: '6' } });
		const out = await companyIdQuery.call(ctx, { url: '', qs: { limit: 5 } });
		expect(out.qs).toEqual({ limit: 5, company_id: '6' });
	});
});

describe('campaign extras', () => {
	it('sends the title and a reformatted send time', async () => {
		const { ctx } = context({ newTitle: 'Dec', newScheduledAt: '2026-12-24T09:00:00' });
		const out = await campaignTitleBody.call(ctx, { url: '' });
		expect(out.body).toEqual({ title: 'Dec', scheduled_at: '2026-12-24 09:00:00' });
	});

	it('leaves the send time out when empty', async () => {
		const { ctx } = context({ newTitle: 'Dec' });
		const out = await campaignTitleBody.call(ctx, { url: '' });
		expect(out.body).toEqual({ title: 'Dec' });
	});

	it('flattens the email preview', async () => {
		const { ctx } = context({});
		const out = await emailPreviewItem.call(
			ctx,
			items({ info: { id: 5 }, email: { subject: 'Hi' } }),
			ok({}),
		);
		expect(out[0].json).toEqual({ subject: 'Hi', info: { id: 5 } });
	});
});

describe('automation extras', () => {
	it('lists templates', async () => {
		const { ctx } = context({});
		const out = await automationTemplateItems.call(
			ctx,
			items({ templates: [{ id: 1 }, { id: 2 }] }),
			ok({}),
		);
		expect(out).toHaveLength(2);
	});

	it('wraps the template URL', async () => {
		const { ctx } = context({ templateUrl: 'https://fluentcrm.com/t.json' });
		const out = await fromTemplateBody.call(ctx, { url: '' });
		expect(out.body).toEqual({ template: { content: 'https://fluentcrm.com/t.json' } });
	});

	it('parses the email action JSON', async () => {
		const { ctx } = context({ actionData: '{"campaign":{"email_subject":"S"}}' });
		const out = await emailActionBody.call(ctx, { url: '' });
		expect(out.body).toEqual({ action_data: { campaign: { email_subject: 'S' } } });
	});

	it('rejects broken email action JSON', async () => {
		const { ctx } = context({ actionData: '{' });
		await expect(emailActionBody.call(ctx, { url: '' })).rejects.toThrow("isn't valid JSON");
	});

	it('builds a test webhook with extra settings', async () => {
		const { ctx } = context({
			remoteUrl: 'https://example.com/h',
			sendingMethod: 'POST',
			requestFormat: 'json',
			webhookSettings: '{"header_type":"no_headers"}',
		});
		const out = await testWebhookBody.call(ctx, { url: '' });
		expect(out.body).toEqual({
			data: {
				remote_url: 'https://example.com/h',
				sending_method: 'POST',
				request_format: 'json',
				body_data_type: 'subscriber_data',
				header_type: 'no_headers',
			},
		});
	});
});

describe('template and pattern extras', () => {
	it('lists published templates by ID and title', async () => {
		const { ctx } = context({});
		const out = await publishedTemplateItems.call(
			ctx,
			items({ templates: [{ ID: 39, post_title: 'T', post_status: 'publish', post_date: 'd' }] }),
			ok({}),
		);
		expect(out[0].json).toEqual({ id: 39, title: 'T', status: 'publish', created_at: 'd' });
	});

	it('sends the global style as config', async () => {
		const { ctx } = context({ styleConfig: '{"content_width":"600"}' });
		const out = await globalStyleBody.call(ctx, { url: '' });
		expect(out.body).toEqual({ config: { content_width: '600' } });
	});

	it('splits a bare array of blocks into items', async () => {
		const { ctx } = context({});
		const input = [{ json: [{ id: 1 }, { id: 2 }] as unknown as IDataObject }];
		const out = await blockItems.call(ctx, input, ok({}));
		expect(out.map((i) => i.json.id)).toEqual([1, 2]);
	});

	it('builds a block-format pattern', async () => {
		const { ctx } = context({ title: 'T', content: 'C', synced: false, blockCategoryIds: '22' });
		const out = await blockBody.call(ctx, { url: '' });
		expect(out.body).toEqual({
			title: 'T',
			content: 'C',
			meta: { wp_pattern_sync_status: 'unsynced' },
			wp_pattern_category: [22],
		});
	});
});

describe('report pickers and docs', () => {
	it('joins the option sets into fields', async () => {
		const { ctx } = context({ optionSets: ['lists', 'tags'] });
		const out = await optionsQ(ctx);
		expect(out.qs).toEqual({ fields: 'lists,tags' });
	});

	it('splits options into items', async () => {
		const { ctx } = context({});
		const out = await optionItems.call(ctx, items({ options: [{ id: 1 }, { id: 2 }] }), ok({}));
		expect(out.map((i) => i.json)).toEqual([{ id: 1 }, { id: 2 }]);
		expect(await optionItems.call(ctx, items({ options: {} }), ok({}))).toEqual([]);
	});

	it('drops article bodies unless asked and filters by title', async () => {
		const docs = [
			{ id: 'a', title: 'Email Campaigns', content: '<p>x</p>' },
			{ id: 'b', title: 'Forms', content: '<p>y</p>' },
		];
		const { ctx } = context({ docSearch: 'email' });
		const out = await docItems.call(ctx, items({ docs }), ok({}));
		expect(out.map((i) => i.json)).toEqual([{ id: 'a', title: 'Email Campaigns' }]);
		const { ctx: full } = context({ includeContent: true });
		expect((await docItems.call(full, items({ docs }), ok({})))[1].json.content).toBe('<p>y</p>');
	});

	it('throws when the article could not be loaded', async () => {
		const { ctx } = context({ docId: 'nope' });
		await expect(
			docOrError.call(ctx, items({ is_error: true, content: 'sorry' }), ok({})),
		).rejects.toThrow("couldn't load the article 'nope'");
	});

	it('keys each add-on', async () => {
		const { ctx } = context({});
		const out = await addonItems.call(
			ctx,
			items({ addons: { fluentsmtp: { title: 'FluentSMTP' } } }),
			ok({}),
		);
		expect(out[0].json).toEqual({ key: 'fluentsmtp', title: 'FluentSMTP' });
	});
});

async function optionsQ(ctx: IExecuteSingleFunctions) {
	return fieldOptionsQuery.call(ctx, { url: '' });
}

describe('contact bulk create or update', () => {
	it('sends the contacts and switches', async () => {
		const { ctx } = context({ bulkContacts: '[{"email":"a@example.com"}]', bulkForceUpdate: true });
		expect((await bulkUpsertBody.call(ctx, { url: '' })).body).toEqual({
			contacts: [{ email: 'a@example.com' }],
			force_update: true,
			double_optin: false,
		});
	});

	it('rejects an empty list', async () => {
		const { ctx } = context({ bulkContacts: '[]' });
		await expect(bulkUpsertBody.call(ctx, { url: '' })).rejects.toThrow("isn't a list of contacts");
	});

	it('returns one item per contact with its result', async () => {
		const { ctx } = context({});
		const out = await bulkUpsertItems.call(
			ctx,
			items({ created: [{ id: 1 }], updated: [{ id: 2 }], invalids: [{ email: 'x' }] }),
			ok({}),
		);
		expect(out.map((i) => i.json)).toEqual([
			{ result: 'created', id: 1 },
			{ result: 'updated', id: 2 },
			{ result: 'invalid', email: 'x' },
		]);
	});
});
