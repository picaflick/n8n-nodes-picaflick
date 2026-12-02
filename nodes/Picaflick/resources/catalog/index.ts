import type { INodeProperties } from 'n8n-workflow';
import type { ResourceModule } from '../types';
import { MEDIA_TYPES, QUERY_ENUMS } from '../../generated/enums';
import {
	catalogIdField,
	commaListValue,
	includeField,
	operationOption,
	optionsCollection,
	pathParam,
	returnAllAndLimit,
	showFor,
} from '../../shared/fields';
import { catalogOperations } from './operations';

const resource = 'catalog';

const searchQuery: INodeProperties = {
	displayName: 'Query',
	name: 'query',
	type: 'string',
	required: true,
	default: '',
	placeholder: 'e.g. The Matrix',
	description: 'The text to search for in titles and names, between 1 and 200 characters',
	displayOptions: showFor({ resource, operations: ['search'] }),
	routing: { send: { type: 'query', property: 'query', value: '={{ String($value ?? "").trim() }}' } },
};

const searchFilters: INodeProperties = {
	displayName: 'Filters',
	name: 'filters',
	type: 'collection',
	placeholder: 'Add Filter',
	default: {},
	displayOptions: showFor({ resource, operations: ['search'] }),
	options: [
		{
			displayName: 'Media Types',
			name: 'mediaTypes',
			type: 'multiOptions',
			options: MEDIA_TYPES['GET /search'],
			default: [],
			description: 'Only movies, shows, or people. From an expression, give any of movie, tv, and person, separated by commas. Left empty, all three are returned.',
			routing: { send: { type: 'query', property: 'media_type', value: commaListValue() } },
		},
	],
};

/** Look Up ID reads any kind of catalog id, in any form. */
const lookUpIdField = catalogIdField({
	resource,
	operations: ['lookUpId'],
	name: 'id',
	label: 'ID',
	kind: 'anyKind',
});

/**
 * Look Up ID's Kind, in Options: rarely needed, so it stays out of the way.
 * Left unset, no kind is sent and the ID decides, as the old "Any" did.
 */
const lookUpOptions = optionsCollection({ resource, operations: ['lookUpId'] }, [
	{
		displayName: 'Kind',
		name: 'kind',
		type: 'options',
		options: QUERY_ENUMS['GET /ids/{id}'].kind,
		default: 'movie',
		description:
			'Which kind of title or person the ID must name. Needed for a TMDB number like 603, which names a different title for each kind. When the ID names another kind, the lookup answers not found.',
		routing: { send: { type: 'query', property: 'kind' } },
	},
]);

export const catalogResource: ResourceModule = {
	value: resource,
	name: 'Catalog',
	operations: catalogOperations,
	properties: [
		operationOption(
			resource,
			catalogOperations,
			{
				search: { request: { method: 'GET', url: '/search' } },
				lookUpId: { request: { method: 'GET', url: `=/ids/${pathParam('id')}` } },
			},
			'search',
			// Search before Look Up ID, by common use, not by name; every other
			// resource sorts its operations.
			'rows',
		),
		searchQuery,
		...returnAllAndLimit({ resource, operations: ['search'], max: 50 }),
		searchFilters,
		lookUpIdField,
		includeField('GET /ids/{id}', { resource, operations: ['lookUpId'] }),
		lookUpOptions,
	],
};
