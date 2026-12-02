import { describe, expect, it } from 'vitest';
import { route, routeOne } from '../harness';

const person = (parameters: Record<string, unknown>) => ({
	parameters: { resource: 'person', ...parameters },
});

describe('Person: Get', () => {
	it('reads one person by ID', async () => {
		const request = await routeOne(person({ operation: 'get', personId: 'pe_4kq7x2mp' }));
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/people/pe_4kq7x2mp');
		expect(request.qs).toEqual({});
		expect(request.body).toBeUndefined();
	});

	it('takes an IMDb ID from the input item', async () => {
		const request = await routeOne({
			...person({ operation: 'get', personId: '={{ $json.imdb }}' }),
			items: [{ imdb: 'nm0000206' }],
		});
		expect(request.path).toBe('/people/nm0000206');
	});

	it('encodes an ID that has a slash in it', async () => {
		const request = await routeOne(person({ operation: 'get', personId: 'a/b' }));
		expect(request.path).toBe('/people/a%2Fb');
	});

	it('sends the includes picked as one list', async () => {
		const request = await routeOne(
			person({ operation: 'get', personId: '6384', include: ['biography', 'external_ids'] }),
		);
		expect(request.qs).toEqual({ include: 'biography,external_ids' });
	});

	it('outputs the person as one item', async () => {
		const { output } = await route({
			...person({ operation: 'get', personId: '6384' }),
			responses: [{ body: { id: 'pe_4kq7x2mp', name: 'Keanu Reeves' } }],
		});
		expect(output).toEqual([{ id: 'pe_4kq7x2mp', name: 'Keanu Reeves' }]);
	});
});

describe('Person: Get Credits', () => {
	it('reads one page, up to the Limit, as one item per credit', async () => {
		const { requests, output } = await route({
			...person({ operation: 'getCredits', personId: 'pe_4kq7x2mp', limit: 2 }),
			responses: [{ body: { items: [{ id: 'mo_1' }, { id: 'mo_2' }], next_cursor: 'c2' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/people/pe_4kq7x2mp/credits');
		expect(requests[0].qs).toEqual({ limit: 2, sort: '-popularity' });
		expect(output).toEqual([{ id: 'mo_1' }, { id: 'mo_2' }]);
	});

	it('sends every filter, and Sort', async () => {
		const request = await routeOne({
			...person({
				operation: 'getCredits',
				personId: '6384',
				options: { include: ['content'] },
				filters: {
					creditType: 'crew',
					department: ' Directing ',
					mediaTypes: ['movie', 'tv'],
				},
				sort: '-release_date',
			}),
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(request.qs).toEqual({
			limit: 50,
			include: 'content',
			credit_type: 'crew',
			department: 'Directing',
			media_type: 'movie,tv',
			sort: '-release_date',
		});
	});

	it('pages through every credit with Return All, keeping the filters', async () => {
		const { requests, output } = await route({
			...person({
				operation: 'getCredits',
				personId: '6384',
				returnAll: true,
				filters: { creditType: 'cast' },
			}),
			responses: [
				{ body: { items: [{ id: 'mo_1' }], next_cursor: 'c2' } },
				{ body: { items: [{ id: 'sh_1' }], next_cursor: null } },
			],
		});
		expect(requests.map((r) => r.qs)).toEqual([
			{ credit_type: 'cast', sort: '-popularity', limit: 100 },
			{ credit_type: 'cast', sort: '-popularity', limit: 100, cursor: 'c2' },
		]);
		expect(output).toEqual([{ id: 'mo_1' }, { id: 'sh_1' }]);
	});
});
