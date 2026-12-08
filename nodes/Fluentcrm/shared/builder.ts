import type {
	IDataObject,
	IDisplayOptions,
	IExecuteSingleFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	INodeProperties,
	INodePropertyOptions,
	PostReceiveAction,
	PreSendAction,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	applyLimit,
	applyLimitFromV2,
	getManyFields,
	localLimitFields,
	operationRouting,
	type PagerSpec,
} from './routing';
import { FROM_V2, V1_ONLY, nodeVersion } from './versioning';

/**
 * A small table builder for operations whose request is a flat mapping of
 * parameters to query or body keys. Each operation lists its fields; fields
 * with the same name and definition across operations become one property
 * shown for all of them.
 */

export type FieldType = 'string' | 'number' | 'boolean' | 'json' | 'options' | 'dateTime';

export interface FieldSpec {
	/** n8n parameter name (camelCase). Path tokens `{name}` use it too. */
	name: string;
	displayName: string;
	type: FieldType;
	description: string;
	/** Where the value goes. Default 'body'. 'path' fields only fill a `{name}` token; 'none' fields are read by a custom preSend. */
	in?: 'body' | 'query' | 'path' | 'none';
	/** FluentCRM's key. Default: the parameter name. Dots nest (`manager.email`). */
	key?: string;
	required?: boolean;
	default?: string | number | boolean;
	options?: Array<{ name: string; value: string | number }>;
	placeholder?: string;
	/** For 'json': the value must be an array instead of an object. */
	jsonArray?: boolean;
	/** For 'string': a comma-separated list sent as an array. */
	list?: boolean;
	/** For 'dateTime': send only the date, `Y-m-d`. */
	dateOnly?: boolean;
	/** For 'string': a multi-line box. */
	rows?: number;
	/** Send the value even when empty (an empty string, 0 or false). */
	sendEmpty?: boolean;
	/** Show the field only when these other parameters have these values. */
	showWhen?: Record<string, Array<string | number | boolean>>;
	/** In `options`: a top-level field on node version 1, moved into the collection on version 2. */
	moved?: boolean;
	/** In `options`: kept only on node version 1 (version 2 replaced it, e.g. by 'Limit'). */
	v1Only?: boolean;
}

export interface BuiltOperation {
	value: string;
	name: string;
	action: string;
	description: string;
	method: IHttpRequestMethods;
	path: string;
	pro?: boolean;
	fields?: FieldSpec[];
	/** Optional fields, shown in an 'Options' collection. */
	options?: FieldSpec[];
	/** Fixed body values merged in before the fields. */
	fixedBody?: IDataObject;
	/** Fixed query values. */
	fixedQuery?: IDataObject;
	/** Wrap the whole body under this key, e.g. `{ settings: {...} }`. */
	bodyWrap?: string;
	rootProperty?: string;
	deleted?: boolean;
	/** 'paged': Return All/Limit with page/per_page. 'local': one answer, cut locally. */
	list?: 'paged' | 'local';
	/** Return All/Limit for a route that pages its own way (offset, cursor, small pages). */
	pager?: PagerSpec;
	/** Return All and Limit only from node version 2 (version 1 kept its own paging options). */
	listFromV2?: boolean;
	/** A 'Limit' (no Return All) for a route that can't page: its size key and largest size. */
	cap?: { sizeKey: string; max: number };
	hint?: string;
	module?: string;
	simplifyFields?: string[];
	preSend?: PreSendAction[];
	/** preSend steps that run before the field mapping (e.g. a read for merging). */
	postReceive?: PostReceiveAction[];
}

function setPath(target: IDataObject, key: string, value: unknown): void {
	const parts = key.split('.');
	let node = target;
	for (const part of parts.slice(0, -1)) {
		if (typeof node[part] !== 'object' || node[part] === null) node[part] = {};
		node = node[part] as IDataObject;
	}
	node[parts[parts.length - 1]] = value as IDataObject[keyof IDataObject];
}

function parseJsonValue(
	context: IExecuteSingleFunctions,
	field: FieldSpec,
	raw: unknown,
): IDataObject | IDataObject[] {
	let value: unknown = raw;
	if (typeof raw === 'string') {
		try {
			value = JSON.parse(raw.trim() === '' ? (field.jsonArray ? '[]' : '{}') : raw);
		} catch {
			value = undefined;
		}
	}
	const ok = field.jsonArray
		? Array.isArray(value)
		: !!value && typeof value === 'object' && !Array.isArray(value);
	if (!ok) {
		throw new NodeOperationError(
			context.getNode(),
			`'${field.displayName}' isn't a JSON ${field.jsonArray ? 'array' : 'object'}`,
			{
				description: `Give a JSON ${field.jsonArray ? 'array' : 'object'} in '${field.displayName}'.`,
			},
		);
	}
	return value as IDataObject | IDataObject[];
}

/** The parameter's default: the field's own, else the empty value of its type. */
function defaultOf(field: FieldSpec): string | number | boolean {
	if (field.default !== undefined) return field.default;
	if (field.type === 'boolean') return false;
	if (field.type === 'number') return 0;
	if (field.type === 'json') return field.jsonArray ? '[]' : '{}';
	return '';
}

function isEmpty(value: unknown): boolean {
	return (
		value === undefined ||
		value === null ||
		value === '' ||
		(Array.isArray(value) && value.length === 0) ||
		(typeof value === 'object' &&
			!Array.isArray(value) &&
			Object.keys(value as object).length === 0)
	);
}

function convert(context: IExecuteSingleFunctions, field: FieldSpec, raw: unknown): unknown {
	if (field.type === 'json') return parseJsonValue(context, field, raw);
	if (field.type === 'dateTime' && field.dateOnly) return raw ? String(raw).slice(0, 10) : raw;
	if (field.type === 'string' && field.list) {
		return String(raw ?? '')
			.split(',')
			.map((part) => part.trim())
			.filter((part) => part !== '');
	}
	return raw;
}

/** preSend: maps the operation's fields into the body and query string. */
export function mapFields(op: BuiltOperation): PreSendAction {
	return async function (
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const body: IDataObject = {
			...((requestOptions.body as IDataObject) ?? {}),
			...(op.fixedBody ?? {}),
		};
		const qs: IDataObject = {
			...((requestOptions.qs as IDataObject) ?? {}),
			...(op.fixedQuery ?? {}),
		};
		const place = (field: FieldSpec, raw: unknown) => {
			if (field.in === 'path' || field.in === 'none') return;
			if (raw === undefined) return;
			const value = convert(this, field, raw);
			const alwaysSent = field.type === 'boolean' || field.type === 'number' || field.sendEmpty;
			if (!alwaysSent && isEmpty(value)) return;
			setPath(field.in === 'query' ? qs : body, field.key ?? field.name, value);
		};
		for (const field of op.fields ?? []) {
			place(field, this.getNodeParameter(field.name, defaultOf(field)));
		}
		const optionValues = (
			op.options?.length ? (this.getNodeParameter(`${op.value}Options`, {}) as IDataObject) : {}
		) as IDataObject;
		const v1 = nodeVersion(this) < 2;
		for (const field of op.options ?? []) {
			if (field.v1Only && !v1) continue;
			if (field.moved && v1) place(field, this.getNodeParameter(field.name, defaultOf(field)));
			else if (optionValues[field.name] !== undefined) place(field, optionValues[field.name]);
		}
		const finalBody = op.bodyWrap ? { [op.bodyWrap]: body } : body;
		const result: IHttpRequestOptions = { ...requestOptions, qs };
		if (op.method !== 'GET' && (Object.keys(body).length > 0 || op.bodyWrap))
			result.body = finalBody;
		return result;
	};
}

type Show = NonNullable<IDisplayOptions['show']>;

function toProperty(field: FieldSpec, show: Show): INodeProperties {
	const typeMap: Record<FieldType, INodeProperties['type']> = {
		string: 'string',
		number: 'number',
		boolean: 'boolean',
		json: 'json',
		options: 'options',
		dateTime: 'dateTime',
	};
	const property: INodeProperties = {
		displayName: field.displayName,
		name: field.name,
		type: typeMap[field.type],
		default: defaultOf(field),
		description: field.description,
		displayOptions: { show: { ...show, ...(field.showWhen ?? {}) } },
	};
	if (field.required) property.required = true;
	if (field.options) property.options = field.options;
	if (field.placeholder) property.placeholder = field.placeholder;
	if (field.rows) property.typeOptions = { rows: field.rows };
	return property;
}

function sameDefinition(a: FieldSpec, b: FieldSpec): boolean {
	const strip = (field: FieldSpec) => JSON.stringify({ ...field, in: undefined, key: undefined });
	return strip(a) === strip(b);
}

/** postReceive: a bare JSON array answer becomes one item per entry. */
export const splitArrays: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
	items,
) {
	return items.flatMap((item) =>
		Array.isArray(item.json) ? (item.json as IDataObject[]).map((json) => ({ json })) : [item],
	);
};

function optionsCollection(name: string, options: INodeProperties[], show: Show): INodeProperties {
	return {
		displayName: 'Options',
		name,
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show },
		options: options
			.map((property) => {
				delete property.displayOptions;
				delete property.required;
				return property;
			})
			.sort((a, b) => a.displayName.localeCompare(b.displayName)),
	};
}

/** Builds a resource's operation options and fields from the table. */
export function buildResource(
	resource: string,
	ops: BuiltOperation[],
): { operations: INodePropertyOptions[]; fields: INodeProperties[] } {
	const operations: INodePropertyOptions[] = [];
	const merged: Array<{ field: FieldSpec; ops: string[] }> = [];
	const extra: INodeProperties[] = [];
	for (const op of ops) {
		const postReceive = [...(op.postReceive ?? [])];
		if (op.list === 'local')
			postReceive.push(splitArrays, op.listFromV2 ? applyLimitFromV2 : applyLimit);
		operations.push({
			name: op.name,
			value: op.value,
			action: op.action,
			description: op.pro ? `Requires FluentCRM Pro. ${op.description}` : op.description,
			routing: operationRouting({
				method: op.method,
				path: op.path,
				pro: op.pro,
				module: op.module,
				hint: op.hint,
				rootProperty: op.rootProperty,
				deleted: op.deleted,
				simplifyFields: op.simplifyFields,
				pager: op.pager && op.listFromV2 ? { ...op.pager, fromV2: true } : op.pager,
				preSend: [mapFields(op), ...(op.preSend ?? [])],
				postReceive,
			}),
		});
		for (const field of op.fields ?? []) {
			const found = merged.find(
				(entry) => entry.field.name === field.name && sameDefinition(entry.field, field),
			);
			if (found) found.ops.push(op.value);
			else {
				if (merged.some((entry) => entry.field.name === field.name)) {
					throw new Error(
						`builder: field '${field.name}' defined twice differently (${resource}.${op.value})`,
					);
				}
				merged.push({ field, ops: [op.value] });
			}
		}
		const show: Show = { resource: [resource], operation: [op.value] };
		if (op.cap) {
			extra.push({
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: op.cap.max },
				default: 50,
				description: 'Max number of results to return',
				displayOptions: { show: { ...show, ...FROM_V2 } },
				routing: { send: { type: 'query', property: op.cap.sizeKey } },
			});
		}
		if (op.list === 'paged') extra.push(...getManyFields(show));
		if (op.list === 'local' || op.pager) {
			extra.push(...localLimitFields(op.listFromV2 ? { ...show, ...FROM_V2 } : show));
		}
		if (op.options?.length) {
			const entries = (list: FieldSpec[]) => list.map((field) => toProperty(field, {}));
			const moved = op.options.filter((field) => field.moved);
			const v1Only = op.options.filter((field) => field.v1Only);
			if (moved.length || v1Only.length) {
				const v1Entries = entries(op.options.filter((field) => !field.moved));
				const v2Entries = entries(op.options.filter((field) => !field.v1Only));
				extra.push(...moved.map((field) => toProperty(field, { ...show, ...V1_ONLY })));
				if (v1Entries.length)
					extra.push(optionsCollection(`${op.value}Options`, v1Entries, { ...show, ...V1_ONLY }));
				if (v2Entries.length)
					extra.push(optionsCollection(`${op.value}Options`, v2Entries, { ...show, ...FROM_V2 }));
			} else {
				extra.push(optionsCollection(`${op.value}Options`, entries(op.options), show));
			}
		}
	}
	const fields = merged.map(({ field, ops: names }) =>
		toProperty(field, { resource: [resource], operation: names }),
	);
	return { operations, fields: [...fields, ...extra] };
}

/** postReceive factory: the value at `key` (object map) → one item per entry with its key. */
export function entriesAt(key: string, keyName = 'key'): PostReceiveAction {
	return async function (this: IExecuteSingleFunctions, items) {
		const map = (items[0]?.json[key] as IDataObject | undefined) ?? {};
		if (Array.isArray(map)) return (map as IDataObject[]).map((json) => ({ json }));
		return Object.entries(map).map(([name, value]) => ({
			json:
				value && typeof value === 'object' && !Array.isArray(value)
					? { [keyName]: name, ...(value as IDataObject) }
					: { [keyName]: name, value: value as IDataObject[keyof IDataObject] },
		}));
	};
}
