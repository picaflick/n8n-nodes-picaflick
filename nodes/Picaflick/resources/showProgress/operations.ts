import type { OperationRow } from '../../shared/operations';

/**
 * The Show Progress operations. Writes always go to you (`me`). Start Over and
 * Update Run keep the values they had as Start Rewatch and Update Rewatch, so
 * saved workflows still open on them.
 */
export const showProgressOperations: OperationRow[] = [
	{
		value: 'addRun',
		name: 'Add Run',
		action: 'Add a past run of a show',
		description:
			'Add a time you went through a show before, in your show progress: some episodes, one season, or the whole show, each a watch or a skip. Your current run stays current. Outputs one item, the new run.',
		routes: [{ method: 'POST', path: '/users/{user_id}/shows/{show_id}/runs', scope: 'watches:write' }],
		keyed: true,
	},
	{
		value: 'deleteRun',
		name: 'Delete Run',
		action: 'Delete a run of a show',
		description:
			'Delete one of your runs of a show, with the watches and skips in it, from your show progress. Outputs one item, { "deleted": true }.',
		routes: [{ method: 'DELETE', path: '/users/{user_id}/shows/{show_id}/runs/{run_id}', scope: 'watches:write' }],
		keyed: true,
	},
	{
		value: 'get',
		name: 'Get',
		action: "Get a user's progress on a show",
		description:
			"Get a person's show progress for one show, by the show's ID: episodes watched and aired, the next episode, and how they follow it. Outputs one item.",
		routes: [{ method: 'GET', path: '/users/{user_id}/shows/{show_id}', scope: 'watches:read' }],
	},
	{
		value: 'getAll',
		name: 'Get Many',
		action: "Get many of a user's shows and their progress",
		description:
			"Get a person's show progress for many shows they watch or have on their watchlist. Outputs one item per show.",
		routes: [{ method: 'GET', path: '/users/{user_id}/shows', scope: 'watches:read' }],
		pages: true,
	},
	{
		value: 'getRatings',
		name: 'Get Ratings',
		action: "Get a user's ratings of a show",
		description:
			"Get a person's ratings of a show and its seasons from their show progress, by the show's ID. Outputs one item with their rating of the whole show, the mean worked out from their season and episode ratings, and one entry per season.",
		routes: [{ method: 'GET', path: '/users/{user_id}/shows/{show_id}/ratings', scope: 'watches:read' }],
	},
	{
		value: 'getRuns',
		name: 'Get Runs',
		action: "Get a user's runs of a show",
		description:
			'Get each time a person went through a show, from their show progress: the current run first, then the others by date. Outputs one item per run.',
		routes: [{ method: 'GET', path: '/users/{user_id}/shows/{show_id}/runs', scope: 'watches:read' }],
	},
	{
		value: 'startRewatch',
		name: 'Start Over',
		action: 'Start a show over',
		description:
			'Start a show over from the first episode, in your show progress: a new current run with nothing in it yet. Outputs one item, the new run.',
		routes: [{ method: 'POST', path: '/users/{user_id}/shows/{show_id}/runs', scope: 'watches:write' }],
		keyed: true,
	},
	{
		value: 'update',
		name: 'Update',
		action: 'Update the follow level of your progress on a show',
		description:
			"Set how you hear about a show's new episodes. Outputs one item, your show progress.",
		routes: [{ method: 'PATCH', path: '/users/{user_id}/shows/{show_id}', scope: 'watches:write' }],
	},
	{
		value: 'updateRewatch',
		name: 'Update Run',
		action: 'Stop, resume, or switch a run of a show',
		description:
			'Stop or resume your current run of a show, or make another of your runs the current one, in your show progress. Outputs one item, your show progress after the change.',
		routes: [{ method: 'PATCH', path: '/users/{user_id}/shows/{show_id}/runs/{run_id}', scope: 'watches:write' }],
		keyed: true,
	},
];
