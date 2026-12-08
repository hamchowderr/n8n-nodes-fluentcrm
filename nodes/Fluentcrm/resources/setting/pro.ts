import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { buildResource, type BuiltOperation } from '../../shared/builder';
import { markSuccess } from '../../shared/routing';
import { fluentApiRequest } from '../../shared/transport';

/**
 * FluentCRM Pro settings: the Pro licence, CRM managers and the SMS and WhatsApp
 * providers. Routes: GET/POST/DELETE /campaign-pro-settings/license,
 * GET/POST /campaign-pro-settings/managers, PUT/DELETE /campaign-pro-settings/managers/{id},
 * GET/POST /campaign-pro-settings/sms, POST /campaign-pro-settings/sms/disable,
 * GET/POST /campaign-pro-settings/whatsapp-settings.
 */

const SETTINGS_HINT = 'Changing settings needs an Administrator account.';
const MESSAGING_NOTE =
	" Needs the Messaging feature on ('Update Feature Settings', messaging_module).";

function deepMerge(base: IDataObject, changes: IDataObject): IDataObject {
	const out: IDataObject = { ...base };
	for (const [key, value] of Object.entries(changes)) {
		const current = out[key];
		out[key] =
			value &&
			typeof value === 'object' &&
			!Array.isArray(value) &&
			current &&
			typeof current === 'object' &&
			!Array.isArray(current)
				? deepMerge(current as IDataObject, value as IDataObject)
				: value;
	}
	return out;
}

/**
 * preSend factory for the SMS and WhatsApp saves. FluentCRM resets every provider
 * field the request leaves out, so the current settings (secrets come back masked
 * as '****…', which FluentCRM keeps as they are) are read first and the changes
 * merged over them.
 */
export function messagingSettingsBody(path: string, parameter: string) {
	return async function (
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const raw = this.getNodeParameter(parameter, '{}');
		let changes: unknown = raw;
		if (typeof raw === 'string') {
			try {
				changes = JSON.parse(raw || '{}');
			} catch {
				changes = undefined;
			}
		}
		if (!changes || typeof changes !== 'object' || Array.isArray(changes)) {
			throw new NodeOperationError(this.getNode(), "'Settings' isn't a JSON object", {
				description: "Give a JSON object in 'Settings'.",
			});
		}
		const current = (await fluentApiRequest.call(this, 'GET', path)) as IDataObject;
		const settings = deepMerge((current.settings as IDataObject) ?? {}, changes as IDataObject);
		return { ...requestOptions, body: { settings } };
	};
}

/** postReceive for Get Managers: one item per manager. */
export async function managerItems(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const managers = (items[0]?.json.managers as IDataObject | undefined) ?? {};
	const list = (managers.data as IDataObject[] | undefined) ?? [];
	return list.map((json) => ({ json }));
}

const MANAGER_FIELDS = [
	{
		displayName: 'Email',
		name: 'managerEmail',
		type: 'string' as const,
		key: 'manager.email',
		required: true,
		placeholder: 'name@email.com',
		description:
			'Email of an existing WordPress user. FluentCRM finds the user by this email, also on Update.',
	},
	{
		displayName: 'Permissions',
		name: 'managerPermissions',
		type: 'string' as const,
		key: 'manager.permissions',
		list: true,
		required: true,
		placeholder: 'e.g. fcrm_read_contacts, fcrm_manage_contacts',
		description:
			"FluentCRM permission slugs, comma-separated. They replace the user's current FluentCRM permissions. 'Get Managers' lists them under 'permissions'.",
	},
];

const ops: BuiltOperation[] = [
	{
		value: 'getLicense',
		name: 'Get License',
		action: 'Get pro license status',
		description:
			"Read the Pro licence status. FluentCRM checks it with WPManageNinja's licence server first.",
		method: 'GET',
		path: '/campaign-pro-settings/license',
		pro: true,
	},
	{
		value: 'activateLicense',
		name: 'Activate License',
		action: 'Activate pro license',
		description: 'Activate a FluentCRM Pro licence key on this site',
		method: 'POST',
		path: '/campaign-pro-settings/license',
		pro: true,
		hint: SETTINGS_HINT,
		fields: [
			{
				displayName: 'License Key',
				name: 'licenseKey',
				type: 'string',
				default: '',
				key: 'license_key',
				required: true,
				description: 'The FluentCRM Pro licence key from your WPManageNinja account',
			},
		],
	},
	{
		value: 'deactivateLicense',
		name: 'Deactivate License',
		action: 'Deactivate pro license',
		description:
			"Remove the Pro licence from this site. FluentCRM clears it locally even if the licence server can't be reached.",
		method: 'DELETE',
		path: '/campaign-pro-settings/license',
		pro: true,
		hint: SETTINGS_HINT,
	},
	{
		value: 'getManagers',
		name: 'Get Managers',
		action: 'Get CRM managers',
		description: 'List the WordPress users who have FluentCRM permissions',
		method: 'GET',
		path: '/campaign-pro-settings/managers',
		pro: true,
		list: 'paged',
		postReceive: [managerItems],
	},
	{
		value: 'addManager',
		name: 'Add Manager',
		action: 'Add CRM manager',
		description: 'Give a WordPress user FluentCRM permissions',
		method: 'POST',
		path: '/campaign-pro-settings/managers',
		pro: true,
		hint: SETTINGS_HINT,
		fields: MANAGER_FIELDS,
		postReceive: [markSuccess],
	},
	{
		value: 'updateManager',
		name: 'Update Manager',
		action: 'Update CRM manager',
		description: "Replace a manager's FluentCRM permissions",
		method: 'PUT',
		path: '/campaign-pro-settings/managers/{managerUserId}',
		pro: true,
		hint: SETTINGS_HINT,
		fields: [
			{
				displayName: 'User ID',
				name: 'managerUserId',
				type: 'number',
				default: 0,
				in: 'path',
				required: true,
				description: 'The WordPress user ID of the manager',
			},
			...MANAGER_FIELDS,
		],
		postReceive: [markSuccess],
	},
	{
		value: 'removeManager',
		name: 'Remove Manager',
		action: 'Remove CRM manager',
		description: "Take away a user's FluentCRM permissions. The WordPress user stays.",
		method: 'DELETE',
		path: '/campaign-pro-settings/managers/{managerUserId}',
		pro: true,
		hint: SETTINGS_HINT,
		fields: [
			{
				displayName: 'User ID',
				name: 'managerUserId',
				type: 'number',
				default: 0,
				in: 'path',
				required: true,
				description: 'The WordPress user ID of the manager',
			},
		],
		deleted: true,
	},
	{
		value: 'getSmsSettings',
		name: 'Get SMS Settings',
		action: 'Get SMS settings',
		description: 'Read the SMS provider settings. Secrets come back masked.' + MESSAGING_NOTE,
		method: 'GET',
		path: '/campaign-pro-settings/sms',
		pro: true,
	},
	{
		value: 'updateSmsSettings',
		name: 'Update SMS Settings',
		action: 'Update SMS settings',
		description:
			'Turn SMS on and set the provider and its credentials. Keys you leave out keep their values.' +
			MESSAGING_NOTE,
		method: 'POST',
		path: '/campaign-pro-settings/sms',
		pro: true,
		hint: SETTINGS_HINT,
		preSend: [messagingSettingsBody('/campaign-pro-settings/sms', 'smsSettings')],
		fields: [
			{
				displayName: 'Settings',
				name: 'smsSettings',
				type: 'json',
				in: 'none',
				required: true,
				default:
					'{\n  "enabled": "yes",\n  "sms_provider": "twilio",\n  "twilio": { "account_sid": "", "auth_token": "", "from_number": "" }\n}',
				description:
					"The settings to change, as JSON: 'enabled' ('yes' or 'no'), 'sms_provider' and one object per provider ('twilio', 'aws_end_user_message'). 'Get SMS Settings' shows every key.",
			},
		],
	},
	{
		value: 'disableSms',
		name: 'Disable SMS',
		action: 'Disable SMS',
		description: 'Turn SMS off. Provider credentials are kept.',
		method: 'POST',
		path: '/campaign-pro-settings/sms/disable',
		pro: true,
		hint: SETTINGS_HINT,
	},
	{
		value: 'getWhatsAppSettings',
		name: 'Get WhatsApp Settings',
		action: 'Get WhatsApp settings',
		description: 'Read the WhatsApp provider settings. Secrets come back masked.' + MESSAGING_NOTE,
		method: 'GET',
		path: '/campaign-pro-settings/whatsapp-settings',
		pro: true,
	},
	{
		value: 'updateWhatsAppSettings',
		name: 'Update WhatsApp Settings',
		action: 'Update WhatsApp settings',
		description:
			'Turn WhatsApp on and set the provider and its credentials. Keys you leave out keep their values.' +
			MESSAGING_NOTE,
		method: 'POST',
		path: '/campaign-pro-settings/whatsapp-settings',
		pro: true,
		hint: SETTINGS_HINT,
		preSend: [
			messagingSettingsBody('/campaign-pro-settings/whatsapp-settings', 'whatsAppSettings'),
		],
		fields: [
			{
				displayName: 'Settings',
				name: 'whatsAppSettings',
				type: 'json',
				in: 'none',
				required: true,
				default:
					'{\n  "enabled": "yes",\n  "whatsapp_provider": "meta_cloud",\n  "meta_cloud": { "waba_id": "", "phone_number_id": "", "access_token": "", "app_secret": "", "verify_token": "" }\n}',
				description:
					"The settings to change, as JSON: 'enabled' ('yes' or 'no'), 'whatsapp_provider' and one object per provider ('meta_cloud', 'twilio_whatsapp'). 'Get WhatsApp Settings' shows every key.",
			},
		],
	},
];

const built = buildResource('setting', ops);
export const proSettingOperations = built.operations;
export const proSettingFields = built.fields;
