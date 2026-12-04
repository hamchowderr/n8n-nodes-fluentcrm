import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { Fluentcrm } from '../nodes/Fluentcrm/Fluentcrm.node';
import researchJson from '../docs/research/fluentcrm-operations.json';

interface ResearchOperation {
	m: string;
	p: string;
}

const research = researchJson as ResearchOperation[];

/** `/subscribers/{contactId}/notes/{noteId}` → `/subscribers/{}/notes/{}` */
const normalise = (path: string) => path.replace(/\{\w+\}/g, '{}');
const known = new Set(research.map((op) => `${op.m.toUpperCase()} ${normalise(op.p)}`));

const description = new Fluentcrm().description;
const operations = description.properties.filter(
	(property): property is INodeProperties => property.name === 'operation',
);

const rows = operations.flatMap((property) =>
	(property.options as INodePropertyOptions[]).map((option) => ({
		resource: String(property.displayOptions?.show?.resource?.[0]),
		operation: String(option.value),
		option,
	})),
);

describe('every operation calls a documented FluentCRM endpoint', () => {
	it.each(rows.map((row) => [`${row.resource}.${row.operation}`, row]))('%s', (_name, row) => {
		const request = row.option.routing?.request;
		expect(request?.method).toBeTruthy();
		const url = String(request?.url);
		// An expression URL picks one of several documented paths; check each one.
		const paths = url.startsWith('=') ? Array.from(url.matchAll(/'(\/[^']+)'/g), (m) => m[1]) : [url];
		expect(paths.length).toBeGreaterThan(0);
		for (const path of paths) {
			expect(known.has(`${String(request?.method)} ${normalise(path)}`)).toBe(true);
		}
	});
});

describe('operation copy follows the n8n UX guidelines', () => {
	it.each(rows.map((row) => [`${row.resource}.${row.operation}`, row]))('%s', (_name, row) => {
		const { option } = row;
		expect(option.action).toMatch(/^[A-Z][a-z]/);
		expect(option.action).not.toMatch(/\b(a|an|the)\b/);
		if (row.operation === 'getAll') expect(option.action).toMatch(/^Get many /);
	});

	it('marks every Pro operation in its description', () => {
		for (const row of rows.filter((r) => r.resource === 'sequence' || r.resource === 'sequenceEmail')) {
			expect(row.option.description).toMatch(/^Requires FluentCRM Pro\./);
		}
	});
});

describe('node description', () => {
	it('is usable as a tool and has a subtitle', () => {
		expect(description.usableAsTool).toBe(true);
		expect(description.subtitle).toBeTruthy();
	});

	it('never sends a base URL of its own (the credential builds it)', () => {
		expect(description.requestDefaults?.baseURL).toBeUndefined();
	});
});
