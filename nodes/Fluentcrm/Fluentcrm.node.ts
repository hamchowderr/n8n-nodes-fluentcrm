import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';
import { listSearch, loadOptions } from './listSearch';
import { automationFields, automationOperations } from './resources/automation';
import { campaignFields, campaignOperations } from './resources/campaign';
import { companyFieldsDescription, companyOperations } from './resources/company';
import { companyNoteFields, companyNoteOperations } from './resources/companyNote';
import { contactFieldsDescription, contactOperations } from './resources/contact';
import { contactNoteFields, contactNoteOperations } from './resources/contactNote';
import { customFieldFields, customFieldOperations } from './resources/customField';
import { emailPatternFields, emailPatternOperations } from './resources/emailPattern';
import { labelFields, labelOperations } from './resources/label';
import { reportFields, reportOperations } from './resources/report';
import { listResource, tagResource } from './resources/segment';
import { sequenceFields, sequenceOperations } from './resources/sequence';
import { sequenceEmailFields, sequenceEmailOperations } from './resources/sequenceEmail';
import { templateFields, templateOperations } from './resources/template';
import { webhookFields, webhookOperations } from './resources/webhook';

export class Fluentcrm implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FluentCRM',
		name: 'fluentcrm',
		icon: { light: 'file:../../icons/fluentcrm.svg', dark: 'file:../../icons/fluentcrm.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Manage contacts, companies, campaigns, automations and more in FluentCRM',
		defaults: {
			name: 'FluentCRM',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'fluentcrmApi', required: true }],
		requestDefaults: {
			// The credential turns these relative paths into the site's REST URL.
			ignoreHttpStatusErrors: true,
			returnFullResponse: true,
			headers: {
				Accept: 'application/json',
				'Content-Type': 'application/json',
			},
		},
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Automation', value: 'automation' },
					{ name: 'Campaign', value: 'campaign' },
					{ name: 'Company', value: 'company' },
					{ name: 'Company Note', value: 'companyNote' },
					{ name: 'Contact', value: 'contact' },
					{ name: 'Contact Note', value: 'contactNote' },
					{ name: 'Custom Field', value: 'customField' },
					{ name: 'Email Pattern', value: 'emailPattern' },
					{ name: 'Email Sequence', value: 'sequence' },
					{ name: 'Label', value: 'label' },
					{ name: 'List', value: 'list' },
					{ name: 'Report', value: 'report' },
					{ name: 'Sequence Email', value: 'sequenceEmail' },
					{ name: 'Tag', value: 'tag' },
					{ name: 'Template', value: 'template' },
					{ name: 'Webhook', value: 'webhook' },
				],
				default: 'contact',
			},
			contactOperations,
			...contactFieldsDescription,
			contactNoteOperations,
			...contactNoteFields,
			tagResource.operations,
			...tagResource.fields,
			listResource.operations,
			...listResource.fields,
			companyOperations,
			...companyFieldsDescription,
			companyNoteOperations,
			...companyNoteFields,
			sequenceOperations,
			...sequenceFields,
			sequenceEmailOperations,
			...sequenceEmailFields,
			customFieldOperations,
			...customFieldFields,
			templateOperations,
			...templateFields,
			campaignOperations,
			...campaignFields,
			automationOperations,
			...automationFields,
			labelOperations,
			...labelFields,
			webhookOperations,
			...webhookFields,
			emailPatternOperations,
			...emailPatternFields,
			reportOperations,
			...reportFields,
		],
	};

	methods = { listSearch, loadOptions };
}
