import type { IDataObject, IExecuteSingleFunctions, IHttpRequestOptions } from 'n8n-workflow';
import { buildResource, type BuiltOperation } from '../../shared/builder';
import { resolveIdParameter } from '../../shared/routing';
import { fluentApiRequest, getPath } from '../../shared/transport';

/**
 * Sequence email routes beyond the basics. Routes:
 * PATCH /sequences/{id}/email/{email_id}/delay,
 * POST /sequences/sequence-email-update-create (FluentCRM's POST route for
 * saving an email where PUT is blocked).
 */

const DELAY_UNITS = [
	{ name: 'Days', value: 'days' },
	{ name: 'Hours', value: 'hours' },
	{ name: 'Minutes', value: 'minutes' },
	{ name: 'Months', value: 'Months' },
	{ name: 'Weeks', value: 'weeks' },
];

/**
 * preSend for Create or Update: starts from the current email (or FluentCRM's
 * blank email when no ID is set), changes what the user set and saves it
 * through the POST route.
 */
export async function saveEmailBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const sequenceId = await resolveIdParameter.call(this, 'sequenceId');
	const mailId = Number(this.getNodeParameter('saveEmailId', 0) ?? 0);
	const response = await fluentApiRequest.call(
		this,
		'GET',
		`/sequences/${encodeURIComponent(sequenceId)}/email/${mailId > 0 ? mailId : 0}`,
		{ 'with[]': 'sequence' },
	);
	const found = getPath(response, 'email');
	const email: IDataObject = {
		...(found && typeof found === 'object' ? (found as IDataObject) : {}),
	};
	const subject = String(this.getNodeParameter('saveSubject', '') ?? '');
	const body = String(this.getNodeParameter('saveBody', '') ?? '');
	const options = this.getNodeParameter('saveOptions', {}) as IDataObject;
	if (subject) {
		email.email_subject = subject;
		email.title = subject;
	}
	if (body) email.email_body = body;
	if (options.preheader !== undefined) email.email_pre_header = options.preheader;
	if (options.delay !== undefined || options.delayUnit !== undefined) {
		const settings = { ...((email.settings as IDataObject) ?? {}) };
		const timings = { ...((settings.timings as IDataObject) ?? {}) };
		if (options.delay !== undefined) timings.delay = String(options.delay);
		if (options.delayUnit !== undefined) timings.delay_unit = options.delayUnit;
		settings.timings = timings;
		email.settings = settings;
	}
	if (!email.design_template) email.design_template = 'simple';
	delete email.id;
	const result: IDataObject = {
		route_method: mailId > 0 ? 'update' : 'create',
		sequence_id: Number(sequenceId),
		email,
	};
	if (mailId > 0) result.mail_id = mailId;
	return { ...requestOptions, body: result };
}

const ops: BuiltOperation[] = [
	{
		value: 'updateDelay',
		name: 'Update Wait Time',
		action: 'Update sequence email wait time',
		description:
			'Change how long after the previous email this one is sent. Emails already queued keep their time.',
		method: 'PATCH',
		path: '/sequences/{sequenceId}/email/{sequenceEmailId}/delay',
		pro: true,
		rootProperty: 'email',
		fields: [
			{
				displayName: 'Wait',
				name: 'waitDelay',
				type: 'number',
				key: 'delay',
				default: 1,
				description: 'How many units to wait',
			},
			{
				displayName: 'Unit',
				name: 'waitDelayUnit',
				type: 'options',
				key: 'delay_unit',
				default: 'days',
				options: DELAY_UNITS,
				description: 'The unit of the wait',
			},
		],
	},
	{
		value: 'save',
		name: 'Create or Update',
		action: 'Create or update sequence email',
		description:
			"Add an email to a sequence, or change one when 'Email ID' is set, through FluentCRM's POST route. Fields left empty keep their value.",
		method: 'POST',
		path: '/sequences/sequence-email-update-create',
		pro: true,
		rootProperty: 'email',
		preSend: [saveEmailBody],
		fields: [
			{
				displayName: 'Email ID',
				name: 'saveEmailId',
				type: 'number',
				in: 'none',
				default: 0,
				description: 'The sequence email to change. 0 adds a new email.',
			},
			{
				displayName: 'Subject',
				name: 'saveSubject',
				type: 'string',
				in: 'none',
				default: '',
				description: 'The email subject line. Needed for a new email. Smart codes work.',
			},
			{
				displayName: 'Body',
				name: 'saveBody',
				type: 'string',
				in: 'none',
				rows: 6,
				default: '',
				description: 'The email body as HTML. Needed for a new email.',
			},
		],
		options: [
			{
				displayName: 'Preheader',
				name: 'preheader',
				type: 'string',
				in: 'none',
				default: '',
				description: 'The preview text shown after the subject',
			},
			{
				displayName: 'Wait',
				name: 'delay',
				type: 'number',
				in: 'none',
				default: 1,
				description: 'How many units after the previous email to send it',
			},
			{
				displayName: 'Wait Unit',
				name: 'delayUnit',
				type: 'options',
				in: 'none',
				default: 'days',
				options: DELAY_UNITS,
				description: 'The unit of the wait',
			},
		],
	},
];

const built = buildResource('sequenceEmail', ops);
export const proSequenceEmailOperations = built.operations;
export const proSequenceEmailFields = built.fields;
/** Operations that take the shared 'Email Sequence' picker. */
export const proSequenceEmailSequenceOperations = ['updateDelay', 'save'];
/** Operations that take the shared 'Sequence Email' picker. */
export const proSequenceEmailEmailOperations = ['updateDelay'];
