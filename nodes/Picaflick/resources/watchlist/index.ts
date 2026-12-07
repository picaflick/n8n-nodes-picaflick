import type { INodeProperties } from 'n8n-workflow';
import type { ResourceModule } from '../types';
import { MEDIA_TYPES, QUERY_ENUMS, WATCHLIST_LEVELS } from '../../generated/enums';
import { DOCS_SHARED_WATCHLISTS, DOCS_WATCHLIST_LEVELS, docsHint } from '../../shared/docs';
import {
	catalogIdField,
	commaListValue,
	dateTimeField,
	deletedOutput,
	idempotencyOption,
	includeField,
	operationOption,
	pathParam,
	returnAllAndLimit,
	showFor,
	userIdField,
} from '../../shared/fields';
import { watchlistOperations } from './operations';
import { checkSharedFriends } from './sharedFriends';

const resource = 'watchlist';

/** The watchlist write routes, whose `{user_id}` is always you (`me`). */
const entryUrl = `=/users/me/watchlist/${pathParam('contentId')}`;

const mediaTypesFilter = (route: string, description: string): INodeProperties => ({
	displayName: 'Media Types',
	name: 'mediaTypes',
	type: 'multiOptions',
	options: MEDIA_TYPES[route],
	default: [],
	description,
	routing: { send: { type: 'query', property: 'media_type', value: commaListValue() } },
});

const level: INodeProperties = {
	displayName: 'Level',
	name: 'level',
	type: 'options',
	// Lowest first, as the app shows them: the one list not sorted by name.
	options: WATCHLIST_LEVELS,
	default: 'watchlist',
	required: true,
	description:
		"How much you want to watch the title. Setting a level on a title already on the watchlist changes its level. A show you're watching or caught up on is refused (show_in_progress): it's in your show progress, not your watchlist.",
	hint: docsHint(DOCS_WATCHLIST_LEVELS),
	displayOptions: showFor({ resource, operations: ['upsert'] }),
	routing: { send: { type: 'body', property: 'level' } },
};

const getAllFilters: INodeProperties = {
	displayName: 'Filters',
	name: 'filters',
	type: 'collection',
	placeholder: 'Add Filter',
	default: {},
	displayOptions: showFor({ resource, operations: ['getAll'] }),
	options: [
		mediaTypesFilter(
			'GET /users/{user_id}/watchlist',
			'Only movies, or only shows. From an expression, give movie or tv. Left empty, both are returned.',
		),
		{
			displayName: 'Status',
			name: 'status',
			type: 'multiOptions',
			options: QUERY_ENUMS['GET /users/{user_id}/watchlist'].status,
			default: [],
			description:
				'Only entries in these states: active (on the watchlist), met (watched since it was added), or removed. Left empty, only active entries are returned.',
			routing: { send: { type: 'query', property: 'status', value: commaListValue() } },
		},
		dateTimeField({
			name: 'updatedSince',
			label: 'Updated Since',
			property: 'updated_since',
			sendAs: 'query',
			path: 'filters.updatedSince',
			description:
				'Only entries changed after this time, such as the last time the workflow ran. Only active entries come back unless Status says otherwise, so a sync that should see removals adds Removed to Status.',
		}),
	],
};

const friendIds: INodeProperties = {
	displayName: 'Friend Names or IDs',
	name: 'friendIds',
	type: 'multiOptions',
	typeOptions: { loadOptionsMethod: 'getFriends' },
	default: [],
	required: true,
	description:
		'The 1 to 10 friends whose watchlists to compare with yours, as user IDs like us_0f3k1hdc, which User Get Friends outputs. Leave yourself out. The answer holds the titles on every one of your watchlists that none of you has watched. Naming friends needs the friends:read scope. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	hint: docsHint(DOCS_SHARED_WATCHLISTS),
	displayOptions: showFor({ resource, operations: ['getShared'] }),
	routing: { send: { type: 'query', property: 'user_ids', value: commaListValue(), preSend: [checkSharedFriends] } },
};

const getSharedFilters: INodeProperties = {
	displayName: 'Filters',
	name: 'filters',
	type: 'collection',
	placeholder: 'Add Filter',
	default: {},
	displayOptions: showFor({ resource, operations: ['getShared'] }),
	options: [
		mediaTypesFilter('GET /watchlists/shared', 'Only movies, or only shows. From an expression, give movie or tv. Left empty, both are returned.'),
	],
};

export const watchlistResource: ResourceModule = {
	value: resource,
	name: 'Watchlist',
	operations: watchlistOperations,
	properties: [
		operationOption(
			resource,
			watchlistOperations,
			{
				upsert: { request: { method: 'PUT', url: entryUrl } },
				getAll: {
					request: { method: 'GET', url: `=/users/${pathParam('userId')}/watchlist` },
				},
				getShared: { request: { method: 'GET', url: '=/watchlists/shared' } },
				remove: { request: { method: 'DELETE', url: entryUrl }, ...deletedOutput() },
				restore: { request: { method: 'POST', url: `${entryUrl}/restore` } },
			},
			'getAll',
		),
		catalogIdField({
			resource,
			operations: ['upsert', 'remove', 'restore'],
			name: 'contentId',
			label: 'Title ID',
			// The watchlist takes movies and shows only, never a season or an episode.
			kind: 'movieOrShow',
		}),
		level,
		userIdField({
			resource,
			operations: ['getAll'],
			description:
				'Whose watchlist to read, as a Picaflick user ID like us_0f3k1hdc, or me for you',
		}),
		friendIds,
		...returnAllAndLimit({ resource, operations: ['getAll', 'getShared'], max: 100 }),
		includeField('GET /users/{user_id}/watchlist', { resource, operations: ['getAll'] }),
		includeField('GET /watchlists/shared', { resource, operations: ['getShared'] }),
		getAllFilters,
		getSharedFilters,
		idempotencyOption({ resource, operations: ['restore'] }),
	],
};
