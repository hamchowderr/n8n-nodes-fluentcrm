import type {
	IDataObject,
	IExecuteSingleFunctions,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';
import { buildResource, type BuiltOperation, type FieldSpec } from '../../shared/builder';
import { fluentApiRequest } from '../../shared/transport';
import { MESSAGING_NOTE } from '../messageCampaign';

/**
 * FluentCRM Pro SMS and WhatsApp messages (the Messaging feature): the
 * activity list, a contact's messages, consent and stats, sending to a contact,
 * and the move from the old SMS table. Routes: GET/DELETE /messaging/messages,
 * POST /messaging/messages/{id}/resend, GET /messaging/migration,
 * POST /messaging/migration/migrate, GET/POST /messaging/subscribers/{id}/consent,
 * GET /messaging/subscribers/{id}/logs, POST /messaging/subscribers/{id}/send,
 * GET /messaging/subscribers/{id}/stats, GET /whatsapp/subscribers/{id}/messages,
 * POST /whatsapp/subscribers/{id}/send, GET /whatsapp/subscribers/{id}/session,
 * GET /whatsapp/subscribers/{id}/stats.
 */

const SEND_HINT = 'This sends a real message to the contact.';

const CONTACT_ID: FieldSpec = {
	displayName: 'Contact ID',
	name: 'messageContactId',
	type: 'number',
	in: 'path',
	required: true,
	default: 0,
	description: "The contact's FluentCRM ID",
};

const CHANNEL_QUERY: FieldSpec = {
	displayName: 'Channel',
	name: 'messageContactChannel',
	type: 'options',
	in: 'query',
	key: 'channel',
	default: 'sms',
	options: [
		{ name: 'SMS', value: 'sms' },
		{ name: 'WhatsApp', value: 'whatsapp' },
	],
	description: 'The messaging channel',
};

const CHANNEL_BODY: FieldSpec = { ...CHANNEL_QUERY, name: 'messageConsentChannel', in: 'body' };

/**
 * postReceive for Move Old SMS Messages: FluentCRM moves rows for up to 15
 * seconds per call, so the call is repeated until it says it is done.
 */
export async function migrateLoop(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	let last = items[0]?.json ?? {};
	let calls = 1;
	while (last.done !== true && calls < 1000) {
		last = (await fluentApiRequest.call(this, 'POST', '/messaging/migration/migrate')) as IDataObject;
		calls += 1;
	}
	return [{ json: { ...last, calls } }];
}

const ops: BuiltOperation[] = [
	{
		value: 'getAll',
		name: 'Get Many',
		action: 'Get many SMS or WhatsApp messages',
		description: 'List sent and received SMS and WhatsApp messages, newest first.' + MESSAGING_NOTE,
		method: 'GET',
		path: '/messaging/messages',
		pro: true,
		rootProperty: 'sms',
		list: 'paged',
		options: [
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				in: 'query',
				default: '',
				description: 'Text, a phone number or a contact to look for',
			},
			{
				displayName: 'Channel',
				name: 'channel',
				type: 'options',
				in: 'query',
				default: 'sms',
				options: [
					{ name: 'SMS', value: 'sms' },
					{ name: 'WhatsApp', value: 'whatsapp' },
				],
				description: 'Only messages on this channel',
			},
			{
				displayName: 'Statuses',
				name: 'status',
				type: 'string',
				in: 'query',
				default: '',
				placeholder: 'e.g. sent,failed',
				description:
					'Statuses, comma-separated: pending, sent, delivered, failed, cancelled, received',
			},
			{
				displayName: 'Types',
				name: 'sms_type',
				type: 'string',
				in: 'query',
				default: '',
				placeholder: 'e.g. campaign,incoming',
				description: 'Types, comma-separated: campaign, automation, custom_sms, broadcast, incoming',
			},
		],
	},
	{
		value: 'deleteMany',
		name: 'Delete Many',
		action: 'Delete many SMS or WhatsApp messages',
		description: 'Permanently remove messages. Campaign counts are not changed.',
		method: 'DELETE',
		path: '/messaging/messages',
		pro: true,
		fields: [
			{
				displayName: 'Message IDs',
				name: 'messageIds',
				type: 'string',
				key: 'ids',
				list: true,
				required: true,
				default: '',
				placeholder: 'e.g. 12, 13',
				description: 'Message IDs, comma-separated',
			},
		],
	},
	{
		value: 'resend',
		name: 'Resend',
		action: 'Resend SMS or WhatsApp message',
		description: 'Send a message again to the same number, as a new message',
		method: 'POST',
		path: '/messaging/messages/{messageId}/resend',
		pro: true,
		hint: SEND_HINT,
		fields: [
			{
				displayName: 'Message ID',
				name: 'messageId',
				type: 'number',
				in: 'path',
				required: true,
				default: 0,
				description: "The message's ID. 'Get Many' lists them.",
			},
		],
	},
	{
		value: 'sendSms',
		name: 'Send SMS',
		action: 'Send SMS to contact',
		description:
			'Send an SMS to a subscribed contact with a phone number. Needs the SMS channel on.',
		method: 'POST',
		path: '/messaging/subscribers/{messageContactId}/send',
		pro: true,
		hint: SEND_HINT,
		fields: [
			CONTACT_ID,
			{
				displayName: 'Message',
				name: 'smsText',
				type: 'string',
				key: 'message',
				required: true,
				rows: 4,
				default: '',
				description: 'The text to send, up to 1600 characters',
			},
		],
	},
	{
		value: 'sendWhatsApp',
		name: 'Send WhatsApp',
		action: 'Send WhatsApp message to contact',
		description:
			'Send a WhatsApp message to an opted-in contact: free text within 24 hours of their last message, else an approved template',
		method: 'POST',
		path: '/whatsapp/subscribers/{messageContactId}/send',
		pro: true,
		hint: SEND_HINT,
		fields: [
			CONTACT_ID,
			{
				displayName: 'Type',
				name: 'whatsAppType',
				type: 'options',
				key: 'message_type',
				default: 'session',
				options: [
					{ name: 'Free Text', value: 'session' },
					{ name: 'Template', value: 'template' },
				],
				description: 'Whether to send free text or an approved template',
			},
			{
				displayName: 'Message',
				name: 'whatsAppText',
				type: 'string',
				key: 'message',
				rows: 4,
				required: true,
				showWhen: { whatsAppType: ['session'] },
				default: '',
				description: 'The text to send. Smart codes work.',
			},
		],
		options: [
			{
				displayName: 'Template Name',
				name: 'template_name',
				type: 'string',
				default: '',
				placeholder: 'e.g. order_update',
				description: "For a template: the approved template's name",
			},
			{
				displayName: 'Template Language',
				name: 'template_language',
				type: 'string',
				default: '',
				placeholder: 'e.g. en_US',
				description: 'For a template: the language version to use',
			},
			{
				displayName: 'Template Variables',
				name: 'template_variables',
				type: 'json',
				default: '{ "1": "{{contact.first_name}}" }',
				description:
					'For a template: the value or smart code for each body variable, by its number',
			},
		],
	},
	{
		value: 'getContactMessages',
		name: 'Get Contact Messages',
		action: 'Get SMS or WhatsApp messages for contact',
		description: "List a contact's messages on one channel",
		method: 'GET',
		path: '/messaging/subscribers/{messageContactId}/logs',
		pro: true,
		rootProperty: 'logs',
		list: 'paged',
		fields: [CONTACT_ID, CHANNEL_QUERY],
		options: [
			{
				displayName: 'Type',
				name: 'filter',
				type: 'options',
				in: 'query',
				default: 'all',
				options: [
					{ name: 'All', value: 'all' },
					{ name: 'Automation', value: 'automation' },
					{ name: 'Campaign', value: 'campaign' },
					{ name: 'Incoming', value: 'incoming' },
					{ name: 'Sent One by One', value: 'custom_sms' },
				],
				description: 'Only messages of this type',
			},
			{
				displayName: 'Order',
				name: 'order',
				type: 'options',
				in: 'query',
				default: 'desc',
				options: [
					{ name: 'Newest First', value: 'desc' },
					{ name: 'Oldest First', value: 'asc' },
				],
				description: 'The sort direction',
			},
		],
	},
	{
		value: 'getWhatsAppMessages',
		name: 'Get Contact WhatsApp Messages',
		action: 'Get WhatsApp messages for contact',
		description: "List a contact's WhatsApp messages with media and template details",
		method: 'GET',
		path: '/whatsapp/subscribers/{messageContactId}/messages',
		pro: true,
		rootProperty: 'messages',
		list: 'paged',
		fields: [CONTACT_ID],
		options: [
			{
				displayName: 'Type',
				name: 'filter_type',
				type: 'options',
				in: 'query',
				default: 'sent',
				options: [
					{ name: 'Campaign', value: 'campaign' },
					{ name: 'Other Sent', value: 'custom' },
					{ name: 'Read', value: 'read' },
					{ name: 'Received', value: 'received' },
					{ name: 'Sent', value: 'sent' },
				],
				description: 'Only messages of this type',
			},
			{
				displayName: 'Order',
				name: 'order',
				type: 'options',
				in: 'query',
				default: 'desc',
				options: [
					{ name: 'Newest First', value: 'desc' },
					{ name: 'Oldest First', value: 'asc' },
				],
				description: 'The sort direction',
			},
		],
	},
	{
		value: 'getContactStats',
		name: 'Get Contact Stats',
		action: 'Get SMS or WhatsApp stats for contact',
		description: "Count a contact's messages on one channel by type and status",
		method: 'GET',
		path: '/messaging/subscribers/{messageContactId}/stats',
		pro: true,
		rootProperty: 'stats',
		fields: [CONTACT_ID, CHANNEL_QUERY],
	},
	{
		value: 'getWhatsAppStats',
		name: 'Get Contact WhatsApp Stats',
		action: 'Get WhatsApp stats for contact',
		description: "Count a contact's WhatsApp messages: sent, received, campaign and read",
		method: 'GET',
		path: '/whatsapp/subscribers/{messageContactId}/stats',
		pro: true,
		rootProperty: 'stats',
		fields: [CONTACT_ID],
	},
	{
		value: 'getWhatsAppSession',
		name: 'Get Contact WhatsApp Window',
		action: 'Get WhatsApp reply window for contact',
		description:
			'Check whether free text can be sent: WhatsApp allows it for 24 hours after the contact last wrote',
		method: 'GET',
		path: '/whatsapp/subscribers/{messageContactId}/session',
		pro: true,
		rootProperty: 'session',
		fields: [CONTACT_ID],
	},
	{
		value: 'getConsent',
		name: 'Get Contact Consent',
		action: 'Get SMS or WhatsApp consent for contact',
		description: "Get a contact's consent on a channel and whether messages can be sent",
		method: 'GET',
		path: '/messaging/subscribers/{messageContactId}/consent',
		pro: true,
		rootProperty: 'consent',
		fields: [CONTACT_ID, CHANNEL_QUERY],
	},
	{
		value: 'updateConsent',
		name: 'Update Contact Consent',
		action: 'Update SMS or WhatsApp consent for contact',
		description:
			"Set a contact's consent on a channel. It applies to the phone number, so contacts sharing it change too.",
		method: 'POST',
		path: '/messaging/subscribers/{messageContactId}/consent',
		pro: true,
		fields: [
			CONTACT_ID,
			CHANNEL_BODY,
			{
				displayName: 'Consent',
				name: 'messageConsent',
				type: 'options',
				key: 'status',
				default: 'subscribed',
				options: [
					{ name: 'Bounced', value: 'bounced' },
					{ name: 'Pending', value: 'pending' },
					{ name: 'Subscribed', value: 'subscribed' },
					{ name: 'Unsubscribed', value: 'unsubscribed' },
				],
				description: 'The new consent status',
			},
		],
	},
	{
		value: 'getMigrationStatus',
		name: 'Get Old SMS Move Status',
		action: 'Get old SMS message move status',
		description:
			'Count the messages in the SMS table of older FluentCRM versions and how many have moved to Messaging',
		method: 'GET',
		path: '/messaging/migration',
		pro: true,
		rootProperty: 'migration',
	},
	{
		value: 'migrate',
		name: 'Move Old SMS Messages',
		action: 'Move old SMS messages',
		description:
			'Move messages from the SMS table of older FluentCRM versions into Messaging. Runs until every message has moved.',
		method: 'POST',
		path: '/messaging/migration/migrate',
		pro: true,
		postReceive: [migrateLoop],
	},
];

const built = buildResource('message', ops);

export const messageOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['message'] } },
	options: built.operations.sort((a, b) => a.name.localeCompare(b.name)),
	default: 'getAll',
};

export const messageFields: INodeProperties[] = built.fields;
