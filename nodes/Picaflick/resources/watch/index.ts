import type { INodeProperties } from 'n8n-workflow';
import type { ResourceModule } from '../types';
import { SCHEMA_ENUMS } from '../../generated/enums';
import {
	catalogIdField,
	deletedOutput,
	idempotencyOption,
	includeField,
	operationOption,
	pathParam,
	returnAllAndLimit,
	showFor,
	singlePage,
	userIdField,
} from '../../shared/fields';
import { itemsField } from './createMany';
import {
	containsSpoilerField,
	ratingField,
	resource,
	reviewField,
	runIdField,
	runModeField,
	watchedAtFields,
	watchedWithCreateField,
	watchedWithMarkField,
	watchIdField,
} from './fields';
import { watchFilters } from './getMany';
import { watchOperations } from './operations';
import { refuseEmptyUpdate, updateFields } from './update';

const MARKS = ['markSeasonWatched', 'markShowWatched'];

/** Move to Run's run: required, since moving the watch is all the operation does. */
const moveRunIdField: INodeProperties = {
	...runIdField(
		'The run to move your row of the watch into, as a run ID like ru_7k2m, which Show Progress Get Runs outputs. It must be one of your runs of the same show.',
	),
	required: true,
	displayOptions: showFor({ resource, operations: ['moveToRun'] }),
};

const createFields: INodeProperties[] = [
	{
		displayName: 'Content Type',
		name: 'contentType',
		type: 'options',
		options: SCHEMA_ENUMS.ContentType,
		default: 'movie',
		description:
			'The kind of title watched. A show or season watch is a rating: it needs a Rating or a Review, and takes no Watched At or Friend Names or IDs.',
		displayOptions: showFor({ resource, operations: ['create'] }),
		routing: { send: { type: 'body', property: 'content_type' } },
	},
	catalogIdField({
		resource,
		operations: ['create'],
		name: 'contentId',
		label: 'Title ID',
		kind: 'contentAnyForm',
		send: { type: 'body', property: 'content_id' },
	}),
	includeField('POST /watches', { resource, operations: ['create'] }),
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor({ resource, operations: ['create'] }),
		options: [
			containsSpoilerField,
			watchedWithCreateField,
			ratingField,
			reviewField,
			runIdField(
				'For an episode: the run of its show to log into, as a run ID like ru_7k2m, which Show Progress Get Runs outputs. Left empty, your current run.',
			),
			runModeField,
			...watchedAtFields('additionalFields', 'When you watched it. Left out, the watch has no date.'),
		],
	},
	idempotencyOption({ resource, operations: ['create'] }),
];

const createManyFields: INodeProperties[] = [
	itemsField,
	includeField('POST /watches/batch', { resource, operations: ['createMany'] }),
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor({ resource, operations: ['createMany'] }),
		options: [
			runIdField(
				'The run every episode goes into, as a run ID like ru_7k2m, which Show Progress Get Runs outputs. Left empty, your current run of each show.',
			),
			runModeField,
		],
	},
	idempotencyOption({ resource, operations: ['createMany'] }),
];

const markFields: INodeProperties[] = [
	catalogIdField({
		resource,
		operations: ['markSeasonWatched'],
		name: 'seasonId',
		label: 'Season ID',
		kind: 'season',
	}),
	catalogIdField({
		resource,
		operations: ['markShowWatched'],
		name: 'showId',
		label: 'Show ID',
		kind: 'show',
	}),
	includeField('POST /seasons/{season_id}/mark-watched', { resource, operations: ['markSeasonWatched'] }),
	includeField('POST /shows/{show_id}/mark-watched', { resource, operations: ['markShowWatched'] }),
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor({ resource, operations: MARKS }),
		options: [
			watchedWithMarkField,
			runIdField(
				'The run of the show to log into, as a run ID like ru_7k2m, which Show Progress Get Runs outputs. Left empty, your current run.',
			),
			runModeField,
			...watchedAtFields(
				'additionalFields',
				'When you watched the episodes. Left out, the watches have no date.',
			),
		],
	},
	idempotencyOption({ resource, operations: MARKS }),
];

export const watchResource: ResourceModule = {
	value: resource,
	name: 'Watch',
	operations: watchOperations,
	properties: [
		operationOption(
			resource,
			watchOperations,
			{
				create: { request: { method: 'POST', url: '=/watches' } },
				createMany: { request: { method: 'POST', url: '=/watches/batch' }, ...singlePage() },
				delete: {
					request: { method: 'DELETE', url: `=/watches/${pathParam('watchId')}` },
					...deletedOutput(),
				},
				get: { request: { method: 'GET', url: `=/watches/${pathParam('watchId')}` } },
				getAll: { request: { method: 'GET', url: `=/users/${pathParam('userId')}/watches` } },
				getReviewComments: {
					request: {
						method: 'GET',
						url: `=/watches/${pathParam('watchId')}/participants/${pathParam('userId')}/comments`,
					},
				},
				markSeasonWatched: {
					request: { method: 'POST', url: `=/seasons/${pathParam('seasonId')}/mark-watched` },
				},
				markShowWatched: {
					request: { method: 'POST', url: `=/shows/${pathParam('showId')}/mark-watched` },
				},
				moveToRun: { request: { method: 'PATCH', url: `=/watches/${pathParam('watchId')}` } },
				update: {
					request: { method: 'PATCH', url: `=/watches/${pathParam('watchId')}` },
					send: { preSend: [refuseEmptyUpdate] },
				},
			},
			'get',
		),

		...createFields,
		...createManyFields,

		watchIdField(['delete', 'get', 'getReviewComments', 'moveToRun', 'update']),
		moveRunIdField,
		includeField('GET /watches/{watch_id}', { resource, operations: ['get'] }),

		userIdField({
			resource,
			operations: ['getAll'],
			description:
				'The user whose history to read, as a Picaflick user ID like us_0f3k1hdc, or me for you',
		}),
		...returnAllAndLimit({ resource, operations: ['getAll'], max: 100 }),
		includeField('GET /users/{user_id}/watches', { resource, operations: ['getAll'] }),
		watchFilters,

		userIdField({
			resource,
			operations: ['getReviewComments'],
			label: 'Reviewer ID',
			description:
				'The person whose review to read the comments on, as a Picaflick user ID like us_0f3k1hdc, or me for you. A Get Review Activity read outputs it as reviewer_id.',
		}),
		...returnAllAndLimit({ resource, operations: ['getReviewComments'], max: 100 }),

		...markFields,

		includeField('PATCH /watches/{watch_id}', { resource, operations: ['moveToRun', 'update'] }),
		updateFields,
	],
};
