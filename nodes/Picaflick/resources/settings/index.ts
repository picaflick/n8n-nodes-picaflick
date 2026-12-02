import type { ResourceModule } from '../types';
import { operationOption, singlePage } from '../../shared/fields';
import { settingsOperations } from './operations';
import { streamingServiceIdsField } from './streamingServices';
import { onlyTokenSettings, updateFieldsCollection } from './updateFields';

const resource = 'settings';

export const settingsResource: ResourceModule = {
	value: resource,
	name: 'Settings',
	operations: settingsOperations,
	properties: [
		operationOption(
			resource,
			settingsOperations,
			{
				get: { request: { method: 'GET', url: '/users/me/settings' } },
				getStreamingServices: {
					request: { method: 'GET', url: '/users/me/settings/streaming-services' },
					...singlePage(),
				},
				update: {
					request: { method: 'PATCH', url: '/users/me/settings' },
					send: { preSend: [onlyTokenSettings] },
				},
				updateStreamingServices: {
					request: { method: 'PUT', url: '/users/me/settings/streaming-services' },
					...singlePage(),
				},
			},
			'get',
		),
		updateFieldsCollection,
		streamingServiceIdsField,
	],
};
