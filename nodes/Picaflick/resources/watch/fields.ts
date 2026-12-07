/**
 * Fields the Watch operations share: the watch ID, the friends picker for
 * Watched With, and the watch fields that sit in Additional Fields and Update
 * Fields. A field inside a collection has no `displayOptions`: the collection
 * shows it.
 */
import type { INodeProperties } from 'n8n-workflow';
import { RUN_MODES } from '../../generated/enums';
import { DOCS_RUNS, DOCS_TEXT_FORMATTING, docsHint } from '../../shared/docs';
import {
	bodyListValue,
	dateTimeField,
	pathIdDescription,
	showFor,
	TEXT_OR_NOTHING,
	TRIMMED_OR_NOTHING,
} from '../../shared/fields';

export const resource = 'watch';

/** The watch ID, as the API wrote it: a path value, so it has no routing of its own. */
export function watchIdField(operations: string[]): INodeProperties {
	return {
		displayName: 'Watch ID',
		name: 'watchId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. wa_4kq7',
		description: pathIdDescription(
			'The watch, as its ID like wa_4kq7, which Watch Create and Watch Get Many output',
		),
		displayOptions: showFor({ resource, operations }),
	};
}

const watchedWithBase: INodeProperties = {
	displayName: 'Friend Names or IDs',
	name: 'watchedWith',
	type: 'multiOptions',
	default: [],
	hint: 'Each friend named gets an invitation, as in the app, so a loop over many rows sends one per row',
	routing: { send: { type: 'body', property: 'watched_with', value: bodyListValue() } },
};

/**
 * Watched With on Create: friends who watched too, from the friends picker,
 * sent as `watched_with`. The picker and the description are written out
 * here, so n8n's lint reads them together.
 */
export const watchedWithCreateField: INodeProperties = {
	...watchedWithBase,
	typeOptions: { loadOptionsMethod: 'getFriends' },
	description:
		'Friends who watched it too, as user IDs like us_0f3k1hdc, which User Get Friends outputs. Each one is invited to the watch. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};

/** Watched With on Mark Season Watched and Mark Show Watched. */
export const watchedWithMarkField: INodeProperties = {
	...watchedWithBase,
	typeOptions: { loadOptionsMethod: 'getFriends' },
	description:
		'Friends who watched them too, as user IDs like us_0f3k1hdc, which User Get Friends outputs. Each one is invited to every watch logged, up to 200 episodes. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};

export const runModeField: INodeProperties = {
	displayName: 'Run Mode',
	name: 'runMode',
	type: 'options',
	options: RUN_MODES,
	default: 'resume',
	description: 'What logging does to a show you stopped watching. Left out, the show is picked up again.',
	hint: docsHint(DOCS_RUNS),
	routing: { send: { type: 'body', property: 'run_mode' } },
};

/**
 * Run ID, in Additional Fields of the episode writes: a past run of the show to
 * log into, rather than the current one. A run ID belongs to one show, so it
 * is text: there is no list to pick from before the show is known.
 */
export function runIdField(description: string): INodeProperties {
	return {
		displayName: 'Run ID',
		name: 'runId',
		type: 'string',
		default: '',
		placeholder: 'e.g. ru_7k2m',
		description,
		hint: docsHint(DOCS_RUNS),
		routing: { send: { type: 'body', property: 'run_id', value: TRIMMED_OR_NOTHING } },
	};
}

export const containsSpoilerField: INodeProperties = {
	displayName: 'Contains Spoiler',
	name: 'containsSpoiler',
	type: 'boolean',
	default: false,
	description: 'Whether the review gives away part of the story',
	routing: { send: { type: 'body', property: 'contains_spoiler' } },
};

export const ratingField: INodeProperties = {
	displayName: 'Rating',
	name: 'rating',
	type: 'number',
	default: 5,
	typeOptions: { minValue: 1, maxValue: 10, numberPrecision: 0 },
	description: 'Your score, a whole number from 1 to 10',
	routing: { send: { type: 'body', property: 'rating' } },
};

export const reviewField: INodeProperties = {
	displayName: 'Review',
	name: 'review',
	type: 'string',
	typeOptions: { rows: 4 },
	default: '',
	description: 'Your written review, up to 10000 characters. Mark a spoiler inline with two bars on each side, like ||this||.',
	hint: docsHint(DOCS_TEXT_FORMATTING),
	routing: { send: { type: 'body', property: 'review', value: TEXT_OR_NOTHING } },
};

/** Watched At and Watched Day Ends At, inside the collection named `collection`. */
export function watchedAtFields(collection: string, watchedAt: string): INodeProperties[] {
	return [
		dateTimeField({
			name: 'watchedAt',
			label: 'Watched At',
			property: 'watched_at',
			sendAs: 'body',
			path: `${collection}.watchedAt`,
			description: watchedAt,
		}),
		dateTimeField({
			name: 'watchedDayEndsAt',
			label: 'Watched Day Ends At',
			property: 'watched_day_ends_at',
			sendAs: 'body',
			path: `${collection}.watchedDayEndsAt`,
			description:
				'The end of the day Watched At falls on for you, which the API stores as given with no time zone of its own. It orders the watches logged on one day, needs Watched At, and is usually left out',
		}),
	];
}
