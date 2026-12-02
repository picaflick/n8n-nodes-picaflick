import { describe, expect, it } from 'vitest';
import { route, routeOne } from '../harness';
import { catalogResource } from '../../nodes/Picaflick/resources/catalog';

const catalog = (parameters: Record<string, unknown>) => ({
	parameters: { resource: 'catalog', ...parameters },
});

describe('Catalog: the Operation option', () => {
	// Search before Look Up ID, by common use.
	it('lists Search first, then Look Up ID, with Search as default', () => {
		const operation = catalogResource.properties.find((property) => property.name === 'operation');
		expect(operation?.options?.map((option) => option.name)).toEqual(['Search', 'Look Up ID']);
		expect(operation?.default).toBe('search');
	});
});

describe('Catalog: Search', () => {
	it('reads one page, up to the Limit, as one item per result', async () => {
		const { requests, output } = await route({
			...catalog({ operation: 'search', query: 'The Matrix', limit: 2 }),
			responses: [{ body: { items: [{ id: 'mo_1' }, { id: 'pe_1' }], next_cursor: 'c2' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/search');
		expect(requests[0].qs).toEqual({ query: 'The Matrix', limit: 2 });
		expect(requests[0].body).toBeUndefined();
		expect(output).toEqual([{ id: 'mo_1' }, { id: 'pe_1' }]);
	});

	it('trims the search text', async () => {
		const request = await routeOne({
			...catalog({ operation: 'search', query: '  Matrix ' }),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.qs).toEqual({ query: 'Matrix', limit: 50 });
	});

	it('takes the search text from the input item', async () => {
		const request = await routeOne({
			...catalog({ operation: 'search', query: '={{ $json.title }}' }),
			items: [{ title: 'Heat' }],
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.qs).toEqual({ query: 'Heat', limit: 50 });
	});

	it('sends the media types picked as one list', async () => {
		const request = await routeOne({
			...catalog({ operation: 'search', query: 'Matrix', filters: { mediaTypes: ['movie', 'person'] } }),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.qs).toEqual({ query: 'Matrix', limit: 50, media_type: 'movie,person' });
	});

	it('takes media types as comma-separated text from an expression', async () => {
		const request = await routeOne({
			...catalog({ operation: 'search', query: 'Matrix', filters: { mediaTypes: '={{ "tv, movie" }}' } }),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.qs).toEqual({ query: 'Matrix', limit: 50, media_type: 'tv,movie' });
	});

	it('sends a Limit of 50, the most search allows, as limit=50', async () => {
		const { requests, output } = await route({
			...catalog({ operation: 'search', query: 'Matrix', returnAll: false, limit: 50 }),
			responses: [{ body: { items: [{ id: 'mo_1' }], next_cursor: 'c2' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].qs).toEqual({ query: 'Matrix', limit: 50 });
		expect(requests[0].url).toMatch(/\/search$/);
		expect(output).toEqual([{ id: 'mo_1' }]);
	});

	it('pages through every result with Return All, 50 at a time, keeping the filters', async () => {
		const { requests, output } = await route({
			...catalog({
				operation: 'search',
				query: 'Matrix',
				returnAll: true,
				filters: { mediaTypes: ['movie'] },
			}),
			responses: [
				{ body: { items: [{ id: 'mo_1' }], next_cursor: 'c2' } },
				{ body: { items: [{ id: 'mo_2' }], next_cursor: null } },
			],
		});
		expect(requests.map((r) => r.qs)).toEqual([
			{ query: 'Matrix', media_type: 'movie', limit: 50 },
			{ query: 'Matrix', media_type: 'movie', limit: 50, cursor: 'c2' },
		]);
		expect(requests.every((r) => r.path === '/search')).toBe(true);
		expect(output).toEqual([{ id: 'mo_1' }, { id: 'mo_2' }]);
	});

	it('is the default operation of the resource', async () => {
		const request = await routeOne({
			...catalog({ query: 'Matrix' }),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.path).toBe('/search');
	});
});

describe('Catalog: Look Up ID', () => {
	it('looks up an IMDb ID with no kind', async () => {
		const request = await routeOne(catalog({ operation: 'lookUpId', id: 'tt0133093' }));
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/ids/tt0133093');
		expect(request.qs).toEqual({});
		expect(request.body).toBeUndefined();
	});

	it('sends the kind picked, which a TMDB number needs', async () => {
		const request = await routeOne(catalog({ operation: 'lookUpId', id: 'tmdb:603', options: { kind: 'movie' } }));
		expect(request.path).toBe('/ids/tmdb%3A603');
		expect(request.qs).toEqual({ kind: 'movie' });
	});

	it('sends no kind when Options has none', async () => {
		const request = await routeOne(catalog({ operation: 'lookUpId', id: 'sh_4kq7x2mp', options: {} }));
		expect(request.qs).toEqual({});
	});

	it('sends the external IDs include when picked', async () => {
		const request = await routeOne(
			catalog({ operation: 'lookUpId', id: 'nm0000206', include: ['external_ids'], options: { kind: 'person' } }),
		);
		expect(request.qs).toEqual({ kind: 'person', include: 'external_ids' });
	});

	it('takes the ID from the input item', async () => {
		const request = await routeOne({
			...catalog({ operation: 'lookUpId', id: '={{ $json.imdb }}' }),
			items: [{ imdb: 'tt0133093' }],
		});
		expect(request.path).toBe('/ids/tt0133093');
	});

	it('encodes an ID that has a slash in it', async () => {
		const request = await routeOne(catalog({ operation: 'lookUpId', id: 'a/b' }));
		expect(request.path).toBe('/ids/a%2Fb');
	});

	it('outputs the answer as one item', async () => {
		const answer = { kind: 'movie', id: 'mo_4kq7x2mp' };
		const { output } = await route({
			...catalog({ operation: 'lookUpId', id: 'tt0133093' }),
			responses: [{ body: answer }],
		});
		expect(output).toEqual([answer]);
	});
});
