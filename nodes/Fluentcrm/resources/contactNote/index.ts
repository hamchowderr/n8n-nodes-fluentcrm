import { contactLocator } from '../../shared/descriptions';
import { noteResource } from '../../shared/notes';

const contactNote = noteResource({
	resource: 'contactNote',
	owner: 'contact',
	basePath: '/subscribers',
	locator: contactLocator,
});

export const contactNoteOperations = contactNote.operations;
export const contactNoteFields = contactNote.fields;
