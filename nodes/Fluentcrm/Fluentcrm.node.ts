import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';
import { listSearch, loadOptions } from './listSearch';
import { contactFieldsDescription, contactOperations } from './resources/contact';

export class Fluentcrm implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FluentCRM',
		name: 'fluentcrm',
		icon: { light: 'file:../../icons/fluentcrm.svg', dark: 'file:../../icons/fluentcrm.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Manage contacts, tags, lists and companies in FluentCRM',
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
					{ name: 'Contact', value: 'contact' },
				],
				default: 'contact',
			},
			contactOperations,
			...contactFieldsDescription,
		],
	};

	methods = { listSearch, loadOptions };
}
