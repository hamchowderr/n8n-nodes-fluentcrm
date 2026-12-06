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
	profileSectionBody,
	quickPinsBody,
} from '../nodes/Fluentcrm/resources/contact/more';
import { companyIdQuery } from '../nodes/Fluentcrm/resources/company';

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
