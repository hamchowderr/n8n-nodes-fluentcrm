import type { INodeProperties } from 'n8n-workflow';

/**
 * A resource locator with a searchable list mode, an ID mode and, for
 * contacts, an email mode. The modes are written inline so the linter sees
 * them as locator modes.
 */
export function locator(
	displayName: string,
	name: string,
	searchListMethod: string,
	withEmail = false,
): INodeProperties {
	return {
		displayName,
		name,
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		description: withEmail
			? `The ${displayName.toLowerCase()}, picked from the list or given by its FluentCRM ID or email address`
			: `The ${displayName.toLowerCase()}, picked from the list or given by its FluentCRM ID`,
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: `Select a ${displayName.toLowerCase()}...`,
				typeOptions: { searchListMethod, searchable: true },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. 42',
				validation: [
					{
						type: 'regex',
						properties: { regex: '^[0-9]+$', errorMessage: 'Enter a number, e.g. 42' },
					},
				],
			},
			...(withEmail
				? [
						{
							displayName: 'By Email',
							name: 'email',
							type: 'string' as const,
							placeholder: 'e.g. nathan@example.com',
							validation: [
								{
									type: 'regex' as const,
									properties: {
										regex: '^[^\\s@]+@[^\\s@]+$',
										errorMessage: 'Enter an email address',
									},
								},
							],
						},
					]
				: []),
		],
	};
}

export const contactLocator = locator('Contact', 'contactId', 'searchContacts', true);
export const tagLocator = locator('Tag', 'tagId', 'searchTags');
export const listLocator = locator('List', 'listId', 'searchLists');
export const companyLocator = locator('Company', 'companyId', 'searchCompanies');
export const sequenceLocator = locator('Email Sequence', 'sequenceId', 'searchSequences');
export const templateLocator = locator('Template', 'templateId', 'searchTemplates');

export const contactStatusOptions = [
	{ name: 'Bounced', value: 'bounced' },
	{ name: 'Complained', value: 'complained' },
	{ name: 'Pending', value: 'pending' },
	{ name: 'Subscribed', value: 'subscribed' },
	{ name: 'Transactional', value: 'transactional' },
	{ name: 'Unsubscribed', value: 'unsubscribed' },
];

export const contactTypeOptions = [
	{ name: 'Customer', value: 'customer' },
	{ name: 'Lead', value: 'lead' },
];

/**
 * Fields kept by 'Output: Simplified' for contacts: the ten most used, most used first.
 * Tags and lists are kept so an agent can see the result of a tag or list change.
 */
export const CONTACT_SIMPLE_FIELDS = [
	'id',
	'email',
	'first_name',
	'last_name',
	'status',
	'contact_type',
	'tags',
	'lists',
	'created_at',
	'updated_at',
];

/** Every contact field, offered by 'Output: Selected Fields'. */
export const CONTACT_FIELDS = [
	'id',
	'user_id',
	'hash',
	'contact_owner',
	'company_id',
	'prefix',
	'first_name',
	'last_name',
	'email',
	'timezone',
	'address_line_1',
	'address_line_2',
	'postal_code',
	'city',
	'state',
	'country',
	'ip',
	'latitude',
	'longitude',
	'total_points',
	'life_time_value',
	'phone',
	'status',
	'contact_type',
	'source',
	'avatar',
	'date_of_birth',
	'created_at',
	'last_activity',
	'updated_at',
	'full_name',
	'photo',
	'tags',
	'lists',
	'companies',
];

/** Fields kept by 'Simplify' for companies. */
export const COMPANY_SIMPLE_FIELDS = [
	'id',
	'name',
	'email',
	'phone',
	'website',
	'industry',
	'type',
	'country',
	'contacts_count',
	'created_at',
];

/** Every company field, offered by 'Output: Selected Fields'. */
export const COMPANY_FIELDS = [
	'id',
	'hash',
	'owner_id',
	'name',
	'industry',
	'email',
	'timezone',
	'address_line_1',
	'address_line_2',
	'postal_code',
	'city',
	'state',
	'country',
	'employees_number',
	'description',
	'phone',
	'type',
	'logo',
	'website',
	'linkedin_url',
	'facebook_url',
	'twitter_url',
	'date_of_start',
	'meta',
	'created_at',
	'updated_at',
	'contacts_count',
	'owner',
];

export const sequenceEmailLocator = locator(
	'Sequence Email',
	'sequenceEmailId',
	'searchSequenceEmails',
);

/** Fields kept by 'Output: Simplified' for sent-email records (`fc_campaign_emails`). */
export const EMAIL_SIMPLE_FIELDS = [
	'id',
	'email_address',
	'email_subject',
	'status',
	'email_type',
	'campaign_id',
	'subscriber_id',
	'is_open',
	'click_counter',
	'scheduled_at',
];

export const EMAIL_FIELDS = [
	...EMAIL_SIMPLE_FIELDS,
	'email_subject_id',
	'email_hash',
	'email_headers',
	'email_body',
	'is_parsed',
	'note',
	'created_at',
	'updated_at',
	'subscriber',
	'campaign',
];
