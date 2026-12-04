import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

export class FluentcrmApi implements ICredentialType {
	name = 'fluentcrmApi';

	displayName = 'FluentCRM API';

	icon: Icon = { light: 'file:../nodes/Fluentcrm/fluentcrm.svg', dark: 'file:../nodes/Fluentcrm/fluentcrm.svg' };

	// Link to your community node's README
	documentationUrl = 'https://github.com/org/-fluentcrm?tab=readme-ov-file#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Username',
			name: 'username',
			type: 'string',
			default: '',
		},
		{
			displayName: 'Password',
			name: 'password',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			auth: {
				username: '={{$credentials.username}}',
				password: '={{$credentials.password}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://example.com/wp-json/fluent-crm/v2',
			url: '/v1/user',
		},
	};
}
