/**
 * Rules the node enforces by hand that the spec also states. The spec's
 * descriptions are prose, so the node keeps its own copy of each rule; these
 * tests fail when the spec's version of a rule moves and the copy does not.
 */
import { describe, expect, it } from 'vitest';
import { MAX_SHARED_FRIENDS } from '../nodes/Picaflick/resources/watchlist/sharedFriends';
import { EXCLUSIVE_QUERY } from './support/requests';
import { specOperation, specQueryParameters, type SpecParameter } from './support/spec';

function parameter(method: string, path: string, name: string): SpecParameter {
	const found = specOperation(method, path)?.parameters?.find((candidate) => candidate.name === name);
	if (!found) throw new Error(`${method} ${path} has no parameter ${name}`);
	return found;
}

describe('the hand-written rules the spec states', () => {
	it("cap Get Shared's friends at the spec's most user ids", () => {
		expect(parameter('GET', '/watchlists/shared', 'user_ids').schema?.maxItems).toBe(MAX_SHARED_FRIENDS);
	});

	it('refuse together only the query parameters the spec says cannot be sent together', () => {
		for (const [route, rules] of Object.entries(EXCLUSIVE_QUERY)) {
			const [method, path] = route.split(' ');
			const query = specQueryParameters(specOperation(method, path)!);
			for (const { parameter: name, refuses } of rules) {
				for (const other of refuses) {
					expect(query.get(other)?.description, `${route} ${other}`).toContain(`Can't be sent with \`${name}\``);
				}
			}
		}
	});

	it("take a movie or a show on the watchlist's paths, as the spec says", () => {
		for (const [method, path] of [
			['PUT', '/users/{user_id}/watchlist/{content_id}'],
			['DELETE', '/users/{user_id}/watchlist/{content_id}'],
			['POST', '/users/{user_id}/watchlist/{content_id}/restore'],
		]) {
			expect(parameter(method, path, 'content_id').description, `${method} ${path}`).toContain(
				'takes a movie or a show id',
			);
		}
	});
});
