/**
 * n8n's naming rules, checked over every resource. The lint plugin checks
 * literal descriptions only, and ours are built by shared/fields.ts, so these
 * tests stand in for it.
 */
import { describe, expect, it } from 'vitest';
import type { INodePropertyOptions } from 'n8n-workflow';
import { resources } from '../nodes/Picaflick/resources';
import { operations } from '../nodes/Picaflick/shared/operations';
import { nodeProperties, operationOptionFor } from './support/description';
import {
	STANDARD_OPERATION_NAMES,
	isSentenceCase,
	normalizedWords,
	periodProblem,
	repeatsResource,
} from './support/naming';

const resourceOption = nodeProperties.find((p) => p.name === 'resource');

describe('the Resource option', () => {
	// Ordered by common use, not by name, since n8n's actions panel groups by it.
	it('lists all 14 resources in the order people use them, with Movie as default', () => {
		expect(resourceOption?.options?.map((o) => o.name)).toEqual([
			'Movie',
			'Show',
			'Watch',
			'Watchlist',
			'Catalog',
			'List',
			'List Item',
			'Show Progress',
			'Season',
			'Episode',
			'Person',
			'User',
			'Settings',
			'Streaming Service',
		]);
		expect(resourceOption?.default).toBe('movie');
		expect(resourceOption?.default).toBe(resources[0].value);
	});
});

describe('operation rows', () => {
	it('exist', () => {
		expect(operations.length).toBeGreaterThan(0);
	});

	it.each(operations.map((row) => [`${row.resource} ${row.value}`, row] as const))(
		'%s follows the naming rules',
		(_label, row) => {
			expect(repeatsResource(row.name, row.resourceName), 'the name repeats the resource').toBe(false);
			for (const [value, names] of STANDARD_OPERATION_NAMES) {
				if (row.value === value) expect(names, 'the standard name for this value').toContain(row.name);
				if (names.includes(row.name)) expect(row.value, `the value for ${row.name}`).toBe(value);
			}
			if (row.value === 'getAll') {
				expect(row.action).toMatch(/^Get many /);
				expect(row.description).toMatch(/\bmany\b/);
				expect(row.description).not.toMatch(/\ball\b/);
			}
			if (row.value === 'upsert') {
				expect(row.action).toMatch(/^Create or update /);
				expect(row.description).toMatch(/^Create a new .+, or update the current one if it already exists \(upsert\)$/);
			}
			expect(isSentenceCase(row.action), `"${row.action}" is not sentence case`).toBe(true);
			expect(row.description.length).toBeGreaterThan(0);
			expect(periodProblem(row.description), row.description).toBeUndefined();
			const resourceWords = normalizedWords(row.resourceName).join(' ');
			expect(
				normalizedWords(row.description).join(' '),
				`the description names the ${row.resourceName.toLowerCase()}`,
			).toContain(resourceWords);
			for (const text of [row.name, row.action, row.description]) {
				expect(text).not.toContain('\u2014');
				expect(text).not.toContain('`');
			}
		},
	);
});

describe('the naming rules themselves', () => {
	it('flag a name that is only a verb and the resource, as n8n does', () => {
		expect(repeatsResource('Get Watch', 'Watch')).toBe(true);
		expect(repeatsResource('Get Many Watches', 'Watch')).toBe(true);
		expect(repeatsResource('Watch', 'Watch')).toBe(true);
		expect(repeatsResource('Create or Update Streaming Service', 'Streaming Service')).toBe(true);
	});

	it('pass a name for another object that holds the resource name', () => {
		expect(repeatsResource('Mark Season Watched', 'Watch')).toBe(false);
		expect(repeatsResource('Mark Show Watched', 'Watch')).toBe(false);
		expect(repeatsResource('Get Review Comments', 'Watch')).toBe(false);
		expect(repeatsResource('Get Season', 'Show')).toBe(false);
	});

	it('check every word of an action for sentence case', () => {
		expect(isSentenceCase("Get a person's credits")).toBe(true);
		expect(isSentenceCase('Look up an IMDb or TMDB ID')).toBe(true);
		expect(isSentenceCase('get a person')).toBe(false);
		expect(isSentenceCase('Get a Person')).toBe(false);
		expect(isSentenceCase('Get a person by Name')).toBe(false);
	});

	it("follow n8n's period rule for descriptions", () => {
		expect(periodProblem('Get a person')).toBeUndefined();
		expect(periodProblem('Get a person.')).toBe('one sentence ends with a period');
		expect(periodProblem('Get a person. Then more.')).toBeUndefined();
		expect(periodProblem('Get a person. Then more')).toBe('several sentences need a final period');
		expect(periodProblem('A code, e.g. US')).toBeUndefined();
	});
});

describe.each(resources.filter((r) => r.operations.length).map((r) => [r.name, r] as const))(
	'%s',
	(_name, resource) => {
		it('has one Operation option entry per row, sorted by name (Catalog: by common use)', () => {
			const option = operationOptionFor(resource.value);
			const entries = (option?.options ?? []) as INodePropertyOptions[];
			expect(entries.map((e) => e.value).sort()).toEqual(
				resource.operations.map((r) => r.value).sort(),
			);
			const names = entries.map((e) => e.name);
			// Catalog keeps Search, the common one, then Look Up ID and Get Genres,
			// pinned in test/resources/catalog.test.ts and test/descriptions.test.ts.
			if (resource.value === 'catalog') expect(names).toEqual(['Search', 'Look Up ID', 'Get Genres']);
			else expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
			expect(entries.map((e) => e.value)).toContain(option?.default);
		});

		it('shows every field only for its own resource', () => {
			for (const property of resource.properties) {
				expect(property.displayOptions?.show?.resource, property.name).toEqual([resource.value]);
			}
		});
	},
);
