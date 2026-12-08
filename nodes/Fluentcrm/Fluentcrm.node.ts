import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';
import { listSearch, loadOptions } from './listSearch';
import { abandonedCartFields, abandonedCartOperations } from './resources/abandonedCart';
import { automationFields, automationOperations } from './resources/automation';
import { campaignFields, campaignOperations } from './resources/campaign';
import { companyFieldsDescription, companyOperations } from './resources/company';
import { companyNoteFields, companyNoteOperations } from './resources/companyNote';
import { contactFieldsDescription, contactOperations } from './resources/contact';
import { contactNoteFields, contactNoteOperations } from './resources/contactNote';
import { customFieldFields, customFieldOperations } from './resources/customField';
import { dynamicSegmentFields, dynamicSegmentOperations } from './resources/dynamicSegment';
import { emailEditorFields, emailEditorOperations } from './resources/emailEditor';
import {
	recurringCampaignFields,
	recurringCampaignOperations,
} from './resources/recurringCampaign';
import { smartLinkFields, smartLinkOperations } from './resources/smartLink';
import { messageFields, messageOperations } from './resources/message';
import { messageCampaignFields, messageCampaignOperations } from './resources/messageCampaign';
import { messageTemplateFields, messageTemplateOperations } from './resources/messageTemplate';
import { messageThreadFields, messageThreadOperations } from './resources/messageThread';
import { emailPatternFields, emailPatternOperations } from './resources/emailPattern';
import { formFields, formOperations } from './resources/form';
import { aiFields, aiOperations } from './resources/ai';
import { docFields, docOperations } from './resources/doc';
import { importFields, importOperations } from './resources/import';
import { globalSearchFields, globalSearchOperations } from './resources/globalSearch';
import { labelFields, labelOperations } from './resources/label';
import { reportFields, reportOperations } from './resources/report';
import { listResource, tagResource } from './resources/segment';
import { sequenceFields, sequenceOperations } from './resources/sequence';
import { settingFields, settingOperations } from './resources/setting';
import { sequenceEmailFields, sequenceEmailOperations } from './resources/sequenceEmail';
import { templateFields, templateOperations } from './resources/template';
import { webhookFields, webhookOperations } from './resources/webhook';
import { DEFAULT_VERSION, NODE_VERSIONS } from './shared/versioning';
import { wpUserFields, wpUserOperations } from './resources/wpUser';

export class Fluentcrm implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FluentCRM',
		name: 'fluentcrm',
		icon: { light: 'file:../../icons/fluentcrm.svg', dark: 'file:../../icons/fluentcrm.dark.svg' },
		group: ['transform'],
		version: NODE_VERSIONS,
		defaultVersion: DEFAULT_VERSION,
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
					{ name: 'Abandoned Cart', value: 'abandonedCart' },
					{ name: 'AI', value: 'ai' },
					{ name: 'Automation', value: 'automation' },
					{ name: 'Campaign', value: 'campaign' },
					{ name: 'Company', value: 'company' },
					{ name: 'Company Note', value: 'companyNote' },
					{ name: 'Contact', value: 'contact' },
					{ name: 'Contact Note', value: 'contactNote' },
					{ name: 'Custom Field', value: 'customField' },
					{ name: 'Dynamic Segment', value: 'dynamicSegment' },
					{ name: 'Email Editor', value: 'emailEditor' },
					{ name: 'Email Pattern', value: 'emailPattern' },
					{ name: 'Email Sequence', value: 'sequence' },
					{ name: 'Form', value: 'form' },
					{ name: 'Global Search', value: 'globalSearch' },
					{ name: 'Help Article', value: 'doc' },
					{ name: 'Import', value: 'import' },
					{ name: 'Label', value: 'label' },
					{ name: 'List', value: 'list' },
					{ name: 'Recurring Campaign', value: 'recurringCampaign' },
					{ name: 'Report', value: 'report' },
					{ name: 'Sequence Email', value: 'sequenceEmail' },
					{ name: 'Setting', value: 'setting' },
					{ name: 'Smart Link', value: 'smartLink' },
					{ name: 'SMS/WhatsApp Campaign', value: 'messageCampaign' },
					{ name: 'SMS/WhatsApp Conversation', value: 'messageThread' },
					{ name: 'SMS/WhatsApp Message', value: 'message' },
					{ name: 'SMS/WhatsApp Template', value: 'messageTemplate' },
					{ name: 'Tag', value: 'tag' },
					{ name: 'Template', value: 'template' },
					{ name: 'Webhook', value: 'webhook' },
					{ name: 'WordPress User', value: 'wpUser' },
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
			dynamicSegmentOperations,
			...dynamicSegmentFields,
			recurringCampaignOperations,
			...recurringCampaignFields,
			smartLinkOperations,
			...smartLinkFields,
			messageCampaignOperations,
			...messageCampaignFields,
			messageOperations,
			...messageFields,
			messageThreadOperations,
			...messageThreadFields,
			messageTemplateOperations,
			...messageTemplateFields,
			emailEditorOperations,
			...emailEditorFields,
			emailPatternOperations,
			...emailPatternFields,
			reportOperations,
			...reportFields,
			formOperations,
			...formFields,
			globalSearchOperations,
			...globalSearchFields,
			docOperations,
			...docFields,
			aiOperations,
			...aiFields,
			importOperations,
			...importFields,
			settingOperations,
			...settingFields,
			abandonedCartOperations,
			...abandonedCartFields,
			wpUserOperations,
			...wpUserFields,
		],
	};

	methods = { listSearch, loadOptions };
}
