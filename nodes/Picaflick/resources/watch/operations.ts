import type { OperationRow } from '../../shared/operations';

/** The Watch operations: logging, reading, changing, and deleting watches. */
export const watchOperations: OperationRow[] = [
	{
		value: 'create',
		name: 'Create',
		action: 'Log a watch of a movie, show, season, or episode',
		description:
			'Log that you watched a movie, show, season, or episode, with an optional date, rating, review, and friends. Outputs one item, the new watch, with its watch ID.',
		routes: [{ method: 'POST', path: '/watches', scope: 'watches:write' }],
		keyed: true,
	},
	{
		value: 'createMany',
		name: 'Create Many',
		action: 'Log many episode watches at once',
		description: 'Log up to 200 episode watches or skips at once, all or none. Outputs one item per watch logged.',
		routes: [{ method: 'POST', path: '/watches/batch', scope: 'watches:write' }],
		keyed: true,
	},
	{
		value: 'delete',
		name: 'Delete',
		action: 'Delete a watch',
		description:
			'Take yourself off a watch by its ID. If you logged it and no guest accepted, it is deleted for everyone. Outputs one item holding deleted: true.',
		routes: [{ method: 'DELETE', path: '/watches/{watch_id}', scope: 'watches:write' }],
	},
	{
		value: 'get',
		name: 'Get',
		action: 'Get a watch',
		description: 'Get a watch by its ID, with the people on it. Outputs one item, the watch.',
		routes: [{ method: 'GET', path: '/watches/{watch_id}', scope: 'watches:read' }],
	},
	{
		value: 'getAll',
		name: 'Get Many',
		action: "Get many watches from a user's history",
		description:
			"Get many watches and skips from a user's history, newest first, with undated ones last. Outputs one item per watch, with its title in content_id and its date in watched_at. There is no date filter, so to find a period, read the newest watches and check watched_at.",
		routes: [{ method: 'GET', path: '/users/{user_id}/watches', scope: 'watches:read' }],
		pages: true,
	},
	{
		value: 'getReviewComments',
		name: 'Get Review Comments',
		action: "Get the comments on a watch's review",
		description: "Get the comments on a person's review of a watch, oldest first. Outputs one item per comment.",
		routes: [
			{ method: 'GET', path: '/watches/{watch_id}/participants/{user_id}/comments', scope: 'watches:read' },
		],
		pages: true,
	},
	{
		value: 'markSeasonWatched',
		name: 'Mark Season Watched',
		action: 'Mark a season watched',
		description:
			"Log a watch of every aired episode of a season you have not watched yet, by the season's ID. Outputs one item holding the new watches in items, an empty list when there was nothing left to log.",
		routes: [{ method: 'POST', path: '/seasons/{season_id}/mark-watched', scope: 'watches:write' }],
		keyed: true,
	},
	{
		value: 'markShowWatched',
		name: 'Mark Show Watched',
		action: 'Mark a show watched',
		description:
			"Log a watch of every aired episode of a show you have not watched yet, by the show's ID. Outputs one item holding the new watches in items, an empty list when there was nothing left to log.",
		routes: [{ method: 'POST', path: '/shows/{show_id}/mark-watched', scope: 'watches:write' }],
		keyed: true,
	},
	{
		value: 'moveToRun',
		name: 'Move to Run',
		action: 'Move an episode watch to another run of its show',
		description:
			"Move your episode watch or skip to another of your runs of the show, by the watch's ID and the run's ID. Outputs one item, the watch.",
		routes: [{ method: 'PATCH', path: '/watches/{watch_id}', scope: 'watches:write' }],
	},
	{
		value: 'update',
		name: 'Update',
		action: 'Update a watch',
		description:
			'Change the date of a watch, or your rating, review, or spoiler flag on it. Outputs one item, the watch as it is now.',
		routes: [{ method: 'PATCH', path: '/watches/{watch_id}', scope: 'watches:write' }],
	},
];
