import type { OperationRow } from '../../shared/operations';

/** The List operations. */
export const listOperations: OperationRow[] = [
	{
		value: 'create',
		name: 'Create',
		action: 'Create a list',
		description: 'Create a list you own. Outputs one item, the new list, with its list ID. List Item Add puts movies and people on it.',
		routes: [{ method: 'POST', path: '/lists', scope: 'lists:write' }],
		keyed: true,
	},
	{
		value: 'delete',
		name: 'Delete',
		action: 'Delete a list',
		description: 'Delete a list for everyone, with its items. Only the owner can. Outputs one item holding deleted: true.',
		routes: [{ method: 'DELETE', path: '/lists/{list_id}', scope: 'lists:write' }],
	},
	{
		value: 'get',
		name: 'Get',
		action: 'Get a list',
		description: "Get a list by ID. Outputs one item, the list, without its items; List Item Get Many reads those.",
		routes: [{ method: 'GET', path: '/lists/{list_id}', scope: 'lists:read' }],
	},
	{
		value: 'getAll',
		name: 'Get Many',
		action: 'Get many lists',
		description: 'Get many lists, yours or the ones another user owns, newest first. Outputs one item per list.',
		routes: [
			{ method: 'GET', path: '/lists', scope: 'lists:read' },
			{ method: 'GET', path: '/users/{user_id}/lists', scope: 'lists:read' },
		],
		pages: true,
	},
	{
		value: 'getLastChange',
		name: 'Get Last Change',
		action: 'Get when a list last changed',
		description: 'Get when a list, its items, or its members last changed. Outputs one item holding changed_at.',
		routes: [{ method: 'GET', path: '/lists/{list_id}/version', scope: 'lists:read' }],
	},
	{
		value: 'getMembers',
		name: 'Get Members',
		action: 'Get the members of a list',
		description: 'Get the members of a list, owner first. Outputs one item per member.',
		routes: [{ method: 'GET', path: '/lists/{list_id}/members', scope: 'lists:read' }],
	},
	{
		value: 'update',
		name: 'Update',
		action: 'Update a list',
		description: "Update a list's name, description, visibility, or display settings. Outputs one item, the list as it is now.",
		routes: [{ method: 'PATCH', path: '/lists/{list_id}', scope: 'lists:write' }],
	},
];
