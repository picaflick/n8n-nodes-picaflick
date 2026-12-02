import { describe, expect, it } from 'vitest';
import { route, routeOne } from '../harness';

const user = (parameters: Record<string, unknown>) => ({
	parameters: { resource: 'user', ...parameters },
});

describe('User: Get', () => {
	it('reads the connected account from /users/me by default', async () => {
		const request = await routeOne(user({ operation: 'get' }));
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/users/me');
		expect(request.qs).toEqual({});
		expect(request.body).toBeUndefined();
	});

	it('is the default operation of the resource', async () => {
		const request = await routeOne(user({}));
		expect(request.path).toBe('/users/me');
	});

	it('reads another user from /users/{user_id}', async () => {
		const request = await routeOne(user({ operation: 'get', userId: 'us_0f3k1hdc' }));
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/users/us_0f3k1hdc');
		expect(request.qs).toEqual({});
	});

	it('sends the includes picked for another user as one list', async () => {
		const request = await routeOne(
			user({ operation: 'get', userId: 'us_0f3k1hdc', include: ['details', 'my_status'] }),
		);
		expect(request.path).toBe('/users/us_0f3k1hdc');
		expect(request.qs).toEqual({ include: 'details,my_status' });
	});

	it('sends no include to /users/me, which takes none', async () => {
		const request = await routeOne(user({ operation: 'get', userId: 'me', include: ['details'] }));
		expect(request.path).toBe('/users/me');
		expect(request.qs).toEqual({});
	});

	it('sends no include when an expression gives me', async () => {
		const request = await routeOne({
			...user({ operation: 'get', userId: '={{ $json.who }}', include: ['details', 'my_status'] }),
			items: [{ who: 'me' }],
		});
		expect(request.path).toBe('/users/me');
		expect(request.qs).toEqual({});
	});

	it('reads me with spaces around it from /users/me, with no include', async () => {
		const request = await routeOne(user({ operation: 'get', userId: ' me ', include: ['details'] }));
		expect(request.path).toBe('/users/me');
		expect(request.qs).toEqual({});
	});

	it('hides Include while User ID is me', async () => {
		const { userResource } = await import('../../nodes/Picaflick/resources/user');
		const include = userResource.properties.find((property) => property.name === 'include');
		expect(include?.displayOptions?.hide).toEqual({ userId: ['me'] });
		expect(include?.description).toMatch(/You \(me\) take none\.$/);
	});

	it('takes a user ID from the input item, with its includes', async () => {
		const request = await routeOne({
			...user({ operation: 'get', userId: '={{ $json.who }}', include: ['details'] }),
			items: [{ who: 'us_9z' }],
		});
		expect(request.path).toBe('/users/us_9z');
		expect(request.qs).toEqual({ include: 'details' });
	});

	it('encodes a user ID that has a slash in it', async () => {
		const request = await routeOne(user({ operation: 'get', userId: 'a/b' }));
		expect(request.path).toBe('/users/a%2Fb');
	});

	it('outputs the account as one item', async () => {
		const { output } = await route({
			...user({ operation: 'get' }),
			responses: [{ body: { id: 'us_1', username: 'neo', timezone: 'Europe/Paris' } }],
		});
		expect(output).toEqual([{ id: 'us_1', username: 'neo', timezone: 'Europe/Paris' }]);
	});
});

describe('User: Get Friends', () => {
	it("reads one page of the connected account's friends, up to the Limit", async () => {
		const { requests, output } = await route({
			...user({ operation: 'getFriends', limit: 2 }),
			responses: [{ body: { items: [{ id: 'us_1' }, { id: 'us_2' }], next_cursor: 'c2' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/users/me/friends');
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(requests[0].body).toBeUndefined();
		expect(output).toEqual([{ id: 'us_1' }, { id: 'us_2' }]);
	});

	it("reads another user's friends", async () => {
		const request = await routeOne({
			...user({ operation: 'getFriends', userId: 'us_0f3k1hdc' }),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.path).toBe('/users/us_0f3k1hdc/friends');
		expect(request.qs).toEqual({ limit: 50 });
	});

	it('encodes a user ID that has a slash in it', async () => {
		const request = await routeOne({
			...user({ operation: 'getFriends', userId: 'a/b' }),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.path).toBe('/users/a%2Fb/friends');
	});

	it('pages through every friend with Return All', async () => {
		const { requests, output } = await route({
			...user({ operation: 'getFriends', userId: 'us_7', returnAll: true }),
			responses: [
				{ body: { items: [{ id: 'us_1' }], next_cursor: 'c2' } },
				{ body: { items: [{ id: 'us_2' }], next_cursor: null } },
			],
		});
		expect(requests.map((request) => request.path)).toEqual(['/users/us_7/friends', '/users/us_7/friends']);
		expect(requests.map((request) => request.qs)).toEqual([{ limit: 100 }, { limit: 100, cursor: 'c2' }]);
		expect(output).toEqual([{ id: 'us_1' }, { id: 'us_2' }]);
	});
});
