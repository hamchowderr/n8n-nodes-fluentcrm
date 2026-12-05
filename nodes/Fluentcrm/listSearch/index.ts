import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchItems,
	INodeListSearchResult,
	INodePropertyOptions,
} from 'n8n-workflow';
import {
	fluentApiRequest,
	fluentApiRequestAllItems,
	getPath,
	recordsAt,
	type RequestExtras,
} from '../shared/transport';
import { pathSegment } from '../shared/connection';
import { COMPANIES_MODULE } from '../resources/company';

const SEARCH_PAGE_SIZE = 50;

/** Company calls answer 403 while the Companies module is off; the error says so. */
const companies: RequestExtras = { module: COMPANIES_MODULE };

/** Field definitions for 'Record Type' (contacts or companies). */
async function objectCustomFields(this: ILoadOptionsFunctions): Promise<IDataObject[]> {
	const company = this.getCurrentNodeParameter('object') === 'company';
	const response = await fluentApiRequest.call(
		this,
		'GET',
		company ? '/companies/custom-fields' : '/custom-fields/contacts',
		{},
		undefined,
		company ? companies : {},
	);
	const fields = getPath(response, 'fields');
	return Array.isArray(fields) ? (fields as IDataObject[]) : [];
}

/** One list-search method per searchable FluentCRM list endpoint. */
function makeSearch(
	endpoint: string,
	dataPath: string,
	label: (record: IDataObject) => string,
	extraQs: IDataObject = {},
	extras: RequestExtras = {},
	searchKey = 'search',
) {
	return async function (
		this: ILoadOptionsFunctions,
		filter?: string,
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		const page = paginationToken ? Number(paginationToken) : 1;
		const qs: IDataObject = { ...extraQs, page, per_page: SEARCH_PAGE_SIZE };
		if (filter) qs[searchKey] = filter;
		const response = await fluentApiRequest.call(this, 'GET', endpoint, qs, undefined, extras);
		const list = recordsAt(response, dataPath);
		const results: INodeListSearchItems[] = list.map((record) => ({
			name: label(record),
			// Templates are WordPress posts: their ID is `ID`.
			value: String(record.id ?? record.ID),
		}));
		// Paginators carry last_page; plain arrays don't, so a full page means "maybe more".
		const lastPage = getPath(response, `${dataPath.split('.')[0]}.last_page`);
		const more = lastPage !== undefined ? page < Number(lastPage) : list.length >= SEARCH_PAGE_SIZE;
		return { results, paginationToken: more ? String(page + 1) : undefined };
	};
}

function contactLabel(record: IDataObject): string {
	const name = [record.first_name, record.last_name].filter(Boolean).join(' ');
	return name ? `${name} (${String(record.email)})` : String(record.email);
}

/** Emails of the sequence chosen in 'Email Sequence'; FluentCRM doesn't page them. */
async function searchSequenceEmails(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const sequenceId = this.getCurrentNodeParameter('sequenceId', { extractValue: true });
	if (sequenceId === undefined || sequenceId === null || String(sequenceId).trim() === '') {
		return { results: [] };
	}
	const response = await fluentApiRequest.call(
		this,
		'GET',
		`/sequences/${pathSegment(sequenceId)}`,
		{ with: ['sequence_emails'] },
		undefined,
		{ pro: true },
	);
	const needle = (filter ?? '').toLowerCase();
	const results = recordsAt(response, 'sequence_emails')
		.map((record) => ({
			name: String(record.email_subject || record.title || `Email ${String(record.id)}`),
			value: String(record.id),
		}))
		.filter((item) => item.name.toLowerCase().includes(needle));
	return { results };
}

export const listSearch = {
	searchContacts: makeSearch('/subscribers', 'subscribers.data', contactLabel),
	searchTags: makeSearch('/tags', 'tags.data', (r) => String(r.title), { exclude_counts: 1 }),
	searchLists: makeSearch('/lists', 'lists', (r) => String(r.title), { exclude_counts: 1 }),
	searchCompanies: makeSearch('/companies', 'companies.data', (r) => String(r.name), {}, companies),
	searchSequences: makeSearch(
		'/sequences',
		'sequences.data',
		(r) => String(r.title),
		{},
		{
			pro: true,
		},
	),
	searchSequenceEmails,
	searchAutomations: makeSearch('/funnels', 'funnels.data', (r) => String(r.title)),
	searchTemplates: makeSearch('/templates', 'templates.data', (r) => String(r.post_title)),
	searchCampaigns: makeSearch(
		'/campaigns',
		'campaigns.data',
		(r) => String(r.title),
		{},
		{},
		'searchBy',
	),
};

async function allOptions(
	this: ILoadOptionsFunctions,
	endpoint: string,
	dataPath: string,
	labelKey = 'title',
	extras: RequestExtras = {},
): Promise<INodePropertyOptions[]> {
	const records = await fluentApiRequestAllItems.call(
		this,
		endpoint,
		dataPath,
		{ exclude_counts: 1 },
		0,
		extras,
	);
	return records
		.map((record) => ({ name: String(record[labelKey]), value: Number(record.id) }))
		.sort((a, b) => a.name.localeCompare(b.name));
}

/** Choices FluentCRM's own filters offer (`/reports/ajax-options`), including any a site adds. */
async function ajaxOptions(
	this: ILoadOptionsFunctions,
	optionKey: string,
): Promise<INodePropertyOptions[]> {
	const response = await fluentApiRequest.call(this, 'GET', '/reports/ajax-options', {
		option_key: optionKey,
	});
	const options = getPath(response, 'options');
	return (Array.isArray(options) ? (options as IDataObject[]) : []).map((option) => ({
		name: String(option.title ?? option.id),
		value: String(option.id),
	}));
}

export const loadOptions = {
	async getCompanyCategories(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return await ajaxOptions.call(this, 'company_industries');
	},
	async getCompanyTypes(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return await ajaxOptions.call(this, 'company_types');
	},
	async getTags(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return await allOptions.call(this, '/tags', 'tags.data');
	},
	/** Labels for campaigns and automations. `GET /labels` returns every label at once. */
	async getLabels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const response = await fluentApiRequest.call(this, 'GET', '/labels');
		const labels = (getPath(response, 'labels') as IDataObject[] | undefined) ?? [];
		return labels
			.map((label) => ({ name: String(label.title ?? label.id), value: String(label.id) }))
			.sort((a, b) => a.name.localeCompare(b.name));
	},
	async getLists(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return await allOptions.call(this, '/lists', 'lists');
	},
	async getCompanies(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return await allOptions.call(this, '/companies', 'companies.data', 'name', companies);
	},
	/** Events that can start an automation; the value is FluentCRM's trigger key. */
	async getAutomationTriggers(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const response = await fluentApiRequest.call(this, 'GET', '/funnels/triggers');
		const triggers = (getPath(response, 'triggers') as IDataObject | undefined) ?? {};
		return Object.entries(triggers)
			.map(([value, trigger]) => {
				const t = (trigger as IDataObject) ?? {};
				return {
					name: `${String(t.category ?? 'Other')}: ${String(t.label ?? value)}`,
					value,
					description: t.description ? String(t.description) : undefined,
				};
			})
			.sort((a, b) => a.name.localeCompare(b.name));
	},
	/** Custom fields of the record type chosen in 'Record Type'; the value is the field's slug. */
	async getObjectCustomFields(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return (await objectCustomFields.call(this))
			.filter((field) => field.slug)
			.map((field) => ({
				name: String(field.label ?? field.slug),
				value: String(field.slug),
				description: field.type ? `Type: ${String(field.type)}` : undefined,
			}))
			.sort((a, b) => a.name.localeCompare(b.name));
	},
	/** Group names used by the custom fields of the chosen record type. */
	async getCustomFieldGroups(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const groups = new Set(
			(await objectCustomFields.call(this))
				.map((field) => String(field.group ?? ''))
				.filter(Boolean),
		);
		return Array.from(groups)
			.sort((a, b) => a.localeCompare(b))
			.map((group) => ({ name: group, value: group }));
	},
	/** Contact custom fields; the value is the field's slug, the key FluentCRM stores it under. */
	async getCustomFields(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const response = await fluentApiRequest.call(this, 'GET', '/custom-fields/contacts');
		const fields = getPath(response, 'fields');
		const list = Array.isArray(fields) ? (fields as IDataObject[]) : [];
		return list
			.filter((field) => field.slug)
			.map((field) => ({
				name: String(field.label ?? field.slug),
				value: String(field.slug),
				description: field.type ? `Type: ${String(field.type)}` : undefined,
			}))
			.sort((a, b) => a.name.localeCompare(b.name));
	},
};
