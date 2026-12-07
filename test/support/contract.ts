/**
 * The spec contract checks, as functions that return the problems they find,
 * so `test/contract.test.ts` can run them over every row and
 * `test/contract-checks.test.ts` can prove they catch what they should.
 */
import type {
	INodeProperties,
	INodePropertyOptions,
	INodePropertyRouting,
	PostReceiveAction,
} from 'n8n-workflow';
import { deletedOutput } from '../../nodes/Picaflick/shared/fields';
import type { ResourceOperationRow } from '../../nodes/Picaflick/shared/operations';
import {
	limitFieldFor,
	nodeProperties,
	operationOptionFor,
	propertiesFor,
	queryParametersFor,
	walk,
} from './description';
import {
	specOperation,
	specQueryParameters,
	specResponseSchema,
	specScope,
	specSuccessStatuses,
	specTakesIdempotencyKey,
} from './spec';

/**
 * The paging rows whose Return All is on by default: they page, but answer
 * one stored page of at most 20 recommendations, so everything comes in one
 * request.
 */
export const RETURN_ALL_BY_DEFAULT = new Set(['movie getSimilar', 'show getSimilar']);

/**
 * Non-paging rows that answer `{ items }` but keep the whole answer as one
 * item. Mark Season and Mark Show Watched: an empty answer (every aired
 * episode was already watched) would otherwise output nothing and stop the
 * workflow there. List Item Reorder: its `items` is the stored order, a list
 * of IDs, not records, so it stays one item.
 */
export const KEEPS_ITEMS_WHOLE = new Set(['listItem reorder', 'watch markSeasonWatched', 'watch markShowWatched']);

function operationEntryFor(
	row: ResourceOperationRow,
	properties: INodeProperties[],
): INodePropertyOptions | undefined {
	return ((operationOptionFor(row.resource, properties)?.options ?? []) as INodePropertyOptions[]).find(
		(option) => option.value === row.value,
	);
}

function postReceives(routing: INodePropertyRouting | undefined): PostReceiveAction[] {
	const postReceive = routing?.output?.postReceive ?? [];
	return postReceive.flatMap((entry) =>
		typeof entry === 'object' && entry !== null && 'actions' in entry
			? (entry.actions as PostReceiveAction[])
			: [entry as PostReceiveAction],
	);
}

function splitsItems(routing: INodePropertyRouting | undefined): boolean {
	return postReceives(routing).some(
		(action) =>
			typeof action === 'object' &&
			action.type === 'rootProperty' &&
			action.properties.property === 'items',
	);
}

/**
 * Whether a field can be shown while Return All is on: it does not ask for
 * `returnAll: [false]`, and no other condition rules out showing both (a
 * condition both name, on values they never share, such as Show Progress Get
 * Many's `shows: ['all']` for Return All and `shows: ['specific']` for Show IDs).
 */
function shownWithReturnAll(property: INodeProperties, returnAll: INodeProperties | undefined): boolean {
	const show = property.displayOptions?.show ?? {};
	const own = show.returnAll as unknown[] | undefined;
	if (own && !own.includes(true)) return false;
	const allShow = returnAll?.displayOptions?.show ?? {};
	for (const [key, values] of Object.entries(show)) {
		if (key === 'resource' || key === 'operation' || key === 'returnAll') continue;
		const other = allShow[key] as unknown[] | undefined;
		if (Array.isArray(values) && Array.isArray(other) && !values.some((value) => other.includes(value))) {
			return false;
		}
	}
	return true;
}

function hasIdempotencyKeyOption(row: ResourceOperationRow, properties: INodeProperties[]): boolean {
	return propertiesFor(row.resource, row.value, properties).some(
		(property) =>
			property.name === 'options' &&
			property.type === 'collection' &&
			(property.options as INodeProperties[] | undefined)?.some((option) => option.name === 'idempotencyKey'),
	);
}

/**
 * The output checks: how a row's answer becomes n8n items. A paging row keeps
 * every page whole for `cursorPagination` (no output step on its Operation
 * entry, and none on a field shown while Return All is on), a 204 write
 * outputs `{ "deleted": true }`, a 200-or-204 write is flagged (none
 * today), and a one-page `{ items }` answer is split into one
 * item per record.
 */
export function outputProblems(
	row: ResourceOperationRow,
	properties: INodeProperties[] = nodeProperties,
): string[] {
	const name = `${row.resource} ${row.value}`;
	const entry = operationEntryFor(row, properties);
	if (!entry) return [`${name} has no Operation option entry`];
	const problems: string[] = [];
	const routing = entry.routing;

	if (row.pages) {
		if (postReceives(routing).length) {
			problems.push(`${name} pages, so its Operation entry must not change the output`);
		}
		const returnAllField = propertiesFor(row.resource, row.value, properties).find(
			(p) => p.name === 'returnAll',
		);
		for (const property of propertiesFor(row.resource, row.value, properties)) {
			if (!shownWithReturnAll(property, returnAllField)) continue;
			for (const field of walk([property])) {
				if ('routing' in field && postReceives(field.routing).length) {
					problems.push(`${name}: ${'displayName' in field ? field.displayName : field.name} changes the output while Return All is on`);
				}
			}
		}
		const returnAll = propertiesFor(row.resource, row.value, properties).find((p) => p.name === 'returnAll');
		if (!returnAll) {
			problems.push(`${name} pages but has no Return All`);
		} else if (returnAll.default !== false && !RETURN_ALL_BY_DEFAULT.has(name)) {
			problems.push(`${name}: Return All is on by default, which only Get Similar may do`);
		} else if (returnAll.default !== true && RETURN_ALL_BY_DEFAULT.has(name)) {
			problems.push(`${name}: Return All is on by default here (returnAllByDefault)`);
		}
	}

	if (row.keyed && !hasIdempotencyKeyOption(row, properties)) {
		problems.push(`${name} is keyed but shows no Options > Idempotency Key (idempotencyOption)`);
	}

	for (const route of row.routes) {
		const operation = specOperation(route.method, route.path);
		if (!operation) continue;
		const statuses = specSuccessStatuses(operation);
		const label = `${name}: ${route.method} ${route.path}`;
		if (statuses.length === 1 && statuses[0] === '204') {
			if (JSON.stringify(routing?.output) !== JSON.stringify(deletedOutput().output)) {
				problems.push(`${label} answers 204, so its output is deletedOutput()`);
			}
		} else if (statuses.includes('204')) {
			// No route answers 200 or 204 today (Update Run, the last, always
			// answers 200 since the runs rework). Decide what such a row outputs
			// for the 204 when one appears.
			problems.push(`${label} may answer 204, and no output handles that`);
		}
		const listAnswer = statuses.some((status) =>
			Boolean(specResponseSchema(operation, status)?.properties?.items),
		);
		if (listAnswer && !row.pages && !KEEPS_ITEMS_WHOLE.has(name) && !splitsItems(routing)) {
			problems.push(`${label} answers { items } in one page, so it outputs one item per record (singlePage)`);
		}
	}
	return problems;
}

export function contractProblems(
	row: ResourceOperationRow,
	properties: INodeProperties[] = nodeProperties,
): string[] {
	const problems: string[] = [];
	const name = `${row.resource} ${row.value}`;
	if (row.routes.length === 0) problems.push(`${name}: names no route`);

	const taken = new Set<string>();
	for (const route of row.routes) {
		const label = `${name}: ${route.method} ${route.path}`;
		const operation = specOperation(route.method, route.path);
		if (!operation) {
			problems.push(`${label} is not in the spec`);
			continue;
		}
		for (const parameter of specQueryParameters(operation).keys()) taken.add(parameter);

		const scope = specScope(operation);
		if (route.scope !== scope) {
			problems.push(`${label} names scope ${route.scope}, the spec says ${scope}`);
		}

		const takesKey = specTakesIdempotencyKey(operation);
		if (Boolean(row.keyed) !== takesKey) {
			problems.push(
				takesKey
					? `${label} takes an Idempotency-Key, but the row is not keyed`
					: `${label} takes no Idempotency-Key, but the row is keyed`,
			);
		}

		const pagingRoute = specQueryParameters(operation).has('limit') && specQueryParameters(operation).has('cursor');
		if (pagingRoute && !row.pages) {
			problems.push(`${label} pages (limit and cursor), but the row does not`);
		}

		if (row.pages) {
			const query = specQueryParameters(operation);
			if (!query.has('limit') || !query.has('cursor')) {
				problems.push(`${label} does not page (no limit and cursor), but the row pages`);
			} else {
				const limit = limitFieldFor(row.resource, row.value, properties);
				const maximum = query.get('limit')?.schema?.maximum;
				if (!limit) {
					problems.push(`${name} pages but has no Limit field`);
				} else if (limit.typeOptions?.maxValue !== maximum) {
					problems.push(
						`${name}: Limit stops at ${limit.typeOptions?.maxValue}, the spec allows ${maximum}`,
					);
				}
			}
		}
	}

	for (const read of row.reads ?? []) {
		const label = `${name}: reads ${read.method} ${read.path}`;
		const operation = specOperation(read.method, read.path);
		if (!operation) problems.push(`${label}, which is not in the spec`);
		else if (specScope(operation) !== read.scope) {
			problems.push(`${label} with scope ${read.scope}, the spec says ${specScope(operation)}`);
		}
		if (read.method !== 'GET') problems.push(`${label}, which is not a GET`);
	}

	// A two-route row sends each query parameter to the route that takes it, so
	// a parameter has to exist on at least one of its routes.
	for (const parameter of queryParametersFor(row.resource, row.value, properties)) {
		if (!taken.has(parameter)) {
			problems.push(`${name} sends query parameter ${parameter}, which its routes do not take`);
		}
	}
	return problems;
}
