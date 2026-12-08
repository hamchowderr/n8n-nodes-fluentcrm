import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { operationRouting } from '../../shared/routing';
import { movedIntoCollection } from '../../shared/versioning';

/**
 * FluentCRM's built-in AI writing helpers and their settings.
 * Routes: GET/POST /ai/settings, POST /ai/models, POST /ai/test, POST /ai/generate,
 * POST /ai/generate-email-body, POST /ai/contact-summary.
 */

const show = (operation: string[]) => ({ resource: ['ai'], operation });

const AI_HINT = "AI must be turned on and set up in FluentCRM's AI settings.";

/** The provider settings the settings, models and test routes take under `settings`. */
function providerSettings(context: IExecuteSingleFunctions): IDataObject {
	const settings: IDataObject = {
		provider: context.getNodeParameter('aiProvider'),
		api_key: context.getNodeParameter('aiApiKey', ''),
	};
	const operation = context.getNodeParameter('operation') as string;
	if (operation !== 'getModels') settings.model = context.getNodeParameter('aiModel', 'auto');
	if (operation === 'updateSettings') {
		settings.is_enabled = (context.getNodeParameter('aiEnabled', true) as boolean) ? 'yes' : 'no';
		settings.custom_prompt = context.getNodeParameter('aiCustomPrompt', '');
	}
	return settings;
}

/** preSend for Update Settings, Get Models and Test Connection: `{settings: {...}}`. */
export async function aiSettingsBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	return { ...requestOptions, body: { settings: providerSettings(this) } };
}

/** preSend for Generate Email Body: `{prompt, tone, audience, length, cta, context}`. */
export async function emailBodyRequest(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const options = this.getNodeParameter('emailBodyOptions', {}) as IDataObject;
	const body: IDataObject = { prompt: this.getNodeParameter('emailPrompt') };
	for (const key of ['tone', 'audience', 'length', 'cta'] as const) {
		if (options[key]) body[key] = options[key];
	}
	if (options.context) {
		let context: unknown = options.context;
		if (typeof context === 'string') {
			try {
				context = JSON.parse(context);
			} catch {
				throw new NodeOperationError(this.getNode(), "'Context' isn't valid JSON", {
					description: "Give a JSON object in 'Context'.",
				});
			}
		}
		body.context = context as IDataObject;
	}
	return { ...requestOptions, body };
}

export const aiOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['ai'] } },
	options: [
		{
			name: 'Generate Email Body',
			value: 'generateEmailBody',
			action: 'Generate email body',
			description: 'Write an email from a prompt, with subject line and preview text ideas',
			routing: operationRouting({
				method: 'POST',
				path: '/ai/generate-email-body',
				preSend: [emailBodyRequest],
				hint: AI_HINT,
			}),
		},
		{
			name: 'Get Contact Summary',
			value: 'getContactSummary',
			action: 'Get contact AI summary',
			description: "Get, or write, a short AI summary of a contact's activity",
			routing: operationRouting({
				method: 'POST',
				path: '/ai/contact-summary',
				hint: AI_HINT,
			}),
		},
		{
			name: 'Get Models',
			value: 'getModels',
			action: 'Get AI models',
			description: 'List the models a provider offers for the given API key',
			routing: operationRouting({
				method: 'POST',
				path: '/ai/models',
				preSend: [aiSettingsBody],
			}),
		},
		{
			name: 'Get Settings',
			value: 'getSettings',
			action: 'Get AI settings',
			description: "Read FluentCRM's AI settings. The API key comes back masked.",
			routing: operationRouting({ method: 'GET', path: '/ai/settings' }),
		},
		{
			name: 'Rewrite Text',
			value: 'generate',
			action: 'Rewrite text with AI',
			description: 'Rewrite, shorten, expand or fix the grammar of a text, or run a custom prompt',
			routing: operationRouting({ method: 'POST', path: '/ai/generate', hint: AI_HINT }),
		},
		{
			name: 'Test Connection',
			value: 'testConnection',
			action: 'Test AI connection',
			description: 'Check a provider, model and API key before saving them',
			routing: operationRouting({
				method: 'POST',
				path: '/ai/test',
				preSend: [aiSettingsBody],
			}),
		},
		{
			name: 'Update Settings',
			value: 'updateSettings',
			action: 'Update AI settings',
			description: "Turn FluentCRM's AI on or off and choose the provider, model and key",
			routing: operationRouting({
				method: 'POST',
				path: '/ai/settings',
				preSend: [aiSettingsBody],
			}),
		},
	],
	default: 'generate',
};

const PROVIDER_OPS = ['updateSettings', 'getModels', 'testConnection'];

export const aiFields: INodeProperties[] = [
	{
		displayName: 'Provider',
		name: 'aiProvider',
		type: 'options',
		required: true,
		default: 'claude',
		description: 'The AI service FluentCRM calls',
		options: [
			{ name: 'Anthropic Claude', value: 'claude' },
			{ name: 'Google Gemini', value: 'gemini' },
			{ name: 'OpenAI', value: 'open_ai' },
			{ name: 'OpenRouter', value: 'openrouter' },
			{ name: 'WordPress AI (WordPress 7.0+)', value: 'wordpress' },
		],
		displayOptions: { show: show(PROVIDER_OPS) },
	},
	{
		displayName: 'API Key',
		name: 'aiApiKey',
		type: 'string',
		typeOptions: { password: true },
		default: '',
		description:
			"The provider's API key. Not needed for WordPress AI. A masked key from 'Get Settings' keeps the saved one.",
		displayOptions: { show: show(PROVIDER_OPS) },
	},
	{
		displayName: 'Model',
		name: 'aiModel',
		type: 'string',
		default: 'auto',
		placeholder: 'e.g. auto',
		description: "The model to use, or 'auto' for FluentCRM's choice. 'Get Models' lists them.",
		displayOptions: { show: show(['updateSettings', 'testConnection']) },
	},
	{
		displayName: 'Enabled',
		name: 'aiEnabled',
		type: 'boolean',
		default: true,
		description: "Whether FluentCRM's AI features are on",
		displayOptions: { show: show(['updateSettings']) },
	},
	{
		displayName: 'Custom Instructions',
		name: 'aiCustomPrompt',
		type: 'string',
		typeOptions: { rows: 3 },
		default: '',
		description: 'Instructions FluentCRM adds to every AI request, such as your brand voice',
		displayOptions: { show: show(['updateSettings']) },
	},
	{
		displayName: 'Action',
		name: 'aiAction',
		type: 'options',
		required: true,
		default: 'rewrite',
		description: 'What to do with the text',
		options: [
			{ name: 'Custom Prompt', value: 'custom' },
			{ name: 'Expand', value: 'expand' },
			{ name: 'Fix Grammar', value: 'fix_grammar' },
			{ name: 'Rewrite', value: 'rewrite' },
			{ name: 'Shorten', value: 'shorten' },
		],
		displayOptions: { show: show(['generate']) },
		routing: { send: { type: 'body', property: 'action' } },
	},
	{
		displayName: 'Text',
		name: 'aiContent',
		type: 'string',
		typeOptions: { rows: 4 },
		required: true,
		default: '',
		description: 'The text to work on',
		displayOptions: { show: show(['generate']), hide: { aiAction: ['custom'] } },
		routing: { send: { type: 'body', property: 'content' } },
	},
	{
		displayName: 'Text',
		name: 'aiContent',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		description: "The text the prompt works on, if any. 'Custom Prompt' can run without it.",
		displayOptions: { show: { ...show(['generate']), aiAction: ['custom'] } },
		routing: { send: { type: 'body', property: 'content' } },
	},
	...movedIntoCollection({
		collection: 'generateOptions',
		displayName: 'Options',
		placeholder: 'Add Option',
		show: show(['generate']),
		moved: [
			{
				displayName: 'Tone',
				name: 'aiTone',
				type: 'string',
				default: '',
				placeholder: 'e.g. friendly',
				description: 'The tone of voice to write in',
				displayOptions: { show: show(['generate']) },
				routing: { send: { type: 'body', property: 'tone' } },
			},
		],
	}),
	{
		displayName: 'Prompt',
		name: 'aiPrompt',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		description: "The instruction for 'Custom Prompt'",
		displayOptions: { show: { ...show(['generate']), aiAction: ['custom'] } },
		routing: { send: { type: 'body', property: 'custom_prompt' } },
	},
	{
		displayName: 'Prompt',
		name: 'emailPrompt',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		placeholder: 'e.g. Announce our December webinar on email automation',
		description: 'What the email should be about',
		displayOptions: { show: show(['generateEmailBody']) },
	},
	{
		displayName: 'Options',
		name: 'emailBodyOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show(['generateEmailBody']) },
		options: [
			{
				displayName: 'Audience',
				name: 'audience',
				type: 'string',
				default: '',
				description: 'Who the email is for',
			},
			{
				displayName: 'Call to Action',
				name: 'cta',
				type: 'string',
				default: '',
				description: 'What the reader should do',
			},
			{
				displayName: 'Context',
				name: 'context',
				type: 'json',
				default: '{}',
				description: 'Extra context as JSON, such as output_format',
			},
			{
				displayName: 'Length',
				name: 'length',
				type: 'options',
				default: 'medium',
				options: [
					{ name: 'Long', value: 'long' },
					{ name: 'Medium', value: 'medium' },
					{ name: 'Short', value: 'short' },
				],
				description: 'How long the email should be',
			},
			{
				displayName: 'Tone',
				name: 'tone',
				type: 'string',
				default: 'friendly',
				description: 'The tone of voice to write in',
			},
		],
	},
	{
		displayName: 'Contact ID',
		name: 'summaryContactId',
		type: 'number',
		required: true,
		default: 0,
		description: 'The contact to summarise',
		displayOptions: { show: show(['getContactSummary']) },
		routing: { send: { type: 'body', property: 'subscriber_id' } },
	},
	{
		displayName: 'Write',
		name: 'summaryMode',
		type: 'options',
		default: 'generate',
		description: 'Whether to reuse a saved summary',
		options: [
			{ name: 'Saved Summary Only', value: 'cached' },
			{ name: 'Saved, or a New One If None', value: 'generate' },
			{ name: 'Always a New One', value: 'regenerate' },
		],
		displayOptions: { show: show(['getContactSummary']) },
		routing: {
			send: {
				preSend: [
					async function (this: IExecuteSingleFunctions, requestOptions: IHttpRequestOptions) {
						const mode = this.getNodeParameter('summaryMode', 'generate') as string;
						const body = { ...((requestOptions.body as IDataObject) ?? {}) };
						if (mode !== 'cached') body.generate = 'yes';
						if (mode === 'regenerate') body.regenerate = 'yes';
						return { ...requestOptions, body };
					},
				],
			},
		},
	},
];
