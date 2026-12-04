import type { IDataObject, IExecuteSingleFunctions, INode } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	addField,
	buildField,
	createFieldBody,
	deleteFieldBody,
	fieldItems,
	optionList,
	removeField,
	replaceField,
	savedField,
	slugify,
	updateFieldBody,
} from '../nodes/Fluentcrm/resources/customField';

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
	const getNodeParameter = (name: string, fallback?: unknown) =>
		name in parameters ? parameters[name] : fallback;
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

const existing: IDataObject[] = [
	{ field_key: 'text', type: 'text', label: 'Text', slug: 'a_text', group: 'Default' },
	{
		field_key: 'single-select',
		type: 'select-one',
		label: 'Choice',
		slug: 'a_choice',
		options: ['A', 'B'],
		group: 'Default',
	},
];
const URL = '/custom-fields/contacts';

describe('field helpers', () => {
	it('slugify builds a snake_case slug', () => {
		expect(slugify(' Membership Level! ')).toBe('membership_level');
	});

	it('optionList splits commas and drops empties', () => {
		expect(optionList('Bronze, Silver,, Gold ')).toEqual(['Bronze', 'Silver', 'Gold']);
		expect(optionList(['x', ' y '])).toEqual(['x', 'y']);
	});

	it('buildField stores selects as select-one / select-multi with the UI key', () => {
		expect(buildField({ label: 'L', slug: 'l', type: 'multi-select', options: 'a,b' })).toEqual({
			label: 'L',
			slug: 'l',
			field_key: 'multi-select',
			type: 'select-multi',
			group: 'Default',
			options: ['a', 'b'],
		});
	});

	it('buildField drops options for a type without choices', () => {
		const out = buildField({ type: 'text' }, existing[1]);
		expect(out.type).toBe('text');
		expect(out.options).toBeUndefined();
		expect(out.label).toBe('Choice');
	});

	it('addField refuses a slug already used', () => {
		expect(() => addField(existing, { slug: 'a_text' })).toThrow('already exists');
	});

	it('replaceField and removeField keep the other fields untouched', () => {
		const replaced = replaceField(existing, 'a_choice', (f) => ({ ...f, label: 'New' }));
		expect(replaced[0]).toBe(existing[0]);
		expect(replaced[1].label).toBe('New');
		expect(removeField(existing, 'a_text')).toEqual([existing[1]]);
		expect(() => removeField(existing, 'nope')).toThrow('No custom field');
	});
});

describe('createFieldBody', () => {
	it('reads the current set and appends the new field', async () => {
		const { ctx, request } = context(
			{
				label: 'Membership Level',
				fieldType: 'single-select',
				fieldOptions: 'Bronze, Gold',
				additionalFields: {},
			},
			[{ statusCode: 200, body: { fields: existing } }],
		);
		const out = await createFieldBody.call(ctx, { url: URL, method: 'PUT' });
		expect(String((request.mock.calls[0][1] as IDataObject).url)).toContain(URL);
		const fields = (out.body as IDataObject).fields as IDataObject[];
		expect(fields.slice(0, 2)).toEqual(existing);
		expect(fields[2]).toMatchObject({
			slug: 'membership_level',
			field_key: 'single-select',
			type: 'select-one',
			options: ['Bronze', 'Gold'],
		});
	});

	it('stops when the slug is taken', async () => {
		const { ctx } = context(
			{ label: 'Text', fieldType: 'text', additionalFields: { slug: 'a_text' } },
			[{ statusCode: 200, body: { fields: existing } }],
		);
		await expect(createFieldBody.call(ctx, { url: URL, method: 'PUT' })).rejects.toThrow(
			'already exists',
		);
	});
});

describe('updateFieldBody', () => {
	it('changes only the chosen field', async () => {
		const { ctx } = context(
			{ fieldSlug: 'a_choice', updateFields: { fieldOptions: 'A, B, C' } },
			[{ statusCode: 200, body: { fields: existing } }],
		);
		const out = await updateFieldBody.call(ctx, { url: URL, method: 'PUT' });
		const fields = (out.body as IDataObject).fields as IDataObject[];
		expect(fields[0]).toEqual(existing[0]);
		expect(fields[1]).toEqual({ ...existing[1], options: ['A', 'B', 'C'] });
	});
});

describe('deleteFieldBody', () => {
	it('sends the set without the chosen field', async () => {
		const { ctx } = context({ fieldSlug: 'a_text' }, [
			{ statusCode: 200, body: { fields: existing } },
		]);
		const out = await deleteFieldBody.call(ctx, { url: URL, method: 'PUT' });
		expect((out.body as IDataObject).fields).toEqual([existing[1]]);
	});
});

describe('postReceive', () => {
	it('savedField returns the saved field', async () => {
		const { ctx } = context({ operation: 'update', fieldSlug: 'a_choice' });
		const out = await savedField.call(ctx, [{ json: { fields: existing } }]);
		expect(out).toEqual([{ json: existing[1] }]);
	});

	it('fieldItems returns one item per field, cut to the limit', async () => {
		const { ctx } = context({ returnAll: false, limit: 1 });
		const out = await fieldItems.call(ctx, [{ json: { fields: existing } }]);
		expect(out).toEqual([{ json: existing[0] }]);
	});
});
