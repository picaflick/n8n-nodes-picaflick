import { describe, expect, it } from 'vitest';
import type { INodeProperties, INodeType } from 'n8n-workflow';
import {
	catalogIdField,
	deletedOutput,
	idempotencyOption,
	noContentOutput,
	includeField,
	operationOption,
	pathParam,
	pathValue,
	regionField,
	returnAllAndLimit,
	singlePage,
	userIdField,
} from '../nodes/Picaflick/shared/fields';
import { defaultKey, suppliedKey } from '../nodes/Picaflick/shared/idempotency';
import type { OperationRow } from '../nodes/Picaflick/shared/operations';
import { route, routeOne } from './harness';

/** A made-up resource built only from the shared builders. */
const rows: OperationRow[] = [
	{
		value: 'get',
		name: 'Get',
		action: 'Get a person',
		description: 'Get a person by ID',
		routes: [{ method: 'GET', path: '/people/{person_id}', scope: 'catalog:read' }],
	},
	{
		value: 'getCredits',
		name: 'Get Credits',
		action: "Get a person's credits",
		description: 'Get the movies and shows a person worked on',
		routes: [{ method: 'GET', path: '/people/{person_id}/credits', scope: 'catalog:read' }],
		pages: true,
	},
	{
		value: 'getServices',
		name: 'Get Services',
		action: 'Get streaming services',
		description: 'Get every streaming service',
		routes: [{ method: 'GET', path: '/streaming-services', scope: 'catalog:read' }],
	},
	{
		value: 'getProgress',
		name: 'Get Progress',
		action: "Get a user's show progress",
		description: 'Get show progress',
		routes: [
			{ method: 'GET', path: '/users/me', scope: 'profile:read' },
			{ method: 'GET', path: '/users/{user_id}', scope: 'friends:read' },
		],
	},
	{
		value: 'createList',
		name: 'Create List',
		action: 'Create a list',
		description: 'Create a list',
		routes: [{ method: 'POST', path: '/lists', scope: 'lists:write' }],
		keyed: true,
	},
	{
		value: 'deleteList',
		name: 'Delete List',
		action: 'Delete a list',
		description: 'Delete a list',
		routes: [{ method: 'DELETE', path: '/lists/{list_id}', scope: 'lists:write' }],
	},
	{
		value: 'stopRewatch',
		name: 'Stop Rewatch',
		action: 'Stop a rewatch',
		description: 'Stop a rewatch',
		routes: [
			{ method: 'PATCH', path: '/users/{user_id}/shows/{show_id}/runs/current', scope: 'watches:write' },
		],
		keyed: true,
	},
	{
		value: 'whereToWatch',
		name: 'Get Where to Watch',
		action: 'Get where a movie streams',
		description: 'Get where a movie streams',
		routes: [{ method: 'GET', path: '/movies/{movie_id}/where-to-watch', scope: 'catalog:read' }],
	},
];

const scope = (...operations: string[]) => ({ resource: 'person', operations });

const properties: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [{ name: 'Person', value: 'person' }],
		default: 'person',
	},
	operationOption(
		'person',
		rows,
		{
			get: { request: { method: 'GET', url: `=/people/${pathParam('personId')}` } },
			getCredits: {
				request: { method: 'GET', url: `=/people/${pathParam('personId')}/credits` },
			},
			getServices: { request: { method: 'GET', url: '/streaming-services' }, ...singlePage() },
			getProgress: {
				request: {
					method: 'GET',
					url: `={{ $parameter["userId"] === "me" ? "/users/me" : "/users/" + ${pathValue('userId')} }}`,
				},
			},
			createList: { request: { method: 'POST', url: '/lists', body: { name: 'Test' } } },
			deleteList: { request: { method: 'DELETE', url: '/lists/li_1' }, ...deletedOutput() },
			stopRewatch: {
				request: {
					method: 'PATCH',
					url: '/users/me/shows/sh_1/runs/current',
					body: { status: 'stopped' },
				},
				...noContentOutput({ no_run_left: true }),
			},
			whereToWatch: {
				request: { method: 'GET', url: `=/movies/${pathParam('movieId')}/where-to-watch` },
			},
		},
		'get',
	),
	catalogIdField({
		...scope('get', 'getCredits'),
		name: 'personId',
		label: 'Person ID',
		kind: 'person',
	}),
	catalogIdField({ ...scope('whereToWatch'), name: 'movieId', label: 'Movie ID', kind: 'movie' }),
	includeField('GET /people/{person_id}', scope('get')),
	...returnAllAndLimit({ ...scope('getCredits'), max: 100 }),
	userIdField(scope('getProgress')),
	regionField(scope('whereToWatch')),
	idempotencyOption(scope('createList', 'stopRewatch')),
];

const builtNode: INodeType = {
	description: {
		displayName: 'Built',
		name: 'built',
		group: ['input'],
		version: 1,
		description: 'A node made from the shared builders',
		defaults: { name: 'Built' },
		inputs: ['main'],
		outputs: ['main'],
		requestDefaults: { baseURL: 'https://picaflick.app/api/v1' },
		properties,
	},
};

const builtRows = rows.map((row) => ({ ...row, resource: 'person', resourceName: 'Person' }));

const run = (parameters: Record<string, unknown>, extra: Partial<Parameters<typeof route>[0]> = {}) =>
	route({
		nodeType: builtNode,
		rows: builtRows,
		parameters: { resource: 'person', ...parameters },
		...extra,
	});

describe('operationOption', () => {
	const option = properties[1];

	it('lists every row by name, with its action and description, sorted', () => {
		expect(option.options?.map((o) => o.name)).toEqual([
			'Create List',
			'Delete List',
			'Get',
			'Get Credits',
			'Get Progress',
			'Get Services',
			'Get Where to Watch',
			'Stop Rewatch',
		]);
		const get = option.options?.find((o) => 'value' in o && o.value === 'get');
		expect(get).toMatchObject({ action: 'Get a person', description: 'Get a person by ID' });
		expect(option.default).toBe('get');
		expect(option.noDataExpression).toBe(true);
		expect(option.displayOptions).toEqual({ show: { resource: ['person'] } });
	});

	it('refuses a row with no routing, and routing with no row', () => {
		expect(() => operationOption('person', rows.slice(0, 1), {})).toThrow(/get has no routing/);
		expect(() =>
			operationOption('person', [], { get: { request: { method: 'GET', url: '/x' } } }),
		).toThrow(/no operation row/);
	});

	it("refuses an operation's own pagination function, which would replace the one every request goes through", () => {
		expect(() =>
			operationOption('person', rows.slice(0, 1), {
				get: { request: { method: 'GET', url: '/x' }, operations: { pagination: async () => [] } },
			}),
		).toThrow(/get sets routing.operations/);
	});

	it('sends an Idempotency-Key on a keyed row, with no option set', async () => {
		const { requests } = await run({ operation: 'createList' });
		expect(requests[0].headers['Idempotency-Key']).toBe(
			defaultKey({
				executionId: 'exec-1',
				nodeId: 'node-1',
				runIndex: 0,
				itemIndex: 0,
				operation: 'person.createList',
			}),
		);
	});

	it('sends no Idempotency-Key on a row that is not keyed', async () => {
		const request = await routeOne({
			nodeType: builtNode,
			parameters: { resource: 'person', operation: 'get', personId: 'pe_1' },
		});
		expect(request.headers['Idempotency-Key']).toBeUndefined();
	});
});

describe('pathParam and pathValue', () => {
	it('trim the id, and refuse one that is only spaces before sending', async () => {
		const { requests } = await run({ operation: 'get', personId: ' pe_1\n' });
		expect(requests[0].path).toBe('/people/pe_1');
		await expect(run({ operation: 'get', personId: '   ' }, { responses: [] })).rejects.toThrow(
			'Invalid identifier: "" is not allowed',
		);
	});


	it('put an encoded id into the path', async () => {
		const { requests } = await run({ operation: 'get', personId: 'nm0000206/x' });
		expect(requests[0].path).toBe('/people/nm0000206%2Fx');
	});

	it('work inside a two-route expression', async () => {
		const [me] = (await run({ operation: 'getProgress' })).requests;
		expect(me.path).toBe('/users/me');
		const [other] = (await run({ operation: 'getProgress', userId: 'us_0f3k1hdc' })).requests;
		expect(other.path).toBe('/users/us_0f3k1hdc');
	});
});

describe('catalogIdField', () => {
	const field = properties[2];

	it('is a required locator with the id forms in its description and a docs link in its hint', () => {
		expect(field).toMatchObject({ type: 'resourceLocator', displayName: 'Person', required: true });
		expect(field.description).toContain('pe_4kq7x2mp');
		expect(field.description).toContain('nm0000206');
		expect(field.description).not.toContain('href');
		expect(field.hint).toBe(
			'<a href="https://picaflick.app/docs/api/concepts/catalog-ids" target="_blank">Click here to understand which IDs work</a>',
		);
	});

	it('stays text in a collection, for Look Up ID, and beside a content type of any title', () => {
		for (const kind of ['content', 'contentAnyForm', 'anyKind', 'movieWithPrefix'] as const) {
			expect(catalogIdField({ ...scope('get'), name: 'x', label: 'X ID', kind })).toMatchObject({
				type: 'string',
				displayName: 'X ID',
				default: '',
				placeholder: expect.stringMatching(/^e\.g\. /),
			});
		}
		expect(catalogIdField({ nested: true, name: 'x', label: 'X ID', kind: 'show' }).type).toBe('string');
	});

	it.each([
		['movie', ['mo_4kq7x2mp', '4kq7x2mp', 'pf:', '603', 'tmdb:603', 'tt0133093', 'imdb:tt0133093'], ['tvdb', 'nm']],
		['show', ['sh_4kq7x2mp', '4kq7x2mp', 'pf:', 'tmdb:1399', 'tt0944947', 'tvdb:121361'], ['nm']],
		['season', ['se_4kq7x2mp', '4kq7x2mp', 'pf:', 'tmdb:3624'], ['IMDb', 'tvdb']],
		['episode', ['ep_4kq7x2mp', '4kq7x2mp', 'pf:', 'tmdb:63056'], ['IMDb', 'tvdb']],
		['person', ['pe_4kq7x2mp', '4kq7x2mp', 'pf:', 'tmdb:6384', 'nm0000206'], ['tt', 'tvdb']],
		['content', ['mo_', 'sh_', 'se_', 'ep_', 'with its prefix', 'pf:', 'Catalog Look Up ID'], ['4kq7x2mp or', 'tmdb:']],
		['contentAnyForm', ['mo_4kq7x2mp', '4kq7x2mp', 'pf:', 'tmdb:603', 'tt', 'nm', 'tvdb:121361'], []],
		['movieOrShow', ['mo_', 'sh_', 'with its prefix', 'pf:', 'Catalog Look Up ID'], ['se_', 'ep_', 'tmdb:']],
		['movieWithPrefix', ['mo_4kq7x2mp', 'with its prefix', 'pf:', 'Catalog Look Up ID'], ['sh_', 'pe_', '4kq7x2mp or', 'tmdb:603', 'short link']],
		['movieOrPerson', ['mo_4kq7x2mp', 'pe_4kq7x2mp', 'pf:', 'tmdb:603', 'tt0133093', 'nm'], ['sh_', 'tvdb']],
		['anyKind', ['mo_4kq7x2mp', 'tmdb:603', 'tt0133093', 'nm0000206', 'tvdb:121361', 'needs a Kind'], []],
	] as const)('describes exactly the forms a %s id takes', (kind, has, hasNot) => {
		const built = catalogIdField({ ...scope('get'), name: 'x', label: 'X', kind });
		for (const text of has) expect(built.description).toContain(text);
		for (const text of hasNot) expect(built.description).not.toContain(text);
	});

	it('puts an intro before the forms, never in place of them, ending as n8n wants', () => {
		const built = catalogIdField({ nested: true, name: 'x', label: 'X', kind: 'show', intro: 'Only watches of this show' });
		expect(built.description).toMatch(
			/^Only watches of this show\. The show, as a Picaflick ID .+tvdb:121361\. Catalog Search finds a show's ID by its title\.$/,
		);
	});

	// What a nested id sends, trimmed, is run through the harness in Watch Get Many's filters.
	it('nested has no display options', () => {
		const built = catalogIdField({ nested: true, required: false, name: 'x', label: 'X', kind: 'show', send: { type: 'query', property: 'show_id' } });
		expect(built.displayOptions).toBeUndefined();
		expect(built.required).toBe(false);
		expect(() => catalogIdField({ name: 'x', label: 'X', kind: 'show' })).toThrow('needs resource and operations');
	});

	it('takes extra display conditions', () => {
		const built = catalogIdField({ ...scope('get'), show: { itemType: ['movie'] }, name: 'x', label: 'X', kind: 'movieOrPerson' });
		expect(built.displayOptions).toEqual({ show: { resource: ['person'], operation: ['get'], itemType: ['movie'] } });
	});

	it('takes the id from an expression', async () => {
		const { requests } = await run(
			{ operation: 'get', personId: '={{ $json.imdb }}' },
			{ items: [{ imdb: 'nm0000206' }] },
		);
		expect(requests[0].path).toBe('/people/nm0000206');
	});
});

describe('includeField', () => {
	it('offers the route include values sorted by name', () => {
		const field = properties.find((p) => p.name === 'include');
		expect(field?.options?.map((o) => ('value' in o ? o.value : ''))).toEqual([
			'biography',
			'details',
			'external_ids',
		]);
	});

	it('sends the picks as one comma-separated include', async () => {
		const { requests } = await run({
			operation: 'get',
			personId: 'pe_1',
			include: ['biography', 'external_ids'],
		});
		expect(requests[0].qs).toEqual({ include: 'biography,external_ids' });
	});

	it('sends no include when nothing is picked', async () => {
		const { requests } = await run({ operation: 'get', personId: 'pe_1' });
		expect(requests[0].qs).toEqual({});
	});

	it('takes comma-separated text from an expression, trimmed, with empty entries dropped', async () => {
		const { requests } = await run({
			operation: 'get',
			personId: 'pe_1',
			include: '={{ " biography, ,external_ids," }}',
		});
		expect(requests[0].qs).toEqual({ include: 'biography,external_ids' });
	});

	it('sends nothing for an expression that gives empty text', async () => {
		const { requests } = await run({ operation: 'get', personId: 'pe_1', include: '={{ "" }}' });
		expect(requests[0].qs).toEqual({});
	});

	it('refuses a route that takes no include', () => {
		expect(() => includeField('GET /users/me', scope('get'))).toThrow(/takes no include/);
	});
});

describe('regionField', () => {
	it('sends a two-letter code in capitals', async () => {
		const { requests } = await run({ operation: 'whereToWatch', movieId: '603', region: ' gb ' });
		expect(requests[0].qs).toEqual({ region: 'GB' });
	});

	it('sends nothing when left empty', async () => {
		const { requests } = await run({ operation: 'whereToWatch', movieId: '603' });
		expect(requests[0].qs).toEqual({});
	});
});

describe('userIdField', () => {
	it('defaults to me', () => {
		expect(properties.find((p) => p.name === 'userId')?.default).toBe('me');
	});
});

describe('returnAllAndLimit', () => {
	it('sends Limit and splits the page into one item per record', async () => {
		const { requests, output } = await run(
			{ operation: 'getCredits', personId: 'pe_1', limit: 2 },
			{ responses: [{ body: { items: [{ id: 'a' }, { id: 'b' }], next_cursor: 'c2' } }] },
		);
		expect(requests).toHaveLength(1);
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(output).toEqual([{ id: 'a' }, { id: 'b' }]);
	});

	it('defaults Limit to 50', async () => {
		const { requests } = await run(
			{ operation: 'getCredits', personId: 'pe_1' },
			{ responses: [{ body: { items: [], next_cursor: null } }] },
		);
		expect(requests[0].qs).toEqual({ limit: 50 });
	});

	it('pages through everything with Return All, without a Limit', async () => {
		const { requests, output } = await run(
			{ operation: 'getCredits', personId: 'pe_1', returnAll: true, limit: 2 },
			{
				responses: [
					{ body: { items: [{ id: 'a' }], next_cursor: 'c2' } },
					{ body: { items: [{ id: 'b' }], next_cursor: null } },
				],
			},
		);
		expect(requests.map((r) => r.qs)).toEqual([{ limit: 100 }, { limit: 100, cursor: 'c2' }]);
		expect(output).toEqual([{ id: 'a' }, { id: 'b' }]);
	});

	it('caps Limit at the max it is given', () => {
		const [, limit] = returnAllAndLimit({ ...scope('x'), max: 50 });
		expect(limit.typeOptions?.maxValue).toBe(50);
		expect(limit.default).toBe(50);
	});
});

describe('singlePage', () => {
	it('splits a one-page answer into one item per record and sends no limit', async () => {
		const { requests, output } = await run(
			{ operation: 'getServices' },
			{ responses: [{ body: { items: [{ id: 'pv_8' }, { id: 'pv_9' }], next_cursor: null } }] },
		);
		expect(requests[0].qs).toEqual({});
		expect(output).toEqual([{ id: 'pv_8' }, { id: 'pv_9' }]);
	});
});

describe('deletedOutput', () => {
	it('outputs { deleted: true } for a 204 with no body', async () => {
		const { output } = await run({ operation: 'deleteList' }, { responses: [{ statusCode: 204 }] });
		expect(output).toEqual([{ deleted: true }]);
	});
});

describe('noContentOutput', () => {
	it('outputs the answer when the API sends one', async () => {
		const { output } = await run(
			{ operation: 'stopRewatch' },
			{ responses: [{ body: { status: 'stopped', number: 2 } }] },
		);
		expect(output).toEqual([{ status: 'stopped', number: 2 }]);
	});

	it('outputs its own item when the API answers 204', async () => {
		const { output } = await run({ operation: 'stopRewatch' }, { responses: [{ statusCode: 204 }] });
		expect(output).toEqual([{ no_run_left: true }]);
	});
});

describe('idempotencyOption', () => {
	it('lets the user send their own key', async () => {
		const { requests } = await run({
			operation: 'createList',
			options: { idempotencyKey: 'row-17' },
		});
		expect(requests[0].headers['Idempotency-Key']).toBe(suppliedKey('row-17', 'node-1', 'person.createList'));
	});

	it('keeps other options beside the key, sorted', () => {
		const collection = idempotencyOption(scope('x'), [
			{ displayName: 'Apply Mode', name: 'applyMode', type: 'string', default: '' },
		]);
		expect(collection.name).toBe('options');
		expect(collection.options?.map((o) => o.name)).toEqual(['applyMode', 'idempotencyKey']);
	});
});
