import { describe, expect, it } from 'vitest';
import { route, routeOne } from '../harness';

const season = (parameters: Record<string, unknown>) => ({
	parameters: { resource: 'season', ...parameters },
});

const page = (items: unknown[], next_cursor: string | null = null) => ({
	body: { items, next_cursor },
});

describe('Season: Get', () => {
	it('reads one season by ID', async () => {
		const request = await routeOne(season({ operation: 'get', seasonId: 'se_4kq7x2mp' }));
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/seasons/se_4kq7x2mp');
		expect(request.qs).toEqual({});
		expect(request.body).toBeUndefined();
	});

	it('is the default operation', async () => {
		const request = await routeOne(season({ seasonId: '3624' }));
		expect(request.path).toBe('/seasons/3624');
	});

	it('takes a TMDB ID from the input item', async () => {
		const request = await routeOne({
			...season({ operation: 'get', seasonId: '={{ $json.tmdb }}' }),
			items: [{ tmdb: 'tmdb:3624' }],
		});
		expect(request.path).toBe('/seasons/tmdb%3A3624');
	});

	it('encodes an ID that has a slash in it', async () => {
		const request = await routeOne(season({ operation: 'get', seasonId: 'a/b' }));
		expect(request.path).toBe('/seasons/a%2Fb');
	});

	it('sends the includes picked as one list', async () => {
		const request = await routeOne(
			season({ operation: 'get', seasonId: '3624', include: ['episodes', 'my_status'] }),
		);
		expect(request.qs).toEqual({ include: 'episodes,my_status' });
	});

	it('outputs the season as one item', async () => {
		const { output } = await route({
			...season({ operation: 'get', seasonId: '3624' }),
			responses: [{ body: { id: 'se_4kq7x2mp', season_number: 1 } }],
		});
		expect(output).toEqual([{ id: 'se_4kq7x2mp', season_number: 1 }]);
	});
});

describe('Season: Get Review Activity', () => {
	it('reads one page, up to the Limit, as one item per review', async () => {
		const { requests, output } = await route({
			...season({ operation: 'getReviewActivity', seasonId: 'se_4kq7x2mp', limit: 2 }),
			responses: [page([{ id: 'rv_1' }, { id: 'rv_2' }], 'c2')],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/seasons/se_4kq7x2mp/review-activity');
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(output).toEqual([{ id: 'rv_1' }, { id: 'rv_2' }]);
	});

	it('sends the includes picked', async () => {
		const request = await routeOne({
			...season({ operation: 'getReviewActivity', seasonId: '3624', options: { include: ['reactions', 'first_comments'] } }),
			responses: [page([])],
		});
		expect(request.qs).toEqual({ limit: 50, include: 'reactions,first_comments' });
	});

	it('pages through all the activity with Return All, keeping the includes', async () => {
		const { requests, output } = await route({
			...season({ operation: 'getReviewActivity', seasonId: '3624', returnAll: true, options: { include: ['reactions'] } }),
			responses: [page([{ id: 'rv_1' }], 'c2'), page([{ id: 'rv_2' }])],
		});
		expect(requests.map((r) => r.qs)).toEqual([
			{ include: 'reactions', limit: 100 },
			{ include: 'reactions', limit: 100, cursor: 'c2' },
		]);
		expect(output).toEqual([{ id: 'rv_1' }, { id: 'rv_2' }]);
	});
});
