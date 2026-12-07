/**
 * The operations table in docs/operations.md is the settled list of the
 * node's 74 operations. This test reads it, checks the table itself (naming
 * rules, every spec route but the three left out, once each), and holds every
 * built resource to it exactly.
 */
import { describe, expect, it } from 'vitest';
import { resources } from '../nodes/Picaflick/resources';
import { STANDARD_OPERATION_NAMES, isSentenceCase, repeatsResource } from './support/naming';
import { specRoutes } from './support/spec';
import { readDoc } from '../scripts/read-doc.mjs';

interface TableRow {
	resource: string;
	value: string;
	name: string;
	action: string;
	routes: string[];
	reads: string[];
}

const ROW = /^\| `(\w+)` \| `(\w+)` \| ([^|]+?) \| ([^|]+?) \| ([^|]+?) \|$/;

export function readTable(markdown: string): TableRow[] {
	return markdown
		.split('\n')
		.map((line) => ROW.exec(line.trim()))
		.filter((match): match is RegExpExecArray => match !== null)
		.map(([, resource, value, name, action, cell]) => {
			const [routes, reads = ''] = cell.split('; reads ');
			const list = (text: string) =>
				text
					.split(',')
					.map((route) => route.trim().replace(/^`|`$/g, ''))
					.filter((route) => route);
			return { resource, value, name, action, routes: list(routes), reads: list(reads) };
		});
}

const table = readTable(readDoc('operations.md'));

/** Routes the node leaves out on purpose: two image files (a list cover, a user avatar), and a list's public view, which is the same list as List Get, as its share page shows it. */
const EXCLUDED = ['GET /lists/{list_id}/cover', 'GET /users/{user_id}/avatar', 'GET /lists/{list_id}/public'];

/**
 * Routes two operations call, each for a different body: a run made current
 * with nothing in it (Start Over) or a past run of episodes (Add Run); a
 * watch's fields (Update) or its run, which the API takes only alone (Move to
 * Run). Exactly these rows, in table order.
 */
const SHARED_ROUTES: Record<string, string[]> = {
	'POST /users/{user_id}/shows/{show_id}/runs': ['showProgress addRun', 'showProgress startRewatch'],
	'PATCH /watches/{watch_id}': ['watch moveToRun', 'watch update'],
};

describe('the operations table in docs/operations.md', () => {
	it('has 74 rows across all 14 resources, each resource and value once', () => {
		expect(table).toHaveLength(74);
		expect(new Set(table.map((row) => row.resource))).toEqual(new Set(resources.map((r) => r.value)));
		const keys = table.map((row) => `${row.resource} ${row.value}`);
		expect(new Set(keys).size).toBe(keys.length);
	});

	it('names every spec route once, but the three left out and the shared ones', () => {
		const named = table.flatMap((row) => row.routes);
		const counts = new Map<string, number>();
		for (const route of named) counts.set(route, (counts.get(route) ?? 0) + 1);
		const repeated = [...counts].filter(([, count]) => count > 1).map(([route]) => route);
		expect(repeated.sort()).toEqual(Object.keys(SHARED_ROUTES).sort());
		for (const [route, rows] of Object.entries(SHARED_ROUTES)) {
			expect(table.filter((row) => row.routes.includes(route)).map((row) => `${row.resource} ${row.value}`)).toEqual(rows);
		}
		expect([...new Set(named)].sort()).toEqual(specRoutes().filter((route) => !EXCLUDED.includes(route)).sort());
	});

	it.each(table.map((row) => [`${row.resource} ${row.value}`, row] as const))(
		'%s follows the naming rules',
		(_label, row) => {
			const resource = resources.find((candidate) => candidate.value === row.resource);
			expect(repeatsResource(row.name, resource?.name ?? '')).toBe(false);
			expect(isSentenceCase(row.action)).toBe(true);
			for (const [value, names] of STANDARD_OPERATION_NAMES) {
				if (row.value === value) expect(names).toContain(row.name);
				if (names.includes(row.name)) expect(row.value).toBe(value);
			}
		},
	);
});

describe.each(resources.filter((resource) => resource.operations.length).map((r) => [r.name, r] as const))(
	'%s',
	(_name, resource) => {
		it('has exactly the rows of the operations table', () => {
			const built = resource.operations
				.map((row) => ({
					resource: resource.value,
					value: row.value,
					name: row.name,
					action: row.action,
					routes: row.routes.map((route) => `${route.method} ${route.path}`),
					reads: (row.reads ?? []).map((route) => `${route.method} ${route.path}`),
				}))
				.sort((a, b) => a.value.localeCompare(b.value));
			const expected = table
				.filter((row) => row.resource === resource.value)
				.sort((a, b) => a.value.localeCompare(b.value));
			expect(built).toEqual(expected);
		});
	},
);

describe('readTable', () => {
	it('reads rows with one route and with two', () => {
		const markdown = [
			'### The operations table',
			'',
			'| Resource | Value | Name | Action | Routes |',
			'|---|---|---|---|---|',
			"| `user` | `get` | Get | Get a user | `GET /users/me`, `GET /users/{user_id}` |",
			"| `person` | `getCredits` | Get Credits | Get a person's credits | `GET /people/{person_id}/credits` |",
			'| `settings` | `updateStreamingServices` | Update Streaming Services | Update the streaming services | `PUT /x`; reads `GET /x` |',
			'',
			'### Next',
		].join('\n');
		expect(readTable(markdown)).toEqual([
			{ resource: 'user', value: 'get', name: 'Get', action: 'Get a user', routes: ['GET /users/me', 'GET /users/{user_id}'], reads: [] },
			{
				resource: 'person',
				value: 'getCredits',
				name: 'Get Credits',
				action: "Get a person's credits",
				routes: ['GET /people/{person_id}/credits'],
				reads: [],
			},
			{
				resource: 'settings',
				value: 'updateStreamingServices',
				name: 'Update Streaming Services',
				action: 'Update the streaming services',
				routes: ['PUT /x'],
				reads: ['GET /x'],
			},
		]);
	});
});
