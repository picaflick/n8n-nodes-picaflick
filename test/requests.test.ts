/** Proves the request-to-row check catches each kind of mismatch, and that the harness runs it. */
import { describe, expect, it } from 'vitest';
import type { INodeType } from 'n8n-workflow';
import type { OperationRow, ResourceOperationRow } from '../nodes/Picaflick/shared/operations';
import { route, type RecordedRequest } from './harness';
import { matchRoute, requestProblems } from './support/requests';

function request(overrides: Partial<RecordedRequest>): RecordedRequest {
	return {
		method: 'GET',
		path: '/people/pe_1/credits',
		url: '',
		qs: {},
		body: undefined,
		headers: {},
		options: { url: '' },
		...overrides,
	};
}

const credits: OperationRow = {
	value: 'getCredits',
	name: 'Get Credits',
	action: "Get a person's credits",
	description: 'Get the credits',
	routes: [{ method: 'GET', path: '/people/{person_id}/credits', scope: 'catalog:read' }],
	pages: true,
};

const userGet: OperationRow = {
	value: 'get',
	name: 'Get',
	action: 'Get a user',
	description: 'Get a user',
	routes: [
		{ method: 'GET', path: '/users/me', scope: 'profile:read' },
		{ method: 'GET', path: '/users/{user_id}', scope: 'friends:read' },
	],
};

const listCreate: OperationRow = {
	value: 'create',
	name: 'Create',
	action: 'Create a list',
	description: 'Create a list',
	routes: [{ method: 'POST', path: '/lists', scope: 'lists:write' }],
	keyed: true,
};

const watchlistRemove: OperationRow = {
	value: 'remove',
	name: 'Remove',
	action: 'Remove a watchlist entry',
	description: 'Remove a title from a watchlist',
	routes: [{ method: 'DELETE', path: '/users/{user_id}/watchlist/{content_id}', scope: 'watchlist:write' }],
};

const shared: OperationRow = {
	value: 'getShared',
	name: 'Get Shared',
	action: 'Get the watchlist titles you share with friends',
	description: 'Get the watchlist titles you share with friends',
	routes: [{ method: 'GET', path: '/watchlists/shared', scope: 'watchlist:read' }],
	pages: true,
};

describe('matchRoute', () => {
	it('prefers the route with fewer placeholders', () => {
		expect(matchRoute(userGet, request({ path: '/users/me' }))?.path).toBe('/users/me');
		expect(matchRoute(userGet, request({ path: '/users/us_1' }))?.path).toBe('/users/{user_id}');
	});

	it('needs the method to match too', () => {
		expect(matchRoute(credits, request({ method: 'POST' }))).toBeUndefined();
	});
});

describe('requestProblems', () => {
	it('passes a request its row describes', () => {
		expect(
			requestProblems(credits, request({ qs: { limit: 50, credit_type: 'cast', include: 'a,b' } })),
		).toEqual([]);
	});

	it('refuses a request to a route the row does not name', () => {
		expect(requestProblems(credits, request({ path: '/people/pe_1' }))).toEqual([
			expect.stringContaining('matches none of the row'),
		]);
	});

	it('refuses a query key the matched route does not take', () => {
		expect(requestProblems(credits, request({ qs: { region: 'US' } }))).toEqual([
			expect.stringContaining('sends query region'),
		]);
	});

	it('checks query keys against the matched route, not any route of the row', () => {
		// `include` is taken by GET /users/{user_id} but not by GET /users/me.
		expect(requestProblems(userGet, request({ path: '/users/us_1', qs: { include: 'stats' } }))).toEqual(
			[],
		);
		expect(requestProblems(userGet, request({ path: '/users/me', qs: { include: 'stats' } }))).toEqual([
			expect.stringContaining('GET /users/me does not take'),
		]);
	});

	it('refuses a list as a query value', () => {
		expect(requestProblems(credits, request({ qs: { include: ['a', 'b'] } }))).toEqual([
			expect.stringContaining('as a list'),
		]);
	});

	it('refuses query parameters the route refuses together', () => {
		const getAll: OperationRow = {
			value: 'getAll',
			name: 'Get Many',
			action: "Get many of a user's shows and their progress",
			description: 'Get show progress',
			routes: [{ method: 'GET', path: '/users/{user_id}/shows', scope: 'watches:read' }],
			pages: true,
		};
		const path = '/users/me/shows';
		expect(requestProblems(getAll, request({ path, qs: { ids: 'sh_1' } }))).toEqual([]);
		expect(requestProblems(getAll, request({ path, qs: { limit: 50, cursor: 'c' } }))).toEqual([]);
		expect(requestProblems(getAll, request({ path, qs: { ids: 'sh_1', limit: 50, cursor: 'c' } }))).toEqual([
			expect.stringContaining('sends limit with ids'),
			expect.stringContaining('sends cursor with ids'),
		]);
	});

	it('refuses a request without a required query parameter', () => {
		expect(requestProblems(shared, request({ path: '/watchlists/shared', qs: { limit: 10 } }))).toEqual([
			expect.stringContaining('leaves out query user_ids'),
		]);
		expect(requestProblems(shared, request({ path: '/watchlists/shared', qs: { user_ids: 'us_1' } }))).toEqual([]);
	});

	it('refuses a body key the route does not take', () => {
		const headers = { 'Idempotency-Key': 'k' };
		expect(
			requestProblems(listCreate, request({ method: 'POST', path: '/lists', headers, body: { name: 'A' } })),
		).toEqual([]);
		expect(
			requestProblems(
				listCreate,
				request({ method: 'POST', path: '/lists', headers, body: { name: 'A', colour: 'red' } }),
			),
		).toEqual([expect.stringContaining('body field colour')]);
	});

	it('refuses a body to a route that takes none', () => {
		expect(requestProblems(credits, request({ body: { a: 1 } }))).toEqual([
			expect.stringContaining('takes none'),
		]);
	});

	it('wants the Idempotency-Key exactly when the row is keyed', () => {
		expect(
			requestProblems(listCreate, request({ method: 'POST', path: '/lists', body: { name: 'A' } })),
		).toEqual([expect.stringContaining('has no Idempotency-Key')]);
		expect(requestProblems(credits, request({ headers: { 'idempotency-key': 'k' } }))).toEqual([
			expect.stringContaining('its row is not keyed'),
		]);
	});

	it('wants every write to a user path to go to me', () => {
		expect(
			requestProblems(watchlistRemove, request({ method: 'DELETE', path: '/users/me/watchlist/mo_1' })),
		).toEqual([]);
		expect(
			requestProblems(watchlistRemove, request({ method: 'DELETE', path: '/users/us_1/watchlist/mo_1' })),
		).toEqual([expect.stringContaining('a write always goes to me')]);
	});
});

describe('reads before a write', () => {
	const updateServices: OperationRow = {
		value: 'updateStreamingServices',
		name: 'Update Streaming Services',
		action: 'Update the streaming services',
		description: 'Replace the streaming services',
		routes: [{ method: 'PUT', path: '/users/me/settings/streaming-services', scope: 'profile:write' }],
		reads: [{ method: 'GET', path: '/users/me/settings/streaming-services', scope: 'profile:read' }],
	};
	const read = request({ path: '/users/me/settings/streaming-services' });

	it('lets a run send the reads its row names', () => {
		expect(requestProblems(updateServices, read)).toEqual([]);
		expect(requestProblems({ ...updateServices, reads: undefined }, read)).toEqual([
			expect.stringContaining('matches none of the row'),
		]);
	});

	it('refuses an Idempotency-Key on a read', () => {
		expect(requestProblems({ ...updateServices, keyed: true }, { ...read, headers: { 'Idempotency-Key': 'k' } })).toEqual([
			expect.stringContaining('is a read before the write'),
		]);
	});
});

describe('the harness runs the check', () => {
	const node: INodeType = {
		description: {
			displayName: 'Fake',
			name: 'fake',
			group: ['input'],
			version: 1,
			description: 'A fake node',
			defaults: { name: 'Fake' },
			inputs: ['main'],
			outputs: ['main'],
			requestDefaults: { baseURL: 'https://picaflick.app/api/v1' },
			properties: [
				{ displayName: 'Resource', name: 'resource', type: 'options', default: 'person', options: [{ name: 'Person', value: 'person' }] },
				{
					displayName: 'Operation',
					name: 'operation',
					type: 'options',
					default: 'getCredits',
					options: [
						{
							name: 'Get Credits',
							value: 'getCredits',
							routing: {
								request: { method: 'GET', url: '/people/pe_1/credits' },
								send: { preSend: [async (options) => ({ ...options, qs: { region: 'US' } })] },
							},
						},
					],
				},
			],
		},
	};
	const rows: ResourceOperationRow[] = [{ ...credits, resource: 'person', resourceName: 'Person' }];

	it('fails a run whose request does not fit its row', async () => {
		await expect(route({ nodeType: node, rows, parameters: {} })).rejects.toThrow(/sends query region/);
	});

	it('fails a run whose operation has no row', async () => {
		await expect(route({ nodeType: node, rows: [], parameters: {} })).rejects.toThrow(/has no operation row/);
	});
});
