import { buildResource, type BuiltOperation, type FieldSpec } from '../../shared/builder';

/**
 * FluentCRM Pro reports: campaign calendar, top campaigns, SMS/WhatsApp
 * messaging, and the commerce and course reports.
 * Routes: GET /reports/campaign-calendar, /reports/top-campaigns,
 * /reports/messaging-performance, /reports/messaging-stats,
 * /commerce-reports/{provider}, /commerce-reports/{provider}/report.
 */

const MESSAGING_HINT = 'Needs the Messaging feature on.';

const dateRange = (what: string): FieldSpec[] => [
	{
		displayName: 'From',
		name: 'from',
		type: 'dateTime',
		in: 'query',
		key: 'date_range[0]',
		dateOnly: true,
		default: '',
		description: `First day of the ${what}, in site time. Empty with 'To' empty uses FluentCRM's default range.`,
	},
	{
		displayName: 'To',
		name: 'to',
		type: 'dateTime',
		in: 'query',
		key: 'date_range[1]',
		dateOnly: true,
		default: '',
		description: `Last day of the ${what}, in site time`,
	},
];

const CHANNEL: FieldSpec = {
	displayName: 'Channel',
	name: 'channel',
	type: 'options',
	in: 'query',
	default: '',
	options: [
		{ name: 'All', value: '' },
		{ name: 'SMS', value: 'sms' },
		{ name: 'WhatsApp', value: 'whatsapp' },
	],
	description: 'Which messaging channel to count',
};

const PROVIDER: FieldSpec = {
	displayName: 'Source',
	name: 'commerceProvider',
	type: 'options',
	in: 'path',
	default: 'woo',
	options: [
		{ name: 'Easy Digital Downloads', value: 'edd' },
		{ name: 'FluentCRM', value: 'crm' },
		{ name: 'LearnDash', value: 'learndash' },
		{ name: 'LifterLMS', value: 'lifterlms' },
		{ name: 'TutorLMS', value: 'tutorlms' },
		{ name: 'WooCommerce', value: 'woo' },
	],
	description: 'The store, course plugin or FluentCRM itself. The plugin must be active.',
};

const ops: BuiltOperation[] = [
	{
		value: 'getCampaignCalendar',
		name: 'Get Campaign Calendar',
		action: 'Get campaign calendar',
		description: 'List email, SMS and WhatsApp campaigns by their send date, one item per campaign',
		method: 'GET',
		path: '/reports/campaign-calendar',
		pro: true,
		rootProperty: 'campaigns',
		options: [
			...dateRange('calendar, up to 366 days'),
			{
				displayName: 'Types',
				name: 'types',
				type: 'string',
				in: 'query',
				list: true,
				default: '',
				placeholder: 'e.g. email, sms',
				description: 'Campaign types, comma-separated: email, sms, whatsapp. Empty means all.',
			},
		],
	},
	{
		value: 'getTopCampaigns',
		name: 'Get Top Campaigns',
		action: 'Get top campaigns',
		description: 'List finished email campaigns ranked by open rate, click rate or emails sent',
		method: 'GET',
		path: '/reports/top-campaigns',
		pro: true,
		rootProperty: 'campaigns',
		options: [
			{
				displayName: 'Sort By',
				name: 'sort_by',
				type: 'options',
				in: 'query',
				default: 'open_rate',
				options: [
					{ name: 'Click Rate', value: 'click_rate' },
					{ name: 'Emails Sent', value: 'total_sent' },
					{ name: 'Open Rate', value: 'open_rate' },
				],
				description: 'How to rank the campaigns',
			},
			{
				displayName: 'Count',
				name: 'per_page',
				type: 'number',
				in: 'query',
				default: 10,
				description: 'How many campaigns to return',
			},
		],
	},
	{
		value: 'getMessagingPerformance',
		name: 'Get Messaging Performance',
		action: 'Get messaging performance',
		description: 'Count SMS and WhatsApp messages attempted, sent, delivered, failed and received',
		method: 'GET',
		path: '/reports/messaging-performance',
		pro: true,
		hint: MESSAGING_HINT,
		rootProperty: 'stats',
		options: [CHANNEL, ...dateRange('report')],
	},
	{
		value: 'getMessagingStats',
		name: 'Get Messaging Stats',
		action: 'Get messaging stats',
		description: 'Count SMS and WhatsApp messages per day or month, by metric',
		method: 'GET',
		path: '/reports/messaging-stats',
		pro: true,
		hint: MESSAGING_HINT,
		rootProperty: 'stats',
		options: [
			CHANNEL,
			...dateRange('report'),
			{
				displayName: 'Metrics',
				name: 'metrics',
				type: 'string',
				in: 'query',
				list: true,
				default: '',
				placeholder: 'e.g. sent, opt_outs',
				description: 'Metrics, comma-separated: sent, failed, received, opt_outs. Empty means all.',
			},
		],
	},
	{
		value: 'getCommerceOverview',
		name: 'Get Commerce Overview',
		action: 'Get commerce report overview',
		description:
			"Read the overview of a store or course report: what it supports and its totals. 'Get Top Products' pages the top products.",
		method: 'GET',
		path: '/commerce-reports/{commerceProvider}',
		pro: true,
		rootProperty: 'report',
		fields: [PROVIDER],
		options: [
			{
				displayName: 'Include Top Products',
				name: 'with',
				type: 'options',
				in: 'query',
				// FluentCRM reads `with` as an array.
				key: 'with[0]',
				default: '',
				options: [
					{ name: 'No', value: '' },
					{ name: 'Yes', value: 'top_products' },
				],
				description: 'Whether to add the top products',
			},
			{
				displayName: 'Top Products Only',
				name: 'top_products_only',
				type: 'options',
				in: 'query',
				default: '',
				options: [
					{ name: 'No', value: '' },
					{ name: 'Yes', value: 'yes' },
				],
				description: 'Whether to return only the top products',
				v1Only: true,
			},
			...dateRange('top products range').map((field) => ({ ...field, v1Only: true })),
			{
				displayName: 'Page',
				name: 'page',
				type: 'number',
				in: 'query',
				default: 1,
				description: 'Top products page',
				v1Only: true,
			},
			{
				displayName: 'Per Page',
				name: 'per_page',
				type: 'number',
				in: 'query',
				default: 5,
				description: 'Top products per page',
				v1Only: true,
			},
		],
	},
	{
		value: 'getTopProducts',
		name: 'Get Top Products',
		action: 'Get commerce top products',
		description:
			'List the products or courses that earned the most from contacts, highest revenue first. Needs the store or course sync on.',
		method: 'GET',
		path: '/commerce-reports/{commerceProvider}',
		pro: true,
		fixedQuery: { top_products_only: 'yes' },
		rootProperty: 'report.top_products',
		pager: { sizeKey: 'per_page', pageSize: 100, mode: 'page', stepKey: 'page' },
		fields: [PROVIDER],
		options: [...dateRange('top products range')],
	},
	{
		value: 'getCommerceReport',
		name: 'Get Commerce Report',
		action: 'Get commerce report chart',
		description:
			'Read a store or course report as chart data sets, daily up to 91 days and monthly beyond',
		method: 'GET',
		path: '/commerce-reports/{commerceProvider}/report',
		pro: true,
		fields: [
			PROVIDER,
			{
				displayName: 'Report Type',
				name: 'commerceReportType',
				type: 'string',
				in: 'query',
				key: 'report_type',
				required: true,
				default: 'product_growth',
				description:
					"The report, as 'Get Commerce Overview' lists under 'supports': for stores product_growth, customers_growth or subscriptions_report",
			},
			{
				displayName: 'Sub Type',
				name: 'commerceSubType',
				type: 'string',
				in: 'query',
				key: 'sub_type',
				default: 'all',
				description:
					'The variant of the report, for example all, recurring_revenue or renewal_signup',
			},
		],
		options: [
			...dateRange('report'),
			{
				displayName: 'Sub Type Value',
				name: 'sub_type_value',
				type: 'string',
				in: 'query',
				default: '',
				description: 'A tag or list ID, for the FluentCRM reports that need one',
			},
			{
				displayName: 'Compare With',
				name: 'compare_type',
				type: 'options',
				in: 'query',
				default: 'previous_period',
				options: [
					{ name: 'Previous Month', value: 'previous_month' },
					{ name: 'Previous Period', value: 'previous_period' },
					{ name: 'Previous Quarter', value: 'previous_quarter' },
					{ name: 'Previous Year', value: 'previous_year' },
				],
				description: 'Which earlier range to compare against',
			},
			{
				displayName: 'Product ID',
				name: 'item_id',
				type: 'number',
				in: 'query',
				default: 0,
				description: 'Only this product or course',
			},
		],
	},
];

const built = buildResource('report', ops);
export const proReportOperations = built.operations;
export const proReportFields = built.fields;
