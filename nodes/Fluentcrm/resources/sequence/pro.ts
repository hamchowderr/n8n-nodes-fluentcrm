import { buildResource, type BuiltOperation } from '../../shared/builder';

/**
 * Email sequence routes beyond the basics. Routes: POST /sequences/do-bulk-action,
 * GET /sequences/subscriber/{subscriber_id}/sequences, POST /sequences/{id}/reapply.
 */

const ops: BuiltOperation[] = [
	{
		value: 'deleteMany',
		name: 'Delete Many',
		action: 'Delete many email sequences',
		description:
			'Permanently remove several email sequences with their emails, enrolments and sending history',
		method: 'POST',
		path: '/sequences/do-bulk-action',
		pro: true,
		deleted: true,
		fields: [
			{
				displayName: 'Email Sequence IDs',
				name: 'sequenceIds',
				type: 'string',
				key: 'sequence_ids',
				list: true,
				required: true,
				default: '',
				placeholder: 'e.g. 3, 4',
				description: 'Email sequence IDs, comma-separated',
			},
		],
	},
	{
		value: 'getForContact',
		name: 'Get for Contact',
		action: 'Get email sequences for contact',
		description:
			"List a contact's email sequence enrolments with their progress and next send time",
		method: 'GET',
		path: '/sequences/subscriber/{sequenceContactId}/sequences',
		pro: true,
		rootProperty: 'sequence_trackers',
		list: 'paged',
		fields: [
			{
				displayName: 'Contact ID',
				name: 'sequenceContactId',
				type: 'number',
				in: 'path',
				required: true,
				default: 0,
				description: "The contact's FluentCRM ID",
			},
		],
	},
	{
		value: 'reapply',
		name: 'Continue for Finished Contacts',
		action: 'Continue email sequence for finished contacts',
		description:
			'After adding emails to a sequence, send the new ones to subscribed contacts who had already finished it',
		method: 'POST',
		path: '/sequences/{sequenceId}/reapply',
		pro: true,
		rootProperty: 'result',
		hint: 'This schedules emails to contacts who finished the sequence.',
	},
];

const built = buildResource('sequence', ops);
export const proSequenceOperations = built.operations;
export const proSequenceFields = built.fields;
/** Operations that take the shared 'Email Sequence' picker. */
export const proSequenceLocatorOperations = ['reapply'];
