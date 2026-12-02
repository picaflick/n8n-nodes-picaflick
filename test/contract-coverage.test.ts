/**
 * Every route in the spec is named by an operation row or left out by name,
 * and every query parameter of a named route is offered or left out. The weekly
 * live-spec workflow runs it, so a route the API adds fails here until an
 * operation names it or EXCLUDED does.
 */
import { describe, expect, it } from 'vitest';
import { operations } from '../nodes/Picaflick/shared/operations';
import { queryParametersFor } from './support/description';
import { specOperation, specQueryParameters, specRoutes } from './support/spec';

/** Routes the node leaves out on purpose: two image files (a list cover, a user avatar), and a list's public view, which is the same list as List Get, as its share page shows it. */
const EXCLUDED = [
	'GET /lists/{list_id}/cover',
	'GET /users/{user_id}/avatar',
	'GET /lists/{list_id}/public',
];

describe('spec coverage', () => {
	const named = new Set(
		operations.flatMap((row) => row.routes.map((route) => `${route.method} ${route.path}`)),
	);

	it.each(specRoutes())('%s is covered or excluded by name', (route) => {
		expect(named.has(route) || EXCLUDED.includes(route)).toBe(true);
	});

	it('excludes only routes that exist', () => {
		for (const route of EXCLUDED) {
			expect(specRoutes()).toContain(route);
		}
	});
});

/**
 * Query parameters the node does not offer as a field, each with its reason:
 * by name on every route, or as `METHOD /path name` on one route.
 */
const EXCLUDED_QUERY: Record<string, string> = {};

describe('query parameter coverage', () => {
	const rows = operations.flatMap((row) =>
		row.routes.map((route) => ({ row, route: `${route.method} ${route.path}`, method: route.method, path: route.path })),
	);

	it.each(rows.map(({ row, route, method, path }) => [`${row.resource} ${row.value}: ${route}`, row, route, method, path] as const))(
		'%s offers every query parameter or excludes it by name',
		(_label, row, route, method, path) => {
			const offered = queryParametersFor(row.resource, row.value);
			const missing = [...specQueryParameters(specOperation(method, path)!).keys()].filter(
				(name) => !offered.has(name) && !(name in EXCLUDED_QUERY) && !(`${route} ${name}` in EXCLUDED_QUERY),
			);
			expect(missing).toEqual([]);
		},
	);

	it('excludes only parameters some route takes, each with a reason', () => {
		const taken = new Set(
			rows.flatMap(({ route, method, path }) =>
				[...specQueryParameters(specOperation(method, path)!).keys()].flatMap((name) => [name, `${route} ${name}`]),
			),
		);
		for (const [key, reason] of Object.entries(EXCLUDED_QUERY)) {
			expect(taken.has(key), key).toBe(true);
			expect(reason.length, key).toBeGreaterThan(10);
		}
	});
});
