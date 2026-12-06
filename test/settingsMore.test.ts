import type {
	IDataObject,
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	abandonedCartSettingsBody,
	auditLogItems,
	autoSubscribeBody,
	auditLogQuery,
	csvFile,
	doubleOptinBody,
	globalSettingsQuery,
	integrationBody,
	jsonBody,
	keyedItems,
	oldLogsBody,
	oldLogsQuery,
	wizardBody,
} from '../nodes/Fluentcrm/resources/setting/more';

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

describe('setting extras', () => {
	it('sends settings_keys as a PHP array', async () => {
		const { ctx } = context({ settingsKeys: ['email_settings', 'business_settings'] });
		const out = await globalSettingsQuery.call(ctx, { url: '' });
		expect(out.qs).toEqual({
			'settings_keys[0]': 'email_settings',
			'settings_keys[1]': 'business_settings',
		});
	});

	it('maps the wizard switches to yes and no', async () => {
		const { ctx } = context({ installFluentForms: true, optinEmail: '' });
		const out = await wizardBody.call(ctx, { url: '' });
		expect(out.body).toEqual({
			install_fluentform: 'yes',
			install_fluentcart: 'no',
			share_essentials: 'no',
		});
	});

	it('adds the list to double opt-in settings only when given', async () => {
		const settings = '{"email_subject":"S"}';
		const { ctx } = context({
			doubleOptinSettings: settings,
			doubleOptinListId: '7',
			listDoubleOptin: 'no',
		});
		expect((await doubleOptinBody.call(ctx, { url: '' })).body).toEqual({
			settings: { email_subject: 'S' },
			list_id: '7',
			global_double_optin: 'no',
		});
		const { ctx: site } = context({ doubleOptinSettings: settings });
		expect((await doubleOptinBody.call(site, { url: '' })).body).toEqual({
			settings: { email_subject: 'S' },
		});
	});

	it('rejects JSON that is not an object', async () => {
		const { ctx } = context({ complianceSettings: '[1]' });
		await expect(jsonBody('complianceSettings', 'Settings').call(ctx, { url: '' })).rejects.toThrow(
			"'Settings' isn't a JSON object",
		);
	});

	it('merges abandoned cart changes over the current settings', async () => {
		const { ctx, request } = context({ abandonedCartSettings: '{"lost_cart_days":5}' }, [
			ok({ settings: { enabled: 'no', lost_cart_days: 10 } }),
		]);
		const out = await abandonedCartSettingsBody.call(ctx, { url: '' });
		expect(request).toHaveBeenCalledTimes(1);
		expect(out.body).toEqual({ settings: { enabled: 'no', lost_cart_days: 5 } });
	});

	it('merges auto-subscribe groups over the current ones', async () => {
		const { ctx } = context({ autoSubscribeSettings: '{"comment_settings":{"status":"yes"}}' }, [
			ok({ registration_setting: { status: 'no' }, comment_settings: { status: 'no' } }),
		]);
		expect((await autoSubscribeBody.call(ctx, { url: '' })).body).toEqual({
			registration_setting: { status: 'no' },
			comment_settings: { status: 'yes' },
		});
	});

	it('sends old log choices in the query and the body', async () => {
		const { ctx } = context({ daysBefore: 30, selectedLogs: ['emails', 'system_logs'] });
		expect((await oldLogsQuery.call(ctx, { url: '' })).qs).toEqual({
			days_before: 30,
			'selected_logs[0]': 'emails',
			'selected_logs[1]': 'system_logs',
		});
		expect((await oldLogsBody.call(ctx, { url: '' })).body).toEqual({
			days_before: 30,
			selected_logs: ['emails', 'system_logs'],
		});
	});

	it('builds the integration body', async () => {
		const { ctx } = context({
			integrationProvider: 'woo',
			integrationAction: 'sync',
			integrationSettings: '{"a":1}',
		});
		expect((await integrationBody.call(ctx, { url: '' })).body).toEqual({
			a: 1,
			provider: 'woo',
			action: 'sync',
		});
	});

	it('keys map entries', async () => {
		const { ctx } = context({});
		const out = await keyedItems('integrations').call(
			ctx,
			items({ integrations: { woo: { title: 'W' } } }),
		);
		expect(out[0].json).toEqual({ key: 'woo', title: 'W' });
	});

	it('sends audit filters and clamps the page size', async () => {
		const { ctx } = context({
			operation: 'getAuditLogs',
			limit: 5,
			auditFilters: { dateFrom: '2026-12-01T00:00:00', severity: 2, source: ['admin'] },
		});
		expect((await auditLogQuery.call(ctx, { url: '' })).qs).toEqual({
			date_from: '2026-12-01',
			severity: 2,
			'source[0]': 'admin',
			per_page: 10,
		});
	});

	it('follows the audit log cursor for Return All', async () => {
		const { ctx, request } = context({ returnAll: true, auditFilters: {} }, [
			ok({ logs: [{ id: 3 }], has_more: false }),
		]);
		const out = await auditLogItems.call(
			ctx,
			items({ logs: [{ id: 5 }, { id: 4 }], has_more: true, next_cursor: 4 }),
		);
		expect(out.map((i) => i.json.id)).toEqual([5, 4, 3]);
		expect(request.mock.calls[0][1].qs).toEqual({ per_page: 100, cursor: 4 });
	});

	it('cuts the audit log to the limit', async () => {
		const { ctx } = context({ limit: 1, auditFilters: {} });
		const out = await auditLogItems.call(ctx, items({ logs: [{ id: 5 }, { id: 4 }] }));
		expect(out).toHaveLength(1);
	});

	it('returns the CSV as a binary file', async () => {
		const { ctx } = context({});
		const out = await csvFile('logs.csv').call(ctx, [], ok(Buffer.from('a,b')));
		expect(out[0].binary?.data).toMatchObject({ fileName: 'logs.csv', mimeType: 'text/csv' });
	});

	it('turns a JSON error into a node error', async () => {
		const { ctx } = context({});
		const response: IN8nHttpFullResponse = {
			statusCode: 422,
			headers: {},
			body: Buffer.from('{"message":"The audit log has not been turned on yet."}'),
		};
		await expect(csvFile('a.csv').call(ctx, [], response)).rejects.toThrow('not been turned on');
	});
});
