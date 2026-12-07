import type { OperationRow } from '../../shared/operations';

export const catalogOperations: OperationRow[] = [
	{
		value: 'search',
		name: 'Search',
		action: 'Search for movies, shows, and people',
		description:
			'Search the catalog for movies, shows, and people by title or name, best match first, or list the movies and shows that pass your filters. Outputs one item per match, with its kind in type, its Picaflick ID, and its details. A page can hold fewer than the Limit while more remain, so use Return All to get every match.',
		routes: [{ method: 'GET', path: '/search', scope: 'catalog:read' }],
		pages: true,
	},
	{
		value: 'lookUpId',
		name: 'Look Up ID',
		action: 'Look up an IMDb, TMDB, TVDB, or Picaflick ID',
		description:
			'Look up what a catalog ID names, such as an IMDb or TMDB ID, and get its Picaflick ID. Outputs one item with its kind and Picaflick ID, and for a season or an episode its show and numbers.',
		routes: [{ method: 'GET', path: '/ids/{id}', scope: 'catalog:read' }],
	},
	{
		value: 'getGenres',
		name: 'Get Genres',
		action: 'Get the genres you can search by',
		description:
			"Get every genre in the catalog, with its genre ID, slug, and name, the kinds of title it applies to, and whether Search's Genres filter takes it. Outputs one item per genre.",
		routes: [{ method: 'GET', path: '/genres', scope: 'catalog:read' }],
	},
];
