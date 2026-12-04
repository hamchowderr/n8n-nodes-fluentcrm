import type { IDataObject, IExecuteSingleFunctions, INode } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	applyTemplateFields,
	bulkDeleteTemplatesBody,
	createTemplateBody,
	savedTemplate,
	updateTemplateBody,
	withTemplateId,
} from '../nodes/Fluentcrm/resources/template';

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
			httpRequestWithAuthentication: request,
		} as unknown as IExecuteSingleFunctions['helpers'],
	};
	return { ctx: partial as IExecuteSingleFunctions, request };
}

const rl = (value: string) => ({ __rl: true, mode: 'id', value });
const urlOf = (call: unknown[]) => String((call[1] as IDataObject).url);
const current = {
	post_title: 'Old',
	email_subject: 'Subject',
	post_content: '<p>x</p>',
	design_template: 'simple',
};

describe('applyTemplateFields', () => {
	it('maps node fields to FluentCRM keys and skips empty ones', () => {
		expect(applyTemplateFields(current, { name: 'New', subject: '', design: 'plain' })).toEqual({
			...current,
			post_title: 'New',
			design_template: 'plain',
		});
	});
});

describe('createTemplateBody', () => {
	it('sends the template under template with the simple design by default', async () => {
		const { ctx } = context({
			name: 'Welcome',
			subject: 'Hi',
			body: '<p>Hi</p>',
			additionalFields: { preheader: 'pre' },
		});
		const out = await createTemplateBody.call(ctx, { url: '/templates', method: 'POST' });
		expect(out.body).toEqual({
			template: {
				design_template: 'simple',
				edit_type: 'html',
				post_title: 'Welcome',
				email_subject: 'Hi',
				post_content: '<p>Hi</p>',
				post_excerpt: 'pre',
			},
		});
	});
});

describe('updateTemplateBody', () => {
	it('keeps the current subject and body when only the name changes', async () => {
		const { ctx, request } = context(
			{ templateId: rl('7'), updateFields: { name: 'New' } },
			[{ statusCode: 200, body: { template: current } }],
		);
		const out = await updateTemplateBody.call(ctx, { url: '/templates/7', method: 'PUT' });
		expect(urlOf(request.mock.calls[0])).toContain('/templates/7');
		expect(out.body).toEqual({ template: { ...current, post_title: 'New' } });
	});
});

describe('postReceive', () => {
	it('savedTemplate reads the template back by template_id', async () => {
		const { ctx, request } = context({}, [{ statusCode: 200, body: { template: current } }]);
		const out = await savedTemplate.call(ctx, [{ json: { template_id: '9', message: 'ok' } }]);
		expect(urlOf(request.mock.calls[0])).toContain('/templates/9');
		expect(out).toEqual([{ json: { id: 9, ...current } }]);
	});

	it('withTemplateId adds the ID to Get', async () => {
		const { ctx } = context({ templateId: rl('4') });
		const out = await withTemplateId.call(ctx, [{ json: current }]);
		expect(out[0].json.id).toBe(4);
	});
});

describe('bulkDeleteTemplatesBody', () => {
	it('sends delete_templates with the IDs', async () => {
		const { ctx } = context({ templateIds: '3, 5' });
		const out = await bulkDeleteTemplatesBody.call(ctx, {
			url: '/templates/do-bulk-action',
			method: 'POST',
		});
		expect(out.body).toEqual({ template_ids: [3, 5], action_name: 'delete_templates' });
	});
});
