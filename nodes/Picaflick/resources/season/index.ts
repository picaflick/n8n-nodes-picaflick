import type { ResourceModule } from '../types';
import {
	catalogIdField,
	includeField,
	includeOptions,
	operationOption,
	pathParam,
	returnAllAndLimit,
} from '../../shared/fields';
import { socialActivityFields } from '../../shared/socialActivity';
import { seasonOperations } from './operations';

const resource = 'season';

export const seasonResource: ResourceModule = {
	value: resource,
	name: 'Season',
	operations: seasonOperations,
	properties: [
		operationOption(
			resource,
			seasonOperations,
			{
				get: { request: { method: 'GET', url: `=/seasons/${pathParam('seasonId')}` } },
				getReviewActivity: {
					request: { method: 'GET', url: `=/seasons/${pathParam('seasonId')}/review-activity` },
				},
				getSocialActivity: {
					request: { method: 'GET', url: `=/seasons/${pathParam('seasonId')}/social-activity` },
				},
			},
			'get',
		),
		catalogIdField({
			resource,
			operations: ['get', 'getReviewActivity', 'getSocialActivity'],
			name: 'seasonId',
			label: 'Season ID',
			kind: 'season',
		}),
		includeField('GET /seasons/{season_id}', { resource, operations: ['get'] }),
		...returnAllAndLimit({ resource, operations: ['getReviewActivity'], max: 100 }),
		includeOptions('GET /seasons/{season_id}/review-activity', { resource, operations: ['getReviewActivity'] }),
		...socialActivityFields(resource, 'season'),
	],
};
