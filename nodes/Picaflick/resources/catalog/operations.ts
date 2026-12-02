import type { OperationRow } from '../../shared/operations';

export const catalogOperations: OperationRow[] = [
	{
		value: 'search',
		name: 'Search',
		action: 'Search for movies, shows, and people',
		description:
			'Search the catalog for movies, shows, and people by title or name, best match first. Outputs one item per match, with its kind in type and its Picaflick ID.',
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
];
