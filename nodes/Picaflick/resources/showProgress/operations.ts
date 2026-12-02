import type { OperationRow } from '../../shared/operations';

/** The Show Progress operations. Writes always go to you (`me`). */
export const showProgressOperations: OperationRow[] = [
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
		action: "Get a user's runs and rewatches of a show",
		description:
			"Get each time a person went through a show, newest first, from their show progress. Outputs one item per run.",
		routes: [{ method: 'GET', path: '/users/{user_id}/shows/{show_id}/runs', scope: 'watches:read' }],
	},
	{
		value: 'startRewatch',
		name: 'Start Rewatch',
		action: 'Start a rewatch of a show',
		description:
			'Start your next run of a show, ending the current one, in your show progress. Outputs one item, the new run.',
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
		name: 'Update Rewatch',
		action: 'Stop, resume, or complete a rewatch of a show',
		description:
			'Stop, resume, or complete your latest run of a show, in your show progress. Outputs one item, the run, or no_run_left: true when no run is left.',
		routes: [
			{ method: 'PATCH', path: '/users/{user_id}/shows/{show_id}/runs/current', scope: 'watches:write' },
		],
		keyed: true,
	},
];
