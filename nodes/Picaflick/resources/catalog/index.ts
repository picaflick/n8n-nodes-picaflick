import type { ResourceModule } from '../types';
import { QUERY_ENUMS } from '../../generated/enums';
import {
	catalogIdField,
	includeField,
	operationOption,
	optionsCollection,
	pathParam,
	returnAllAndLimit,
	singlePage,
} from '../../shared/fields';
import { catalogOperations } from './operations';
import { resource, searchFilters, searchQuery } from './search';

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
				getGenres: { request: { method: 'GET', url: '/genres' }, ...singlePage() },
			},
			'search',
			// Search, Look Up ID, then Get Genres, by common use, not by name; every
			// other resource sorts its operations.
			'rows',
		),
		searchQuery,
		...returnAllAndLimit({ resource, operations: ['search'], max: 15, limitDefault: 10 }),
		searchFilters,
		lookUpIdField,
		includeField('GET /ids/{id}', { resource, operations: ['lookUpId'] }),
		lookUpOptions,
	],
};
