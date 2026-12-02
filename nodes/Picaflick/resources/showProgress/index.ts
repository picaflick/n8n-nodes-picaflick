import type { INodeProperties } from 'n8n-workflow';
import type { ResourceModule } from '../types';
import { SCHEMA_ENUMS } from '../../generated/enums';
import { DOCS_CATALOG_IDS, DOCS_RUNS, docsHint } from '../../shared/docs';
import {
	catalogIdField,
	commaListValue,
	idempotencyOption,
	noContentOutput,
	operationOption,
	pathParam,
	returnAllAndLimit,
	showFor,
	singlePage,
	userIdField,
} from '../../shared/fields';
import { showProgressOperations } from './operations';

const resource = 'showProgress';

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
		send: { type: 'query', property: 'show_ids', value: commaListValue() },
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

const runStatus: INodeProperties = {
	displayName: 'Status',
	name: 'status',
	type: 'options',
	options: SCHEMA_ENUMS.SetRunStatus,
	default: 'stopped',
	required: true,
	description:
		'What to do with your latest run of the show. Active picks a stopped run up again. Stopped stops the run where it is, and stopping a rewatch you just started, with nothing watched in it yet, undoes it: the answer is then the run before it, or no_run_left when no run is left. Completed ends the run, or stops it instead when aired episodes are left.',
	hint: docsHint(DOCS_RUNS),
	displayOptions: showFor({ resource, operations: ['updateRewatch'] }),
	routing: { send: { type: 'body', property: 'status' } },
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
				get: { request: { method: 'GET', url: readUrl() } },
				getAll: { request: { method: 'GET', url: `=/users/${pathParam('userId')}/shows` } },
				getRatings: { request: { method: 'GET', url: readUrl('/ratings') } },
				getRuns: { request: { method: 'GET', url: readUrl('/runs') }, ...singlePage() },
				startRewatch: { request: { method: 'POST', url: writeUrl('/runs') } },
				update: { request: { method: 'PATCH', url: writeUrl() } },
				updateRewatch: {
					request: { method: 'PATCH', url: writeUrl('/runs/current') },
					...noContentOutput({ no_run_left: true }),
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
			operations: ['get', 'getRatings', 'getRuns', 'startRewatch', 'update', 'updateRewatch'],
			name: 'showId',
			label: 'Show ID',
			kind: 'show',
		}),
		...allShowsPaging,
		showIds,
		followLevel,
		runStatus,
		idempotencyOption({ resource, operations: ['startRewatch', 'updateRewatch'] }),
	],
};
