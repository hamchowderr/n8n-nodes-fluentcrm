import type {
	IDataObject,
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	contactCsvBody,
	csvImportAllPages,
	csvUploadBody,
	entryItems,
	migratorBody,
	migratorQuery,
	phpQuery,
} from '../nodes/Fluentcrm/resources/import';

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
			assertBinaryData: vi.fn(() => ({ data: '', mimeType: 'text/csv', fileName: 'a.csv' })),
			getBinaryDataBuffer: vi.fn(async () => Buffer.from('Email\nx@example.com')),
			prepareBinaryData: vi.fn(async (data: unknown, fileName?: string, mimeType?: string) => ({
				data: 'x',
				fileName,
				mimeType,
			})),
		} as unknown as IExecuteSingleFunctions['helpers'],
	};
	return { ctx: partial as IExecuteSingleFunctions, request };
}

const items = (json: IDataObject): INodeExecutionData[] => [{ json }];
const ok = (body: unknown): IN8nHttpFullResponse => ({ statusCode: 200, headers: {}, body });

describe('import resource', () => {
	it('flattens nested values into PHP query keys', () => {
		expect(phpQuery({ summary: 'yes', config: { roles: ['a', 'b'] } })).toEqual({
			summary: 'yes',
			'config[roles][0]': 'a',
			'config[roles][1]': 'b',
		});
	});

	it('sends the CSV as multipart form data without the JSON content type', async () => {
		const { ctx } = context({ binaryPropertyName: 'data', delimiter: 'comma', csvType: 'contact' });
		const out = await csvUploadBody.call(ctx, {
			url: '',
			headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		});
		expect(out.body).toBeInstanceOf(FormData);
		const form = out.body as FormData;
		expect(form.get('delimiter')).toBe('comma');
		expect(form.get('type')).toBe('contact');
		expect((form.get('file') as File).name).toBe('a.csv');
		expect(out.headers).toEqual({ Accept: 'application/json' });
	});

	it('builds a contact import page', () => {
		const { ctx } = context({
			csvFile: 'f.csv',
			columnMap: '[{"csv":"Email","table":"email"}]',
			lists: ['6'],
			status: 'pending',
			csvImportOptions: { existing_only: true, import_silently: true },
		});
		expect(contactCsvBody.call(ctx, 2)).toEqual({
			file: 'f.csv',
			map: [{ csv: 'Email', table: 'email' }],
			tags: [],
			lists: ['6'],
			new_status: 'pending',
			update: 'true',
			double_optin_email: 'no',
			import_silently: 'yes',
			force_update_status: 'no',
			existing_only: 'yes',
			keep_existing_data: 'no',
			delimiter: 'comma',
			importing_page: 2,
		});
	});

	it('rejects an empty column map', () => {
		const { ctx } = context({ csvFile: 'f.csv', columnMap: '[]' });
		expect(() => contactCsvBody.call(ctx, 1)).toThrow("'Column Map' is empty");
	});

	it('walks every page and adds up the counts', async () => {
		const { ctx, request } = context(
			{
				operation: 'importContactCsv',
				csvFile: 'f.csv',
				columnMap: '[{"csv":"E","table":"email"}]',
			},
			[ok({ total: 150, inserted: 50, updated: 0, skipped: 0, has_more: false, completed: 150 })],
		);
		const out = await csvImportAllPages.call(
			ctx,
			items({ total: 150, inserted: 90, updated: 10, skipped: 0, has_more: true }),
		);
		expect(out[0].json).toMatchObject({
			total: 150,
			pages: 2,
			inserted: 140,
			updated: 10,
			completed: 150,
		});
		expect(request.mock.calls[0][1].body.importing_page).toBe(2);
		expect(request.mock.calls[0][1].url).toBe('/import/csv-import');
	});

	it('sends migrator details in the body, and in the query for the GET route', async () => {
		const params = {
			operation: 'getMigratorSummary',
			migrator: 'mailchimp',
			migratorCredential: '{"api_key":"test-key-000"}',
			migratorSettings: '{"map_settings":{"list_id":"a1"}}',
		};
		const { ctx } = context(params);
		expect((await migratorBody.call(ctx, { url: '' })).body).toEqual({
			driver: 'mailchimp',
			credential: { api_key: 'test-key-000' },
			map_settings: { list_id: 'a1' },
		});
		const { ctx: get } = context({ ...params, operation: 'getMigratorMappings' });
		expect((await migratorQuery.call(get, { url: '' })).qs).toEqual({
			driver: 'mailchimp',
			'credential[api_key]': 'test-key-000',
		});
	});

	it('turns keyed maps and lists into items', async () => {
		const { ctx } = context({});
		const keyed = await entryItems('drivers').call(
			ctx,
			items({ drivers: { csv: { label: 'CSV' } } }),
		);
		expect(keyed[0].json).toEqual({ key: 'csv', label: 'CSV' });
		const listed = await entryItems('drivers').call(ctx, items({ drivers: [{ id: 1 }] }));
		expect(listed[0].json).toEqual({ id: 1 });
	});
});
