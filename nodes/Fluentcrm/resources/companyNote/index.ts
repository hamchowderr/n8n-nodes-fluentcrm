import { companyLocator } from '../../shared/descriptions';
import { noteResource } from '../../shared/notes';
import { COMPANIES_MODULE } from '../company';

const companyNote = noteResource({
	resource: 'companyNote',
	owner: 'company',
	basePath: '/companies',
	locator: companyLocator,
	module: COMPANIES_MODULE,
});

export const companyNoteOperations = companyNote.operations;
export const companyNoteFields = companyNote.fields;
