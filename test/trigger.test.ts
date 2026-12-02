import type { IDataObject, INode, IPollFunctions } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { FluentcrmTrigger } from '../nodes/FluentcrmTrigger/FluentcrmTrigger.node';

const node: INode = {
	id: 'node-1',
	name: 'FluentCRM Trigger',
	type: 'n8n-nodes-fluentcrm.fluentcrmTrigger',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

function poller(mode: 'manual' | 'trigger', staticData: IDataObject, pages: IDataObject[][]) {
	const request = vi.fn();
	for (const data of pages) {
		request.mockResolvedValueOnce({ statusCode: 200, body: { subscribers: { data } } });
	}
	const partial: Partial<IPollFunctions> = {
		getNode: () => node,
		getMode: () => mode,
		getNodeParameter: (() => 'newContact') as unknown as IPollFunctions['getNodeParameter'],
		getWorkflowStaticData: () => staticData,
		helpers: {
			httpRequestWithAuthentication: request,
			returnJsonArray: (data: IDataObject[]) => data.map((json) => ({ json })),
		} as unknown as IPollFunctions['helpers'],
	};
	return { ctx: partial as IPollFunctions, request };
}

const trigger = new FluentcrmTrigger();

describe('FluentCRM Trigger', () => {
	it('is not usable as a tool', () => {
		expect(trigger.description.usableAsTool).toBeUndefined();
		expect(trigger.description.polling).toBe(true);
	});

	it('only sets the cursor on the first poll', async () => {
		const state: IDataObject = {};
		const { ctx } = poller('trigger', state, [[{ id: 50 }]]);
		expect(await trigger.poll.call(ctx)).toBeNull();
		expect(state.newContactLastId).toBe(50);
	});

	it('returns the newest record in a manual test without moving the cursor', async () => {
		const state: IDataObject = { newContactLastId: 10 };
		const { ctx } = poller('manual', state, [[{ id: 50 }]]);
		const out = await trigger.poll.call(ctx);
		expect(out?.[0]).toHaveLength(1);
		expect(state.newContactLastId).toBe(10);
	});

	it('emits only new records, oldest first, and moves the cursor', async () => {
		const state: IDataObject = { newContactLastId: 48 };
		const { ctx, request } = poller('trigger', state, [[{ id: 51 }, { id: 50 }, { id: 49 }, { id: 48 }]]);
		const out = await trigger.poll.call(ctx);
		expect(out?.[0].map((item) => item.json.id)).toEqual([49, 50, 51]);
		expect(state.newContactLastId).toBe(51);
		expect(request).toHaveBeenCalledOnce();
	});

	it('returns null when nothing is new', async () => {
		const state: IDataObject = { newContactLastId: 51 };
		const { ctx } = poller('trigger', state, [[{ id: 51 }]]);
		expect(await trigger.poll.call(ctx)).toBeNull();
	});

	it('counts the first record of an empty CRM as new', async () => {
		const state: IDataObject = {};
		const first = poller('trigger', state, [[]]);
		await trigger.poll.call(first.ctx);
		const second = poller('trigger', state, [[{ id: 1 }]]);
		expect((await trigger.poll.call(second.ctx))?.[0]).toHaveLength(1);
	});
});
