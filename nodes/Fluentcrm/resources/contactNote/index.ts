import type { INodeProperties } from 'n8n-workflow';
import { contactLocator } from '../../shared/descriptions';
import { deletedCount, getManyFields, idListBody, operationRouting } from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['contactNote'], operation });

const noteTypeOptions = [
	{ name: 'Activity', value: 'activity' },
	{ name: 'Call', value: 'call' },
	{ name: 'Email', value: 'email' },
	{ name: 'Meeting', value: 'meeting' },
	{ name: 'Note', value: 'note' },
];

export const contactNoteOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['contactNote'] } },
	options: [
		{
			name: 'Bulk Delete',
			value: 'bulkDelete',
			action: 'Bulk delete contact notes',
			description: "Permanently remove several of a contact's notes by ID",
			routing: operationRouting({
				method: 'POST',
				path: '/subscribers/{contactId}/notes/bulk-delete',
				preSend: [idListBody('noteIds', 'Note IDs', 'note_ids')],
				postReceive: [deletedCount('noteIds')],
			}),
		},
		{
			name: 'Create',
			value: 'create',
			action: 'Create contact note',
			description: 'Add a note to a contact',
			routing: operationRouting({
				method: 'POST',
				path: '/subscribers/{contactId}/notes',
				rootProperty: 'note',
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete contact note',
			description: 'Permanently remove a note from a contact',
			routing: operationRouting({
				method: 'DELETE',
				path: '/subscribers/{contactId}/notes/{noteId}',
				deleted: true,
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many contact notes',
			description: "List a contact's notes",
			routing: operationRouting({
				method: 'GET',
				path: '/subscribers/{contactId}/notes',
				rootProperty: 'notes.data',
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update contact note',
			description: "Change a contact's note",
			routing: operationRouting({
				method: 'PUT',
				path: '/subscribers/{contactId}/notes/{noteId}',
				rootProperty: 'note',
			}),
		},
	],
	default: 'create',
};

export const contactNoteFields: INodeProperties[] = [
	{
		...contactLocator,
		displayOptions: { show: show(['bulkDelete', 'create', 'delete', 'getAll', 'update']) },
	},
	{
		displayName: 'Note ID',
		name: 'noteId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 12',
		description: "The note's ID, from the output of 'Create' or 'Get Many'",
		displayOptions: { show: show(['delete', 'update']) },
	},
	{
		displayName: 'Note IDs',
		name: 'noteIds',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 12, 15',
		description: 'IDs of the notes to delete, separated by commas',
		displayOptions: { show: show(['bulkDelete']) },
	},
	{
		displayName: 'Title',
		name: 'title',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Discovery call',
		displayOptions: { show: show(['create', 'update']) },
		routing: { send: { type: 'body', property: 'note.title' } },
	},
	{
		displayName: 'Description',
		name: 'description',
		type: 'string',
		typeOptions: { rows: 4 },
		required: true,
		default: '',
		placeholder: 'e.g. Wants a quote for the spring campaign',
		displayOptions: { show: show(['create', 'update']) },
		routing: { send: { type: 'body', property: 'note.description' } },
	},
	{
		displayName: 'Type',
		name: 'type',
		type: 'options',
		options: noteTypeOptions,
		required: true,
		default: 'note',
		displayOptions: { show: show(['create', 'update']) },
		routing: { send: { type: 'body', property: 'note.type' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['create', 'update']) },
		options: [
			{
				displayName: 'Created At',
				name: 'createdAt',
				type: 'dateTime',
				default: '',
				description: 'When the note happened. Defaults to now.',
				routing: {
					send: {
						type: 'body',
						property: 'note.created_at',
						value:
							'={{ $value ? DateTime.fromISO(String($value)).toFormat("yyyy-MM-dd HH:mm:ss") : "" }}',
					},
				},
			},
		],
	},
	...getManyFields(show(['getAll'])),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: show(['getAll']) },
		options: [
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				placeholder: 'e.g. call',
				description: 'Matches the note title',
				routing: { send: { type: 'query', property: 'search' } },
			},
		],
	},
];
