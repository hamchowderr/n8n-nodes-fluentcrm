import type { IDataObject, IExecuteSingleFunctions, INode } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	advanceBody,
	contactProgress,
	importBody,
	jsonParameter,
	removeContactsQuery,
	removedCount,
	saveStepsBody,
	triggerItems,
} from '../nodes/Fluentcrm/resources/automation';

const node: INode = {
	id: 'node-1',
	name: 'FluentCRM',
	type: 'n8n-nodes-fluentcrm.fluentcrm',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

function context(parameters: IDataObject): IExecuteSingleFunctions {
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
			httpRequestWithAuthentication: vi.fn(),
		} as unknown as IExecuteSingleFunctions['helpers'],
	};
	return partial as IExecuteSingleFunctions;
}

const rl = (value: string) => ({ __rl: true, mode: 'id', value });

describe('jsonParameter', () => {
	it('accepts text or an object', () => {
		expect(jsonParameter('{"a":1}', 'X')).toEqual({ a: 1 });
		expect(jsonParameter({ a: 1 }, 'X')).toEqual({ a: 1 });
	});

	it('refuses invalid JSON and arrays', () => {
		expect(() => jsonParameter('{nope', 'Steps')).toThrow("'Steps' is not a JSON object");
		expect(() => jsonParameter('[]', 'Steps')).toThrow('not a JSON object');
	});
});

describe('saveStepsBody', () => {
	it('moves settings to funnel_settings, which FluentCRM reads', async () => {
		const ctx = context({
			stepsJson: JSON.stringify({ sequences: [], settings: { lists: ['6'] }, status: 'draft' }),
		});
		const out = await saveStepsBody.call(ctx, { url: '/funnels/3/sequences' });
		expect(out.body).toEqual({ sequences: [], funnel_settings: { lists: ['6'] }, status: 'draft' });
	});

	it('keeps funnel_settings when given', async () => {
		const ctx = context({
			stepsJson: { sequences: [], funnel_settings: { tags: ['5'] }, settings: { x: 1 } },
		});
		const out = await saveStepsBody.call(ctx, { url: '/funnels/3/sequences' });
		expect(out.body).toEqual({ sequences: [], funnel_settings: { tags: ['5'] }, settings: { x: 1 } });
	});

	it('needs a sequences list', async () => {
		const ctx = context({ stepsJson: '{"status":"draft"}' });
		await expect(saveStepsBody.call(ctx, { url: '/x' })).rejects.toThrow("no 'sequences' list");
	});
});

describe('request helpers', () => {
	it('importBody sends the JSON as is', async () => {
		const ctx = context({ automationJson: '{"funnel":{"title":"A"},"sequences":[]}' });
		const out = await importBody.call(ctx, { url: '/funnels/import' });
		expect(out.body).toEqual({ funnel: { title: 'A' }, sequences: [] });
	});

	it('removeContactsQuery puts subscriber_ids in the query', async () => {
		const ctx = context({ contactIds: '15, 16' });
		const out = await removeContactsQuery.call(ctx, { url: '/funnels/3/subscribers' });
		expect(out.qs).toEqual({ subscriber_ids: [15, 16] });
		expect(await removedCount.call(ctx)).toEqual([{ json: { removed: true, count: 2 } }]);
	});

	it('advanceBody sends sequence_id', async () => {
		const out = await advanceBody.call(context({ stepId: 8 }), { url: '/x' });
		expect(out.body).toEqual({ sequence_id: 8 });
	});
});

describe('postReceive', () => {
	it('triggerItems returns one item per trigger', async () => {
		const out = await triggerItems.call(context({}), [
			{ json: { triggers: { user_register: { label: 'New User Sign Up', category: 'WordPress' } } } },
		]);
		expect(out).toEqual([
			{
				json: {
					name: 'user_register',
					label: 'New User Sign Up',
					category: 'WordPress',
					description: undefined,
				},
			},
		]);
	});

	it('contactProgress returns the funnel_subscriber record', async () => {
		const out = await contactProgress.call(context({}), [
			{ json: { message: 'ok', funnel_subscriber: { id: 1, status: 'active' } } },
		]);
		expect(out).toEqual([{ json: { id: 1, status: 'active', message: 'ok' } }]);
	});

	it('contactProgress falls back to the IDs and message', async () => {
		const ctx = context({ automationId: rl('3'), contactId: rl('15') });
		const out = await contactProgress.call(ctx, [{ json: { message: 'Status updated' } }]);
		expect(out).toEqual([
			{ json: { automation_id: 3, contact_id: 15, message: 'Status updated' } },
		]);
	});
});
