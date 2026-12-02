import { describe, expect, it } from 'vitest';
import type { INodeProperties } from 'n8n-workflow';
import { route, routeOne } from '../harness';
import { watchlistResource } from '../../nodes/Picaflick/resources/watchlist';
import { watchlistOperations } from '../../nodes/Picaflick/resources/watchlist/operations';
import { defaultKey, suppliedKey } from '../../nodes/Picaflick/shared/idempotency';

const field = (name: string, operation: string): INodeProperties | undefined =>
	watchlistResource.properties.find(
		(property) =>
			property.name === name &&
			(property.displayOptions?.show?.operation as string[] | undefined)?.includes(operation),
	);

const watchlist = (parameters: Record<string, unknown>) => ({
	parameters: { resource: 'watchlist', ...parameters },
});

const entry = { content_id: 'mo_4kq7x2mp', level: 'watchlist', status: 'active' };

describe('Watchlist: Create or Update', () => {
	it('puts a title on the watchlist at the default level', async () => {
		const { requests, output } = await route({
			...watchlist({ operation: 'upsert', contentId: 'mo_4kq7x2mp' }),
			responses: [{ statusCode: 201, body: entry }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('PUT');
		expect(requests[0].path).toBe('/users/me/watchlist/mo_4kq7x2mp');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toEqual({ level: 'watchlist' });
		expect(requests[0].headers['Idempotency-Key']).toBeUndefined();
		expect(output).toEqual([entry]);
	});

	it('sends the level picked', async () => {
		const request = await routeOne(
			watchlist({ operation: 'upsert', contentId: 'sh_4kq7x2mp', level: 'must_watch' }),
		);
		expect(request.path).toBe('/users/me/watchlist/sh_4kq7x2mp');
		expect(request.body).toEqual({ level: 'must_watch' });
	});

	it('takes the title ID from the input item', async () => {
		const request = await routeOne({
			...watchlist({ operation: 'upsert', contentId: '={{ $json.id }}', level: 'maybe' }),
			items: [{ id: 'pf:mo_4kq7x2mp' }],
		});
		expect(request.path).toBe('/users/me/watchlist/pf%3Amo_4kq7x2mp');
		expect(request.body).toEqual({ level: 'maybe' });
	});

	it('encodes an ID that has a slash in it', async () => {
		const request = await routeOne(watchlist({ operation: 'upsert', contentId: 'a/b' }));
		expect(request.path).toBe('/users/me/watchlist/a%2Fb');
	});

	it('trims spaces around the title ID, typed or from an expression', async () => {
		const typed = await routeOne(watchlist({ operation: 'upsert', contentId: ' mo_4kq7x2mp ' }));
		expect(typed.path).toBe('/users/me/watchlist/mo_4kq7x2mp');
		const fromItem = await routeOne({
			...watchlist({ operation: 'remove', contentId: '={{ $json.id }}' }),
			items: [{ id: '\tsh_4kq7x2mp\n' }],
			responses: [{ statusCode: 204 }],
		});
		expect(fromItem.path).toBe('/users/me/watchlist/sh_4kq7x2mp');
		const restore = await routeOne(watchlist({ operation: 'restore', contentId: ' sh_1 ' }));
		expect(restore.path).toBe('/users/me/watchlist/sh_1/restore');
	});

	it('refuses a title ID that is only spaces, before sending anything', async () => {
		await expect(
			route({ ...watchlist({ operation: 'upsert', contentId: '   ' }), responses: [] }),
		).rejects.toThrow('Invalid identifier: "" is not allowed');
	});

	it('describes the title ID as a prefixed movie or show ID only', () => {
		for (const operation of ['upsert', 'remove', 'restore']) {
			const description = String(field('contentId', operation)?.description);
			expect(description).toContain('mo_');
			expect(description).toContain('sh_');
			expect(description).not.toMatch(/se_|ep_|season|episode/i);
			expect(description).toContain('Catalog Look Up ID');
		}
	});
});

describe('Watchlist: Get Many', () => {
	it("reads one page of the connected account's watchlist, up to the Limit", async () => {
		const { requests, output } = await route({
			...watchlist({ operation: 'getAll', limit: 2 }),
			responses: [{ body: { items: [{ content_id: 'mo_1' }, { content_id: 'sh_1' }], next_cursor: 'c2' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/users/me/watchlist');
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(requests[0].body).toBeUndefined();
		expect(output).toEqual([{ content_id: 'mo_1' }, { content_id: 'sh_1' }]);
	});

	it("reads a friend's watchlist", async () => {
		const request = await routeOne({
			...watchlist({ operation: 'getAll', userId: 'us_0f3k1hdc' }),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.path).toBe('/users/us_0f3k1hdc/watchlist');
	});

	it('encodes a user ID that has a slash in it', async () => {
		const request = await routeOne({
			...watchlist({ operation: 'getAll', userId: 'a/b' }),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.path).toBe('/users/a%2Fb/watchlist');
	});

	it('sends Include, Updated Since in UTC, and every filter', async () => {
		const request = await routeOne({
			...watchlist({
				operation: 'getAll',
				include: ['content'],
				filters: {
					mediaTypes: ['movie', 'tv'],
					status: ['active', 'removed'],
					updatedSince: '2026-10-15T09:00:00',
				},
			}),
			timezone: 'Europe/Berlin',
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.qs).toEqual({
			limit: 50,
			include: 'content',
			updated_since: '2026-10-15T07:00:00Z',
			media_type: 'movie,tv',
			status: 'active,removed',
		});
	});

	it('takes the statuses as comma-separated text from an expression', async () => {
		const request = await routeOne({
			...watchlist({ operation: 'getAll', filters: { status: '={{ $json.statuses }}' } }),
			items: [{ statuses: 'met, removed' }],
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.qs).toEqual({ limit: 50, status: 'met,removed' });
	});

	it('refuses an Updated Since that is not a date, before sending anything', async () => {
		await expect(
			route({
				...watchlist({ operation: 'getAll', filters: { updatedSince: 'last week' } }),
				responses: [],
			}),
		).rejects.toThrow(/Updated Since/);
	});

	it('pages through every entry with Return All, keeping Updated Since and the filters', async () => {
		const { requests, output } = await route({
			...watchlist({
				operation: 'getAll',
				returnAll: true,
				filters: { mediaTypes: ['tv'], updatedSince: '2026-11-30T17:00:00Z' },
			}),
			responses: [
				{ body: { items: [{ content_id: 'sh_1' }], next_cursor: 'c2' } },
				{ body: { items: [{ content_id: 'sh_2' }], next_cursor: null } },
			],
		});
		expect(requests.map((r) => r.qs)).toEqual([
			{ updated_since: '2026-11-30T17:00:00Z', media_type: 'tv', limit: 100 },
			{ updated_since: '2026-11-30T17:00:00Z', media_type: 'tv', limit: 100, cursor: 'c2' },
		]);
		expect(output).toEqual([{ content_id: 'sh_1' }, { content_id: 'sh_2' }]);
	});
});

describe('Watchlist: descriptions', () => {
	it('Updated Since says only active entries come back unless Status adds Removed', () => {
		const filters = field('filters', 'getAll')?.options as INodeProperties[] | undefined;
		const description = String(filters?.find((option) => option.name === 'updatedSince')?.description);
		expect(description).toMatch(/only active entries/i);
		expect(description).toContain('Removed');
		expect(description).toContain('Status');
	});

	it('Friend Names or IDs says naming friends needs friends:read', () => {
		expect(String(field('friendIds', 'getShared')?.description)).toContain('friends:read');
	});

	it("Get Shared's description is the titles on every one of the watchlists that none has watched", () => {
		const row = watchlistOperations.find((operation) => operation.value === 'getShared');
		expect(row?.description).toBe(
			'Get the titles on every one of your watchlists, yours and each friend named, that none of you has watched. Outputs one item per title.',
		);
	});
});

describe('Watchlist: Get Shared', () => {
	it('sends the friends picked as one comma-separated user_ids, up to the Limit', async () => {
		const { requests, output } = await route({
			...watchlist({ operation: 'getShared', friendIds: ['us_1', 'us_2'], limit: 10 }),
			responses: [{ body: { items: [{ content_id: 'mo_1' }], next_cursor: 'c2' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/watchlists/shared');
		expect(requests[0].qs).toEqual({ user_ids: 'us_1,us_2', limit: 10 });
		expect(requests[0].body).toBeUndefined();
		expect(output).toEqual([{ content_id: 'mo_1' }]);
	});

	it('takes the friends as comma-separated text from an expression', async () => {
		const request = await routeOne({
			...watchlist({ operation: 'getShared', friendIds: '={{ $json.friends }}' }),
			items: [{ friends: 'us_1, us_2,' }],
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.qs).toEqual({ user_ids: 'us_1,us_2', limit: 50 });
	});

	it('sends Include and the Media Types filter', async () => {
		const request = await routeOne({
			...watchlist({
				operation: 'getShared',
				friendIds: ['us_1'],
				include: ['content'],
				filters: { mediaTypes: ['movie'] },
			}),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.qs).toEqual({ user_ids: 'us_1', limit: 50, include: 'content', media_type: 'movie' });
	});

	it('pages through every shared title with Return All, keeping the friends on every page', async () => {
		const { requests, output } = await route({
			...watchlist({ operation: 'getShared', friendIds: ['us_1'], returnAll: true }),
			responses: [
				{ body: { items: [{ content_id: 'mo_1' }], next_cursor: 'c2' } },
				{ body: { items: [{ content_id: 'mo_2' }], next_cursor: null } },
			],
		});
		expect(requests.map((r) => r.qs)).toEqual([
			{ user_ids: 'us_1', limit: 100 },
			{ user_ids: 'us_1', limit: 100, cursor: 'c2' },
		]);
		expect(output).toEqual([{ content_id: 'mo_1' }, { content_id: 'mo_2' }]);
	});
});

describe('Watchlist: Get Shared refuses friends the API would refuse, before sending', () => {
	const refused = async (friendIds: unknown, message: string) =>
		expect(
			route({ ...watchlist({ operation: 'getShared', friendIds }), responses: [] }),
		).rejects.toThrow(message);

	it('more than 10 friends', async () => {
		const eleven = Array.from({ length: 11 }, (_, index) => `us_${index}`);
		await refused(eleven, 'Friend Names or IDs holds 11 friends; pick at most 10');
	});

	it('me, in any case and with spaces, since you are always in the comparison', async () => {
		await refused(['us_1', ' ME '], 'Friend Names or IDs names me; leave yourself out, since your watchlist is always compared');
	});

	it('the same friend twice', async () => {
		await refused('={{ "us_1, us_2, us_1" }}', 'Friend Names or IDs names us_1 more than once');
	});

	it('no friends at all', async () => {
		await refused('={{ " , " }}', 'Friend Names or IDs is empty; pick at least one friend');
	});

	it('sends 10 friends', async () => {
		const ten = Array.from({ length: 10 }, (_, index) => `us_${index}`);
		const request = await routeOne({
			...watchlist({ operation: 'getShared', friendIds: ten }),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.qs.user_ids).toBe(ten.join(','));
	});
});

describe('Watchlist: Remove', () => {
	it('takes the title off the watchlist and outputs { deleted: true }', async () => {
		const { requests, output } = await route({
			...watchlist({ operation: 'remove', contentId: 'mo_4kq7x2mp' }),
			responses: [{ statusCode: 204 }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('DELETE');
		expect(requests[0].path).toBe('/users/me/watchlist/mo_4kq7x2mp');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toBeUndefined();
		expect(output).toEqual([{ deleted: true }]);
	});

	it('encodes an ID that has a slash in it', async () => {
		const request = await routeOne({
			...watchlist({ operation: 'remove', contentId: 'a/b' }),
			responses: [{ statusCode: 204 }],
		});
		expect(request.path).toBe('/users/me/watchlist/a%2Fb');
	});
});

describe('Watchlist: Restore', () => {
	it('puts a removed title back, with the default Idempotency-Key and no body', async () => {
		const { requests, output } = await route({
			...watchlist({ operation: 'restore', contentId: 'sh_4kq7x2mp' }),
			responses: [{ body: entry }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('POST');
		expect(requests[0].path).toBe('/users/me/watchlist/sh_4kq7x2mp/restore');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toBeUndefined();
		expect(requests[0].headers['Idempotency-Key']).toBe(
			defaultKey({
				executionId: 'exec-1',
				nodeId: 'node-1',
				runIndex: 0,
				itemIndex: 0,
				operation: 'watchlist.restore',
			}),
		);
		expect(output).toEqual([entry]);
	});

	it('sends the Idempotency Key option as its key', async () => {
		const request = await routeOne(
			watchlist({ operation: 'restore', contentId: 'mo_1', options: { idempotencyKey: 'row-17' } }),
		);
		expect(request.headers['Idempotency-Key']).toBe(suppliedKey('row-17', 'node-1', 'watchlist.restore'));
	});
});
