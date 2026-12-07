import { describe, expect, it } from 'vitest';
import { route, routeOne } from '../harness';
import { showResource } from '../../nodes/Picaflick/resources/show';

const show = (parameters: Record<string, unknown>) => ({
	parameters: { resource: 'show', ...parameters },
});

const page = (items: unknown[], next_cursor: string | null = null) => ({
	body: { items, next_cursor },
});

describe('Show: Get', () => {
	it('reads one show by ID', async () => {
		const request = await routeOne(show({ operation: 'get', showId: 'sh_4kq7x2mp' }));
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/shows/sh_4kq7x2mp');
		expect(request.qs).toEqual({});
		expect(request.body).toBeUndefined();
	});

	it('is the default operation', async () => {
		const request = await routeOne(show({ showId: '1399' }));
		expect(request.path).toBe('/shows/1399');
	});

	it('takes a TVDB ID from the input item', async () => {
		const request = await routeOne({
			...show({ operation: 'get', showId: '={{ $json.tvdb }}' }),
			items: [{ tvdb: 'tvdb:121361' }],
		});
		expect(request.path).toBe('/shows/tvdb%3A121361');
	});

	it('encodes an ID that has a slash in it', async () => {
		const request = await routeOne(show({ operation: 'get', showId: 'a/b' }));
		expect(request.path).toBe('/shows/a%2Fb');
	});

	it('sends the includes picked as one list, and the Region option in capitals', async () => {
		const request = await routeOne(
			show({ operation: 'get', showId: '1399', include: ['seasons', 'where_to_watch'], options: { region: ' gb ' } }),
		);
		expect(request.qs).toEqual({ include: 'seasons,where_to_watch', region: 'GB' });
	});

	it('sends no region when Options is empty, or its Region is', async () => {
		expect((await routeOne(show({ operation: 'get', showId: '1399', options: {} }))).qs).toEqual({});
		expect((await routeOne(show({ operation: 'get', showId: '1399', options: { region: '  ' } }))).qs).toEqual({});
	});

	it('shows Region only inside Options on Get, after Include, and as a field of its own on Get Where to Watch', () => {
		const shownFor = (operation: string) =>
			showResource.properties
				.filter((property) => (property.displayOptions?.show?.operation as string[] | undefined)?.includes(operation))
				.map((property) => property.name);
		const get = shownFor('get');
		expect(get).not.toContain('region');
		expect(get.indexOf('options')).toBeGreaterThan(get.indexOf('include'));
		expect(get.at(-1)).toBe('options');
		const options = showResource.properties.find(
			(property) =>
				property.name === 'options' &&
				(property.displayOptions?.show?.operation as string[] | undefined)?.includes('get'),
		);
		expect(options).toMatchObject({ displayName: 'Options', type: 'collection', placeholder: 'Add Option' });
		expect((options?.options ?? []).map((option) => (option as { name: string }).name)).toEqual(['region']);
		expect(shownFor('getWhereToWatch')).toContain('region');
	});

	it('outputs the show as one item', async () => {
		const { output } = await route({
			...show({ operation: 'get', showId: '1399' }),
			responses: [{ body: { id: 'sh_4kq7x2mp', title: 'Game of Thrones' } }],
		});
		expect(output).toEqual([{ id: 'sh_4kq7x2mp', title: 'Game of Thrones' }]);
	});
});

describe('Show: Get Credits', () => {
	it('reads one page, up to the Limit, as one item per credit', async () => {
		const { requests, output } = await route({
			...show({ operation: 'getCredits', showId: 'sh_4kq7x2mp', limit: 2 }),
			responses: [page([{ id: 'cr_1' }, { id: 'cr_2' }], 'c2')],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/shows/sh_4kq7x2mp/credits');
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(output).toEqual([{ id: 'cr_1' }, { id: 'cr_2' }]);
	});

	it('sends every filter and include', async () => {
		const request = await routeOne({
			...show({
				operation: 'getCredits',
				showId: '1399',
				options: { include: ['external_ids', 'total_count'] },
				filters: { creditType: 'crew', department: ' Writing ' },
			}),
			responses: [page([])],
		});
		expect(request.qs).toEqual({
			limit: 50,
			include: 'external_ids,total_count',
			credit_type: 'crew',
			department: 'Writing',
		});
	});

	it('takes a department from an expression as text, and sends none when it is null', async () => {
		const { requests } = await route({
			...show({ operation: 'getCredits', showId: '1399', filters: { department: '={{ $json.department }}' } }),
			items: [{ department: 42 }, { department: null }],
			responses: [page([]), page([])],
		});
		expect(requests.map((r) => r.qs)).toEqual([{ limit: 50, department: '42' }, { limit: 50 }]);
	});

	it('pages through every credit with Return All, keeping the filters', async () => {
		const { requests, output } = await route({
			...show({ operation: 'getCredits', showId: '1399', returnAll: true, filters: { creditType: 'cast' } }),
			responses: [page([{ id: 'cr_1' }], 'c2'), page([{ id: 'cr_2' }])],
		});
		expect(requests.map((r) => r.qs)).toEqual([
			{ credit_type: 'cast', limit: 100 },
			{ credit_type: 'cast', limit: 100, cursor: 'c2' },
		]);
		expect(output).toEqual([{ id: 'cr_1' }, { id: 'cr_2' }]);
	});
});

describe('Show: Get Episode', () => {
	it('reads season 1, episode 1 when the numbers are left as they are', async () => {
		const request = await routeOne(show({ operation: 'getEpisode', showId: 'sh_4kq7x2mp' }));
		expect(request.path).toBe('/shows/sh_4kq7x2mp/seasons/1/episodes/1');
	});

	it('reads one episode by show ID, season number, and episode number', async () => {
		const request = await routeOne(
			show({ operation: 'getEpisode', showId: 'sh_4kq7x2mp', seasonNumber: 3, episodeNumber: 9 }),
		);
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/shows/sh_4kq7x2mp/seasons/3/episodes/9');
		expect(request.qs).toEqual({});
		expect(request.body).toBeUndefined();
	});

	it('takes the numbers from the input item, and sends the includes', async () => {
		const request = await routeOne({
			...show({
				operation: 'getEpisode',
				showId: 'tt0944947',
				seasonNumber: '={{ $json.season }}',
				episodeNumber: '={{ $json.episode }}',
				include: ['my_status', 'show'],
			}),
			items: [{ season: 1, episode: 2 }],
		});
		expect(request.path).toBe('/shows/tt0944947/seasons/1/episodes/2');
		expect(request.qs).toEqual({ include: 'my_status,show' });
	});

	it('outputs the episode as one item', async () => {
		const { output } = await route({
			...show({ operation: 'getEpisode', showId: '1399', seasonNumber: 1, episodeNumber: 1 }),
			responses: [{ body: { id: 'ep_1', title: 'Winter Is Coming' } }],
		});
		expect(output).toEqual([{ id: 'ep_1', title: 'Winter Is Coming' }]);
	});
});

describe('Show: Get Episodes', () => {
	it('reads one page, up to the Limit, as one item per episode', async () => {
		const { requests, output } = await route({
			...show({ operation: 'getEpisodes', showId: 'sh_4kq7x2mp', limit: 2 }),
			responses: [page([{ id: 'ep_1' }, { id: 'ep_2' }], 'c2')],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/shows/sh_4kq7x2mp/episodes');
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(output).toEqual([{ id: 'ep_1' }, { id: 'ep_2' }]);
	});

	it("sends Updated Since in UTC, read in the workflow's time zone, and the includes", async () => {
		const request = await routeOne({
			...show({
				operation: 'getEpisodes',
				showId: '1399',
				filters: { updatedSince: '2026-11-30T12:00:00' },
				options: { include: ['overview', 'external_ids'] },
			}),
			timezone: 'Europe/Berlin',
			responses: [page([])],
		});
		expect(request.qs).toEqual({
			limit: 50,
			updated_since: '2026-11-30T11:00:00Z',
			include: 'overview,external_ids',
		});
	});

	it('refuses an Updated Since that is not a date, before anything is sent', async () => {
		await expect(
			route({
				...show({ operation: 'getEpisodes', showId: '1399', filters: { updatedSince: '={{ "last tuesday" }}' } }),
				responses: [],
			}),
		).rejects.toThrow('Updated Since');
	});

	it('pages through every episode with Return All, keeping Updated Since', async () => {
		const { requests, output } = await route({
			...show({
				operation: 'getEpisodes',
				showId: '1399',
				returnAll: true,
				filters: { updatedSince: '2026-11-30T08:00:00Z' },
			}),
			responses: [page([{ id: 'ep_1' }], 'c2'), page([{ id: 'ep_2' }])],
		});
		expect(requests.map((r) => r.qs)).toEqual([
			{ updated_since: '2026-11-30T08:00:00Z', limit: 100 },
			{ updated_since: '2026-11-30T08:00:00Z', limit: 100, cursor: 'c2' },
		]);
		expect(output).toEqual([{ id: 'ep_1' }, { id: 'ep_2' }]);
	});
});

describe('Show: Get Images', () => {
	it('reads one page, up to the Limit, as one item per image', async () => {
		const { requests, output } = await route({
			...show({ operation: 'getImages', showId: 'sh_4kq7x2mp', limit: 2 }),
			responses: [page([{ file_path: '/a.jpg' }, { file_path: '/b.jpg' }], 'c2')],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/shows/sh_4kq7x2mp/images');
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(output).toEqual([{ file_path: '/a.jpg' }, { file_path: '/b.jpg' }]);
	});

	it('sends every filter and the include, with the languages as one list', async () => {
		const request = await routeOne({
			...show({
				operation: 'getImages',
				showId: '1399',
				options: { include: ['total_count'] },
				filters: { imageType: 'logo', languages: 'EN, none' },
			}),
			responses: [page([])],
		});
		expect(request.qs).toEqual({
			limit: 50,
			include: 'total_count',
			image_type: 'logo',
			language: 'en,none',
		});
	});

	it('lowercases the languages from an expression list, dropping empty entries', async () => {
		const request = await routeOne({
			...show({ operation: 'getImages', showId: '1399', filters: { languages: '={{ ["FR", " ", "None"] }}' } }),
			responses: [page([])],
		});
		expect(request.qs).toEqual({ limit: 50, language: 'fr,none' });
	});

	it('sends no language when the list is left empty', async () => {
		const request = await routeOne({
			...show({ operation: 'getImages', showId: '1399', filters: { languages: ' ' } }),
			responses: [page([])],
		});
		expect(request.qs).toEqual({ limit: 50 });
	});

	it('pages through every image with Return All, keeping the filters', async () => {
		const { requests, output } = await route({
			...show({ operation: 'getImages', showId: '1399', returnAll: true, filters: { imageType: 'poster' } }),
			responses: [page([{ file_path: '/a.jpg' }], 'c2'), page([{ file_path: '/b.jpg' }])],
		});
		expect(requests.map((r) => r.qs)).toEqual([
			{ image_type: 'poster', limit: 100 },
			{ image_type: 'poster', limit: 100, cursor: 'c2' },
		]);
		expect(output).toEqual([{ file_path: '/a.jpg' }, { file_path: '/b.jpg' }]);
	});
});

describe('Show: Get Review Activity', () => {
	it('reads one page, up to the Limit, as one item per review', async () => {
		const { requests, output } = await route({
			...show({ operation: 'getReviewActivity', showId: 'sh_4kq7x2mp', limit: 2 }),
			responses: [page([{ id: 'rv_1' }, { id: 'rv_2' }], 'c2')],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/shows/sh_4kq7x2mp/review-activity');
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(output).toEqual([{ id: 'rv_1' }, { id: 'rv_2' }]);
	});

	it('sends the includes picked', async () => {
		const request = await routeOne({
			...show({ operation: 'getReviewActivity', showId: '1399', options: { include: ['reactions', 'first_comments'] } }),
			responses: [page([])],
		});
		expect(request.qs).toEqual({ limit: 50, include: 'reactions,first_comments' });
	});

	it('pages through all the activity with Return All, keeping the includes', async () => {
		const { requests, output } = await route({
			...show({ operation: 'getReviewActivity', showId: '1399', returnAll: true, options: { include: ['reactions'] } }),
			responses: [page([{ id: 'rv_1' }], 'c2'), page([{ id: 'rv_2' }])],
		});
		expect(requests.map((r) => r.qs)).toEqual([
			{ include: 'reactions', limit: 100 },
			{ include: 'reactions', limit: 100, cursor: 'c2' },
		]);
		expect(output).toEqual([{ id: 'rv_1' }, { id: 'rv_2' }]);
	});
});

describe('Show: Get Season', () => {
	it('reads one season by show ID and season number', async () => {
		const request = await routeOne(show({ operation: 'getSeason', showId: 'sh_4kq7x2mp', seasonNumber: 2 }));
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/shows/sh_4kq7x2mp/seasons/2');
		expect(request.qs).toEqual({});
		expect(request.body).toBeUndefined();
	});

	it('sends the includes picked', async () => {
		const request = await routeOne(
			show({ operation: 'getSeason', showId: '1399', seasonNumber: 1, include: ['episodes', 'overview'] }),
		);
		expect(request.qs).toEqual({ include: 'episodes,overview' });
	});

	it('outputs the season as one item', async () => {
		const { output } = await route({
			...show({ operation: 'getSeason', showId: '1399', seasonNumber: 1 }),
			responses: [{ body: { id: 'se_1', season_number: 1 } }],
		});
		expect(output).toEqual([{ id: 'se_1', season_number: 1 }]);
	});
});

describe('Show: Get Seasons', () => {
	it('reads every season in one request, as one item per season', async () => {
		const { requests, output } = await route({
			...show({ operation: 'getSeasons', showId: 'sh_4kq7x2mp' }),
			responses: [page([{ id: 'se_1' }, { id: 'se_2' }])],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/shows/sh_4kq7x2mp/seasons');
		expect(requests[0].qs).toEqual({});
		expect(output).toEqual([{ id: 'se_1' }, { id: 'se_2' }]);
	});
});

describe('Show: Get Similar', () => {
	it('reads every similar show by default, as one item per show', async () => {
		const { requests, output } = await route({
			...show({ operation: 'getSimilar', showId: 'sh_4kq7x2mp' }),
			responses: [page([{ id: 'sh_1' }, { id: 'sh_2' }])],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/shows/sh_4kq7x2mp/similar');
		expect(requests[0].qs).toEqual({ limit: 100 });
		expect(output).toEqual([{ id: 'sh_1' }, { id: 'sh_2' }]);
	});

	it('follows a next page when there is one, keeping the include', async () => {
		const { requests, output } = await route({
			...show({ operation: 'getSimilar', showId: '1399', options: { include: ['content'] } }),
			responses: [page([{ id: 'sh_1' }], 'c2'), page([{ id: 'sh_2' }])],
		});
		expect(requests.map((r) => r.qs)).toEqual([
			{ include: 'content', limit: 100 },
			{ include: 'content', limit: 100, cursor: 'c2' },
		]);
		expect(output).toEqual([{ id: 'sh_1' }, { id: 'sh_2' }]);
	});

	it('reads one page up to the Limit with Return All off', async () => {
		const { requests, output } = await route({
			...show({ operation: 'getSimilar', showId: '1399', returnAll: false, limit: 1, options: { include: ['content'] } }),
			responses: [page([{ id: 'sh_1' }], 'c2')],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].qs).toEqual({ limit: 1, include: 'content' });
		expect(output).toEqual([{ id: 'sh_1' }]);
	});
});

describe('Show: Get Videos', () => {
	it('reads one page, up to the Limit, as one item per video', async () => {
		const { requests, output } = await route({
			...show({ operation: 'getVideos', showId: 'sh_4kq7x2mp', limit: 2 }),
			responses: [page([{ key: 'a' }, { key: 'b' }], 'c2')],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/shows/sh_4kq7x2mp/videos');
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(output).toEqual([{ key: 'a' }, { key: 'b' }]);
	});

	it('sends the include picked', async () => {
		const request = await routeOne({
			...show({ operation: 'getVideos', showId: '1399', options: { include: ['total_count'] } }),
			responses: [page([])],
		});
		expect(request.qs).toEqual({ limit: 50, include: 'total_count' });
	});

	it('pages through every video with Return All', async () => {
		const { requests, output } = await route({
			...show({ operation: 'getVideos', showId: '1399', returnAll: true }),
			responses: [page([{ key: 'a' }], 'c2'), page([{ key: 'b' }])],
		});
		expect(requests.map((r) => r.qs)).toEqual([{ limit: 100 }, { limit: 100, cursor: 'c2' }]);
		expect(output).toEqual([{ key: 'a' }, { key: 'b' }]);
	});
});

describe('Show: Get Where to Watch', () => {
	it('reads where a show streams in the account region', async () => {
		const request = await routeOne(show({ operation: 'getWhereToWatch', showId: 'sh_4kq7x2mp' }));
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/shows/sh_4kq7x2mp/where-to-watch');
		expect(request.qs).toEqual({});
		expect(request.body).toBeUndefined();
	});

	it('sends the region in capitals, and the include', async () => {
		const request = await routeOne(
			show({ operation: 'getWhereToWatch', showId: '1399', region: 'us', include: ['external_ids'] }),
		);
		expect(request.qs).toEqual({ region: 'US', include: 'external_ids' });
	});

	it('outputs the answer as one item', async () => {
		const { output } = await route({
			...show({ operation: 'getWhereToWatch', showId: '1399' }),
			responses: [{ body: { region: 'US', stream: [{ id: 'pv_0008' }] } }],
		});
		expect(output).toEqual([{ region: 'US', stream: [{ id: 'pv_0008' }] }]);
	});
});
