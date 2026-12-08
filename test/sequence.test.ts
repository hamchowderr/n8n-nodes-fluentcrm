import type {
	IDataObject,
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INode,
} from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	addContactsBody,
	finishAddContacts,
	removedContacts,
} from '../nodes/Fluentcrm/resources/sequence';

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
const ok = (body: unknown): IN8nHttpFullResponse => ({ statusCode: 200, headers: {}, body });

describe('addContactsBody', () => {
	it('selects by lists and tags, with exclusions, from page 1', async () => {
		const { ctx } = context({ lists: ['1', 2], tags: [3], exclude: { tags: ['5'] } });
		const out = await addContactsBody.call(ctx, { url: '/sequences/{sequenceId}/subscribers' });
		expect(out.body).toEqual({
			sending_filter: 'list_tag',
			subscribers: [
				{ list: '1', tag: 'all' },
				{ list: '2', tag: 'all' },
				{ list: 'all', tag: '3' },
			],
			excludedSubscribers: [{ list: 'all', tag: '5' }],
			page: 1,
		});
	});
});

describe('finishAddContacts', () => {
	it('asks for next_page until nothing remains', async () => {
		const { ctx, request } = context({ sequenceId: rl('id', '7'), lists: [1], tags: [] }, [
			{ statusCode: 200, body: { total: 300, remaining: 0, next_page: 3 } },
		]);
		const out = await finishAddContacts.call(
			ctx,
			[],
			ok({ total: 300, remaining: 100, next_page: 2, in_total: 320 }),
		);
		expect(request).toHaveBeenCalledTimes(1);
		expect(request.mock.calls[0][1]).toMatchObject({
			method: 'POST',
			url: '/sequences/7/subscribers',
			body: { page: 2, subscribers: [{ list: '1', tag: 'all' }] },
		});
		expect(out).toEqual([{ json: { added: 300, matched: 320 } }]);
	});

	it('makes no extra request when one batch was enough', async () => {
		const { ctx, request } = context({ sequenceId: rl('id', '7') });
		await finishAddContacts.call(ctx, [], ok({ total: 4, remaining: 0, in_total: 4 }));
		expect(request).not.toHaveBeenCalled();
	});
});

describe('removedContacts', () => {
	it('counts the contacts', async () => {
		const { ctx } = context({ contactIds: '4, 5' });
		const out = await removedContacts.call(ctx, [], ok({}));
		expect(out).toEqual([{ json: { removed: true, count: 2 } }]);
	});
});
