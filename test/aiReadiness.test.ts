import type {
	IDataObject,
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INodeExecutionData,
	INodeProperties,
	INodePropertyOptions,
	PostReceiveAction,
} from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { Fluentcrm } from '../nodes/Fluentcrm/Fluentcrm.node';
import { FluentcrmTrigger } from '../nodes/FluentcrmTrigger/FluentcrmTrigger.node';

const description = new Fluentcrm().description;
const operationProps = description.properties.filter(
	(property): property is INodeProperties => property.name === 'operation',
);

const operations = operationProps.flatMap((property) =>
	(property.options as INodePropertyOptions[]).map((option) => ({
		resource: String(property.displayOptions?.show?.resource?.[0]),
		option,
	})),
);

const words = (text: string) => text.toLowerCase().replace(/[^a-z]/g, '');

/** Operations whose records have more than 10 fields, so they offer 'Output'. */
const SIMPLIFIED: Record<string, string[]> = {
	automation: [
		'changeTrigger',
		'clone',
		'create',
		'get',
		'getAll',
		'getContactAutomations',
		'getContacts',
		'import',
		'setStatus',
		'updateTitle',
	],
	campaign: [
		'create',
		'createAndSend',
		'duplicate',
		'get',
		'getAll',
		'getEmails',
		'pause',
		'resume',
		'schedule',
		'update',
	],
	company: ['create', 'get', 'getAll', 'update'],
	companyNote: ['getAll'],
	contact: [
		'addTags',
		'addToLists',
		'create',
		'get',
		'getAll',
		'removeFromLists',
		'removeTags',
		'search',
		'update',
		'upsert',
	],
	contactNote: ['getAll'],
	sequence: ['create', 'duplicate', 'get', 'getAll', 'update'],
	sequenceEmail: ['get', 'getAll'],
	template: ['getAll'],
};

function shown(name: string, resource: string, operation: string): INodeProperties | undefined {
	return description.properties.find(
		(property) =>
			property.name === name &&
			property.displayOptions?.show?.resource?.includes(resource) &&
			property.displayOptions?.show?.operation?.includes(operation),
	);
}

function context(parameters: IDataObject): IExecuteSingleFunctions {
	const ctx: Partial<IExecuteSingleFunctions> = {
		getNodeParameter: ((name: string, fallback?: unknown) =>
			name in parameters ? parameters[name] : fallback) as IExecuteSingleFunctions['getNodeParameter'],
		getItemIndex: () => 0,
		helpers: {
			// Create or Update reads the saved contact back.
			httpRequestWithAuthentication: async () => ({
				statusCode: 200,
				headers: {},
				body: { subscriber: wideRecord() },
			}),
		} as unknown as IExecuteSingleFunctions['helpers'],
		getNode: () => ({
			id: 'node-1',
			name: 'FluentCRM',
			type: 'n8n-nodes-fluentcrm.fluentcrm',
			typeVersion: 1,
			position: [0, 0],
			parameters: {},
		}),
	};
	return ctx as IExecuteSingleFunctions;
}

async function runPostReceive(
	resource: string,
	operation: string,
	body: IDataObject,
	parameters: IDataObject,
): Promise<INodeExecutionData[]> {
	const option = operations.find(
		(entry) => entry.resource === resource && entry.option.value === operation,
	)?.option;
	const steps = (option?.routing?.output?.postReceive ?? []) as PostReceiveAction[];
	const response: IN8nHttpFullResponse = { body, headers: {}, statusCode: 200 };
	let items: INodeExecutionData[] = [{ json: body }];
	for (const step of steps) {
		if (typeof step !== 'function') continue;
		items = await step.call(context(parameters), items, response);
	}
	return items;
}

const wideRecord = (extra: IDataObject = {}): IDataObject => {
	const record: IDataObject = { id: 7, email: 'nathan@example.com', title: 'Example' };
	for (let index = 0; index < 30; index++) record[`noise_${index}`] = index;
	return { ...record, ...extra };
};

describe('AI tool readiness', () => {
	it('the action node is usable as a tool and the trigger is not', () => {
		expect(description.usableAsTool).toBe(true);
		expect(new FluentcrmTrigger().description.usableAsTool).toBeUndefined();
	});

	it.each(operations.map((entry) => [`${entry.resource}.${entry.option.value}`, entry.option]))(
		'%s has an action and a description that differs from its name',
		(_label, option) => {
			const { name, action, description: text } = option as INodePropertyOptions;
			expect(action).toBeTruthy();
			expect(text).toBeTruthy();
			expect(words(String(text))).not.toBe(words(name));
		},
	);

	it('every required field and every choice field has a description', () => {
		const missing: string[] = [];
		const walk = (properties: INodeProperties[], path: string) => {
			for (const property of properties) {
				if (['notice', 'hidden'].includes(property.type)) continue;
				if (['operation', 'resource'].includes(property.name)) continue;
				const needsText =
					property.required === true || ['options', 'multiOptions'].includes(property.type);
				if (needsText && !property.description) missing.push(`${path}${property.name}`);
				if (property.type === 'collection') {
					walk(property.options as INodeProperties[], `${path}${property.name}.`);
				}
			}
		};
		walk(description.properties, '');
		expect(missing).toEqual([]);
	});

	it.each(
		Object.entries(SIMPLIFIED).flatMap(([resource, ops]) => ops.map((op) => [resource, op])),
	)('%s.%s offers Output with Selected Fields', (resource, operation) => {
		const output = shown('output', resource, operation);
		expect(output?.default).toBe('simplified');
		expect((output?.options as INodePropertyOptions[]).map((option) => option.value)).toEqual([
			'simplified',
			'raw',
			'selected',
		]);
		const fields = shown('fields', resource, operation);
		expect(fields?.displayOptions?.show?.output).toEqual(['selected']);
		expect((fields?.options as INodePropertyOptions[]).length).toBeGreaterThan(10);
	});

	it('Simplified keeps the action of Create or Update', async () => {
		const items = await runPostReceive(
			'contact',
			'upsert',
			{ created: [wideRecord()], updated: [], invalids: [] },
			{ output: 'simplified', email: 'nathan@example.com' },
		);
		expect(items[0].json.action).toBe('created');
		expect(items[0].json.email).toBe('nathan@example.com');
		expect(Object.keys(items[0].json).length).toBeLessThanOrEqual(11);
	});

	it('Simplified keeps the message of Schedule', async () => {
		const items = await runPostReceive(
			'campaign',
			'schedule',
			{ campaign: wideRecord(), message: 'Scheduled' },
			{ output: 'simplified' },
		);
		expect(items[0].json).toMatchObject({ id: 7, message: 'Scheduled' });
		expect(Object.keys(items[0].json).length).toBeLessThanOrEqual(11);
	});

	it('Simplified trims each contact found by Search', async () => {
		const items = await runPostReceive(
			'contact',
			'search',
			{ contacts: [wideRecord(), wideRecord({ id: 8 })] },
			{ output: 'simplified' },
		);
		expect(items).toHaveLength(2);
		for (const item of items) expect(Object.keys(item.json).length).toBeLessThanOrEqual(10);
	});

	it('Raw returns the whole record', async () => {
		const items = await runPostReceive(
			'contact',
			'search',
			{ contacts: [wideRecord()] },
			{ output: 'raw' },
		);
		expect(items[0].json).toHaveProperty('noise_0');
	});

	it('Selected Fields keeps the ID, the chosen fields and the action', async () => {
		const items = await runPostReceive(
			'contact',
			'upsert',
			{ created: [wideRecord()], updated: [], invalids: [] },
			{ output: 'selected', fields: ['noise_3'], email: 'nathan@example.com' },
		);
		expect(items[0].json).toEqual({ id: 7, action: 'created', noise_3: 3 });
	});
});
