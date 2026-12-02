import type { INodeProperties } from 'n8n-workflow';
import { COMPANY_SIMPLE_FIELDS, companyLocator } from '../../shared/descriptions';
import {
	getManyFields,
	keepCurrentValue,
	operationRouting,
	simplifyField,
} from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['company'], operation });
const GET_PATH = '/companies/{companyId}';

export const companyOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['company'] } },
	options: [
		{
			name: 'Create',
			value: 'create',
			action: 'Create company',
			description: 'Add a new company',
			routing: operationRouting({
				method: 'POST',
				path: '/companies',
				rootProperty: 'company',
				simplifyFields: COMPANY_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete company',
			description: 'Permanently remove a company',
			routing: operationRouting({ method: 'DELETE', path: GET_PATH, deleted: true }),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get company',
			description: 'Retrieve a company by ID',
			routing: operationRouting({
				method: 'GET',
				path: GET_PATH,
				rootProperty: 'company',
				simplifyFields: COMPANY_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many companies',
			description: 'List companies',
			routing: operationRouting({
				method: 'GET',
				path: '/companies',
				rootProperty: 'companies.data',
				simplifyFields: COMPANY_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update company',
			description: "Change a company's details",
			routing: operationRouting({
				method: 'PUT',
				path: GET_PATH,
				rootProperty: 'company',
				simplifyFields: COMPANY_SIMPLE_FIELDS,
				preSend: [keepCurrentValue(GET_PATH, 'company', '', 'name')],
			}),
		},
	],
	default: 'create',
};

const text = (
	displayName: string,
	name: string,
	key: string,
	placeholder: string,
): INodeProperties => ({
	displayName,
	name,
	type: 'string',
	default: '',
	placeholder,
	routing: { send: { type: 'body', property: key } },
});

function companyFields(includeName: boolean): INodeProperties[] {
	const fields: INodeProperties[] = [
		text('Address Line 1', 'addressLine1', 'address_line_1', 'e.g. 1 Main Street'),
		text('Address Line 2', 'addressLine2', 'address_line_2', 'e.g. Suite 200'),
		text('City', 'city', 'city', 'e.g. Berlin'),
		{ ...text('Country', 'country', 'country', 'e.g. DE'), description: 'Two-letter country code' },
		{
			...text('Description', 'description', 'description', 'e.g. Our biggest reseller'),
			typeOptions: { rows: 3 },
		},
		text('Email', 'email', 'email', 'e.g. hello@example.com'),
		{
			displayName: 'Employees',
			name: 'employeesNumber',
			type: 'number',
			default: 0,
			typeOptions: { minValue: 0 },
			description: 'Number of employees',
			routing: { send: { type: 'body', property: 'employees_number' } },
		},
		text('Facebook URL', 'facebookUrl', 'facebook_url', 'e.g. https://facebook.com/example'),
		text('Industry', 'industry', 'industry', 'e.g. Software'),
		text('LinkedIn URL', 'linkedinUrl', 'linkedin_url', 'e.g. https://linkedin.com/company/example'),
		text('Logo URL', 'logo', 'logo', 'e.g. https://example.com/logo.png'),
		...(includeName ? [text('Name', 'name', 'name', 'e.g. Acme Inc')] : []),
		text('Phone', 'phone', 'phone', 'e.g. +4930123456'),
		text('Postal Code', 'postalCode', 'postal_code', 'e.g. 10115'),
		text('State', 'state', 'state', 'e.g. Berlin'),
		text('Twitter URL', 'twitterUrl', 'twitter_url', 'e.g. https://x.com/example'),
		text('Type', 'type', 'type', 'e.g. customer'),
		text('Website', 'website', 'website', 'e.g. https://example.com'),
	];
	return fields;
}

export const companyFieldsDescription: INodeProperties[] = [
	{ ...companyLocator, displayOptions: { show: show(['delete', 'get', 'update']) } },
	{
		...text('Name', 'name', 'name', 'e.g. Acme Inc'),
		required: true,
		displayOptions: { show: show(['create']) },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['create']) },
		options: companyFields(false),
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['update']) },
		options: companyFields(true),
	},
	...getManyFields(show(['getAll'])),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: show(['getAll']) },
		options: [
			{
				...text('Search', 'search', 'search', 'e.g. acme'),
				description: 'Matches the company name and other text fields',
				routing: { send: { type: 'query', property: 'search' } },
			},
		],
	},
	simplifyField(show(['create', 'get', 'getAll', 'update'])),
];
