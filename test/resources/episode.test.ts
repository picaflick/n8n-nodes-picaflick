import { describe, expect, it } from 'vitest';
import { route, routeOne } from '../harness';

const episode = (parameters: Record<string, unknown>) => ({
	parameters: { resource: 'episode', ...parameters },
});

const page = (items: unknown[], next_cursor: string | null = null) => ({
	body: { items, next_cursor },
});

describe('Episode: Get', () => {
	it('reads one episode by ID', async () => {
		const request = await routeOne(episode({ operation: 'get', episodeId: 'ep_4kq7x2mp' }));
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/episodes/ep_4kq7x2mp');
		expect(request.qs).toEqual({});
		expect(request.body).toBeUndefined();
	});

	it('is the default operation', async () => {
		const request = await routeOne(episode({ episodeId: '63056' }));
		expect(request.path).toBe('/episodes/63056');
	});

	it('takes a TMDB ID from the input item', async () => {
		const request = await routeOne({
			...episode({ operation: 'get', episodeId: '={{ $json.tmdb }}' }),
			items: [{ tmdb: 'tmdb:63056' }],
		});
		expect(request.path).toBe('/episodes/tmdb%3A63056');
	});

	it('encodes an ID that has a slash in it', async () => {
		const request = await routeOne(episode({ operation: 'get', episodeId: 'a/b' }));
		expect(request.path).toBe('/episodes/a%2Fb');
	});

	it('sends the includes picked as one list', async () => {
		const request = await routeOne(
			episode({ operation: 'get', episodeId: '63056', include: ['show', 'my_status'] }),
		);
		expect(request.qs).toEqual({ include: 'show,my_status' });
	});

	it('outputs the episode as one item', async () => {
		const { output } = await route({
			...episode({ operation: 'get', episodeId: '63056' }),
			responses: [{ body: { id: 'ep_4kq7x2mp', episode_number: 1, title: 'Winter Is Coming' } }],
		});
		expect(output).toEqual([{ id: 'ep_4kq7x2mp', episode_number: 1, title: 'Winter Is Coming' }]);
	});
});

describe('Episode: Get Review Activity', () => {
	it('reads one page, up to the Limit, as one item per review', async () => {
		const { requests, output } = await route({
			...episode({ operation: 'getReviewActivity', episodeId: 'ep_4kq7x2mp', limit: 2 }),
			responses: [page([{ id: 'rv_1' }, { id: 'rv_2' }], 'c2')],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/episodes/ep_4kq7x2mp/review-activity');
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(output).toEqual([{ id: 'rv_1' }, { id: 'rv_2' }]);
	});

	it('sends the includes picked', async () => {
		const request = await routeOne({
			...episode({ operation: 'getReviewActivity', episodeId: '63056', options: { include: ['reactions', 'first_comments'] } }),
			responses: [page([])],
		});
		expect(request.qs).toEqual({ limit: 50, include: 'reactions,first_comments' });
	});

	it('pages through all the activity with Return All, keeping the includes', async () => {
		const { requests, output } = await route({
			...episode({ operation: 'getReviewActivity', episodeId: '63056', returnAll: true, options: { include: ['reactions'] } }),
			responses: [page([{ id: 'rv_1' }], 'c2'), page([{ id: 'rv_2' }])],
		});
		expect(requests.map((r) => r.qs)).toEqual([
			{ include: 'reactions', limit: 100 },
			{ include: 'reactions', limit: 100, cursor: 'c2' },
		]);
		expect(output).toEqual([{ id: 'rv_1' }, { id: 'rv_2' }]);
	});
});
