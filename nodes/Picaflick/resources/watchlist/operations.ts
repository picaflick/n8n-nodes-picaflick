import type { OperationRow } from '../../shared/operations';

/** The Watchlist operations. Writes always go to you (`me`). */
export const watchlistOperations: OperationRow[] = [
	{
		value: 'upsert',
		name: 'Create or Update',
		action: 'Create or update a watchlist entry for a movie or show',
		description: 'Create a new watchlist entry, or update the current one if it already exists (upsert)',
		routes: [{ method: 'PUT', path: '/users/{user_id}/watchlist/{content_id}', scope: 'watchlist:write' }],
	},
	{
		value: 'getAll',
		name: 'Get Many',
		action: 'Get many watchlist entries',
		description: 'Get many entries of a watchlist, newest add first. Outputs one item per entry, with its title and level.',
		routes: [{ method: 'GET', path: '/users/{user_id}/watchlist', scope: 'watchlist:read' }],
		pages: true,
	},
	{
		value: 'getShared',
		name: 'Get Shared',
		action: 'Get the watchlist titles you share with friends',
		description:
			'Get the titles on every one of your watchlists, yours and each friend named, that none of you has watched. Outputs one item per title.',
		routes: [{ method: 'GET', path: '/watchlists/shared', scope: 'watchlist:read' }],
		pages: true,
	},
	{
		value: 'remove',
		name: 'Remove',
		action: 'Remove a movie or show from your watchlist',
		description: 'Remove a title from your watchlist, keeping its entry as removed. Outputs one item holding deleted: true.',
		routes: [{ method: 'DELETE', path: '/users/{user_id}/watchlist/{content_id}', scope: 'watchlist:write' }],
	},
	{
		value: 'restore',
		name: 'Restore',
		action: 'Restore a movie or show to your watchlist',
		description:
			"Put a title you removed back on your watchlist, with its level and add date. A show you're watching or caught up on is refused. Outputs one item, the entry.",
		routes: [
			{ method: 'POST', path: '/users/{user_id}/watchlist/{content_id}/restore', scope: 'watchlist:write' },
		],
		keyed: true,
	},
];
