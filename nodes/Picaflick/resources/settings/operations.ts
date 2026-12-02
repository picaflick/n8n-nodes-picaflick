import type { OperationRow } from '../../shared/operations';

export const settingsOperations: OperationRow[] = [
	{
		value: 'get',
		name: 'Get',
		action: 'Get your settings',
		description: 'Get your settings: privacy, notifications, and display. Outputs one item.',
		routes: [{ method: 'GET', path: '/users/me/settings', scope: 'profile:read' }],
	},
	{
		value: 'getStreamingServices',
		name: 'Get Streaming Services',
		action: 'Get your streaming services',
		description:
			'Get the streaming services and libraries in your settings, first choice first. Outputs one item per service or library.',
		routes: [{ method: 'GET', path: '/users/me/settings/streaming-services', scope: 'profile:read' }],
	},
	{
		value: 'update',
		name: 'Update',
		action: 'Update your display settings',
		description:
			'Update your display settings. Privacy settings change only in the app. Outputs one item, your settings as they are now.',
		routes: [{ method: 'PATCH', path: '/users/me/settings', scope: 'profile:write' }],
	},
	{
		value: 'updateStreamingServices',
		name: 'Update Streaming Services',
		action: 'Replace your streaming services',
		description:
			'Replace the streaming services in your settings with the services given. Libraries in your list keep their place. Outputs one item per service or library in the new list.',
		routes: [{ method: 'PUT', path: '/users/me/settings/streaming-services', scope: 'profile:write' }],
		// The current list, read first so libraries keep their places.
		reads: [{ method: 'GET', path: '/users/me/settings/streaming-services', scope: 'profile:read' }],
	},
];
