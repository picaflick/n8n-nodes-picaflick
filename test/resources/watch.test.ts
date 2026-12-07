import { describe, expect, it } from 'vitest';
import { defaultKey, suppliedKey } from '../../nodes/Picaflick/shared/idempotency';
import { route, routeOne } from '../harness';
import { nodeProperties, propertiesFor, walk } from '../support/description';

const watch = (parameters: Record<string, unknown>) => ({
	parameters: { resource: 'watch', ...parameters },
});

const keyFor = (operation: string, itemIndex = 0) =>
	defaultKey({ executionId: 'exec-1', nodeId: 'node-1', runIndex: 0, itemIndex, operation });

const episodes = (count: number) =>
	Array.from({ length: count }, (_, index) => ({ content_type: 'episode', content_id: `ep_${index}` }));

describe('Watch: Create', () => {
	it('logs a watch of a title, with the default idempotency key', async () => {
		const request = await routeOne(watch({ operation: 'create', contentType: 'movie', contentId: '603' }));
		expect(request.method).toBe('POST');
		expect(request.path).toBe('/watches');
		expect(request.qs).toEqual({});
		expect(request.body).toEqual({ content_type: 'movie', content_id: '603' });
		expect(request.headers['Idempotency-Key']).toBe(keyFor('watch.create'));
	});

	it('sends every additional field, and the include', async () => {
		const request = await routeOne({
			...watch({
				operation: 'create',
				contentType: 'episode',
				contentId: ' ep_4kq7x2mp ',
				include: ['content'],
				additionalFields: {
					containsSpoiler: true,
					rating: 8,
					review: 'The ||twist|| works.',
					runMode: 'keep_stopped',
					watchedAt: '2026-11-30T20:00:00',
					watchedDayEndsAt: '2026-11-30T23:59:59',
					watchedWith: ['us_1', 'us_2'],
				},
			}),
			timezone: 'America/New_York',
		});
		expect(request.qs).toEqual({ include: 'content' });
		expect(request.body).toEqual({
			content_type: 'episode',
			content_id: 'ep_4kq7x2mp',
			contains_spoiler: true,
			rating: 8,
			review: 'The ||twist|| works.',
			run_mode: 'keep_stopped',
			watched_at: '2026-12-01T01:00:00Z',
			watched_day_ends_at: '2026-12-01T04:59:59Z',
			watched_with: ['us_1', 'us_2'],
		});
	});

	it("describes Watched Day Ends At as it is sent: a time without an offset read in the workflow's time zone", () => {
		const fields = walk(nodeProperties).filter((field) => field.name === 'watchedDayEndsAt');
		expect(fields.length).toBeGreaterThan(0);
		for (const field of fields) {
			expect(field.description).toContain("Without an offset it is read in the workflow's time zone");
			expect(field.description).not.toMatch(/your own time zone/);
		}
	});

	it('sends Watched With as a list when an expression gives comma-separated text', async () => {
		const request = await routeOne(
			watch({
				operation: 'create',
				contentType: 'movie',
				contentId: '603',
				additionalFields: { watchedWith: '={{ "us_1, us_2 ," }}' },
			}),
		);
		expect((request.body as Record<string, unknown>).watched_with).toEqual(['us_1', 'us_2']);
	});

	it('sends Watched With as a list when an expression gives a list', async () => {
		const request = await routeOne({
			...watch({
				operation: 'create',
				contentType: 'movie',
				contentId: '603',
				additionalFields: { watchedWith: '={{ $json.friends }}' },
			}),
			items: [{ friends: ['us_1', ' us_2'] }],
		});
		expect((request.body as Record<string, unknown>).watched_with).toEqual(['us_1', 'us_2']);
	});

	it('sends no Watched With when it names nobody', async () => {
		const request = await routeOne(
			watch({
				operation: 'create',
				contentType: 'movie',
				contentId: '603',
				additionalFields: { watchedWith: '={{ "" }}', review: '' },
			}),
		);
		expect(request.body).toEqual({ content_type: 'movie', content_id: '603' });
	});

	it('takes the title from the input item, one watch and one key per item', async () => {
		const { requests } = await route({
			...watch({ operation: 'create', contentType: 'movie', contentId: '={{ $json.imdb }}' }),
			items: [{ imdb: 'tt0133093' }, { imdb: 'tt0234215' }],
		});
		expect(requests.map((r) => (r.body as Record<string, unknown>).content_id)).toEqual([
			'tt0133093',
			'tt0234215',
		]);
		expect(requests.map((r) => r.headers['Idempotency-Key'])).toEqual([
			keyFor('watch.create', 0),
			keyFor('watch.create', 1),
		]);
	});

	it('sends the Idempotency Key option as the key', async () => {
		const request = await routeOne(
			watch({
				operation: 'create',
				contentType: 'movie',
				contentId: '603',
				options: { idempotencyKey: 'row-17' },
			}),
		);
		expect(request.headers['Idempotency-Key']).toBe(suppliedKey('row-17', 'node-1', 'watch.create'));
	});

	it('refuses a Watched At that is not a date, before sending anything', async () => {
		await expect(
			route({
				...watch({
					operation: 'create',
					contentType: 'movie',
					contentId: '603',
					additionalFields: { watchedAt: '={{ "last week" }}' },
				}),
				responses: [],
			}),
		).rejects.toThrow('Watched At: "last week" is not a date and time');
	});

	it('rates a show, which takes a rating or a review and no date', async () => {
		const request = await routeOne(
			watch({ operation: 'create', contentType: 'show', contentId: '1399', additionalFields: { rating: 9 } }),
		);
		expect(request.path).toBe('/watches');
		expect(request.body).toEqual({ content_type: 'show', content_id: '1399', rating: 9 });
	});

	it('outputs the new watch as one item', async () => {
		const { output } = await route({
			...watch({ operation: 'create', contentType: 'movie', contentId: '603' }),
			responses: [{ statusCode: 201, body: { id: 'wa_4kq7', kind: 'watch' } }],
		});
		expect(output).toEqual([{ id: 'wa_4kq7', kind: 'watch' }]);
	});
});

describe('Watch: Create Many', () => {
	const two = [
		{ content_type: 'episode', content_id: 'ep_1', rating: 7 },
		{ content_type: 'episode', content_id: 'ep_2' },
	];

	it('sends the list from JSON text, and outputs one item per new watch', async () => {
		const { requests, output } = await route({
			...watch({ operation: 'createMany', items: JSON.stringify(two) }),
			responses: [{ statusCode: 201, body: { items: [{ id: 'wa_1' }, { id: 'wa_2' }], next_cursor: null } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('POST');
		expect(requests[0].path).toBe('/watches/batch');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toEqual({ items: two });
		expect(requests[0].headers['Idempotency-Key']).toBe(keyFor('watch.createMany'));
		expect(output).toEqual([{ id: 'wa_1' }, { id: 'wa_2' }]);
	});

	it('takes the list from an expression, with Run Mode and the include', async () => {
		const request = await routeOne({
			...watch({
				operation: 'createMany',
				items: '={{ $json.items }}',
				include: ['content'],
				additionalFields: { runMode: 'keep_stopped' },
			}),
			items: [{ items: two }],
			responses: [{ statusCode: 201, body: { items: [], next_cursor: null } }],
		});
		expect(request.qs).toEqual({ include: 'content' });
		expect(request.body).toEqual({ items: two, run_mode: 'keep_stopped' });
	});

	it('sends each entry date in UTC, read in the workflow time zone', async () => {
		const request = await routeOne({
			...watch({
				operation: 'createMany',
				items: JSON.stringify([
					{ content_type: 'episode', content_id: 'ep_1', watched_at: '2026-11-30T20:00:00' },
					{
						content_type: 'episode',
						content_id: 'ep_2',
						watched_at: '2026-11-30T21:00:00Z',
						watched_day_ends_at: '2026-11-30T23:59:59',
					},
				]),
			}),
			timezone: 'America/New_York',
			responses: [{ statusCode: 201, body: { items: [], next_cursor: null } }],
		});
		expect(request.body).toEqual({
			items: [
				{ content_type: 'episode', content_id: 'ep_1', watched_at: '2026-12-01T01:00:00Z' },
				{
					content_type: 'episode',
					content_id: 'ep_2',
					watched_at: '2026-11-30T21:00:00Z',
					watched_day_ends_at: '2026-12-01T04:59:59Z',
				},
			],
		});
	});

	it('sends a TMDB number read from a sheet as text', async () => {
		const request = await routeOne({
			...watch({ operation: 'createMany', items: '={{ $json.items }}' }),
			items: [{ items: [{ content_type: 'episode', content_id: 63056 }] }],
			responses: [{ statusCode: 201, body: { items: [], next_cursor: null } }],
		});
		expect(request.body).toEqual({ items: [{ content_type: 'episode', content_id: '63056' }] });
	});

	it('sends 200 entries', async () => {
		const request = await routeOne({
			...watch({ operation: 'createMany', items: JSON.stringify(episodes(200)) }),
			responses: [{ statusCode: 201, body: { items: [], next_cursor: null } }],
		});
		expect((request.body as { items: unknown[] }).items).toHaveLength(200);
	});

	it.each([
		['no entries', '[]', 'Items must hold 1 to 200 entries, and it holds 0'],
		['201 entries', JSON.stringify(episodes(201)), 'Items must hold 1 to 200 entries, and it holds 201'],
		['text that is not JSON', 'ep_1, ep_2', 'Items is not valid JSON'],
		['an entry that is not an object', '[{"content_type": "episode", "content_id": "ep_1"}, "ep_2"]', 'Items: entry 2 must be a JSON object'],
		['an entry with no content_id', '[{"content_type": "episode"}]', 'Items: entry 1 needs a content_id'],
		['an entry with no content_type', '[{"content_id": "ep_1"}]', 'Items: entry 1 needs a content_type'],
		[
			'an entry with its own run_mode',
			'[{"content_type": "episode", "content_id": "ep_1", "run_mode": "resume"}]',
			'Items: entry 1 cannot hold run_mode; set Run Mode under Additional Fields for the whole batch',
		],
		[
			'an entry date that is not a date',
			'[{"content_type": "episode", "content_id": "ep_1", "watched_at": "soon"}]',
			'Items: entry 1, watched_at: "soon" is not a date and time',
		],
	])('refuses %s before sending anything', async (_case, items, message) => {
		await expect(
			route({ ...watch({ operation: 'createMany', items }), responses: [] }),
		).rejects.toThrow(message);
	});

	it('sends the Idempotency Key option as the key', async () => {
		const request = await routeOne({
			...watch({
				operation: 'createMany',
				items: JSON.stringify(two),
				options: { idempotencyKey: 'season-2' },
			}),
			responses: [{ statusCode: 201, body: { items: [], next_cursor: null } }],
		});
		expect(request.headers['Idempotency-Key']).toBe(
			suppliedKey('season-2', 'node-1', 'watch.createMany'),
		);
	});

	// The refused items reach the message and the description
	// (test/errors.test.ts), and stay in the raw response.
	it('fails the node on a refused batch, naming the refused items', async () => {
		const error = await route({
			...watch({ operation: 'createMany', items: JSON.stringify(two) }),
			responses: [
				{
					statusCode: 422,
					body: {
						error: {
							code: 'batch_rejected',
							message:
								'Some items could not be logged, so nothing was. Fix the items `details.item_errors` names and send the batch again.',
							parameter: 'items',
							status: 422,
							request_id: 'req_1',
							doc_url: 'https://picaflick.app/docs/api/errors/batch_rejected',
							details: {
								item_errors: [{ index: 1, code: 'episode_not_found', message: 'No such episode.' }],
							},
						},
					},
				},
			],
		}).then(
			() => undefined,
			(thrown: unknown) =>
				thrown as { message: string; description?: string; context?: { data?: unknown } },
		);
		expect(error?.description).toBe(
			'Some items could not be logged, so nothing was. Fix the items `details.item_errors` names and send the batch again. items[1]: No such episode. (episode_not_found)',
		);
		expect(error?.message).toBe('The batch was refused: items[1] could not be logged');
		expect(JSON.stringify(error?.context?.data)).toContain('episode_not_found');
	});
});

describe('Watch: Delete', () => {
	it('deletes a watch and outputs { deleted: true }', async () => {
		const { requests, output } = await route({
			...watch({ operation: 'delete', watchId: 'wa_4kq7' }),
			responses: [{ statusCode: 204 }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('DELETE');
		expect(requests[0].path).toBe('/watches/wa_4kq7');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toBeUndefined();
		expect(requests[0].headers['Idempotency-Key']).toBeUndefined();
		expect(output).toEqual([{ deleted: true }]);
	});

	it('encodes an ID that has a slash in it', async () => {
		const request = await routeOne({
			...watch({ operation: 'delete', watchId: 'a/b' }),
			responses: [{ statusCode: 204 }],
		});
		expect(request.path).toBe('/watches/a%2Fb');
	});
});

describe('Watch: Get', () => {
	it('reads one watch by ID', async () => {
		const request = await routeOne(watch({ operation: 'get', watchId: 'wa_4kq7' }));
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/watches/wa_4kq7');
		expect(request.qs).toEqual({});
		expect(request.body).toBeUndefined();
	});

	it('sends the include, and outputs the watch as one item', async () => {
		const { requests, output } = await route({
			...watch({ operation: 'get', watchId: 'wa_4kq7', include: ['content'] }),
			responses: [{ body: { id: 'wa_4kq7', content: { title: 'The Matrix' } } }],
		});
		expect(requests[0].qs).toEqual({ include: 'content' });
		expect(output).toEqual([{ id: 'wa_4kq7', content: { title: 'The Matrix' } }]);
	});
});

describe('Watch: Get Many', () => {
	it("reads one page of the connected account's watches, up to the Limit", async () => {
		const { requests, output } = await route({
			...watch({ operation: 'getAll', limit: 2 }),
			responses: [{ body: { items: [{ id: 'wa_1' }, { id: 'wa_2' }], next_cursor: 'c2' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/users/me/watches');
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(output).toEqual([{ id: 'wa_1' }, { id: 'wa_2' }]);
	});

	it("reads another user's watches", async () => {
		const request = await routeOne({
			...watch({ operation: 'getAll', userId: 'us_0f3k1hdc' }),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.path).toBe('/users/us_0f3k1hdc/watches');
	});

	it('sends every filter, and the include', async () => {
		const request = await routeOne({
			...watch({
				operation: 'getAll',
				include: ['content'],
				filters: {
					contentId: ' ep_4kq7x2mp ',
					kind: 'skip',
					mediaTypes: ['movie', 'tv'],
					participantStatus: 'invited',
					sharedWith: ' us_2 ',
					showId: 'tvdb:121361',
				},
			}),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.qs).toEqual({
			limit: 50,
			include: 'content',
			content_id: 'ep_4kq7x2mp',
			kind: 'skip',
			media_type: 'movie,tv',
			participant_status: 'invited',
			shared_with: 'us_2',
			show_id: 'tvdb:121361',
		});
	});

	it('sends nothing for filters left empty', async () => {
		const request = await routeOne({
			...watch({
				operation: 'getAll',
				filters: { contentId: '', mediaTypes: [], sharedWith: '', showId: ' ' },
			}),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.qs).toEqual({ limit: 50 });
	});

	it('pages through every watch with Return All, keeping the filters', async () => {
		const { requests, output } = await route({
			...watch({ operation: 'getAll', returnAll: true, filters: { kind: 'watch' } }),
			responses: [
				{ body: { items: [{ id: 'wa_1' }], next_cursor: 'c2' } },
				{ body: { items: [{ id: 'wa_2' }], next_cursor: null } },
			],
		});
		expect(requests.map((r) => r.qs)).toEqual([
			{ kind: 'watch', limit: 100 },
			{ kind: 'watch', limit: 100, cursor: 'c2' },
		]);
		expect(output).toEqual([{ id: 'wa_1' }, { id: 'wa_2' }]);
	});
});

describe('Watch: Get Review Comments', () => {
	it("reads one page of the comments on the connected account's review", async () => {
		const { requests, output } = await route({
			...watch({ operation: 'getReviewComments', watchId: 'wa_4kq7', limit: 5 }),
			responses: [{ body: { items: [{ id: 'cm_1' }], next_cursor: 'c2' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/watches/wa_4kq7/participants/me/comments');
		expect(requests[0].qs).toEqual({ limit: 5 });
		expect(output).toEqual([{ id: 'cm_1' }]);
	});

	it("pages through every comment on another person's review with Return All", async () => {
		const { requests, output } = await route({
			...watch({ operation: 'getReviewComments', watchId: 'wa_4kq7', userId: 'us_2', returnAll: true }),
			responses: [
				{ body: { items: [{ id: 'cm_1' }], next_cursor: 'c2' } },
				{ body: { items: [{ id: 'cm_2' }], next_cursor: null } },
			],
		});
		expect(requests.map((r) => r.path)).toEqual([
			'/watches/wa_4kq7/participants/us_2/comments',
			'/watches/wa_4kq7/participants/us_2/comments',
		]);
		expect(requests.map((r) => r.qs)).toEqual([{ limit: 100 }, { limit: 100, cursor: 'c2' }]);
		expect(output).toEqual([{ id: 'cm_1' }, { id: 'cm_2' }]);
	});
});

describe.each([
	['markSeasonWatched', 'seasonId', 'se_4kq7x2mp', '/seasons/se_4kq7x2mp/mark-watched'],
	['markShowWatched', 'showId', 'tt0944947', '/shows/tt0944947/mark-watched'],
])('Watch: %s', (operation, idField, id, path) => {
	it('marks every aired episode watched, with no body and the default key', async () => {
		const request = await routeOne(watch({ operation, [idField]: id }));
		expect(request.method).toBe('POST');
		expect(request.path).toBe(path);
		expect(request.qs).toEqual({});
		expect(request.body).toBeUndefined();
		expect(request.headers['Idempotency-Key']).toBe(keyFor(`watch.${operation}`));
	});

	it('sends every additional field, and the include', async () => {
		const request = await routeOne({
			...watch({
				operation,
				[idField]: id,
				include: ['content'],
				additionalFields: {
					runMode: 'resume',
					watchedAt: '2026-11-30T20:00:00',
					watchedDayEndsAt: '2026-11-30T23:59:59',
					watchedWith: '={{ "us_1,us_2" }}',
				},
			}),
			timezone: 'America/New_York',
		});
		expect(request.qs).toEqual({ include: 'content' });
		expect(request.body).toEqual({
			run_mode: 'resume',
			watched_at: '2026-12-01T01:00:00Z',
			watched_day_ends_at: '2026-12-01T04:59:59Z',
			watched_with: ['us_1', 'us_2'],
		});
	});

	it('sends the Idempotency Key option as the key', async () => {
		const request = await routeOne(
			watch({ operation, [idField]: id, options: { idempotencyKey: 'row-3' } }),
		);
		expect(request.headers['Idempotency-Key']).toBe(suppliedKey('row-3', 'node-1', `watch.${operation}`));
	});

	it('outputs the whole answer as one item, even when nothing new was logged', async () => {
		const full = await route({
			...watch({ operation, [idField]: id }),
			responses: [{ body: { items: [{ id: 'wa_1' }, { id: 'wa_2' }], next_cursor: null } }],
		});
		expect(full.output).toEqual([{ items: [{ id: 'wa_1' }, { id: 'wa_2' }], next_cursor: null }]);
		const empty = await route({
			...watch({ operation, [idField]: id }),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(empty.output).toEqual([{ items: [], next_cursor: null }]);
	});
});

describe('Watch: Update', () => {
	it('changes the fields given, with no idempotency key', async () => {
		const request = await routeOne({
			...watch({
				operation: 'update',
				watchId: 'wa_4kq7',
				include: ['content'],
				updateFields: {
					containsSpoiler: false,
					rating: 9,
					review: 'Better the second time.',
					watchedAt: '2026-11-30T20:00:00',
					watchedDayEndsAt: '2026-11-30T23:59:59',
				},
			}),
			timezone: 'America/New_York',
		});
		expect(request.method).toBe('PATCH');
		expect(request.path).toBe('/watches/wa_4kq7');
		expect(request.qs).toEqual({ include: 'content' });
		expect(request.body).toEqual({
			contains_spoiler: false,
			rating: 9,
			review: 'Better the second time.',
			watched_at: '2026-12-01T01:00:00Z',
			watched_day_ends_at: '2026-12-01T04:59:59Z',
		});
		expect(request.headers['Idempotency-Key']).toBeUndefined();
	});

	// The API does not refuse clearing watched_at alone while a day end is
	// stored: a date write it gets with no watched_day_ends_at clears that too.
	it('clears only Watched At when only Watched At is picked', async () => {
		const request = await routeOne(
			watch({ operation: 'update', watchId: 'wa_4kq7', updateFields: { clearFields: ['watched_at'] } }),
		);
		expect(request.body).toEqual({ watched_at: null });
	});

	it.each([
		['no Update Fields', {}],
		['only empty values', { review: '', watchedAt: '', clearFields: [] }],
	])('refuses an Update with %s, before sending anything', async (_case, updateFields) => {
		await expect(
			route({ ...watch({ operation: 'update', watchId: 'wa_4kq7', updateFields }), responses: [] }),
		).rejects.toThrow('Pick at least one field to change or clear in Update Fields');
	});

	it('clears the fields picked in Clear Fields by sending null', async () => {
		const request = await routeOne(
			watch({
				operation: 'update',
				watchId: 'wa_4kq7',
				updateFields: {
					rating: 6,
					clearFields: ['review', 'watched_at', 'watched_day_ends_at'],
				},
			}),
		);
		expect(request.body).toEqual({
			rating: 6,
			review: null,
			watched_at: null,
			watched_day_ends_at: null,
		});
	});

	it('takes Clear Fields as comma-separated text from an expression', async () => {
		const request = await routeOne(
			watch({
				operation: 'update',
				watchId: 'wa_4kq7',
				updateFields: { clearFields: '={{ "rating, review" }}' },
			}),
		);
		expect(request.body).toEqual({ rating: null, review: null });
	});

	// The API refuses contains_spoiler: null; the flag is set to false instead.
	it('refuses to clear Contains Spoiler, before sending anything', async () => {
		await expect(
			route({
				...watch({
					operation: 'update',
					watchId: 'wa_4kq7',
					updateFields: { clearFields: '={{ "contains_spoiler" }}' },
				}),
				responses: [],
			}),
		).rejects.toThrow('Clear Fields cannot clear contains_spoiler');
	});

	it('refuses a field that is both set and cleared, before sending anything', async () => {
		await expect(
			route({
				...watch({
					operation: 'update',
					watchId: 'wa_4kq7',
					updateFields: { rating: 6, clearFields: ['rating'] },
				}),
				responses: [],
			}),
		).rejects.toThrow('Rating is both set and cleared; pick one');
	});

	it('refuses a Clear Fields entry it does not know, before sending anything', async () => {
		await expect(
			route({
				...watch({
					operation: 'update',
					watchId: 'wa_4kq7',
					updateFields: { clearFields: '={{ "kind" }}' },
				}),
				responses: [],
			}),
		).rejects.toThrow('Clear Fields cannot clear kind');
	});

	it('outputs the changed watch as one item', async () => {
		const { output } = await route({
			...watch({ operation: 'update', watchId: 'wa_4kq7', updateFields: { rating: 9 } }),
			responses: [{ body: { id: 'wa_4kq7' } }],
		});
		expect(output).toEqual([{ id: 'wa_4kq7' }]);
	});
});

describe('Watch: field order', () => {
	it.each(['create', 'createMany', 'markSeasonWatched', 'markShowWatched', 'getAll', 'update'])(
		'%s shows its collections last',
		(operation) => {
			const types = propertiesFor('watch', operation).map((property) => property.type);
			const firstCollection = types.indexOf('collection');
			expect(firstCollection).toBeGreaterThan(-1);
			expect(types.slice(firstCollection).every((type) => type === 'collection')).toBe(true);
		},
	);
});
