import { describe, expect, it } from 'vitest';
import { NodeHelpers, type INodeParameters } from 'n8n-workflow';
import { route, routeOne } from '../harness';
import { showProgressResource } from '../../nodes/Picaflick/resources/showProgress';

const field = (name: string, operation: string) =>
	showProgressResource.properties.find(
		(property) =>
			property.name === name &&
			(property.displayOptions?.show?.operation as string[] | undefined)?.includes(operation),
	);
import { defaultKey, suppliedKey } from '../../nodes/Picaflick/shared/idempotency';

const progress = (parameters: Record<string, unknown>) => ({
	parameters: { resource: 'showProgress', ...parameters },
});

const key = (operation: string) =>
	defaultKey({ executionId: 'exec-1', nodeId: 'node-1', runIndex: 0, itemIndex: 0, operation });

const run = { id: 'ru_0002', run_number: 2, is_current: true, status: 'watching' };
const progressAnswer = { show_id: 'sh_4kq7x2mp', status: 'stopped', run_id: 'ru_0002' };

describe('Show Progress: Get', () => {
	it("reads the connected account's progress through a show", async () => {
		const { requests, output } = await route({
			...progress({ operation: 'get', showId: 'sh_4kq7x2mp' }),
			responses: [{ body: { show_id: 'sh_4kq7x2mp', state: 'watching' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/users/me/shows/sh_4kq7x2mp');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toBeUndefined();
		expect(output).toEqual([{ show_id: 'sh_4kq7x2mp', state: 'watching' }]);
	});

	it("reads a friend's progress, with a show ID from the input item", async () => {
		const request = await routeOne({
			...progress({ operation: 'get', userId: 'us_0f3k1hdc', showId: '={{ $json.tvdb }}' }),
			items: [{ tvdb: 'tvdb:121361' }],
		});
		expect(request.path).toBe('/users/us_0f3k1hdc/shows/tvdb%3A121361');
	});

	it('encodes IDs that have a slash in them', async () => {
		const request = await routeOne(progress({ operation: 'get', userId: 'a/b', showId: 'c/d' }));
		expect(request.path).toBe('/users/a%2Fb/shows/c%2Fd');
	});

	it('trims spaces around the user and show IDs, and takes a number from an expression', async () => {
		const typed = await routeOne(progress({ operation: 'get', userId: ' us_1 ', showId: ' sh_1 ' }));
		expect(typed.path).toBe('/users/us_1/shows/sh_1');
		const fromItem = await routeOne({
			...progress({ operation: 'getRatings', showId: '={{ $json.tmdb }}' }),
			items: [{ tmdb: 1399 }],
		});
		expect(fromItem.path).toBe('/users/me/shows/1399/ratings');
	});

	it('trims the show ID on every write', async () => {
		const start = await routeOne(progress({ operation: 'startRewatch', showId: ' 1399 ' }));
		expect(start.path).toBe('/users/me/shows/1399/runs');
		const update = await routeOne(progress({ operation: 'update', showId: ' 1399' }));
		expect(update.path).toBe('/users/me/shows/1399');
		const rewatch = await routeOne(progress({ operation: 'updateRewatch', showId: '1399 ' }));
		expect(rewatch.path).toBe('/users/me/shows/1399/runs/current');
		const added = await routeOne(progress({ operation: 'addRun', showId: ' 1399' }));
		expect(added.path).toBe('/users/me/shows/1399/runs');
		const deleted = await routeOne({
			...progress({ operation: 'deleteRun', showId: '1399 ', runId: { __rl: true, mode: 'id', value: 'ru_0001' } }),
			responses: [{ statusCode: 204 }],
		});
		expect(deleted.path).toBe('/users/me/shows/1399/runs/ru_0001');
	});

	it('refuses a show ID that is only spaces, before sending anything', async () => {
		await expect(route({ ...progress({ operation: 'get', showId: '  ' }), responses: [] })).rejects.toThrow(
			'Invalid identifier: "" is not allowed',
		);
	});
});

describe('Show Progress: Get Many', () => {
	const getAll = showProgressResource.properties.filter((property) =>
		(property.displayOptions?.show?.operation as string[] | undefined)?.includes('getAll'),
	);
	const shown = (parameters: INodeParameters) =>
		getAll
			.filter((property) =>
				NodeHelpers.displayParameter(
					{ resource: 'showProgress', operation: 'getAll', ...parameters },
					property,
					null,
				),
			)
			.map((property) => property.name);

	it('shows Return All and Limit for All Shows, and Show IDs only for Specific Shows', () => {
		expect(getAll.find((property) => property.name === 'shows')?.default).toBe('all');
		expect(shown({ shows: 'all', returnAll: false })).toEqual(['shows', 'userId', 'returnAll', 'limit']);
		expect(shown({ shows: 'all', returnAll: true })).toEqual(['shows', 'userId', 'returnAll']);
		expect(shown({ shows: 'specific' })).toEqual(['shows', 'userId', 'showIds']);
		expect(shown({ shows: 'specific', returnAll: true })).toEqual(['shows', 'userId', 'showIds']);
	});

	describe('All Shows', () => {
		it('reads one page, up to the Limit, as one item per show', async () => {
			const { requests, output } = await route({
				...progress({ operation: 'getAll', limit: 2 }),
				responses: [{ body: { items: [{ show_id: 'sh_1' }, { show_id: 'sh_2' }], next_cursor: 'c2' } }],
			});
			expect(requests).toHaveLength(1);
			expect(requests[0].method).toBe('GET');
			expect(requests[0].path).toBe('/users/me/shows');
			expect(requests[0].qs).toEqual({ limit: 2 });
			expect(requests[0].body).toBeUndefined();
			expect(output).toEqual([{ show_id: 'sh_1' }, { show_id: 'sh_2' }]);
		});

		it("pages through every show with Return All, a friend's too", async () => {
			const { requests, output } = await route({
				...progress({ operation: 'getAll', shows: 'all', userId: 'us_1', returnAll: true }),
				responses: [
					{ body: { items: [{ show_id: 'sh_1' }], next_cursor: 'c2' } },
					{ body: { items: [{ show_id: 'sh_2' }], next_cursor: null } },
				],
			});
			expect(requests.map((r) => r.path)).toEqual(['/users/us_1/shows', '/users/us_1/shows']);
			expect(requests.map((r) => r.qs)).toEqual([{ limit: 100 }, { limit: 100, cursor: 'c2' }]);
			expect(output).toEqual([{ show_id: 'sh_1' }, { show_id: 'sh_2' }]);
		});

		it('never sends ids, even with Show IDs left over from Specific Shows', async () => {
			const { requests } = await route({
				...progress({ operation: 'getAll', shows: 'all', showIds: 'sh_1,sh_2', returnAll: true }),
				responses: [{ body: { items: [], next_cursor: null } }],
			});
			expect(requests.map((r) => r.qs)).toEqual([{ limit: 100 }]);
			const request = await routeOne({
				...progress({ operation: 'getAll', shows: 'all', showIds: 'sh_1', limit: 3 }),
				responses: [{ body: { items: [], next_cursor: null } }],
			});
			expect(request.qs).toEqual({ limit: 3 });
		});
	});

	describe('Specific Shows', () => {
		it('reads every show named in one request, as one item per show, with no limit or cursor', async () => {
			const { requests, output } = await route({
				...progress({
					operation: 'getAll',
					shows: 'specific',
					userId: 'us_0f3k1hdc',
					showIds: ' sh_1, 1399 ,tt0944947 ',
				}),
				responses: [
					{ body: { items: [{ show_id: 'sh_1' }, { show_id: 'sh_2' }, { show_id: 'sh_3' }], next_cursor: null } },
				],
			});
			expect(requests).toHaveLength(1);
			expect(requests[0].method).toBe('GET');
			expect(requests[0].path).toBe('/users/us_0f3k1hdc/shows');
			expect(requests[0].qs).toEqual({ ids: 'sh_1,1399,tt0944947' });
			expect(requests[0].body).toBeUndefined();
			expect(output).toEqual([{ show_id: 'sh_1' }, { show_id: 'sh_2' }, { show_id: 'sh_3' }]);
		});

		it('takes the Show IDs as a list from an expression, trimming each and turning numbers to text', async () => {
			const request = await routeOne({
				...progress({ operation: 'getAll', shows: 'specific', showIds: '={{ $json.shows }}' }),
				items: [{ shows: [' sh_1 ', 1399] }],
				responses: [{ body: { items: [], next_cursor: null } }],
			});
			expect(request.qs).toEqual({ ids: 'sh_1,1399' });
		});

		it('takes one number from an expression as the Show IDs', async () => {
			const request = await routeOne({
				...progress({ operation: 'getAll', shows: 'specific', showIds: '={{ $json.tmdb }}' }),
				items: [{ tmdb: 1399 }],
				responses: [{ body: { items: [], next_cursor: null } }],
			});
			expect(request.qs).toEqual({ ids: '1399' });
		});

		it('says unknown IDs are left out and a repeated ID comes back once, with a catalog IDs hint', () => {
			const showIds = field('showIds', 'getAll');
			expect(String(showIds?.description)).toMatch(/left out/);
			expect(String(showIds?.description)).toMatch(/once/);
			expect(String(showIds?.hint)).toContain('/docs/api/concepts/catalog-ids');
		});

		it('sends no limit or cursor with Return All or a Limit left over from All Shows', async () => {
			for (const leftOver of [{ returnAll: true }, { returnAll: false, limit: 5 }]) {
				const { requests, output } = await route({
					...progress({ operation: 'getAll', shows: 'specific', showIds: 'sh_1', ...leftOver }),
					// A next cursor here is never followed: Specific Shows is one answer.
					responses: [{ body: { items: [{ show_id: 'sh_1' }], next_cursor: 'c2' } }],
				});
				expect(requests.map((r) => r.qs)).toEqual([{ ids: 'sh_1' }]);
				expect(output).toEqual([{ show_id: 'sh_1' }]);
			}
		});

		it('outputs nothing when none of the shows named has progress', async () => {
			const { output } = await route({
				...progress({ operation: 'getAll', shows: 'specific', showIds: 'sh_1' }),
				responses: [{ body: { items: [], next_cursor: null } }],
			});
			expect(output).toEqual([]);
		});
	});
});

describe('Show Progress: Get Ratings', () => {
	it("reads a show's ratings as one item", async () => {
		const ratings = { show: { rating: 8 }, seasons: [{ season_number: 1, rating: 7 }] };
		const { requests, output } = await route({
			...progress({ operation: 'getRatings', showId: '1399' }),
			responses: [{ body: ratings }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/users/me/shows/1399/ratings');
		expect(requests[0].qs).toEqual({});
		expect(output).toEqual([ratings]);
	});

	it("reads a friend's ratings", async () => {
		const request = await routeOne(progress({ operation: 'getRatings', userId: 'us_1', showId: 'sh_1' }));
		expect(request.path).toBe('/users/us_1/shows/sh_1/ratings');
	});
});

describe('Show Progress: Get Runs', () => {
	it('reads every run in one request, as one item per run, with no limit', async () => {
		const { requests, output } = await route({
			...progress({ operation: 'getRuns', showId: 'sh_4kq7x2mp' }),
			responses: [{ body: { items: [run, { id: 'ru_0001', run_number: 1 }], next_cursor: null } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/users/me/shows/sh_4kq7x2mp/runs');
		expect(requests[0].qs).toEqual({});
		expect(output).toEqual([run, { id: 'ru_0001', run_number: 1 }]);
	});

	it("reads a friend's runs", async () => {
		const request = await routeOne({
			...progress({ operation: 'getRuns', userId: 'us_1', showId: 'sh_1' }),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.path).toBe('/users/us_1/shows/sh_1/runs');
	});
});

describe('Show Progress: Start Over', () => {
	it('starts a new current run for the connected account, with the default Idempotency-Key', async () => {
		const { requests, output } = await route({
			...progress({ operation: 'startRewatch', showId: 'sh_4kq7x2mp' }),
			responses: [{ statusCode: 201, body: run }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('POST');
		expect(requests[0].path).toBe('/users/me/shows/sh_4kq7x2mp/runs');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toEqual({ is_current: true });
		expect(requests[0].headers['Idempotency-Key']).toBe(key('showProgress.startRewatch'));
		expect(output).toEqual([run]);
	});

	it('sends the Idempotency Key option as its key', async () => {
		const request = await routeOne(
			progress({ operation: 'startRewatch', showId: 'sh_1', options: { idempotencyKey: 'row-17' } }),
		);
		expect(request.headers['Idempotency-Key']).toBe(
			suppliedKey('row-17', 'node-1', 'showProgress.startRewatch'),
		);
	});
});

describe('Show Progress: Update', () => {
	it('sets the follow level, by default to each new episode', async () => {
		const { requests, output } = await route({
			...progress({ operation: 'update', showId: 'sh_4kq7x2mp' }),
			responses: [{ body: { show_id: 'sh_4kq7x2mp', follow_level: 'episodes' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('PATCH');
		expect(requests[0].path).toBe('/users/me/shows/sh_4kq7x2mp');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toEqual({ follow_level: 'episodes' });
		expect(requests[0].headers['Idempotency-Key']).toBeUndefined();
		expect(output).toEqual([{ show_id: 'sh_4kq7x2mp', follow_level: 'episodes' }]);
	});

	it('sends the follow level picked', async () => {
		const request = await routeOne(progress({ operation: 'update', showId: '1399', followLevel: 'off' }));
		expect(request.path).toBe('/users/me/shows/1399');
		expect(request.body).toEqual({ follow_level: 'off' });
	});
});

describe('Show Progress: Update Run', () => {
	it('offers Stop, Resume, and Make Current, stopping by default', () => {
		const change = field('change', 'updateRewatch');
		expect(change?.default).toBe('stop');
		expect(change?.options?.map((option) => (option as { value: string }).value).sort()).toEqual([
			'makeCurrent',
			'resume',
			'stop',
		]);
	});

	it('names the run by ID, current by default, and lists your runs of the show', () => {
		const runId = field('runId', 'updateRewatch');
		expect(runId?.type).toBe('resourceLocator');
		expect(runId?.default).toEqual({ mode: 'id', value: 'current' });
		expect(runId?.modes?.map((mode) => mode.name)).toEqual(['list', 'id']);
		expect(runId?.modes?.[0].typeOptions?.searchListMethod).toBe('searchRuns');
	});

	it('stops the current run by default, with the default Idempotency-Key, and outputs your progress', async () => {
		const { requests, output } = await route({
			...progress({ operation: 'updateRewatch', showId: 'sh_4kq7x2mp' }),
			responses: [{ body: progressAnswer }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('PATCH');
		expect(requests[0].path).toBe('/users/me/shows/sh_4kq7x2mp/runs/current');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toEqual({ status: 'stopped' });
		expect(requests[0].headers['Idempotency-Key']).toBe(key('showProgress.updateRewatch'));
		expect(output).toEqual([progressAnswer]);
	});

	it('sends each Change as the body the API reads', async () => {
		const resume = await routeOne(progress({ operation: 'updateRewatch', showId: 'sh_1', change: 'resume' }));
		expect(resume.body).toEqual({ status: 'watching' });
		const current = await routeOne(progress({ operation: 'updateRewatch', showId: 'sh_1', change: 'makeCurrent' }));
		expect(current.body).toEqual({ is_current: true });
	});

	it('changes the run picked, by ID or from the list, and sends the Idempotency Key option as its key', async () => {
		const byId = await routeOne(
			progress({
				operation: 'updateRewatch',
				showId: 'sh_1',
				runId: { __rl: true, mode: 'id', value: ' ru_0001 ' },
				change: 'makeCurrent',
				options: { idempotencyKey: 'row-17' },
			}),
		);
		expect(byId.path).toBe('/users/me/shows/sh_1/runs/ru_0001');
		expect(byId.headers['Idempotency-Key']).toBe(suppliedKey('row-17', 'node-1', 'showProgress.updateRewatch'));
		const fromList = await routeOne(
			progress({ operation: 'updateRewatch', showId: 'sh_1', runId: { __rl: true, mode: 'list', value: 'ru_0003' } }),
		);
		expect(fromList.path).toBe('/users/me/shows/sh_1/runs/ru_0003');
	});

	it('refuses a Change it does not know, before sending', async () => {
		await expect(
			route({ ...progress({ operation: 'updateRewatch', showId: 'sh_1', change: 'finish' }), responses: [] }),
		).rejects.toThrow('Change must be Stop, Resume, or Make Current, not finish');
	});
});

describe('Show Progress: Add Run', () => {
	it('adds a past run of one season by default, not current, with the default Idempotency-Key', async () => {
		const { requests, output } = await route({
			...progress({ operation: 'addRun', showId: 'sh_4kq7x2mp' }),
			responses: [{ statusCode: 201, body: { ...run, is_current: false } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('POST');
		expect(requests[0].path).toBe('/users/me/shows/sh_4kq7x2mp/runs');
		expect(requests[0].body).toEqual({ is_current: false, season_number: 1 });
		expect(requests[0].headers['Idempotency-Key']).toBe(key('showProgress.addRun'));
		expect(output).toEqual([{ ...run, is_current: false }]);
	});

	it('sends the season and the day it was watched', async () => {
		const request = await routeOne(
			progress({ operation: 'addRun', showId: 'sh_1', holds: 'season', seasonNumber: 3, watchedDate: ' 2024-06-01 ' }),
		);
		expect(request.body).toEqual({ is_current: false, season_number: 3, watched_date: '2024-06-01' });
	});

	it('sends the whole show as is_whole_show', async () => {
		const request = await routeOne(progress({ operation: 'addRun', showId: 'sh_1', holds: 'wholeShow' }));
		expect(request.body).toEqual({ is_current: false, is_whole_show: true });
	});

	it('sends the episodes listed, each checked, with numbers as text', async () => {
		const request = await routeOne(
			progress({
				operation: 'addRun',
				showId: 'sh_1',
				holds: 'episodes',
				episodes: '={{ [{ episode_id: "ep_4kq7x2mp", watched_date: "2024-06-01" }, { episode_id: 62085, kind: "skip" }] }}',
			}),
		);
		expect(request.body).toEqual({
			is_current: false,
			episodes: [
				{ episode_id: 'ep_4kq7x2mp', watched_date: '2024-06-01' },
				{ episode_id: '62085', kind: 'skip' },
			],
		});
	});

	it('refuses an episode it cannot send, naming the entry', async () => {
		const send = (episodes: string) =>
			route({ ...progress({ operation: 'addRun', showId: 'sh_1', holds: 'episodes', episodes }), responses: [] });
		await expect(send('={{ [{ kind: "watch" }] }}')).rejects.toThrow('Episodes: entry 1 needs an episode_id');
		await expect(send('={{ [{ episode_id: "ep_1", kind: "rewatch" }] }}')).rejects.toThrow(
			'kind must be watch or skip',
		);
		await expect(send('={{ [{ episode_id: "ep_1", watched_date: "June" }] }}')).rejects.toThrow(
			'watched_date must be a day like 2024-06-01',
		);
		await expect(send('={{ [{ episode_id: "ep_1", rating: 8 }] }}')).rejects.toThrow(
			'Episodes: entry 1 holds rating',
		);
	});
});

describe('Show Progress: Delete Run', () => {
	it('deletes the run picked, with the default Idempotency-Key, and outputs { deleted: true }', async () => {
		const { requests, output } = await route({
			...progress({ operation: 'deleteRun', showId: 'sh_1', runId: { __rl: true, mode: 'list', value: 'ru_0001' } }),
			responses: [{ statusCode: 204 }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('DELETE');
		expect(requests[0].path).toBe('/users/me/shows/sh_1/runs/ru_0001');
		expect(requests[0].body).toBeUndefined();
		expect(requests[0].headers['Idempotency-Key']).toBe(key('showProgress.deleteRun'));
		expect(output).toEqual([{ deleted: true }]);
	});

	it('starts with no run picked, so nothing is deleted by default', async () => {
		expect(field('runId', 'deleteRun')?.default).toEqual({ mode: 'list', value: '' });
		await expect(
			route({ ...progress({ operation: 'deleteRun', showId: 'sh_1' }), responses: [] }),
		).rejects.toThrow();
	});
});
