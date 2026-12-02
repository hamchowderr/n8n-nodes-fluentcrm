import {
	NodeConnectionTypes,
	type IDataObject,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type IPollFunctions,
} from 'n8n-workflow';
import { fluentApiRequest, getPath } from '../Fluentcrm/shared/transport';

/**
 * Polling trigger. Template for other Fluent plugins: each event is a list
 * endpoint sorted by ID, newest first; the trigger remembers the highest ID it
 * has seen and emits only records above it.
 */
interface PollEvent {
	endpoint: string;
	dataPath: string;
	qs: IDataObject;
}

const EVENTS: Record<string, PollEvent> = {
	newCompany: {
		endpoint: '/companies',
		dataPath: 'companies.data',
		qs: { sort_by: 'id', sort_order: 'DESC' },
	},
	newContact: {
		endpoint: '/subscribers',
		dataPath: 'subscribers.data',
		qs: { sort_by: 'id', sort_type: 'DESC' },
	},
};

const PAGE_SIZE = 50;
const MAX_PAGES = 20;

export class FluentcrmTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FluentCRM Trigger',
		name: 'fluentcrmTrigger',
		icon: { light: 'file:../../icons/fluentcrm.svg', dark: 'file:../../icons/fluentcrm.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["event"]}}',
		description: 'Starts the workflow when a contact or company is added in FluentCRM',
		defaults: {
			name: 'FluentCRM Trigger',
		},
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'fluentcrmApi', required: true }],
		properties: [
			{
				displayName: 'Trigger On',
				name: 'event',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'New Company',
						value: 'newCompany',
						description: 'A company is added',
					},
					{
						name: 'New Contact',
						value: 'newContact',
						description: 'A contact is added, by any source',
					},
				],
				default: 'newContact',
				required: true,
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const eventName = this.getNodeParameter('event') as string;
		const event = EVENTS[eventName];
		const staticData = this.getWorkflowStaticData('node');
		const lastId = Number(staticData[`${eventName}LastId`] ?? 0);
		const isManual = this.getMode() === 'manual';

		// Manual test, or the first poll after activation: look at the newest record only.
		if (isManual || !lastId) {
			const response = await fluentApiRequest.call(this, 'GET', event.endpoint, {
				...event.qs,
				page: 1,
				per_page: 1,
			});
			const newest = (getPath(response, event.dataPath) as IDataObject[] | undefined)?.[0];
			if (!isManual) {
				staticData[`${eventName}LastId`] = newest ? Number(newest.id) : 0;
				// Nothing existed yet: remember that, so the next record counts as new.
				if (!newest) staticData[`${eventName}LastId`] = -1;
				return null;
			}
			return newest ? [this.helpers.returnJsonArray([newest])] : null;
		}

		const fresh: IDataObject[] = [];
		for (let page = 1; page <= MAX_PAGES; page++) {
			const response = await fluentApiRequest.call(this, 'GET', event.endpoint, {
				...event.qs,
				page,
				per_page: PAGE_SIZE,
			});
			const records = (getPath(response, event.dataPath) as IDataObject[] | undefined) ?? [];
			const newer = records.filter((record) => Number(record.id) > lastId);
			fresh.push(...newer);
			if (records.length < PAGE_SIZE || newer.length < records.length) break;
		}
		if (fresh.length === 0) return null;

		fresh.sort((a, b) => Number(a.id) - Number(b.id));
		staticData[`${eventName}LastId`] = Number(fresh[fresh.length - 1].id);
		return [this.helpers.returnJsonArray(fresh)];
	}
}
