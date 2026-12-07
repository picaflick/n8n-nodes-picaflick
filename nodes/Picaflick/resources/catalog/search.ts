/**
 * Catalog Search's Query and Filters. With any filter but Media Types and
 * Genre Match, Query may be left empty: the API then lists the titles that
 * pass, by standing or by your taste. With no Query and no filter, the node
 * refuses the search before sending, as the API would (400
 * `missing_parameter`). A filter leaves people out of the answer.
 */
import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { MEDIA_TYPES, QUERY_ENUMS } from '../../generated/enums';
import { commaListValue, showFor, TRIMMED_OR_NOTHING } from '../../shared/fields';

export const resource = 'catalog';

const ENUMS = QUERY_ENUMS['GET /search'];

/** Filters that let Query be empty: every filter but Media Types and Genre Match. */
export const QUERY_FREE_FILTERS = [
	'genres',
	'minRuntime',
	'maxRuntime',
	'releasedFrom',
	'releasedTo',
	'minRating',
	'certifications',
	'onMyServices',
	'onMyWatchlist',
	'watched',
	'friends',
];

/** True when Filters holds a filter that lets Query be empty. */
export function hasQueryFreeFilter(filters: IDataObject): boolean {
	return QUERY_FREE_FILTERS.some((name) => {
		const value = filters[name];
		if (value === undefined || value === null || value === '') return false;
		if (Array.isArray(value)) return value.length > 0;
		// The two flags send nothing when off, so an off flag is no filter.
		if (name === 'onMyServices' || name === 'onMyWatchlist') return value === true;
		return true;
	});
}

/** Refuses a search with no Query and no filter, and Genre Match with no Genres, before sending. */
export async function checkSearch(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const query = String(this.getNodeParameter('query', '') ?? '').trim();
	const filters = this.getNodeParameter('filters', {}) as IDataObject;
	let problem: string | undefined;
	if (!query && !hasQueryFreeFilter(filters)) {
		problem = 'Give a Query, or add a filter other than Media Types or Genre Match';
	} else if (filters.genreMatch !== undefined && !(Array.isArray(filters.genres) ? filters.genres.length : filters.genres)) {
		problem = 'Genre Match needs Genres';
	}
	if (problem) throw new NodeOperationError(this.getNode(), problem, { itemIndex: this.getItemIndex() });
	return requestOptions;
}

export const searchQuery: INodeProperties = {
	displayName: 'Query',
	name: 'query',
	type: 'string',
	default: '',
	placeholder: 'e.g. The Matrix',
	description:
		'The text to search for in titles and names, between 1 and 200 characters. Left empty with a filter, the titles that pass the filters are listed, best rated and most popular first, or by your taste.',
	displayOptions: showFor({ resource, operations: ['search'] }),
	routing: { send: { type: 'query', property: 'query', value: TRIMMED_OR_NOTHING, preSend: [checkSearch] } },
};

const DAY = '={{ String($value ?? "").trim() || undefined }}';

export const searchFilters: INodeProperties = {
	displayName: 'Filters',
	name: 'filters',
	type: 'collection',
	placeholder: 'Add Filter',
	default: {},
	displayOptions: showFor({ resource, operations: ['search'] }),
	options: [
		{
			displayName: 'Certifications',
			name: 'certifications',
			type: 'multiOptions',
			options: ENUMS.certifications,
			default: [],
			description:
				'US content ratings a title may have. Movies: G, PG, PG-13, R, NC-17. Shows: TV-Y, TV-Y7, TV-G, TV-PG, TV-14, TV-MA. A kind with none of its ratings picked is left out.',
			routing: { send: { type: 'query', property: 'certifications', value: commaListValue() } },
		},
		{
			displayName: 'Friends',
			name: 'friends',
			type: 'multiOptions',
			options: ENUMS.friends,
			default: [],
			description:
				'Only titles your friends watched, loved (a latest rating of 8 or more), or want to watch. A title must match every value picked. Needs friends:read, with watches:read for watched and loved and watchlist:read for want to watch.',
			routing: { send: { type: 'query', property: 'friends', value: commaListValue() } },
		},
		{
			displayName: 'Genre Match',
			name: 'genreMatch',
			type: 'options',
			options: ENUMS.genre_match,
			default: 'any',
			description: 'Whether a title needs one of the genres picked or every one. Only with Genres.',
			routing: { send: { type: 'query', property: 'genre_match' } },
		},
		{
			displayName: 'Genre Names or IDs',
			name: 'genres',
			type: 'multiOptions',
			typeOptions: { loadOptionsMethod: 'getGenres', loadOptionsDependsOn: ['filters.mediaTypes'] },
			default: [],
			description:
				'Genres a title must have, at most 10, as genre IDs like ge_9zcts43j or slugs like sci_fi, which Catalog Get Genres outputs. The list shows only the genres search takes, for the Media Types picked. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			routing: { send: { type: 'query', property: 'genres', value: commaListValue() } },
		},
		{
			displayName: 'Max Runtime',
			name: 'maxRuntime',
			type: 'number',
			default: 120,
			typeOptions: { minValue: 1, maxValue: 600, numberPrecision: 0 },
			description: 'The longest a movie may run, in minutes. Shows have no length, so this leaves shows out.',
			routing: { send: { type: 'query', property: 'max_runtime' } },
		},
		{
			displayName: 'Media Types',
			name: 'mediaTypes',
			type: 'multiOptions',
			options: MEDIA_TYPES['GET /search'],
			default: [],
			description:
				'Only movies, shows, or people. From an expression, give any of movie, tv, and person, separated by commas. Left empty, all three are returned. Any other filter leaves people out.',
			routing: { send: { type: 'query', property: 'media_type', value: commaListValue() } },
		},
		{
			displayName: 'Min Rating',
			name: 'minRating',
			type: 'number',
			default: 7,
			typeOptions: { minValue: 0, maxValue: 10, numberPrecision: 1 },
			description: 'The lowest TMDB rating a title may have, like 7.5. A title needs at least 50 votes to count.',
			routing: { send: { type: 'query', property: 'min_rating' } },
		},
		{
			displayName: 'Min Runtime',
			name: 'minRuntime',
			type: 'number',
			default: 60,
			typeOptions: { minValue: 1, maxValue: 600, numberPrecision: 0 },
			description: 'The shortest a movie may run, in minutes. Shows have no length, so this leaves shows out.',
			routing: { send: { type: 'query', property: 'min_runtime' } },
		},
		{
			displayName: 'On My Services',
			name: 'onMyServices',
			type: 'boolean',
			default: true,
			description:
				'Whether to keep only titles you can stream: on a service in your streaming settings, in your region, or in one of your libraries. Needs profile:read, and library:read to count your libraries.',
			routing: { send: { type: 'query', property: 'on_my_services', value: '={{ $value === true ? true : undefined }}' } },
		},
		{
			displayName: 'On My Watchlist',
			name: 'onMyWatchlist',
			type: 'boolean',
			default: true,
			description:
				"Whether to keep only titles on your watchlist that you haven't watched since adding them. Needs watchlist:read.",
			routing: { send: { type: 'query', property: 'on_my_watchlist', value: '={{ $value === true ? true : undefined }}' } },
		},
		{
			displayName: 'Released From',
			name: 'releasedFrom',
			type: 'string',
			default: '',
			placeholder: 'e.g. 2020-01-01',
			description:
				"The earliest release date, as YYYY-MM-DD: a movie's release date or a show's first air date. A title with no date is left out.",
			routing: { send: { type: 'query', property: 'released_from', value: DAY } },
		},
		{
			displayName: 'Released To',
			name: 'releasedTo',
			type: 'string',
			default: '',
			placeholder: 'e.g. 2024-12-31',
			description:
				"The latest release date, as YYYY-MM-DD: a movie's release date or a show's first air date. A title with no date is left out.",
			routing: { send: { type: 'query', property: 'released_to', value: DAY } },
		},
		{
			displayName: 'Watched',
			name: 'watched',
			type: 'boolean',
			default: true,
			description:
				"Whether to keep only titles you've watched (on), counting a show you've started, or only ones you haven't (off). Needs watches:read.",
			routing: { send: { type: 'query', property: 'watched' } },
		},
	],
};
