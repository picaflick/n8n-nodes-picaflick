import type { ResourceModule } from '../types';
import {
	catalogIdField,
	includeField,
	includeOptions,
	operationOption,
	pathParam,
	returnAllAndLimit,
} from '../../shared/fields';
import { episodeOperations } from './operations';

const resource = 'episode';

export const episodeResource: ResourceModule = {
	value: resource,
	name: 'Episode',
	operations: episodeOperations,
	properties: [
		operationOption(
			resource,
			episodeOperations,
			{
				get: { request: { method: 'GET', url: `=/episodes/${pathParam('episodeId')}` } },
				getReviewActivity: {
					request: { method: 'GET', url: `=/episodes/${pathParam('episodeId')}/review-activity` },
				},
			},
			'get',
		),
		catalogIdField({
			resource,
			operations: ['get', 'getReviewActivity'],
			name: 'episodeId',
			label: 'Episode ID',
			kind: 'episode',
		}),
		includeField('GET /episodes/{episode_id}', { resource, operations: ['get'] }),
		...returnAllAndLimit({ resource, operations: ['getReviewActivity'], max: 100 }),
		includeOptions('GET /episodes/{episode_id}/review-activity', { resource, operations: ['getReviewActivity'] }),
	],
};
