import type { IDataObject, ILoadOptionsFunctions, INode } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { listSearch, loadOptions } from '../nodes/Fluentcrm/listSearch';

const node: INode = {
	id: 'node-1',
	name: 'FluentCRM',
	type: 'n8n-nodes-fluentcrm.fluentcrm',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

function loader(bodies: unknown[]) {
	const request = vi.fn();
	for (const body of bodies) request.mockResolvedValueOnce({ statusCode: 200, body });
	const partial: Partial<ILoadOptionsFunctions> = {
		getNode: () => node,
		helpers: {
			httpRequestWithAuthentication: request,
		} as unknown as ILoadOptionsFunctions['helpers'],
	};
	return { ctx: partial as ILoadOptionsFunctions, request };
}

const qsOf = (call: unknown[]) => ((call[1] as IDataObject).qs ?? {}) as IDataObject;

describe('listSearch', () => {
	it('labels contacts by name and email and pages on', async () => {
		const { ctx, request } = loader([
			{
				subscribers: {
					data: [{ id: 3, first_name: 'Ada', last_name: 'L', email: 'ada@example.com' }],
					last_page: 2,
				},
			},
		]);
		const out = await listSearch.searchContacts.call(ctx, 'ada');
		expect(out.results).toEqual([{ name: 'Ada L (ada@example.com)', value: '3' }]);
		expect(out.paginationToken).toBe('2');
		expect(qsOf(request.mock.calls[0])).toMatchObject({ search: 'ada', page: 1 });
	});

	it('stops on the last page', async () => {
		const { ctx } = loader([{ tags: { data: [{ id: 1, title: 'VIP' }], last_page: 2 } }]);
		const out = await listSearch.searchTags.call(ctx, undefined, '2');
		expect(out.paginationToken).toBeUndefined();
	});
});

describe('lists (plain array plus pagination, FluentCRM 3.3.5)', () => {
	it('reads the array under lists', async () => {
		const { ctx } = loader([{ lists: [{ id: 4, title: 'News' }], pagination: { total: 1 } }]);
		const out = await listSearch.searchLists.call(ctx);
		expect(out.results).toEqual([{ name: 'News', value: '4' }]);
		expect(out.paginationToken).toBeUndefined();
	});

	it('loads list options from the array', async () => {
		const { ctx } = loader([{ lists: [{ id: 4, title: 'News' }], pagination: { total: 1 } }]);
		expect(await loadOptions.getLists.call(ctx)).toEqual([{ name: 'News', value: 4 }]);
	});
});

describe('loadOptions', () => {
	it('sorts tags by name', async () => {
		const { ctx } = loader([
			{
				tags: {
					data: [
						{ id: 2, title: 'b' },
						{ id: 1, title: 'a' },
					],
				},
			},
		]);
		const out = await loadOptions.getTags.call(ctx);
		expect(out.map((o) => o.name)).toEqual(['a', 'b']);
	});

	it('labels companies by name', async () => {
		const { ctx } = loader([{ companies: { data: [{ id: 5, name: 'Acme' }] } }]);
		expect(await loadOptions.getCompanies.call(ctx)).toEqual([{ name: 'Acme', value: 5 }]);
	});

	it('maps custom fields to their slugs', async () => {
		const { ctx } = loader([
			{ fields: [{ label: 'Company Size', slug: 'company_size', type: 'number' }, { label: 'x' }] },
		]);
		const out = await loadOptions.getCustomFields.call(ctx);
		expect(out).toEqual([
			{ name: 'Company Size', value: 'company_size', description: 'Type: number' },
		]);
	});
});

describe('company choices', () => {
	it('reads categories from ajax-options', async () => {
		const { ctx, request } = loader([{ options: [{ id: 'Banking', title: 'Banking' }] }]);
		expect(await loadOptions.getCompanyCategories.call(ctx)).toEqual([
			{ name: 'Banking', value: 'Banking' },
		]);
		expect(qsOf(request.mock.calls[0])).toEqual({ option_key: 'company_industries' });
	});
});

describe('company dropdowns with the Companies module off', () => {
	it('say the module may be off on a 403', async () => {
		const request = vi.fn().mockResolvedValueOnce({
			statusCode: 403,
			body: { code: 'rest_forbidden', message: 'Sorry, you are not allowed to do that.' },
		});
		const partial: Partial<ILoadOptionsFunctions> = {
			getNode: () => node,
			helpers: {
				httpRequestWithAuthentication: request,
			} as unknown as ILoadOptionsFunctions['helpers'],
		};
		await expect(
			listSearch.searchCompanies.call(partial as ILoadOptionsFunctions),
		).rejects.toMatchObject({ description: expect.stringMatching(/Experimental Features/) });
	});
});
