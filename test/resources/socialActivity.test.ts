import { describe, expect, it } from 'vitest';
import type { INodeProperties } from 'n8n-workflow';
import { route, routeOne } from '../harness';
import { resources } from '../../nodes/Picaflick/resources';
import { eventTypesDescription } from '../../nodes/Picaflick/shared/socialActivity';

const page = (items: unknown[], next_cursor: string | null = null) => ({ body: { items, next_cursor } });

const CASES = [
	{ resource: 'movie', field: 'movieId', id: 'mo_4kq7x2mp', path: '/movies/mo_4kq7x2mp/social-activity' },
	{ resource: 'show', field: 'showId', id: 'sh_4kq7x2mp', path: '/shows/sh_4kq7x2mp/social-activity' },
	{ resource: 'season', field: 'seasonId', id: 'se_4kq7x2mp', path: '/seasons/se_4kq7x2mp/social-activity' },
	{ resource: 'episode', field: 'episodeId', id: 'ep_4kq7x2mp', path: '/episodes/ep_4kq7x2mp/social-activity' },
];

function field(resource: string, name: string): INodeProperties | undefined {
	return resources
		.find((entry) => entry.value === resource)
		?.properties.find(
			(property) =>
				property.name === name &&
				(property.displayOptions?.show?.operation as string[] | undefined)?.includes('getSocialActivity'),
		);
}

describe('Get Social Activity', () => {
	it.each(CASES)('$resource: reads one page up to the Limit, one item per event', async ({ resource, field: name, id, path }) => {
		const events = [
			{ type: 'watch', id: 'wa_0001', occurred_at: '2026-12-01T20:00:00Z' },
			{ type: 'watchlist_add', id: 'wl_0002', occurred_at: '2026-11-30T20:00:00Z' },
		];
		const { requests, output } = await route({
			parameters: { resource, operation: 'getSocialActivity', [name]: id, limit: 2 },
			responses: [page(events, 'c2')],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe(path);
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(output).toEqual(events);
	});

	it('sends the filters and the include groups picked', async () => {
		const request = await routeOne({
			parameters: {
				resource: 'movie',
				operation: 'getSocialActivity',
				movieId: 'mo_1',
				filters: { type: ['watch', 'list_add'], from: 'me' },
				options: { include: ['user', 'reactions'] },
			},
			responses: [page([])],
		});
		expect(request.qs).toEqual({ limit: 50, type: 'watch,list_add', from: 'me', include: 'user,reactions' });
	});

	it('pages through every event with Return All', async () => {
		const { requests, output } = await route({
			parameters: { resource: 'show', operation: 'getSocialActivity', showId: 'sh_1', returnAll: true },
			responses: [page([{ id: 'a' }], 'c2'), page([{ id: 'b' }])],
		});
		expect(requests.map((request) => request.qs)).toEqual([{ limit: 100 }, { limit: 100, cursor: 'c2' }]);
		expect(output).toEqual([{ id: 'a' }, { id: 'b' }]);
	});

	it("leaves out the page's own include groups, which never reach an item", () => {
		for (const { resource } of CASES) {
			const options = field(resource, 'options');
			const include = (options?.options ?? []).find((option) => (option as INodeProperties).name === 'include') as
				| INodeProperties
				| undefined;
			const values = (include?.options ?? []).map((option) => (option as { value: string }).value);
			expect(values, resource).not.toContain('my_latest_watch');
			expect(values, resource).not.toContain('people_count');
			expect(values, resource).toContain('user');
		}
	});

	it('names in Event Types only the kinds each resource offers', () => {
		const typeHelp = (resource: string) =>
			String(
				(field(resource, 'filters')?.options as INodeProperties[] | undefined)?.find((option) => option.name === 'type')
					?.description,
			);
		expect(typeHelp('movie')).toMatch(/(^|[ ,])list_add[ ,]/);
		expect(typeHelp('show')).not.toMatch(/(^|[ ,])list_add[ ,]/);
		expect(typeHelp('show')).toContain('watchlist:read');
		expect(typeHelp('season')).toBe('Only these kinds of event. From an expression, give watch.');
	});

	it('writes the Event Types help in plain sentences', () => {
		expect(eventTypesDescription(['watch', 'list_add'])).toBe(
			'Only these kinds of event. From an expression, give list_add, watch, or both, separated by commas. Left empty, every kind. List adds need lists:read.',
		);
	});
});
