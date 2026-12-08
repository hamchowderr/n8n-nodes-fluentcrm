import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { contactStatusOptions } from '../../shared/descriptions';
import { operationRouting } from '../../shared/routing';
import { fluentApiRequest } from '../../shared/transport';
import { movedIntoCollection, optionalParameter } from '../../shared/versioning';

/**
 * Imports: CSV files (contacts and companies), the import sources FluentCRM and its
 * add-ons offer, and the migrators that pull contacts from other email services.
 * Routes: POST /import/csv-upload, POST /import/csv-import, POST /companies/csv-import,
 * GET /import/drivers, GET /import/drivers/{driver}, POST /import/drivers/{driver},
 * GET /migrators, POST /migrators/verify-cred, GET /migrators/list-tag-mappings,
 * POST /migrators/summary, POST /migrators/import.
 * WordPress users import (POST /import/users) lives on the WordPress User resource.
 */

const show = (operation: string[]) => ({ resource: ['import'], operation });

/** Most pages one CSV import run walks through (100 rows each). */
const MAX_IMPORT_PAGES = 1000;

const IMPORT_HINT = 'Imports need a user who can import contacts in FluentCRM.';

function parseJson(
	context: IExecuteSingleFunctions,
	name: string,
	label: string,
	fallback = '{}',
	collection?: string,
): unknown {
	const raw = collection
		? optionalParameter<unknown>(context, name, collection, fallback)
		: context.getNodeParameter(name, fallback);
	if (typeof raw !== 'string') return raw;
	try {
		return JSON.parse(raw || fallback);
	} catch {
		throw new NodeOperationError(context.getNode(), `'${label}' isn't valid JSON`, {
			description: `Give valid JSON in '${label}'.`,
		});
	}
}

function jsonObject(
	context: IExecuteSingleFunctions,
	name: string,
	label: string,
	collection?: string,
): IDataObject {
	const value = parseJson(context, name, label, '{}', collection);
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		throw new NodeOperationError(context.getNode(), `'${label}' isn't a JSON object`, {
			description: `Give a JSON object in '${label}'.`,
		});
	}
	return value as IDataObject;
}

/** `{a: {b: 1}, c: [2]}` → `{'a[b]': 1, 'c[0]': 2}`: PHP's query string form for GET routes. */
export function phpQuery(value: unknown, prefix = ''): IDataObject {
	const out: IDataObject = {};
	if (value !== null && typeof value === 'object') {
		for (const [key, inner] of Object.entries(value as IDataObject)) {
			Object.assign(out, phpQuery(inner, prefix ? `${prefix}[${key}]` : key));
		}
	} else if (prefix) {
		out[prefix] = value as string;
	}
	return out;
}

/** preSend for Upload CSV: the binary file as multipart form data. */
export async function csvUploadBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const property = this.getNodeParameter('binaryPropertyName', 'data') as string;
	const binary = this.helpers.assertBinaryData(property);
	const buffer = await this.helpers.getBinaryDataBuffer(property);
	const form = new FormData();
	form.append(
		'file',
		new Blob([new Uint8Array(buffer)], { type: binary.mimeType || 'text/csv' }),
		binary.fileName ?? 'contacts.csv',
	);
	form.append('delimiter', optionalParameter(this, 'delimiter', 'uploadCsvOptions', 'comma'));
	form.append('type', this.getNodeParameter('csvType', 'contact') as string);
	const headers = { ...((requestOptions.headers as IDataObject) ?? {}) };
	delete headers['Content-Type'];
	delete headers['content-type'];
	return { ...requestOptions, headers, body: form, json: false };
}

/** postReceive for Upload CSV: the answer can arrive as text because the request isn't JSON. */
export async function uploadItem(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const json = items[0]?.json ?? {};
	if (typeof json === 'string') return [{ json: JSON.parse(json) as IDataObject }];
	return items;
}

function columnMap(context: IExecuteSingleFunctions): IDataObject[] {
	const map = parseJson(context, 'columnMap', 'Column Map', '[]');
	if (!Array.isArray(map) || map.length === 0) {
		throw new NodeOperationError(context.getNode(), "'Column Map' is empty", {
			description:
				"Give the 'map' that 'Upload CSV' returned, a list of {csv, table} pairs. Set 'table' to null to skip a column.",
		});
	}
	return map as IDataObject[];
}

/** The body for one page of a contact CSV import. */
export function contactCsvBody(this: IExecuteSingleFunctions, page: number): IDataObject {
	const options = this.getNodeParameter('csvImportOptions', {}) as IDataObject;
	const yes = (value: unknown) => (value === true ? 'yes' : 'no');
	return {
		file: this.getNodeParameter('csvFile'),
		map: columnMap(this),
		tags: optionalParameter<string[]>(this, 'tags', 'csvImportOptions', []) ?? [],
		lists: optionalParameter<string[]>(this, 'lists', 'csvImportOptions', []) ?? [],
		new_status: this.getNodeParameter('status', 'subscribed'),
		update: options.update === true || options.existing_only === true ? 'true' : 'false',
		double_optin_email: yes(options.double_optin_email),
		import_silently: yes(options.import_silently),
		force_update_status: yes(options.force_update_status),
		existing_only: yes(options.existing_only),
		keep_existing_data: yes(options.keep_existing_data),
		delimiter: optionalParameter(this, 'delimiter', 'csvImportOptions', 'comma'),
		importing_page: page,
	};
}

/** The body for one page of a company CSV import. */
export function companyCsvBody(this: IExecuteSingleFunctions, page: number): IDataObject {
	return {
		file: this.getNodeParameter('csvFile'),
		map: columnMap(this),
		update: optionalParameter(this, 'updateCompanies', 'importCompanyCsvOptions', false)
			? 'yes'
			: 'no',
		create_owner: optionalParameter(this, 'createOwner', 'importCompanyCsvOptions', false)
			? 'yes'
			: 'no',
		delimiter: optionalParameter(this, 'delimiter', 'importCompanyCsvOptions', 'comma'),
		importing_page: page,
	};
}

/** preSend for the CSV imports: page 1. */
export async function csvImportBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const companies = (this.getNodeParameter('operation') as string) === 'importCompanyCsv';
	return {
		...requestOptions,
		body: companies ? companyCsvBody.call(this, 1) : contactCsvBody.call(this, 1),
	};
}

const SUM_KEYS = ['skipped', 'inserted', 'updated', 'invalid_email_counts', 'not_in_crm'];

/**
 * postReceive for the CSV imports: FluentCRM imports 100 rows per call, so the node
 * asks for the next page until `has_more` is false, and adds up the counts.
 */
export async function csvImportAllPages(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const companies = (this.getNodeParameter('operation') as string) === 'importCompanyCsv';
	const url = companies ? '/companies/csv-import' : '/import/csv-import';
	let response: IDataObject = items[0]?.json ?? {};
	const totals: IDataObject = { total: response.total ?? 0, pages: 1 };
	const add = (page: IDataObject) => {
		for (const key of SUM_KEYS) {
			if (typeof page[key] === 'number') totals[key] = Number(totals[key] ?? 0) + page[key];
		}
	};
	add(response);
	let page = 1;
	while (response.has_more === true && page < MAX_IMPORT_PAGES) {
		page++;
		const body = companies ? companyCsvBody.call(this, page) : contactCsvBody.call(this, page);
		response = (await fluentApiRequest.call(this, 'POST', url, {}, body)) as IDataObject;
		add(response);
	}
	totals.pages = page;
	totals.completed = response.completed ?? null;
	return [{ json: totals }];
}

/** preSend for Get Import Source: the source's options in the query string. */
export async function sourceQuery(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	return {
		...requestOptions,
		qs: {
			...((requestOptions.qs as IDataObject) ?? {}),
			...phpQuery(jsonObject(this, 'sourceQuery', 'Source Options', 'getSourceOptions')),
		},
	};
}

/** preSend for Import From Source: `{config, importing_page}`. */
export async function sourceImportBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	return {
		...requestOptions,
		body: {
			config: jsonObject(this, 'sourceConfig', 'Config'),
			importing_page: this.getNodeParameter('importingPage', 1),
		},
	};
}

function migratorPayload(context: IExecuteSingleFunctions): IDataObject {
	const operation = context.getNodeParameter('operation') as string;
	const payload: IDataObject = {
		driver: context.getNodeParameter('migrator'),
		credential: jsonObject(context, 'migratorCredential', 'Account Details'),
	};
	if (['getMigratorSummary', 'runMigratorImport'].includes(operation)) {
		Object.assign(payload, jsonObject(context, 'migratorSettings', 'Import Settings'));
	}
	return payload;
}

/** preSend for the migrator POST routes: `{driver, credential, …settings}` in the body. */
export async function migratorBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	return { ...requestOptions, body: migratorPayload(this) };
}

/** preSend for Get Migrator Mappings, a GET route: the same values in the query string. */
export async function migratorQuery(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	return {
		...requestOptions,
		qs: { ...((requestOptions.qs as IDataObject) ?? {}), ...phpQuery(migratorPayload(this)) },
	};
}

/** postReceive: `{key: {...}}` at `property`, or a list → one item per entry. */
export function entryItems(property: string) {
	return async function (
		this: IExecuteSingleFunctions,
		items: INodeExecutionData[],
	): Promise<INodeExecutionData[]> {
		const value = items[0]?.json[property];
		if (Array.isArray(value)) return (value as IDataObject[]).map((json) => ({ json }));
		return Object.entries((value as IDataObject | undefined) ?? {}).map(([key, inner]) => ({
			json: { key, ...((inner as IDataObject) ?? {}) },
		}));
	};
}

export const importOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['import'] } },
	options: [
		{
			name: 'Get Migrator Mappings',
			value: 'getMigratorMappings',
			action: 'Get migrator mappings',
			description: "List the other service's lists and tags, to map them to FluentCRM ones",
			routing: operationRouting({
				method: 'GET',
				path: '/migrators/list-tag-mappings',
				preSend: [migratorQuery],
			}),
		},
		{
			name: 'Get Migrator Summary',
			value: 'getMigratorSummary',
			action: 'Get migrator summary',
			description: 'Count what a migration would bring in, before running it',
			routing: operationRouting({
				method: 'POST',
				path: '/migrators/summary',
				preSend: [migratorBody],
			}),
		},
		{
			name: 'Get Migrators',
			value: 'getMigrators',
			action: 'Get migrators',
			description: 'List the email services FluentCRM can move contacts from',
			routing: operationRouting({
				method: 'GET',
				path: '/migrators',
				postReceive: [entryItems('drivers')],
			}),
		},
		{
			name: 'Get Source',
			value: 'getSource',
			action: 'Get import source',
			description: "Get an import source's settings and fields, or a summary with 'Source Options'",
			routing: operationRouting({
				method: 'GET',
				path: '/import/drivers/{importSource}',
				preSend: [sourceQuery],
			}),
		},
		{
			name: 'Get Sources',
			value: 'getSources',
			action: 'Get import sources',
			description:
				'List where contacts can be imported from, such as CSV, WordPress users and add-ons',
			routing: operationRouting({
				method: 'GET',
				path: '/import/drivers',
				postReceive: [entryItems('drivers')],
			}),
		},
		{
			name: 'Import Companies From CSV',
			value: 'importCompanyCsv',
			action: 'Import companies from CSV',
			description: "Import companies from a file sent with 'Upload CSV', all pages",
			routing: operationRouting({
				method: 'POST',
				path: '/companies/csv-import',
				preSend: [csvImportBody],
				postReceive: [csvImportAllPages],
				module: 'Companies',
			}),
		},
		{
			name: 'Import Contacts From CSV',
			value: 'importContactCsv',
			action: 'Import contacts from CSV',
			description: "Import contacts from a file sent with 'Upload CSV', all pages",
			routing: operationRouting({
				method: 'POST',
				path: '/import/csv-import',
				preSend: [csvImportBody],
				postReceive: [csvImportAllPages],
				hint: IMPORT_HINT,
			}),
		},
		{
			name: 'Import From Source',
			value: 'importFromSource',
			action: 'Import from source',
			description: 'Run one page of an import from a source, such as an add-on',
			routing: operationRouting({
				method: 'POST',
				path: '/import/drivers/{importSource}',
				preSend: [sourceImportBody],
				hint: IMPORT_HINT,
			}),
		},
		{
			name: 'Run Migrator Import',
			value: 'runMigratorImport',
			action: 'Run migrator import',
			description:
				"Import one batch of contacts from the other service. Run again with 'completed' while 'has_more' is true.",
			routing: operationRouting({
				method: 'POST',
				path: '/migrators/import',
				preSend: [migratorBody],
			}),
		},
		{
			name: 'Upload CSV',
			value: 'uploadCsv',
			action: 'Upload CSV file',
			description:
				'Send a CSV file to FluentCRM. Returns the stored file name, its columns and a suggested column map for the import operations.',
			routing: operationRouting({
				method: 'POST',
				path: '/import/csv-upload',
				preSend: [csvUploadBody],
				postReceive: [uploadItem],
				hint: IMPORT_HINT,
			}),
		},
		{
			name: 'Verify Migrator Account',
			value: 'verifyMigrator',
			action: 'Verify migrator account',
			description: 'Check the account details for the other service before a migration',
			routing: operationRouting({
				method: 'POST',
				path: '/migrators/verify-cred',
				preSend: [migratorBody],
			}),
		},
	],
	default: 'uploadCsv',
};

const CSV_IMPORTS = ['importContactCsv', 'importCompanyCsv'];
const MIGRATOR_OPS = [
	'getMigratorMappings',
	'getMigratorSummary',
	'runMigratorImport',
	'verifyMigrator',
];

const DELIMITER: INodeProperties = {
	displayName: 'Delimiter',
	name: 'delimiter',
	type: 'options',
	default: 'comma',
	description: 'What separates the columns in the file',
	options: [
		{ name: 'Comma', value: 'comma' },
		{ name: 'Semicolon', value: 'semicolon' },
	],
};

const LISTS: INodeProperties = {
	displayName: 'List Names or IDs',
	name: 'lists',
	type: 'multiOptions',
	typeOptions: { loadOptionsMethod: 'getLists' },
	default: [],
	description:
		'Lists to add the contacts to. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};

const TAGS: INodeProperties = {
	displayName: 'Tag Names or IDs',
	name: 'tags',
	type: 'multiOptions',
	typeOptions: { loadOptionsMethod: 'getTags' },
	default: [],
	description:
		'Tags to give the contacts. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};

const UPDATE_COMPANIES: INodeProperties = {
	displayName: 'Update Existing Companies',
	name: 'updateCompanies',
	type: 'boolean',
	default: false,
	description: 'Whether companies that already exist are updated from the file',
};

const CREATE_OWNER: INodeProperties = {
	displayName: 'Create Owner Contacts',
	name: 'createOwner',
	type: 'boolean',
	default: false,
	description: "Whether to create a contact for each company's owner email",
};

const SOURCE_QUERY: INodeProperties = {
	displayName: 'Source Options',
	name: 'sourceQuery',
	type: 'json',
	default: '{}',
	description:
		'Extra options as JSON, sent in the query string. For WordPress users: {"summary": "yes", "config": {"roles": ["subscriber"]}} returns a count.',
};

/** The contact CSV import's Options on node version 1. */
const CSV_IMPORT_OPTIONS: INodeProperties[] = [
	{
		displayName: 'Change Status of Existing Contacts',
		name: 'force_update_status',
		type: 'boolean',
		default: false,
		description: "Whether existing contacts also get 'Contact Status'",
	},
	{
		displayName: 'Import Silently',
		name: 'import_silently',
		type: 'boolean',
		default: false,
		description: 'Whether to skip automations that list and tag changes would start',
	},
	{
		displayName: 'Keep Existing Data',
		name: 'keep_existing_data',
		type: 'boolean',
		default: false,
		description: 'Whether to fill only empty fields of existing contacts',
	},
	{
		displayName: 'Only Update Existing Contacts',
		name: 'existing_only',
		type: 'boolean',
		default: false,
		description: 'Whether to skip rows whose email is not in FluentCRM yet',
	},
	{
		displayName: 'Send Double Opt-In Email',
		name: 'double_optin_email',
		type: 'boolean',
		default: false,
		description: 'Whether pending contacts get the confirmation email',
	},
	{
		displayName: 'Update Existing Contacts',
		name: 'update',
		type: 'boolean',
		default: false,
		description: 'Whether contacts that already exist are updated from the file',
	},
];

export const importFields: INodeProperties[] = [
	{
		displayName: 'Input Binary Field',
		name: 'binaryPropertyName',
		type: 'string',
		required: true,
		default: 'data',
		hint: 'The name of the input binary field containing the CSV file',
		description: 'The binary field that holds the CSV file',
		displayOptions: { show: show(['uploadCsv']) },
	},
	{
		displayName: 'Import Into',
		name: 'csvType',
		type: 'options',
		default: 'contact',
		description: 'Which fields the suggested column map uses',
		options: [
			{ name: 'Companies', value: 'company' },
			{ name: 'Contacts', value: 'contact' },
		],
		displayOptions: { show: show(['uploadCsv']) },
	},
	{
		displayName: 'File',
		name: 'csvFile',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. fluentcrm-a1b2c3.csv',
		description: "The stored file name: the 'file' that 'Upload CSV' returned",
		displayOptions: { show: show(CSV_IMPORTS) },
	},
	{
		displayName: 'Column Map',
		name: 'columnMap',
		type: 'json',
		required: true,
		default: '[\n  { "csv": "Email", "table": "email" }\n]',
		description:
			"Which field each CSV column fills, as {csv, table} pairs: the 'map' that 'Upload CSV' returned, edited as needed. 'table' null skips the column; tags and lists columns hold comma-separated names.",
		displayOptions: { show: show(CSV_IMPORTS) },
	},
	{
		displayName: 'Contact Status',
		name: 'status',
		type: 'options',
		options: contactStatusOptions,
		default: 'subscribed',
		description: 'The status new contacts get',
		displayOptions: { show: show(['importContactCsv']) },
	},
	...movedIntoCollection({
		collection: 'uploadCsvOptions',
		show: show(['uploadCsv']),
		moved: [DELIMITER],
	}),
	...movedIntoCollection({
		collection: 'csvImportOptions',
		show: show(['importContactCsv']),
		moved: [DELIMITER, LISTS, TAGS],
		existing: CSV_IMPORT_OPTIONS,
	}),
	...movedIntoCollection({
		collection: 'importCompanyCsvOptions',
		show: show(['importCompanyCsv']),
		moved: [DELIMITER, UPDATE_COMPANIES, CREATE_OWNER],
	}),
	{
		displayName: 'Source',
		name: 'importSource',
		type: 'string',
		required: true,
		default: 'users',
		placeholder: 'e.g. users',
		description: "The source's key from 'Get Sources'",
		displayOptions: { show: show(['getSource', 'importFromSource']) },
	},
	...movedIntoCollection({
		collection: 'getSourceOptions',
		show: show(['getSource']),
		moved: [SOURCE_QUERY],
	}),
	{
		displayName: 'Config',
		name: 'sourceConfig',
		type: 'json',
		required: true,
		default: '{}',
		description: "The source's import settings as JSON, shaped like 'Get Source' describes",
		displayOptions: { show: show(['importFromSource']) },
	},
	{
		displayName: 'Page',
		name: 'importingPage',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 1,
		description: 'Which page of the import to run',
		displayOptions: { show: show(['importFromSource']) },
	},
	{
		displayName: 'Service',
		name: 'migrator',
		type: 'options',
		required: true,
		default: 'mailchimp',
		description: 'The email service to move contacts from',
		options: [
			{ name: 'ActiveCampaign', value: 'ActiveCampaign' },
			{ name: 'ConvertKit', value: 'ConvertKit' },
			{ name: 'Drip', value: 'Drip' },
			{ name: 'Mailchimp', value: 'mailchimp' },
			{ name: 'MailerLite', value: 'MailerLite' },
		],
		displayOptions: { show: show(MIGRATOR_OPS) },
	},
	{
		displayName: 'Account Details',
		name: 'migratorCredential',
		type: 'json',
		required: true,
		default: '{\n  "api_key": ""\n}',
		description:
			"The other service's API details as JSON, with the keys 'Get Migrators' lists for it. Use an expression that reads them from a credential store rather than typing a key here.",
		displayOptions: { show: show(MIGRATOR_OPS) },
	},
	{
		displayName: 'Import Settings',
		name: 'migratorSettings',
		type: 'json',
		default: '{\n  "map_settings": {}\n}',
		description:
			"The migration settings as JSON: map_settings (list_id, import_active_only …), tags (tag mappings), auto_mapping, and for later batches 'completed'",
		displayOptions: { show: show(['getMigratorSummary', 'runMigratorImport']) },
	},
];
