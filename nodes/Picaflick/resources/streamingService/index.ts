import type { ResourceModule } from '../types';
import { includeField, operationOption, singlePage } from '../../shared/fields';
import { streamingServiceOperations } from './operations';

const resource = 'streamingService';

export const streamingServiceResource: ResourceModule = {
	value: resource,
	name: 'Streaming Service',
	operations: streamingServiceOperations,
	properties: [
		operationOption(resource, streamingServiceOperations, {
			getAll: {
				request: { method: 'GET', url: '/streaming-services' },
				...singlePage(),
			},
		}),
		includeField('GET /streaming-services', { resource, operations: ['getAll'] }),
	],
};
