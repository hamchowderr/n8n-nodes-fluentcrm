import type { INodeProperties } from 'n8n-workflow';
import { contactStatusOptions, contactTypeOptions } from '../../shared/descriptions';

/**
 * The optional contact fields, shared by Create, Create or Update and Update.
 * `prefix` is where the field goes in the request body: '' for Create,
 * 'contacts[0].' for Create or Update, 'subscriber.' for Update.
 * Body keys are FluentCRM's exact names (OpenAPI contacts/create-contact).
 */
export function contactFields(
	prefix: string,
	segments: { tags: string; lists: string },
	includeStatus: boolean,
): INodeProperties[] {
	const text = (
		displayName: string,
		name: string,
		key: string,
		placeholder: string,
		description?: string,
	): INodeProperties => ({
		displayName,
		name,
		type: 'string',
		default: '',
		placeholder,
		...(description ? { description } : {}),
		routing: { send: { type: 'body', property: `${prefix}${key}` } },
	});

	const fields: INodeProperties[] = [
		text('Address Line 1', 'addressLine1', 'address_line_1', 'e.g. 1 Main Street'),
		text('Address Line 2', 'addressLine2', 'address_line_2', 'e.g. Suite 200'),
		text('City', 'city', 'city', 'e.g. Berlin'),
		{
			displayName: 'Contact Type',
			name: 'contactType',
			description: 'Whether the contact is a lead or a customer',
			type: 'options',
			options: contactTypeOptions,
			default: 'lead',
			routing: { send: { type: 'body', property: `${prefix}contact_type` } },
		},
		text('Country', 'country', 'country', 'e.g. DE', 'Two-letter country code'),
		{
			displayName: 'Custom Fields',
			name: 'customFields',
			placeholder: 'Add Custom Field',
			type: 'fixedCollection',
			typeOptions: { multipleValues: true },
			default: {},
			options: [
				{
					displayName: 'Field',
					name: 'field',
					values: [
						{
							displayName: 'Field Name or ID',
							name: 'key',
							type: 'options',
							typeOptions: { loadOptionsMethod: 'getCustomFields' },
							default: '',
							description:
								'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
						},
						{
							displayName: 'Value',
							name: 'value',
							type: 'string',
							default: '',
							description:
								'For checkboxes and multi-selects, separate values with commas, e.g. red,blue',
							routing: {
								send: {
									type: 'body',
									property: `=${prefix}custom_values.{{$parent.key}}`,
								},
							},
						},
					],
				},
			],
		},
		{
			displayName: 'Date of Birth',
			name: 'dateOfBirth',
			type: 'dateTime',
			default: '',
			routing: {
				send: {
					type: 'body',
					property: `${prefix}date_of_birth`,
					value: '={{ $value ? DateTime.fromISO(String($value)).toISODate() : "" }}',
				},
			},
		},
		text('First Name', 'firstName', 'first_name', 'e.g. Nathan'),
		text('Last Name', 'lastName', 'last_name', 'e.g. Smith'),
		{
			displayName: 'List Names or IDs',
			name: 'lists',
			type: 'multiOptions',
			typeOptions: { loadOptionsMethod: 'getLists' },
			default: [],
			description:
				'Lists to add the contact to. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			routing: { send: { type: 'body', property: `${prefix}${segments.lists}` } },
		},
		text('Phone', 'phone', 'phone', 'e.g. +4930123456'),
		text('Postal Code', 'postalCode', 'postal_code', 'e.g. 10115'),
		text('Prefix', 'prefix', 'prefix', 'e.g. Dr'),
		text('Source', 'source', 'source', 'e.g. webinar', 'Where the contact came from'),
		text('State', 'state', 'state', 'e.g. Berlin'),
	];

	if (includeStatus) {
		fields.push({
			displayName: 'Status',
			name: 'status',
			description:
				'The contact\'s subscription status. Only subscribed contacts get marketing emails.',
			type: 'options',
			options: contactStatusOptions,
			default: 'subscribed',
			routing: { send: { type: 'body', property: `${prefix}status` } },
		});
	}

	fields.push(
		{
			displayName: 'Tag Names or IDs',
			name: 'tags',
			type: 'multiOptions',
			typeOptions: { loadOptionsMethod: 'getTags' },
			default: [],
			description:
				'Tags to add to the contact. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			routing: { send: { type: 'body', property: `${prefix}${segments.tags}` } },
		},
		text('Timezone', 'timezone', 'timezone', 'e.g. Europe/Berlin'),
	);

	return fields;
}
