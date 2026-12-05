import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';
import { listSearch, loadOptions } from './listSearch';
import { automationFields, automationOperations } from './resources/automation';
import { campaignFields, campaignOperations } from './resources/campaign';
import { companyFieldsDescription, companyOperations } from './resources/company';
import { companyNoteFields, companyNoteOperations } from './resources/companyNote';
import { contactFieldsDescription, contactOperations } from './resources/contact';
import { contactNoteFields, contactNoteOperations } from './resources/contactNote';
import { customFieldFields, customFieldOperations } from './resources/customField';
import { listResource, tagResource } from './resources/segment';
import { sequenceFields, sequenceOperations } from './resources/sequence';
import { sequenceEmailFields, sequenceEmailOperations } from './resources/sequenceEmail';
import { templateFields, templateOperations } from './resources/template';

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
					{ name: 'Email Sequence', value: 'sequence' },
					{ name: 'List', value: 'list' },
					{ name: 'Sequence Email', value: 'sequenceEmail' },
					{ name: 'Tag', value: 'tag' },
					{ name: 'Template', value: 'template' },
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
		],
	};

	methods = { listSearch, loadOptions };
}
