import { describe, expect, it } from 'vitest';
import { route, routeOne } from '../harness';
import { movieResource } from '../../nodes/Picaflick/resources/movie';

const movie = (parameters: Record<string, unknown>) => ({
	parameters: { resource: 'movie', ...parameters },
});

const emptyPage = { body: { items: [], next_cursor: null } };

describe('Movie: Get', () => {
	it('reads one movie by ID', async () => {
		const request = await routeOne(movie({ operation: 'get', movieId: 'mo_4kq7x2mp' }));
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/movies/mo_4kq7x2mp');
		expect(request.qs).toEqual({});
		expect(request.body).toBeUndefined();
	});

	it('takes an IMDb ID from the input item', async () => {
		const request = await routeOne({
			...movie({ operation: 'get', movieId: '={{ $json.imdb }}' }),
			items: [{ imdb: 'tt0133093' }],
		});
		expect(request.path).toBe('/movies/tt0133093');
	});

	it('encodes an ID that has a slash in it', async () => {
		const request = await routeOne(movie({ operation: 'get', movieId: 'a/b' }));
		expect(request.path).toBe('/movies/a%2Fb');
	});

	it('sends the includes picked as one list, and the Region option in capitals', async () => {
		const request = await routeOne(
			movie({ operation: 'get', movieId: '603', include: ['genres', 'where_to_watch'], options: { region: ' gb ' } }),
		);
		expect(request.qs).toEqual({ include: 'genres,where_to_watch', region: 'GB' });
	});

	it('sends no region when Options is empty, or its Region is', async () => {
		expect((await routeOne(movie({ operation: 'get', movieId: '603', options: {} }))).qs).toEqual({});
		expect((await routeOne(movie({ operation: 'get', movieId: '603', options: { region: '  ' } }))).qs).toEqual({});
	});

	it('shows Region only inside Options on Get, after Include, and as a field of its own on Get Where to Watch', () => {
		const shownFor = (operation: string) =>
			movieResource.properties
				.filter((property) => (property.displayOptions?.show?.operation as string[] | undefined)?.includes(operation))
				.map((property) => property.name);
		const get = shownFor('get');
		expect(get).not.toContain('region');
		expect(get.indexOf('options')).toBeGreaterThan(get.indexOf('include'));
		expect(get.at(-1)).toBe('options');
		const options = movieResource.properties.find(
			(property) =>
				property.name === 'options' &&
				(property.displayOptions?.show?.operation as string[] | undefined)?.includes('get'),
		);
		expect(options).toMatchObject({ displayName: 'Options', type: 'collection', placeholder: 'Add Option' });
		expect((options?.options ?? []).map((option) => (option as { name: string }).name)).toEqual(['region']);
		expect(shownFor('getWhereToWatch')).toContain('region');
	});

	it('outputs the movie as one item', async () => {
		const { output } = await route({
			...movie({ operation: 'get', movieId: '603' }),
			responses: [{ body: { id: 'mo_4kq7x2mp', title: 'The Matrix' } }],
		});
		expect(output).toEqual([{ id: 'mo_4kq7x2mp', title: 'The Matrix' }]);
	});

	it('is the default operation of the resource', async () => {
		const request = await routeOne(movie({ movieId: '603' }));
		expect(request.path).toBe('/movies/603');
	});
});

describe('Movie: Get Credits', () => {
	it('reads one page, up to the Limit, as one item per credit', async () => {
		const { requests, output } = await route({
			...movie({ operation: 'getCredits', movieId: 'mo_4kq7x2mp', limit: 2 }),
			responses: [{ body: { items: [{ id: 'pe_1' }, { id: 'pe_2' }], next_cursor: 'c2' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/movies/mo_4kq7x2mp/credits');
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(output).toEqual([{ id: 'pe_1' }, { id: 'pe_2' }]);
	});

	it('sends every filter and include', async () => {
		const request = await routeOne({
			...movie({
				operation: 'getCredits',
				movieId: '603',
				options: { include: ['external_ids', 'total_count'] },
				filters: { creditType: 'crew', department: ' Directing ' },
			}),
			responses: [emptyPage],
		});
		expect(request.qs).toEqual({
			limit: 50,
			include: 'external_ids,total_count',
			credit_type: 'crew',
			department: 'Directing',
		});
	});

	it('pages through every credit with Return All, keeping the filters', async () => {
		const { requests, output } = await route({
			...movie({ operation: 'getCredits', movieId: '603', returnAll: true, filters: { creditType: 'cast' } }),
			responses: [
				{ body: { items: [{ id: 'pe_1' }], next_cursor: 'c2' } },
				{ body: { items: [{ id: 'pe_2' }], next_cursor: null } },
			],
		});
		expect(requests.map((r) => r.qs)).toEqual([
			{ credit_type: 'cast', limit: 100 },
			{ credit_type: 'cast', limit: 100, cursor: 'c2' },
		]);
		expect(output).toEqual([{ id: 'pe_1' }, { id: 'pe_2' }]);
	});
});

describe('Movie: Get Images', () => {
	it('reads one page, up to the Limit, as one item per image', async () => {
		const { requests, output } = await route({
			...movie({ operation: 'getImages', movieId: '603', limit: 1 }),
			responses: [{ body: { items: [{ file_path: '/a.jpg' }], next_cursor: 'c2' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/movies/603/images');
		expect(requests[0].qs).toEqual({ limit: 1 });
		expect(output).toEqual([{ file_path: '/a.jpg' }]);
	});

	it('sends every filter and include, the languages as one lowercase list', async () => {
		const request = await routeOne({
			...movie({
				operation: 'getImages',
				movieId: '603',
				options: { include: ['total_count'] },
				filters: { imageType: 'poster', languages: 'EN, none, ,fr' },
			}),
			responses: [emptyPage],
		});
		expect(request.qs).toEqual({
			limit: 50,
			include: 'total_count',
			image_type: 'poster',
			language: 'en,none,fr',
		});
	});

	it('takes the languages as a list from an expression', async () => {
		const request = await routeOne({
			...movie({ operation: 'getImages', movieId: '603', filters: { languages: '={{ ["en", "de"] }}' } }),
			responses: [emptyPage],
		});
		expect(request.qs).toEqual({ limit: 50, language: 'en,de' });
	});

	it('sends no language when the text is empty', async () => {
		const request = await routeOne({
			...movie({ operation: 'getImages', movieId: '603', filters: { languages: ' ' } }),
			responses: [emptyPage],
		});
		expect(request.qs).toEqual({ limit: 50 });
	});

	it('pages through every image with Return All, keeping the filters', async () => {
		const { requests, output } = await route({
			...movie({ operation: 'getImages', movieId: '603', returnAll: true, filters: { imageType: 'logo' } }),
			responses: [
				{ body: { items: [{ file_path: '/a.png' }], next_cursor: 'c2' } },
				{ body: { items: [{ file_path: '/b.png' }], next_cursor: null } },
			],
		});
		expect(requests.map((r) => r.qs)).toEqual([
			{ image_type: 'logo', limit: 100 },
			{ image_type: 'logo', limit: 100, cursor: 'c2' },
		]);
		expect(output).toEqual([{ file_path: '/a.png' }, { file_path: '/b.png' }]);
	});
});

describe('Movie: Get Review Activity', () => {
	it('reads one page, up to the Limit, with the includes picked', async () => {
		const { requests, output } = await route({
			...movie({
				operation: 'getReviewActivity',
				movieId: '603',
				limit: 5,
				options: { include: ['reactions', 'first_comments'] },
			}),
			responses: [{ body: { items: [{ watch_id: 'wa_1' }], next_cursor: 'c2' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/movies/603/review-activity');
		expect(requests[0].qs).toEqual({ limit: 5, include: 'reactions,first_comments' });
		expect(output).toEqual([{ watch_id: 'wa_1' }]);
	});

	it('pages through every review with Return All', async () => {
		const { requests, output } = await route({
			...movie({ operation: 'getReviewActivity', movieId: '603', returnAll: true }),
			responses: [
				{ body: { items: [{ watch_id: 'wa_1' }], next_cursor: 'c2' } },
				{ body: { items: [{ watch_id: 'wa_2' }], next_cursor: null } },
			],
		});
		expect(requests.map((r) => r.qs)).toEqual([{ limit: 100 }, { limit: 100, cursor: 'c2' }]);
		expect(output).toEqual([{ watch_id: 'wa_1' }, { watch_id: 'wa_2' }]);
	});
});

describe('Movie: Get Similar', () => {
	it('returns every similar movie by default', async () => {
		const { requests, output } = await route({
			...movie({ operation: 'getSimilar', movieId: '603', options: { include: ['content'] } }),
			responses: [
				{ body: { items: [{ id: 'mo_1' }], next_cursor: 'c2' } },
				{ body: { items: [{ id: 'mo_2' }], next_cursor: null } },
			],
		});
		expect(requests.every((r) => r.method === 'GET' && r.path === '/movies/603/similar')).toBe(true);
		expect(requests.map((r) => r.qs)).toEqual([
			{ include: 'content', limit: 100 },
			{ include: 'content', limit: 100, cursor: 'c2' },
		]);
		expect(output).toEqual([{ id: 'mo_1' }, { id: 'mo_2' }]);
	});

	it('reads one page, up to the Limit, with Return All off', async () => {
		const { requests, output } = await route({
			...movie({ operation: 'getSimilar', movieId: '603', returnAll: false, limit: 3 }),
			responses: [{ body: { items: [{ id: 'mo_1' }, { id: 'mo_2' }], next_cursor: 'c2' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].qs).toEqual({ limit: 3 });
		expect(output).toEqual([{ id: 'mo_1' }, { id: 'mo_2' }]);
	});
});

describe('Movie: Get Videos', () => {
	it('reads one page, up to the Limit, as one item per video', async () => {
		const { requests, output } = await route({
			...movie({ operation: 'getVideos', movieId: '603', limit: 2, options: { include: ['total_count'] } }),
			responses: [{ body: { items: [{ key: 'a' }, { key: 'b' }], next_cursor: 'c2' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/movies/603/videos');
		expect(requests[0].qs).toEqual({ limit: 2, include: 'total_count' });
		expect(output).toEqual([{ key: 'a' }, { key: 'b' }]);
	});

	it('pages through every video with Return All', async () => {
		const { requests, output } = await route({
			...movie({ operation: 'getVideos', movieId: '603', returnAll: true }),
			responses: [
				{ body: { items: [{ key: 'a' }], next_cursor: 'c2' } },
				{ body: { items: [{ key: 'b' }], next_cursor: null } },
			],
		});
		expect(requests.map((r) => r.qs)).toEqual([{ limit: 100 }, { limit: 100, cursor: 'c2' }]);
		expect(output).toEqual([{ key: 'a' }, { key: 'b' }]);
	});
});

describe('Movie: Get Where to Watch', () => {
	it('reads where a movie streams in the account region', async () => {
		const request = await routeOne(movie({ operation: 'getWhereToWatch', movieId: 'tt0133093' }));
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/movies/tt0133093/where-to-watch');
		expect(request.qs).toEqual({});
		expect(request.body).toBeUndefined();
	});

	it('sends the region in capitals and the include picked', async () => {
		const request = await routeOne(
			movie({ operation: 'getWhereToWatch', movieId: '603', region: 'us', include: ['external_ids'] }),
		);
		expect(request.qs).toEqual({ region: 'US', include: 'external_ids' });
	});

	it('outputs the answer as one item', async () => {
		const answer = { region: 'US', flatrate: [{ id: 'pv_8' }] };
		const { output } = await route({
			...movie({ operation: 'getWhereToWatch', movieId: '603' }),
			responses: [{ body: answer }],
		});
		expect(output).toEqual([answer]);
	});
});
