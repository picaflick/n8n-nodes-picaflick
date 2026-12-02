/**
 * No description writes `$parameter` into a request URL except through
 * `pathParam` / `pathValue` (shared/fields.ts), so how an id field becomes a
 * path segment (trimmed, a picaflick.app link read as its id) is written in
 * those two alone. A two-route URL may
 * compare a parameter (`parameterIs`, or `$parameter["owner"] === "me"`) to
 * pick its path.
 */
import { describe, expect, it } from 'vitest';
import type { INodeProperties } from 'n8n-workflow';
import { parameterIs, pathValue } from '../nodes/Picaflick/shared/fields';
import { nodeProperties, walk } from './support/description';

const [before, after] = pathValue('NAME').split('NAME');
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PATH_VALUE = new RegExp(`${escape(before)}[A-Za-z0-9_]+${escape(after)}`, 'g');
const COMPARISON = /\$parameter\["[A-Za-z0-9_]+"\]\s*[!=]==?/g;
const [isBefore, isAfter] = parameterIs('NAME', 'VALUE').split('NAME');
const PARAMETER_IS = new RegExp(`${escape(isBefore)}[A-Za-z0-9_]+${escape(isAfter).replace('VALUE', '[^"]*')}`, 'g');

function urlProblems(properties: INodeProperties[]): string[] {
	const problems: string[] = [];
	for (const entry of walk(properties)) {
		const routing = 'routing' in entry ? entry.routing : undefined;
		for (const key of ['url', 'baseURL'] as const) {
			const url = routing?.request?.[key];
			if (typeof url !== 'string') continue;
			if (url.replace(PATH_VALUE, '').replace(PARAMETER_IS, '').replace(COMPARISON, '').includes('$parameter')) {
				problems.push(`${'value' in entry ? String(entry.value) : entry.name}: ${url}`);
			}
		}
	}
	return problems;
}

describe('request URLs', () => {
	it('take ids only through pathParam and pathValue', () => {
		expect(urlProblems(nodeProperties)).toEqual([]);
	});

	it('the check catches a $parameter written into a URL by hand', () => {
		const bad: INodeProperties = {
			displayName: 'Operation',
			name: 'operation',
			type: 'options',
			default: 'get',
			options: [
				{
					name: 'Get',
					value: 'get',
					routing: { request: { url: '=/people/{{ $parameter["personId"] }}' } },
				},
				{
					name: 'Get User',
					value: 'getUser',
					routing: {
						request: {
							url: `={{ $parameter["userId"] === "me" ? "/users/me" : "/users/" + ${pathValue('userId')} }}`,
						},
					},
				},
				{
					name: 'Get Other',
					value: 'getOther',
					routing: {
						request: { url: '={{ $parameter["userId"] === "me" ? "/users/me" : "/users/" + $parameter["userId"] }}' },
					},
				},
				{
					name: 'Get Credits',
					value: 'getCredits',
					routing: { request: { url: `=/people/{{ ${pathValue('personId')} }}/credits` } },
				},
			],
		};
		expect(urlProblems([bad])).toEqual([
			'get: =/people/{{ $parameter["personId"] }}',
			'getOther: ={{ $parameter["userId"] === "me" ? "/users/me" : "/users/" + $parameter["userId"] }}',
		]);
	});
});
