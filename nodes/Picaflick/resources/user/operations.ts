import type { OperationRow } from '../../shared/operations';

export const userOperations: OperationRow[] = [
	{
		value: 'get',
		name: 'Get',
		action: 'Get a user',
		description:
			"Get your own user, or another user by ID. Outputs one item: for me, your ID, username, and time zone; for another user, their card.",
		routes: [
			{ method: 'GET', path: '/users/me', scope: 'profile:read' },
			{ method: 'GET', path: '/users/{user_id}', scope: 'friends:read' },
		],
	},
	{
		value: 'getFriends',
		name: 'Get Friends',
		action: "Get a user's friends",
		description:
			"Get a user's friends, most recently changed first. Outputs one item per friend, with their user ID, username, and display name.",
		routes: [{ method: 'GET', path: '/users/{user_id}/friends', scope: 'friends:read' }],
		pages: true,
	},
];
