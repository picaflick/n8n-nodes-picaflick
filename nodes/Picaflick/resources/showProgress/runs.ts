/**
 * The run fields of Show Progress: the Run locator (Update Run, Delete Run),
 * Update Run's Change, and what Add Run holds. A run is one time through a
 * show; see the Runs guide (DOCS_RUNS).
 */
import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
	INodePropertyMode,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { DOCS_RUNS, docsHint } from '../../shared/docs';
import { listField, pathIdDescription, showFor, TRIMMED_OR_NOTHING } from '../../shared/fields';

export const resource = 'showProgress';

/** The Run field's modes: From List (your runs of the show named, `searchRuns`) and By ID. */
function runModes(): INodePropertyMode[] {
	const field: Pick<INodeProperties, 'modes'> = {
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Select a run...',
				typeOptions: { searchListMethod: 'searchRuns', searchable: true },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. ru_7k2m, or current',
			},
		],
	};
	return field.modes ?? [];
}

const RUN_DESCRIPTION =
	'The run, as its ID like ru_7k2m, which Show Progress Get Runs outputs, or current for your current run of the show';

/**
 * The Run field. Update Run starts on `current`, the run most changes are
 * for; Delete Run starts empty, so nothing is deleted by default.
 */
export function runField(operation: 'updateRewatch' | 'deleteRun'): INodeProperties {
	const field: INodeProperties = {
		displayName: 'Run',
		name: 'runId',
		type: 'resourceLocator',
		required: true,
		default: { mode: 'list', value: '' },
		modes: runModes(),
		description: pathIdDescription(RUN_DESCRIPTION),
		hint: docsHint(DOCS_RUNS),
		displayOptions: showFor({ resource, operations: [operation] }),
	};
	return operation === 'updateRewatch' ? { ...field, default: { mode: 'id', value: 'current' } } : field;
}

/** Update Run's body for each Change: a status, or making the run current. */
export const CHANGES: Record<string, IDataObject> = {
	stop: { status: 'stopped' },
	resume: { status: 'watching' },
	makeCurrent: { is_current: true },
};

/** Sends Update Run's Change as the body the API reads: `status` or `is_current`, never both. */
export async function sendChange(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const change = String(this.getNodeParameter('change'));
	const body = CHANGES[change];
	if (!body) {
		throw new NodeOperationError(this.getNode(), `Change must be Stop, Resume, or Make Current, not ${change}`, {
			itemIndex: this.getItemIndex(),
		});
	}
	requestOptions.body = { ...((requestOptions.body as IDataObject | undefined) ?? {}), ...body };
	return requestOptions;
}

export const changeField: INodeProperties = {
	displayName: 'Change',
	name: 'change',
	type: 'options',
	options: [
		{
			name: 'Make Current',
			value: 'makeCurrent',
			description: 'Make this run the one new watches go into. It also picks it up again if it was stopped.',
		},
		{
			name: 'Resume',
			value: 'resume',
			description: 'Pick a stopped run up again. Only the current run.',
		},
		{
			name: 'Stop',
			value: 'stop',
			description:
				'Stop the run where it is. Only the current run. Stopping a run you started over, with nothing in it yet, removes it, and your progress then reads as the run before.',
		},
	],
	default: 'stop',
	required: true,
	description:
		'What to do with the run. Finished and caught up are not set here: they come from logging the episodes.',
	displayOptions: showFor({ resource, operations: ['updateRewatch'] }),
	routing: { send: { preSend: [sendChange] } },
};

const holdsField: INodeProperties = {
	displayName: 'Holds',
	name: 'holds',
	type: 'options',
	options: [
		{ name: 'Episodes', value: 'episodes', description: 'The episodes listed, each a watch or a skip, with its own date' },
		{ name: 'One Season', value: 'season', description: "Every aired episode of one season, as watches" },
		{ name: 'Whole Show', value: 'wholeShow', description: 'Every aired episode of the show, as watches' },
	],
	default: 'season',
	description: 'What the past run holds',
	displayOptions: showFor({ resource, operations: ['addRun'] }),
	routing: {
		send: {
			type: 'body',
			property: 'is_whole_show',
			value: '={{ $value === "wholeShow" ? true : undefined }}',
		},
	},
};

const seasonNumberField: INodeProperties = {
	displayName: 'Season Number',
	name: 'seasonNumber',
	type: 'number',
	required: true,
	default: 1,
	typeOptions: { minValue: 1, numberPrecision: 0 },
	description: 'The season whose aired episodes the run holds',
	displayOptions: showFor({ resource, operations: ['addRun'] }, { holds: ['season'] }),
	routing: { send: { type: 'body', property: 'season_number' } },
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const watchedDateField: INodeProperties = {
	displayName: 'Watched Date',
	name: 'watchedDate',
	type: 'string',
	default: '',
	placeholder: 'e.g. 2024-06-01',
	description:
		'The day every episode was watched, as YYYY-MM-DD. Left empty, the watches have no date. A day after today is refused.',
	displayOptions: showFor({ resource, operations: ['addRun'] }, { holds: ['season', 'wholeShow'] }),
	routing: { send: { type: 'body', property: 'watched_date', value: TRIMMED_OR_NOTHING } },
};

const KINDS = new Set(['watch', 'skip']);
const EPISODE_KEYS = new Set(['episode_id', 'kind', 'watched_date']);

/**
 * Checks each episode of Add Run's list: an episode_id (a number is sent as
 * text), and only kind (watch or skip) and watched_date (YYYY-MM-DD, or null)
 * beside it. Throws a plain Error naming the entry and what is wrong.
 */
export function checkEpisodes(items: IDataObject[]): IDataObject[] {
	return items.map((item, index) => {
		const entry = `Episodes: entry ${index + 1}`;
		const extra = Object.keys(item).find((key) => !EPISODE_KEYS.has(key));
		if (extra) throw new Error(`${entry} holds ${extra}; an entry takes episode_id, kind, and watched_date`);
		const checked: IDataObject = { ...item };
		const id = item.episode_id;
		if (typeof id === 'number' && Number.isFinite(id)) checked.episode_id = String(id);
		else if (typeof id !== 'string' || id.trim() === '') throw new Error(`${entry} needs an episode_id`);
		else checked.episode_id = id.trim();
		if ('kind' in item && !KINDS.has(String(item.kind))) {
			throw new Error(`${entry}: kind must be watch or skip`);
		}
		const date = item.watched_date;
		if (date !== undefined && date !== null && !(typeof date === 'string' && DATE.test(date.trim()))) {
			throw new Error(`${entry}: watched_date must be a day like 2024-06-01`);
		}
		if (typeof date === 'string') checked.watched_date = date.trim();
		return checked;
	});
}

const episodesField: INodeProperties = {
	...listField({
		resource,
		operations: ['addRun'],
		name: 'episodes',
		label: 'Episodes',
		property: 'episodes',
		entries: 'objects',
		max: 200,
		check: (list) => checkEpisodes(list as IDataObject[]),
		placeholder: 'e.g. [{"episode_id": "ep_4kq7x2mp", "watched_date": "2024-06-01"}]',
		description:
			'The episodes the run holds, as a JSON list of 1 to 200 objects, usually from an expression after an Aggregate node. Each holds an episode_id, which Show Get Episodes outputs, and may hold kind (watch or skip, watch when left out) and watched_date (YYYY-MM-DD).',
	}),
	displayOptions: showFor({ resource, operations: ['addRun'] }, { holds: ['episodes'] }),
};

/** Add Run's fields, in the order they show. */
export const addRunFields: INodeProperties[] = [holdsField, episodesField, seasonNumberField, watchedDateField];
