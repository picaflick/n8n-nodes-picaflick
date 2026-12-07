import type { INodeProperties } from 'n8n-workflow';
import type { ResourceModule } from '../types';
import { SCHEMA_ENUMS } from '../../generated/enums';
import { DOCS_CATALOG_IDS, docsHint } from '../../shared/docs';
import {
	catalogIdField,
	commaListValue,
	deletedOutput,
	idempotencyOption,
	operationOption,
	pathParam,
	returnAllAndLimit,
	showFor,
	singlePage,
	userIdField,
} from '../../shared/fields';
import { showProgressOperations } from './operations';
import { addRunFields, changeField, resource, runField } from './runs';

/** A read's show, under the user it reads. */
const readUrl = (rest = '') => `=/users/${pathParam('userId')}/shows/${pathParam('showId')}${rest}`;
/** A write's show: writes always go to you (`me`). */
const writeUrl = (rest = '') => `=/users/me/shows/${pathParam('showId')}${rest}`;

/** Get Many's choice between every tracked show (paged) and the shows named (one answer). */
const shows: INodeProperties = {
	displayName: 'Shows',
	name: 'shows',
	type: 'options',
	options: [
		{
			name: 'All Shows',
			value: 'all',
			description: 'Every show the person watched or has on their watchlist, page by page',
		},
		{
			name: 'Specific Shows',
			value: 'specific',
			description:
				'Only the shows named in Show IDs, all of them in one answer. Limit does not apply.',
		},
	],
	default: 'all',
	description:
		'Which shows to read. Specific Shows returns every show it names in one answer, in the order named, so Return All and Limit do not apply.',
	displayOptions: showFor({ resource, operations: ['getAll'] }),
};

/** Return All and Limit, shown for All Shows only. */
const allShowsPaging: INodeProperties[] = returnAllAndLimit({
	resource,
	operations: ['getAll'],
	max: 100,
	show: { shows: ['all'] },
});

const showIds: INodeProperties = {
	displayName: 'Show IDs',
	name: 'showIds',
	type: 'string',
	required: true,
	default: '',
	placeholder: 'e.g. sh_4kq7x2mp, 1399, tt0944947',
	description:
		'The shows to read, as a comma-separated list of up to 100 show IDs, or a list from an expression. Each may be a Picaflick ID, a TMDB number, an IMDb ID, or a TVDB number. Every show named comes back in one answer, in this order: an ID that matches no show is left out, and a show named twice comes back once.',
	hint: docsHint(DOCS_CATALOG_IDS),
	displayOptions: showFor({ resource, operations: ['getAll'] }, { shows: ['specific'] }),
	// Return All is hidden for Specific Shows, so this output step never meets a page.
	routing: {
		send: { type: 'query', property: 'ids', value: commaListValue() },
		...singlePage(),
	},
};

const followLevel: INodeProperties = {
	displayName: 'Follow Level',
	name: 'followLevel',
	type: 'options',
	options: SCHEMA_ENUMS.WireFollowLevel,
	default: 'episodes',
	required: true,
	description: "How you hear about the show's new episodes",
	displayOptions: showFor({ resource, operations: ['update'] }),
	routing: { send: { type: 'body', property: 'follow_level' } },
};

export const showProgressResource: ResourceModule = {
	value: resource,
	name: 'Show Progress',
	operations: showProgressOperations,
	properties: [
		operationOption(
			resource,
			showProgressOperations,
			{
				addRun: {
					request: { method: 'POST', url: writeUrl('/runs'), body: { is_current: false } },
				},
				deleteRun: {
					request: { method: 'DELETE', url: writeUrl(`/runs/${pathParam('runId')}`) },
					...deletedOutput(),
				},
				get: { request: { method: 'GET', url: readUrl() } },
				getAll: { request: { method: 'GET', url: `=/users/${pathParam('userId')}/shows` } },
				getRatings: { request: { method: 'GET', url: readUrl('/ratings') } },
				getRuns: { request: { method: 'GET', url: readUrl('/runs') }, ...singlePage() },
				// Start Over: a new current run with nothing in it yet.
				startRewatch: {
					request: { method: 'POST', url: writeUrl('/runs'), body: { is_current: true } },
				},
				update: { request: { method: 'PATCH', url: writeUrl() } },
				// Update Run: Change sends its body (runs.ts).
				updateRewatch: {
					request: { method: 'PATCH', url: writeUrl(`/runs/${pathParam('runId')}`) },
				},
			},
			'get',
		),
		shows,
		userIdField({
			resource,
			operations: ['get', 'getAll', 'getRatings', 'getRuns'],
			description:
				'Whose show progress to read, as a Picaflick user ID like us_0f3k1hdc, or me for you',
		}),
		catalogIdField({
			resource,
			operations: [
				'addRun',
				'deleteRun',
				'get',
				'getRatings',
				'getRuns',
				'startRewatch',
				'update',
				'updateRewatch',
			],
			name: 'showId',
			label: 'Show ID',
			kind: 'show',
		}),
		...allShowsPaging,
		showIds,
		followLevel,
		runField('updateRewatch'),
		changeField,
		runField('deleteRun'),
		...addRunFields,
		idempotencyOption({ resource, operations: ['addRun', 'deleteRun', 'startRewatch', 'updateRewatch'] }),
	],
};
