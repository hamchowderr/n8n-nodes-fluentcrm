import type {
	IDataObject,
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	deletedMany,
	deleteManyBody,
	searchResults,
	sendEmailBody,
	setPropertyBody,
	syncSegments,
	trackEventContact,
	upsertResult,
} from '../nodes/Fluentcrm/resources/contact/hooks';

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

const rl = (mode: string, value: string) => ({ __rl: true, mode, value });
const items = (json: IDataObject): INodeExecutionData[] => [{ json }];
const ok = (body: unknown): IN8nHttpFullResponse => ({ statusCode: 200, headers: {}, body });

describe('syncSegments', () => {
	it('syncSegments builds an ID-matched body', async () => {
		const { ctx } = context({ contactId: rl('id', '9'), tags: ['5', 6] });
		const out = await syncSegments('tags', 'detach').call(ctx, {
			url: '/subscribers/sync-segments',
		});
		expect(out.body).toEqual({ subscribers: [9], type: 'tags', detach: [5, 6], find_by: 'id' });
	});
});

describe('upsertResult', () => {
	it('reports a created contact, read back in full', async () => {
		const { ctx, request } = context({ email: 'n@example.com' }, [
			{
				statusCode: 200,
				body: { subscriber: { id: 1, email: 'n@example.com', first_name: 'Nathan', tags: [] } },
			},
		]);
		const out = await upsertResult.call(
			ctx,
			items({ created: [{ id: 1, email: 'n@example.com' }], updated: [], invalids: [] }),
			ok({}),
		);
		expect(out[0].json).toMatchObject({ action: 'created', id: 1, first_name: 'Nathan' });
		expect(request.mock.calls[0][1]).toMatchObject({ method: 'GET', url: '/subscribers/1' });
	});

	it('reports an updated contact', async () => {
		const { ctx } = context({ email: 'n@example.com' }, [
			{ statusCode: 200, body: { subscriber: { id: 2, email: 'n@example.com' } } },
		]);
		const out = await upsertResult.call(
			ctx,
			items({ created: [], updated: [{ id: 2, email: 'n@example.com' }], invalids: [] }),
			ok({}),
		);
		expect(out[0].json).toMatchObject({ action: 'updated', id: 2 });
	});

	it('throws when the contact was rejected', async () => {
		const { ctx } = context({ email: 'bad' });
		await expect(
			upsertResult.call(
				ctx,
				items({ created: [], updated: [], invalids: [{ email: 'bad' }] }),
				ok({}),
			),
		).rejects.toBeInstanceOf(NodeApiError);
	});
});

describe('Delete Many', () => {
	it('sends the IDs as numbers', async () => {
		const { ctx } = context({ contactIds: ' 12, 15,40 ' });
		const out = await deleteManyBody.call(ctx, { url: '/subscribers', method: 'DELETE' });
		expect(out.body).toEqual({ subscribers: [12, 15, 40] });
	});

	it('accepts an array from an expression', async () => {
		const { ctx } = context({ contactIds: [3, '4'] });
		const out = await deleteManyBody.call(ctx, { url: '/subscribers', method: 'DELETE' });
		expect(out.body).toEqual({ subscribers: [3, 4] });
	});

	it('names a value that is not an ID', async () => {
		const { ctx } = context({ contactIds: '12, abc' });
		await expect(deleteManyBody.call(ctx, { url: '/subscribers' })).rejects.toThrow(/'abc'/);
	});

	it('reports the count', async () => {
		const { ctx } = context({ contactIds: '12, 15' });
		expect((await deletedMany.call(ctx, [], ok({})))[0].json).toEqual({ deleted: true, count: 2 });
	});
});

describe('setPropertyBody', () => {
	it('keeps property and value and adds the contacts', async () => {
		const { ctx } = context({ contactIds: '4, 9' });
		const out = await setPropertyBody.call(ctx, {
			url: '/subscribers/subscribers-property',
			body: { property: 'status', value: 'subscribed' },
		});
		expect(out.body).toEqual({ property: 'status', value: 'subscribed', subscribers: [4, 9] });
	});
});

describe('sendEmailBody', () => {
	it('wraps the email in a campaign, with the subject as its title', async () => {
		const { ctx } = context({
			subject: 'Hello',
			emailBody: '<p>Hi</p>',
			emailOptions: { preHeader: 'Short' },
		});
		const out = await sendEmailBody.call(ctx, { url: '/subscribers/1/emails/send' });
		expect(out.body).toEqual({
			campaign: {
				title: 'Hello',
				email_subject: 'Hello',
				email_pre_header: 'Short',
				email_body: '<p>Hi</p>',
				settings: {},
				design_template: 'simple',
			},
		});
	});
});

describe('trackEventContact', () => {
	it('sends a contact chosen by ID as subscriber_id', async () => {
		const { ctx } = context({ contactId: rl('id', '12') });
		const out = await trackEventContact.call(ctx, {
			url: '/subscribers/track-event',
			body: { event_key: 'k' },
		});
		expect(out.body).toEqual({ event_key: 'k', subscriber_id: 12 });
	});

	it('sends a contact chosen by email as email, with no lookup', async () => {
		const { ctx, request } = context({ contactId: rl('email', ' a@example.com ') });
		const out = await trackEventContact.call(ctx, { url: '/subscribers/track-event', body: {} });
		expect(out.body).toEqual({ email: 'a@example.com' });
		expect(request).not.toHaveBeenCalled();
	});
});

describe('searchResults', () => {
	it('returns one item per contact from the keyed object', async () => {
		const { ctx } = context({});
		const out = await searchResults.call(
			ctx,
			[{ json: { contacts: { 1: { id: '1' }, 5: { id: '5' } } } }],
			{ statusCode: 200, headers: {}, body: {} },
		);
		expect(out.map((item) => item.json.id)).toEqual(['1', '5']);
	});
});
