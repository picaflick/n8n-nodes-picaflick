/**
 * Rarely needed fields sit in a collapsed collection, out of the way:
 * Updated Since in Filters, Catalog Look Up ID's Kind in Options, and Include
 * in Options on the secondary list reads. Each still sends exactly what it
 * sent as a field of its own, and nothing when it is left unset.
 */
import { describe, expect, it } from 'vitest';
import type { INodeProperties } from 'n8n-workflow';
import { route, routeOne } from './harness';
import { resources } from '../nodes/Picaflick/resources';
import { INCLUDES } from '../nodes/Picaflick/generated/enums';

/** The secondary list reads, whose Include sits in Options. */
const SECONDARY_READS = [
	'getCredits',
	'getImages',
	'getVideos',
	'getSimilar',
	'getReviewActivity',
	'getSocialActivity',
	'getEpisodes',
];

const ID_PARAMETER: Record<string, string> = {
	movie: 'movieId',
	show: 'showId',
	season: 'seasonId',
	episode: 'episodeId',
	person: 'personId',
};

const secondary = resources.flatMap((resource) =>
	resource.operations
		.filter((row) => SECONDARY_READS.includes(row.value))
		.map((row) => ({ resource: resource.value, row, label: `${resource.name} ${row.name}` })),
);

function shownFor(resource: string, operation: string): INodeProperties[] {
	const module = resources.find((entry) => entry.value === resource);
	return (module?.properties ?? []).filter((property) =>
		(property.displayOptions?.show?.operation as string[] | undefined)?.includes(operation),
	);
}

const page = { body: { items: [], next_cursor: null } };

describe('Include sits in Options on the secondary list reads', () => {
	it('covers every secondary list read', () => {
		expect(secondary.map(({ label }) => label).sort()).toEqual([
			'Episode Get Review Activity',
			'Episode Get Social Activity',
			'Movie Get Credits',
			'Movie Get Images',
			'Movie Get Review Activity',
			'Movie Get Similar',
			'Movie Get Social Activity',
			'Movie Get Videos',
			'Person Get Credits',
			'Season Get Review Activity',
			'Season Get Social Activity',
			'Show Get Credits',
			'Show Get Episodes',
			'Show Get Images',
			'Show Get Review Activity',
			'Show Get Similar',
			'Show Get Social Activity',
			'Show Get Videos',
		]);
	});

	it.each(secondary)('$label: in Options, not top level', ({ resource, row }) => {
		const shown = shownFor(resource, row.value);
		expect(shown.map((property) => property.name)).not.toContain('include');
		const options = shown.find((property) => property.name === 'options');
		expect((options?.options ?? []).map((option) => (option as INodeProperties).name)).toContain('include');
	});

	it.each(secondary)('$label: sends the groups picked as one include, and none when unset', async ({ resource, row }) => {
		// The groups offered: a page-level group the node leaves out (Get Social
		// Activity's my_latest_watch) is not among them.
		const include = (shownFor(resource, row.value).find((property) => property.name === 'options')?.options ?? []).find(
			(option) => (option as INodeProperties).name === 'include',
		) as INodeProperties | undefined;
		const values = (include?.options ?? []).map((option) => String((option as { value: unknown }).value));
		expect(values.length).toBeGreaterThan(0);
		expect(values.every((value) => INCLUDES[`${row.routes[0].method} ${row.routes[0].path}`].some((o) => o.value === value))).toBe(true);
		const picked = values.slice(0, 2);
		const id = { [ID_PARAMETER[resource]]: 'x_1' };
		const withInclude = await routeOne({
			parameters: { resource, operation: row.value, ...id, options: { include: picked } },
			responses: [page],
		});
		expect(withInclude.qs.include).toBe(picked.join(','));
		for (const options of [{}, { include: [] }]) {
			const without = await routeOne({ parameters: { resource, operation: row.value, ...id, options }, responses: [page] });
			expect(without.qs).not.toHaveProperty('include');
		}
	});

	it('stays a field of its own on every other operation that takes it', () => {
		for (const resource of resources) {
			for (const row of resource.operations) {
				if (SECONDARY_READS.includes(row.value)) continue;
				const options = shownFor(resource.value, row.value).find((property) => property.name === 'options');
				expect((options?.options ?? []).map((option) => (option as INodeProperties).name)).not.toContain('include');
			}
		}
	});
});

describe('Updated Since sits in Filters', () => {
	it.each([
		['show', 'getEpisodes', { showId: '1399' }],
		['watchlist', 'getAll', {}],
	] as const)('%s %s: sent in UTC on every page, and not when unset', async (resource, operation, id) => {
		const { requests } = await route({
			parameters: { resource, operation, ...id, returnAll: true, filters: { updatedSince: '2026-11-30T12:00:00' } },
			timezone: 'Europe/Berlin',
			responses: [{ body: { items: [{ id: 1 }], next_cursor: 'c2' } }, page],
		});
		expect(requests.map((request) => request.qs.updated_since)).toEqual(['2026-11-30T11:00:00Z', '2026-11-30T11:00:00Z']);
		expect(shownFor(resource, operation).map((property) => property.name)).not.toContain('updatedSince');
		const without = await routeOne({ parameters: { resource, operation, ...id, filters: {} }, responses: [page] });
		expect(without.qs).not.toHaveProperty('updated_since');
	});
});

describe('Catalog Look Up ID: Kind sits in Options', () => {
	it('sends the kind picked, and none when unset', async () => {
		const picked = await routeOne({
			parameters: { resource: 'catalog', operation: 'lookUpId', id: 'tmdb:603', options: { kind: 'movie' } },
		});
		expect(picked.qs).toEqual({ kind: 'movie' });
		const unset = await routeOne({ parameters: { resource: 'catalog', operation: 'lookUpId', id: 'tmdb:603', options: {} } });
		expect(unset.qs).toEqual({});
		expect(shownFor('catalog', 'lookUpId').map((property) => property.name)).not.toContain('kind');
	});
});
