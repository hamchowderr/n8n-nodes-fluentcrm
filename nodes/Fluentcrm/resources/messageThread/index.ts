import type { INodeProperties } from 'n8n-workflow';
import { buildResource, type BuiltOperation, type FieldSpec } from '../../shared/builder';
import { MESSAGING_NOTE } from '../messageCampaign';

/**
 * FluentCRM Pro conversations (the Messaging inbox): one thread per channel and
 * phone number. Routes: GET/POST /messaging/threads,
 * GET /messaging/threads/recipients, POST /messaging/threads/{id}/consent,
 * POST /messaging/threads/{id}/contact, GET/POST /messaging/threads/{id}/messages,
 * POST /messaging/threads/{id}/seen.
 */

const THREAD_ID: FieldSpec = {
	displayName: 'Conversation ID',
	name: 'threadId',
	type: 'number',
	in: 'path',
	required: true,
	default: 0,
	description: "The conversation's ID. 'Get Many' lists them.",
};

const CHANNEL: FieldSpec = {
	displayName: 'Channel',
	name: 'threadChannel',
	type: 'options',
	key: 'channel',
	default: 'sms',
	options: [
		{ name: 'SMS', value: 'sms' },
		{ name: 'WhatsApp', value: 'whatsapp' },
	],
	description: 'The messaging channel. It must be turned on.',
};

const ops: BuiltOperation[] = [
	{
		value: 'getAll',
		name: 'Get Many',
		action: 'Get many conversations',
		description:
			'List SMS and WhatsApp conversations, most recently active first.' + MESSAGING_NOTE,
		method: 'GET',
		path: '/messaging/threads',
		pro: true,
		rootProperty: 'conversations',
		list: 'paged',
		options: [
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
				description: 'Only conversations on this channel',
			},
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				in: 'query',
				default: '',
				description: 'A phone number to look for',
			},
			{
				displayName: 'Unread Only',
				name: 'unread_only',
				type: 'boolean',
				in: 'query',
				default: false,
				description: 'Whether to list only conversations with unread messages',
			},
		],
	},
	{
		value: 'create',
		name: 'Create',
		action: 'Create conversation',
		description:
			'Start an empty conversation with a contact or a phone number. Sends nothing; a conversation that exists answers 409.',
		method: 'POST',
		path: '/messaging/threads',
		pro: true,
		fields: [CHANNEL],
		options: [
			{
				displayName: 'Contact ID',
				name: 'contact_id',
				type: 'number',
				default: 0,
				description: 'The contact to message. Their phone number is used.',
			},
			{
				displayName: 'Phone Number',
				name: 'phone_number',
				type: 'string',
				default: '',
				placeholder: 'e.g. +15550100',
				description: "The number to message, when no 'Contact ID' is set",
			},
		],
	},
	{
		value: 'getMessages',
		name: 'Get Messages',
		action: 'Get conversation messages',
		description:
			"List a conversation's messages, newest first in pages of 100, each page oldest first. Doesn't mark them read.",
		method: 'GET',
		path: '/messaging/threads/{threadId}/messages',
		pro: true,
		rootProperty: 'messages',
		listFromV2: true,
		pager: {
			sizeKey: 'per_page',
			pageSize: 100,
			mode: 'cursor',
			stepKey: 'before',
			// Each page is oldest first; the next page is older than its first message.
			cursorOf: (items) => items[0]?.json.id,
		},
		fields: [THREAD_ID],
		options: [
			{
				displayName: 'Before Message ID',
				name: 'before',
				type: 'number',
				in: 'query',
				default: 0,
				description: 'Only messages older than this message, to page back',
				v1Only: true,
			},
			{
				displayName: 'Page Size',
				name: 'per_page',
				type: 'number',
				in: 'query',
				default: 25,
				description: 'How many messages to return, 1 to 100',
				v1Only: true,
			},
		],
	},
	{
		value: 'send',
		name: 'Send Message',
		action: 'Send conversation message',
		description:
			'Send a message in a conversation: text, or for WhatsApp an approved template (free text only within 24 hours of their last message)',
		method: 'POST',
		path: '/messaging/threads/{threadId}/messages',
		pro: true,
		hint: 'This sends a real message.',
		rootProperty: 'sent_message',
		fields: [
			THREAD_ID,
			{
				displayName: 'Type',
				name: 'threadMessageType',
				type: 'options',
				key: 'message_type',
				default: 'text',
				options: [
					{ name: 'Text', value: 'text' },
					{ name: 'WhatsApp Template', value: 'template' },
				],
				description: 'Whether to send text or an approved WhatsApp template',
			},
			{
				displayName: 'Message',
				name: 'threadMessageText',
				type: 'string',
				key: 'content',
				rows: 4,
				required: true,
				showWhen: { threadMessageType: ['text'] },
				default: '',
				description: 'What to send. Smart codes are not filled in here.',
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
		value: 'markSeen',
		name: 'Mark as Read',
		action: 'Mark conversation as read',
		description: 'Clear the unread count. Sends no read receipt.',
		method: 'POST',
		path: '/messaging/threads/{threadId}/seen',
		pro: true,
		fields: [THREAD_ID],
	},
	{
		value: 'linkContact',
		name: 'Link Contact',
		action: 'Link contact to conversation',
		description:
			"Link a conversation to the contact with the same phone number. Doesn't create contacts.",
		method: 'POST',
		path: '/messaging/threads/{threadId}/contact',
		pro: true,
		rootProperty: 'thread',
		fields: [
			THREAD_ID,
			{
				displayName: 'Contact ID',
				name: 'threadContactId',
				type: 'number',
				key: 'contact_id',
				required: true,
				default: 0,
				description: "The contact's FluentCRM ID. Their phone must match the conversation's.",
			},
		],
	},
	{
		value: 'updateConsent',
		name: 'Update Consent',
		action: 'Update conversation consent',
		description:
			"Set the consent of a conversation's phone number on its channel, with or without a contact",
		method: 'POST',
		path: '/messaging/threads/{threadId}/consent',
		pro: true,
		fields: [
			THREAD_ID,
			{
				displayName: 'Consent',
				name: 'threadConsent',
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
		value: 'findRecipients',
		name: 'Find Recipients',
		action: 'Find conversation recipients',
		description:
			'Search contacts with a phone number to message, with whether each can be sent to and their open conversation',
		method: 'GET',
		path: '/messaging/threads/recipients',
		pro: true,
		fields: [
			{ ...CHANNEL, name: 'threadRecipientChannel', in: 'query' },
			{
				displayName: 'Search',
				name: 'threadRecipientSearch',
				type: 'string',
				in: 'query',
				key: 'search',
				default: '',
				placeholder: 'e.g. 555',
				description: 'Part of a phone number, 3 digits or more. Empty lists the newest contacts.',
			},
		],
	},
];

const built = buildResource('messageThread', ops);

export const messageThreadOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['messageThread'] } },
	options: built.operations.sort((a, b) => a.name.localeCompare(b.name)),
	default: 'getAll',
};

export const messageThreadFields: INodeProperties[] = built.fields;
