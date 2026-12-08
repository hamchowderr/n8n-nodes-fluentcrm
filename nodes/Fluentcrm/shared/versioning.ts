import type {
	IDataObject,
	IDisplayOptions,
	IExecuteSingleFunctions,
	INodeProperties,
} from 'n8n-workflow';

/**
 * Node versions.
 *
 * - 1: the first release (0.1.0 – 0.5.x).
 * - 2: optional parameters live in collections (Options, Filters) instead of
 *   at the top level, as n8n's review asks. Version 1 workflows keep their
 *   saved top-level values: those properties stay, shown only on version 1.
 */
export const NODE_VERSIONS = [1, 2];
export const DEFAULT_VERSION = 2;

type Show = NonNullable<IDisplayOptions['show']>;

/** Shown only on version 1 nodes. */
export const V1_ONLY: Show = { '@version': [1] };
/** Shown on version 2 nodes and later. */
export const FROM_V2: Show = { '@version': [{ _cnd: { gte: 2 } }] };

function withShow(property: INodeProperties, extra: Show): INodeProperties {
	return {
		...property,
		displayOptions: {
			...(property.displayOptions ?? {}),
			show: { ...(property.displayOptions?.show ?? {}), ...extra },
		},
	};
}

/** A property as a collection entry: no own display rules, never required. */
export function asCollectionEntry(property: INodeProperties): INodeProperties {
	const entry: INodeProperties = { ...property };
	delete entry.displayOptions;
	delete entry.required;
	return entry;
}

export interface MovedSpec {
	/** The collection's parameter name. */
	collection: string;
	/** Display name of the collection. Default 'Options'. */
	displayName?: string;
	/** Placeholder of the collection. Default 'Add Option'. */
	placeholder?: string;
	/** Where the collection shows (resource and operation). */
	show: Show;
	/** The properties that were top level on version 1. */
	moved: INodeProperties[];
	/** Entries the collection already had on version 1, if it existed. */
	existing?: INodeProperties[];
}

/**
 * Moves optional top-level properties into a collection without breaking
 * saved workflows: version 1 keeps the top-level properties (and the old
 * collection), version 2 shows one collection with everything.
 */
export function movedIntoCollection(spec: MovedSpec): INodeProperties[] {
	const collection = (options: INodeProperties[], extra: Show): INodeProperties => ({
		displayName: spec.displayName ?? 'Options',
		name: spec.collection,
		type: 'collection',
		placeholder: spec.placeholder ?? 'Add Option',
		default: {},
		displayOptions: { show: { ...spec.show, ...extra } },
		options: options
			.map(asCollectionEntry)
			.sort((a, b) => a.displayName.localeCompare(b.displayName)),
	});
	const out: INodeProperties[] = spec.moved.map((property) => withShow(property, V1_ONLY));
	if (spec.existing?.length) out.push(collection(spec.existing, V1_ONLY));
	out.push(collection([...(spec.existing ?? []), ...spec.moved], FROM_V2));
	return out;
}

/** The node's version, 1 for nodes saved before versions existed. */
export function nodeVersion(context: Pick<IExecuteSingleFunctions, 'getNode'>): number {
	return Number(context.getNode().typeVersion ?? 1);
}

/**
 * Reads an optional parameter that moved into `collection` on version 2:
 * the top-level value on version 1, the collection entry from version 2.
 */
export function optionalParameter<T>(
	context: IExecuteSingleFunctions,
	name: string,
	collection: string,
	fallback: T,
): T {
	if (nodeVersion(context) < 2) return context.getNodeParameter(name, fallback) as T;
	const values = (context.getNodeParameter(collection, {}) ?? {}) as IDataObject;
	return values[name] === undefined ? fallback : (values[name] as T);
}
