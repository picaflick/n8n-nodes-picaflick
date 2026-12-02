/**
 * The spec contract: every operation row matches the pinned spec
 * (`spec/v1-public.json`): each route exists with its method and scope, every
 * query parameter the operation sends exists on it, a paging operation's Limit
 * stops at the spec's maximum, and a keyed operation's route takes an
 * Idempotency-Key. `npm run spec:pull` refreshes the spec; the weekly
 * live-spec workflow runs this file against the live one.
 */
import { describe, expect, it } from 'vitest';
import { resources } from '../nodes/Picaflick/resources';
import { operations } from '../nodes/Picaflick/shared/operations';
import { contractProblems, outputProblems } from './support/contract';

describe('the spec contract', () => {
	it('reads every row of every resource, each once, with its resource', () => {
		const expected = resources.flatMap((resource) =>
			resource.operations.map((row) => `${resource.value} ${resource.name} ${row.value}`),
		);
		const read = operations.map((row) => `${row.resource} ${row.resourceName} ${row.value}`);
		expect(read).toEqual(expected);
		expect(new Set(read).size).toBe(read.length);
		expect(read).toContain('person Person getCredits');
		expect(read).toContain('streamingService Streaming Service getAll');
	});

	it.each(operations.map((row) => [`${row.resource} ${row.value}`, row] as const))(
		'%s matches the spec',
		(_label, row) => {
			expect(contractProblems(row)).toEqual([]);
		},
	);

	it.each(operations.map((row) => [`${row.resource} ${row.value}`, row] as const))(
		'%s turns its answer into items the way its route needs',
		(_label, row) => {
			expect(outputProblems(row)).toEqual([]);
		},
	);
});
