import type {
	IDataObject,
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INode,
} from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	bulkUpdateBody,
	updatedCount,
	companyIdsBody,
	contactsChanged,
	setPropertyCompanies,
} from '../nodes/Fluentcrm/resources/company';
import { findByLocator, idListBody, operationRouting } from '../nodes/Fluentcrm/shared/routing';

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

describe('findByLocator', () => {
	const preSend = findByLocator('companyId', 'Company');

	it('sends find_by and find_by_value for a name look-up', async () => {
		const { ctx } = context({ companyId: rl('name', ' Acme Inc ') });
		const out = await preSend.call(ctx, { url: '/companies/{companyId}', method: 'GET' });
		expect(out.url).toBe('/companies/0');
		expect(out.qs).toEqual({ find_by: 'name', find_by_value: 'Acme Inc' });
	});

	it('leaves list and ID modes to the path resolver', async () => {
		const { ctx } = context({ companyId: rl('id', '4') });
		const out = await preSend.call(ctx, { url: '/companies/{companyId}', method: 'GET' });
		expect(out.url).toBe('/companies/{companyId}');
		expect(out.qs).toBeUndefined();
	});

	it('names the parameter when the value is empty', async () => {
		const { ctx } = context({ companyId: rl('email', ' ') });
		await expect(
			preSend.call(ctx, { url: '/companies/{companyId}', method: 'GET' }),
		).rejects.toThrow("'Company' is empty");
	});

	it('runs before the path resolver in operationRouting', () => {
		const routing = operationRouting({
			method: 'GET',
			path: '/companies/{companyId}',
			findBy: { parameter: 'companyId', label: 'Company' },
		});
		expect(routing?.send?.preSend).toHaveLength(2);
	});
});

describe('company contacts', () => {
	it('puts the chosen company in company_ids', async () => {
		const { ctx } = context({ companyId: rl('id', '9') });
		const out = await companyIdsBody.call(ctx, { url: '/companies/attach-subscribers', body: {} });
		expect(out.body).toEqual({ company_ids: [9] });
	});

	it('reports how many contacts were attached', async () => {
		const { ctx } = context({ contactIds: '1, 2,3' });
		const out = await contactsChanged('attached').call(ctx, [], ok({}));
		expect(out).toEqual([{ json: { attached: true, count: 3 } }]);
	});
});

describe('setPropertyCompanies', () => {
	it('sends the chosen company as companies: [id]', async () => {
		const { ctx } = context({ companyId: rl('id', '6') });
		const out = await setPropertyCompanies.call(ctx, {
			url: '/companies/companies-property',
			body: { property: 'type', value: 'Partner' },
		});
		expect(out.body).toEqual({ property: 'type', value: 'Partner', companies: [6] });
	});
});

describe('Bulk Update', () => {
	it('sends the category action with the new value', async () => {
		const { ctx } = context({ companyIds: '3, 8', bulkProperty: 'category', newCategory: 'Banking' });
		const withIds = await idListBody('companyIds', 'Company IDs', 'company_ids').call(ctx, {
			url: '/companies/do-bulk-action',
		});
		const out = await bulkUpdateBody.call(ctx, withIds);
		expect(out.body).toEqual({
			company_ids: [3, 8],
			action_name: 'change_company_category',
			new_status: 'Banking',
		});
	});

	it('sends the type action and counts the companies', async () => {
		const { ctx } = context({ companyIds: '3', bulkProperty: 'type', newType: 'Vendor' });
		const out = await bulkUpdateBody.call(ctx, { url: '/companies/do-bulk-action' });
		expect(out.body).toEqual({ action_name: 'change_company_type', new_status: 'Vendor' });
		const counted = await updatedCount.call(ctx, [], {
			statusCode: 200,
			headers: {},
			body: {},
		});
		expect(counted[0].json).toEqual({ updated: true, count: 1 });
	});
});
