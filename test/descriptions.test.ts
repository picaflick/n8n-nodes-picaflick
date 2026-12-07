/**
 * n8n's lint rules for parameter descriptions and option lists, checked over
 * the built node. The lint reads only literal objects in the source, and most
 * of ours are built by shared/fields.ts or come from generated/enums.ts, so
 * these checks stand in for it (`eslint-plugin-n8n-nodes-base`).
 */
import { describe, expect, it } from 'vitest';
import type { ICredentialType, INodeProperties, INodePropertyOptions } from 'n8n-workflow';
import { PicaflickApi } from '../credentials/PicaflickApi.credentials';
import { PicaflickOAuth2Api } from '../credentials/PicaflickOAuth2Api.credentials';
import { WATCHLIST_LEVELS } from '../nodes/Picaflick/generated/enums';
import { dateTimeField } from '../nodes/Picaflick/shared/fields';
import { nodeProperties, walk } from './support/description';
import { periodProblem } from './support/naming';

/** The description ending n8n's lint wants on a picker multi-select (`DYNAMIC_MULTI_OPTIONS_NODE_PARAMETER`). */
export const PICKER_MULTI_ANCHOR =
	'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>';
/** The same for a picker with one value (`DYNAMIC_OPTIONS_NODE_PARAMETER`). */
export const PICKER_SINGLE_ANCHOR =
	'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>';

const RETURN_ALL_DESCRIPTION = 'Whether to return all results or only up to a given limit';
const LIMIT_DESCRIPTION = 'Max number of results to return';

/**
 * Option lists whose order means something, and so are not sorted by name:
 * Authentication (OAuth2 first), the Resource option (by common use, pinned
 * in test/naming.test.ts), and the watchlist
 * levels (lowest first, below).
 */
const ORDERED_OPTION_FIELDS = new Set(['authentication', 'resource']);
const WATCHLIST_ORDER = WATCHLIST_LEVELS.map((level) => level.value).join(',');

/**
 * Catalog's operations: Search, Look Up ID, then Get Genres, by common use. Every other
 * resource's operations are sorted by name.
 */
const CATALOG_OPERATIONS = ['Search', 'Look Up ID', 'Get Genres'];

function isCatalogOperations(entry: INodeProperties, names: string[]): boolean {
	const resources = entry.displayOptions?.show?.resource as string[] | undefined;
	return (
		entry.name === 'operation' &&
		resources?.length === 1 &&
		resources[0] === 'catalog' &&
		names.join('\n') === CATALOG_OPERATIONS.join('\n')
	);
}

type Entry = ReturnType<typeof walk>[number];

function isParameter(entry: Entry): entry is INodeProperties {
	return 'displayName' in entry && 'type' in entry;
}

function label(entry: Entry): string {
	return 'displayName' in entry ? entry.displayName : entry.name;
}

function loadOptions(entry: INodeProperties): string | undefined {
	return entry.typeOptions?.loadOptionsMethod as string | undefined;
}

export function descriptionProblems(properties: INodeProperties[]): string[] {
	const problems: string[] = [];
	for (const entry of walk(properties)) {
		const where = label(entry);
		const description = 'description' in entry ? entry.description : undefined;
		const picker = isParameter(entry) ? loadOptions(entry) : undefined;

		if (typeof description === 'string' && description !== '') {
			const period = periodProblem(description);
			if (period) problems.push(`${where}: ${period}`);
			if (description.includes('`')) problems.push(`${where}: the description has backticks`);
			if (description.includes('—')) problems.push(`${where}: the description has an em dash`);
			let rest = description;
			if (picker) {
				const anchor = entry.type === 'multiOptions' ? PICKER_MULTI_ANCHOR : PICKER_SINGLE_ANCHOR;
				rest = description.replace(anchor, '');
			}
			if (/<a\s|href=|https?:\/\//.test(rest)) {
				problems.push(`${where}: the description has a link; put it in the hint`);
			}
		}

		if (!isParameter(entry)) continue;

		if (entry.type === 'boolean' && !String(description ?? '').startsWith('Whether')) {
			problems.push(`${where}: a boolean's description starts with Whether`);
		}
		if (entry.name === 'returnAll' && description !== RETURN_ALL_DESCRIPTION) {
			problems.push(`${where}: the description is "${RETURN_ALL_DESCRIPTION}"`);
		}
		if (entry.name === 'limit' && description !== LIMIT_DESCRIPTION) {
			problems.push(`${where}: the description is "${LIMIT_DESCRIPTION}"`);
		}

		if (picker) {
			const multi = entry.type === 'multiOptions';
			const suffix = multi ? 'Names or IDs' : 'Name or ID';
			const anchor = multi ? PICKER_MULTI_ANCHOR : PICKER_SINGLE_ANCHOR;
			if (!entry.displayName.endsWith(suffix)) {
				problems.push(`${where}: a picker's display name ends with ${suffix}`);
			}
			const text = String(description ?? '');
			if (!text.endsWith(anchor) && !text.endsWith(`${anchor}.`)) {
				problems.push(`${where}: a picker's description ends with n8n's standard sentence`);
			}
		}

		if ((entry.type === 'options' || entry.type === 'multiOptions') && Array.isArray(entry.options)) {
			const options = entry.options as INodePropertyOptions[];
			const names = options.map((option) => option.name);
			const values = options.map((option) => String(option.value)).join(',');
			const ordered =
				ORDERED_OPTION_FIELDS.has(entry.name) || values === WATCHLIST_ORDER || isCatalogOperations(entry, names);
			if (!ordered && names.join('\n') !== [...names].sort((a, b) => a.localeCompare(b)).join('\n')) {
				problems.push(`${where}: the options are not sorted by name`);
			}
		}
		if (entry.type === 'collection' && Array.isArray(entry.options)) {
			const names = (entry.options as INodeProperties[]).map((option) => option.displayName);
			if (names.join('\n') !== [...names].sort((a, b) => a.localeCompare(b)).join('\n')) {
				problems.push(`${where}: the collection's fields are not sorted by name`);
			}
			if ((entry.options as INodeProperties[]).some((option) => option.name === 'sort')) {
				problems.push(`${where}: Sort is its own field, not part of a collection`);
			}
		}

		if (entry.type === 'dateTime' && !entry.routing?.send?.preSend?.length) {
			problems.push(`${where}: a date-time field is built with dateTimeField, which sends it in UTC`);
		}

		if (entry.type === 'notice') {
			const show = entry.displayOptions?.show;
			const reorder =
				JSON.stringify(show?.resource) === '["listItem"]' &&
				JSON.stringify(show?.operation) === '["reorder"]';
			if (!reorder) problems.push(`${where}: a notice is only for Reorder; put this in a hint`);
		}
	}
	return problems;
}

describe('descriptions and option lists in the node', () => {
	it("follow n8n's lint rules", () => {
		expect(descriptionProblems(nodeProperties)).toEqual([]);
	});
});

describe('the credentials', () => {
	it.each([
		['Picaflick API', new PicaflickApi() as ICredentialType],
		['Picaflick OAuth2 API', new PicaflickOAuth2Api() as ICredentialType],
	])('%s has one notice and its descriptions follow the rules', (_name, credential) => {
		expect(credential.properties.filter((property) => property.type === 'notice')).toHaveLength(1);
		const fields = credential.properties.filter((property) => property.type !== 'notice');
		expect(descriptionProblems(fields)).toEqual([]);
	});
});

describe('the description check', () => {
	const field = (overrides: Partial<INodeProperties>): INodeProperties => ({
		displayName: 'Field',
		name: 'field',
		type: 'string',
		default: '',
		...overrides,
	});

	it("applies n8n's period rule", () => {
		expect(descriptionProblems([field({ description: 'One sentence.' })])).toEqual([
			'Field: one sentence ends with a period',
		]);
		expect(descriptionProblems([field({ description: 'One. Two' })])).toEqual([
			'Field: several sentences need a final period',
		]);
	});

	it('refuses backticks, em dashes, and links', () => {
		expect(descriptionProblems([field({ description: 'The `id`' })])).toEqual([
			'Field: the description has backticks',
		]);
		expect(descriptionProblems([field({ description: 'One — two' })])).toEqual([
			'Field: the description has an em dash',
		]);
		expect(
			descriptionProblems([field({ description: 'See <a href="https://picaflick.app">this</a>' })]),
		).toEqual(['Field: the description has a link; put it in the hint']);
	});

	it("wants Whether on a boolean, and n8n's Return All and Limit wording", () => {
		expect(descriptionProblems([field({ type: 'boolean', default: false, description: 'Turns it on' })])).toEqual(
			['Field: a boolean\'s description starts with Whether'],
		);
		expect(
			descriptionProblems([field({ name: 'returnAll', type: 'boolean', default: false, description: 'Whether to get all' })]),
		).toEqual([`Field: the description is "${RETURN_ALL_DESCRIPTION}"`]);
		expect(descriptionProblems([field({ name: 'limit', type: 'number', default: 50, description: 'How many' })])).toEqual([
			`Field: the description is "${LIMIT_DESCRIPTION}"`,
		]);
	});

	it("allows the picker sentence's link, and only on a picker", () => {
		const picker = field({
			displayName: 'Friend Names or IDs',
			type: 'multiOptions',
			default: [],
			typeOptions: { loadOptionsMethod: 'getFriends' },
			description: `Who watched with you. ${PICKER_MULTI_ANCHOR}.`,
		});
		expect(descriptionProblems([picker])).toEqual([]);
		expect(descriptionProblems([{ ...picker, displayName: 'Friends' }])).toEqual([
			"Friends: a picker's display name ends with Names or IDs",
		]);
		expect(descriptionProblems([{ ...picker, description: 'Who watched with you' }])).toEqual([
			"Friend Names or IDs: a picker's description ends with n8n's standard sentence",
		]);
		expect(descriptionProblems([field({ description: PICKER_MULTI_ANCHOR })])).toEqual([
			'Field: the description has a link; put it in the hint',
		]);
	});

	it('wants option lists and collections sorted by name, but the watchlist levels', () => {
		const options = (values: string[]) =>
			field({ type: 'options', default: values[0], options: values.map((value) => ({ name: value, value })) });
		expect(descriptionProblems([options(['B', 'A'])])).toEqual(['Field: the options are not sorted by name']);
		expect(
			descriptionProblems([
				field({ type: 'options', default: 'maybe', options: WATCHLIST_LEVELS.map(({ name, value }) => ({ name, value })) }),
			]),
		).toEqual([]);
		expect(
			descriptionProblems([
				field({
					type: 'collection',
					default: {},
					options: [field({ displayName: 'B', name: 'b' }), field({ displayName: 'A', name: 'a' })],
				}),
			]),
		).toEqual(["Field: the collection's fields are not sorted by name"]);
	});

	it('wants Sort as its own field, not inside a collection', () => {
		expect(
			descriptionProblems([
				field({
					displayName: 'Filters',
					name: 'filters',
					type: 'collection',
					default: {},
					options: [field({ displayName: 'Sort', name: 'sort' })],
				}),
			]),
		).toEqual(['Filters: Sort is its own field, not part of a collection']);
	});

	it('wants every date-time field built by dateTimeField', () => {
		const bare = field({ type: 'dateTime', routing: { send: { type: 'body', property: 'watched_at' } } });
		expect(descriptionProblems([bare])).toEqual([
			'Field: a date-time field is built with dateTimeField, which sends it in UTC',
		]);
		const built = dateTimeField({ name: 'watchedAt', label: 'Watched At', property: 'watched_at', sendAs: 'body', path: 'x.watchedAt', description: 'When' });
		expect(descriptionProblems([built])).toEqual([]);
	});

	it('allows a notice only on Reorder', () => {
		const notice = field({ type: 'notice', displayOptions: { show: { resource: ['list'], operation: ['create'] } } });
		expect(descriptionProblems([notice])).toEqual(['Field: a notice is only for Reorder; put this in a hint']);
		expect(
			descriptionProblems([{ ...notice, displayOptions: { show: { resource: ['listItem'], operation: ['reorder'] } } }]),
		).toEqual([]);
	});
});
