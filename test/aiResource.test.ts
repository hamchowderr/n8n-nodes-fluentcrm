import type { IDataObject, IExecuteSingleFunctions, INode } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { aiFields, aiSettingsBody, emailBodyRequest } from '../nodes/Fluentcrm/resources/ai';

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

describe('AI resource', () => {
	it('sends the provider settings, with the switch only on Update Settings', async () => {
		const { ctx } = context({
			operation: 'updateSettings',
			aiProvider: 'claude',
			aiApiKey: 'test-key-000',
			aiModel: 'auto',
			aiEnabled: false,
			aiCustomPrompt: 'Be brief',
		});
		expect((await aiSettingsBody.call(ctx, { url: '' })).body).toEqual({
			settings: {
				provider: 'claude',
				api_key: 'test-key-000',
				model: 'auto',
				is_enabled: 'no',
				custom_prompt: 'Be brief',
			},
		});
		const { ctx: models } = context({
			operation: 'getModels',
			aiProvider: 'gemini',
			aiApiKey: 'k',
		});
		expect((await aiSettingsBody.call(models, { url: '' })).body).toEqual({
			settings: { provider: 'gemini', api_key: 'k' },
		});
	});

	it('builds the email body request from the set options only', async () => {
		const { ctx } = context({
			emailPrompt: 'Webinar',
			emailBodyOptions: { tone: 'friendly', context: '{"output_format":"html"}' },
		});
		expect((await emailBodyRequest.call(ctx, { url: '' })).body).toEqual({
			prompt: 'Webinar',
			tone: 'friendly',
			context: { output_format: 'html' },
		});
	});

	it('maps the contact summary mode to generate and regenerate', async () => {
		const field = aiFields.find((f) => f.name === 'summaryMode');
		const preSend = field?.routing?.send?.preSend?.[0];
		expect(preSend).toBeDefined();
		const { ctx } = context({ summaryMode: 'regenerate' });
		const out = await preSend!.call(ctx, { url: '', body: { subscriber_id: 3 } });
		expect(out.body).toEqual({ subscriber_id: 3, generate: 'yes', regenerate: 'yes' });
		const { ctx: cached } = context({ summaryMode: 'cached' });
		expect((await preSend!.call(cached, { url: '', body: {} })).body).toEqual({});
	});
});
