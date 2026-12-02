import { describe, expect, it } from 'vitest';
import { route, routeOne } from '../harness';
import { defaultKey, suppliedKey } from '../../nodes/Picaflick/shared/idempotency';

const list = (parameters: Record<string, unknown>) => ({
	parameters: { resource: 'list', ...parameters },
});

const page = (ids: string[], nextCursor: string | null = null) => ({
	body: { items: ids.map((id) => ({ id })), next_cursor: nextCursor },
});

describe('List: Get', () => {
	it('reads one list by ID, as one item', async () => {
		const { requests, output } = await route({
			...list({ operation: 'get', listId: 'li_0b9k2m4q6s' }),
			responses: [{ body: { id: 'li_0b9k2m4q6s', name: 'Heists' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/lists/li_0b9k2m4q6s');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toBeUndefined();
		expect(output).toEqual([{ id: 'li_0b9k2m4q6s', name: 'Heists' }]);
	});

	it('encodes an ID that has a slash in it', async () => {
		const request = await routeOne(list({ operation: 'get', listId: 'a/b' }));
		expect(request.path).toBe('/lists/a%2Fb');
	});

	it('takes the list ID from the input item', async () => {
		const request = await routeOne({
			...list({ operation: 'get', listId: '={{ $json.id }}' }),
			items: [{ id: 'li_7' }],
		});
		expect(request.path).toBe('/lists/li_7');
	});

	it('is the default operation of the resource', async () => {
		const request = await routeOne(list({ listId: 'li_1' }));
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/lists/li_1');
	});
});

describe('List: Get Last Change', () => {
	it('reads when the list last changed, as one item', async () => {
		const { requests, output } = await route({
			...list({ operation: 'getLastChange', listId: 'li_1' }),
			responses: [{ body: { changed_at: '2026-11-30T12:00:00Z' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/lists/li_1/version');
		expect(requests[0].qs).toEqual({});
		expect(output).toEqual([{ changed_at: '2026-11-30T12:00:00Z' }]);
	});
});

describe('List: Get Members', () => {
	it('reads every member in one request, as one item per member, with no limit', async () => {
		const { requests, output } = await route({
			...list({ operation: 'getMembers', listId: 'li_1' }),
			responses: [
				{
					body: {
						items: [
							{ user_id: 'us_1', role: 'editor', status: 'accepted', is_owner: true },
							{ user_id: 'us_2', role: 'viewer', status: 'invited', is_owner: false },
						],
						next_cursor: null,
					},
				},
			],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/lists/li_1/members');
		expect(requests[0].qs).toEqual({});
		expect(output).toEqual([
			{ user_id: 'us_1', role: 'editor', status: 'accepted', is_owner: true },
			{ user_id: 'us_2', role: 'viewer', status: 'invited', is_owner: false },
		]);
	});
});

describe('List: Get Many', () => {
	it("reads the connected account's lists by default, one page up to the Limit", async () => {
		const { requests, output } = await route({
			...list({ operation: 'getAll', limit: 2 }),
			responses: [page(['li_1', 'li_2'], 'c2')],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/lists');
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(output).toEqual([{ id: 'li_1' }, { id: 'li_2' }]);
	});

	it('pages through every list with Return All', async () => {
		const { requests, output } = await route({
			...list({ operation: 'getAll', owner: 'me', returnAll: true }),
			responses: [page(['li_1'], 'c2'), page(['li_2'])],
		});
		expect(requests.map((r) => r.path)).toEqual(['/lists', '/lists']);
		expect(requests.map((r) => r.qs)).toEqual([{ limit: 100 }, { limit: 100, cursor: 'c2' }]);
		expect(output).toEqual([{ id: 'li_1' }, { id: 'li_2' }]);
	});

	it("reads another user's lists when Owner is a specific user", async () => {
		const { requests, output } = await route({
			...list({ operation: 'getAll', owner: 'other', userId: 'us_0f3k1hdc' }),
			responses: [page(['li_9'])],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/users/us_0f3k1hdc/lists');
		expect(requests[0].qs).toEqual({ limit: 50 });
		expect(output).toEqual([{ id: 'li_9' }]);
	});

	it('reads only the lists the connected account owns with a specific user of me', async () => {
		const request = await routeOne({
			...list({ operation: 'getAll', owner: 'other' }),
			responses: [page([])],
		});
		expect(request.path).toBe('/users/me/lists');
	});

	it("pages through another user's lists with Return All", async () => {
		const { requests, output } = await route({
			...list({ operation: 'getAll', owner: 'other', userId: 'us_2', returnAll: true }),
			responses: [page(['li_1'], 'c2'), page(['li_2'])],
		});
		expect(requests.map((r) => r.path)).toEqual(['/users/us_2/lists', '/users/us_2/lists']);
		expect(requests.map((r) => r.qs)).toEqual([{ limit: 100 }, { limit: 100, cursor: 'c2' }]);
		expect(output).toEqual([{ id: 'li_1' }, { id: 'li_2' }]);
	});

	it('encodes a user ID that has a slash in it', async () => {
		const request = await routeOne({
			...list({ operation: 'getAll', owner: 'other', userId: 'a/b' }),
			responses: [page([])],
		});
		expect(request.path).toBe('/users/a%2Fb/lists');
	});
});

describe('List: Create', () => {
	it('creates a list with its name, sending the default idempotency key', async () => {
		const { requests, output } = await route({
			...list({ operation: 'create', name: 'Heists' }),
			responses: [{ statusCode: 201, body: { id: 'li_1', name: 'Heists' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('POST');
		expect(requests[0].path).toBe('/lists');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toEqual({ name: 'Heists' });
		expect(requests[0].headers['Idempotency-Key']).toBe(
			defaultKey({
				executionId: 'exec-1',
				nodeId: 'node-1',
				runIndex: 0,
				itemIndex: 0,
				operation: 'list.create',
			}),
		);
		expect(output).toEqual([{ id: 'li_1', name: 'Heists' }]);
	});

	it('sends every additional field', async () => {
		const request = await routeOne(
			list({
				operation: 'create',
				name: 'Heists',
				additionalFields: {
					defaultView: 'list',
					description: 'Crews, vaults, **plans**',
					hasNotes: true,
					isNumbered: true,
					isOrdered: false,
					visibility: 'friends_and_followers',
				},
			}),
		);
		expect(request.body).toEqual({
			name: 'Heists',
			default_view: 'list',
			description: 'Crews, vaults, **plans**',
			has_notes: true,
			is_numbered: true,
			is_ordered: false,
			visibility: 'friends_and_followers',
		});
	});

	it('sends a name and description from an expression as text, a number included', async () => {
		const request = await routeOne({
			...list({
				operation: 'create',
				name: '={{ $json.name }}',
				additionalFields: { description: '={{ $json.year }}' },
			}),
			items: [{ name: 603, year: 1999 }],
		});
		expect(request.body).toEqual({ name: '603', description: '1999' });
	});

	it('sends no description when it is left empty', async () => {
		const request = await routeOne(
			list({ operation: 'create', name: 'Heists', additionalFields: { description: '' } }),
		);
		expect(request.body).toEqual({ name: 'Heists' });
	});

	it('sends the Idempotency Key option as a key scoped to the node', async () => {
		const request = await routeOne(
			list({ operation: 'create', name: 'Heists', options: { idempotencyKey: 'row-17' } }),
		);
		expect(request.headers['Idempotency-Key']).toBe(suppliedKey('row-17', 'node-1', 'list.create'));
	});
});

describe('List: Update', () => {
	it('sends every update field', async () => {
		const { requests, output } = await route({
			...list({
				operation: 'update',
				listId: 'li_1',
				updateFields: {
					defaultView: 'posters',
					description: 'New words',
					hasNotes: false,
					isArchived: true,
					isNumbered: false,
					isOrdered: true,
					name: 'Heist Movies',
					visibility: 'public',
				},
			}),
			responses: [{ body: { id: 'li_1', name: 'Heist Movies' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('PATCH');
		expect(requests[0].path).toBe('/lists/li_1');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].headers['Idempotency-Key']).toBeUndefined();
		expect(requests[0].body).toEqual({
			default_view: 'posters',
			description: 'New words',
			has_notes: false,
			is_archived: true,
			is_numbered: false,
			is_ordered: true,
			name: 'Heist Movies',
			visibility: 'public',
		});
		expect(output).toEqual([{ id: 'li_1', name: 'Heist Movies' }]);
	});

	it('keeps a field left empty as it is, sending only what is set', async () => {
		const request = await routeOne(
			list({
				operation: 'update',
				listId: 'li_1',
				updateFields: { description: '', name: '  ', visibility: 'public' },
			}),
		);
		expect(request.body).toEqual({ visibility: 'public' });
	});

	it('sends a name from an expression as trimmed text, a number included', async () => {
		const request = await routeOne({
			...list({ operation: 'update', listId: 'li_1', updateFields: { name: '={{ $json.name }}' } }),
			items: [{ name: 603 }],
		});
		expect(request.body).toEqual({ name: '603' });
	});

	it('clears the description picked in Clear Fields by sending null', async () => {
		const request = await routeOne(
			list({
				operation: 'update',
				listId: 'li_1',
				updateFields: { name: 'Heists', clearFields: ['description'] },
			}),
		);
		expect(request.body).toEqual({ name: 'Heists', description: null });
	});

	it('takes Clear Fields as comma-separated text from an expression', async () => {
		const request = await routeOne(
			list({ operation: 'update', listId: 'li_1', updateFields: { clearFields: '={{ " description " }}' } }),
		);
		expect(request.body).toEqual({ description: null });
	});

	it.each([
		['no Update Fields', {}],
		['only empty values', { description: '', name: ' ', clearFields: [] }],
	])('refuses an Update with %s, before sending anything', async (_case, updateFields) => {
		await expect(
			route({ ...list({ operation: 'update', listId: 'li_1', updateFields }), responses: [] }),
		).rejects.toThrow('Pick at least one field to change or clear in Update Fields');
	});

	it('refuses a field that is both set and cleared, before sending anything', async () => {
		await expect(
			route({
				...list({
					operation: 'update',
					listId: 'li_1',
					updateFields: { description: 'New words', clearFields: ['description'] },
				}),
				responses: [],
			}),
		).rejects.toThrow('Description is both set and cleared; pick one');
	});

	it('refuses a Clear Fields entry it does not know, before sending anything', async () => {
		await expect(
			route({
				...list({ operation: 'update', listId: 'li_1', updateFields: { clearFields: '={{ "name" }}' } }),
				responses: [],
			}),
		).rejects.toThrow('Clear Fields cannot clear name');
	});
});

describe('List: Delete', () => {
	it('deletes the list and outputs deleted: true for its 204', async () => {
		const { requests, output } = await route({
			...list({ operation: 'delete', listId: 'li_1' }),
			responses: [{ statusCode: 204 }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('DELETE');
		expect(requests[0].path).toBe('/lists/li_1');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toBeUndefined();
		expect(output).toEqual([{ deleted: true }]);
	});
});
