/** The shared list values, run inside n8n: commaListValue (with and without lowercase) and bodyListValue. */
import { describe, expect, it } from 'vitest';
import type { INodeType } from 'n8n-workflow';
import { bodyListValue, commaListValue, operationOption, showFor } from '../nodes/Picaflick/shared/fields';
import type { OperationRow } from '../nodes/Picaflick/shared/operations';
import { route } from './harness';

const rows: OperationRow[] = [
	{
		value: 'getImages',
		name: 'Get Images',
		action: "Get a movie's images",
		description: 'Get the images of a movie',
		routes: [{ method: 'GET', path: '/movies/{movie_id}/images', scope: 'catalog:read' }],
	},
	{
		value: 'markShowWatched',
		name: 'Mark Show Watched',
		action: 'Mark a show watched',
		description: 'Mark a show watched',
		routes: [{ method: 'POST', path: '/shows/{show_id}/mark-watched', scope: 'watches:write' }],
	},
];

const node: INodeType = {
	description: {
		displayName: 'Lists',
		name: 'lists',
		group: ['input'],
		version: 1,
		description: 'List values',
		defaults: { name: 'Lists' },
		inputs: ['main'],
		outputs: ['main'],
		requestDefaults: { baseURL: 'https://picaflick.app/api/v1' },
		properties: [
			{ displayName: 'Resource', name: 'resource', type: 'options', options: [{ name: 'Test', value: 'test' }], default: 'test' },
			operationOption('test', rows, {
				getImages: { request: { method: 'GET', url: '/movies/mo_1/images' } },
				markShowWatched: { request: { method: 'POST', url: '/shows/sh_1/mark-watched' } },
			}),
			{
				displayName: 'Languages',
				name: 'languages',
				type: 'string',
				default: '',
				displayOptions: showFor({ resource: 'test', operations: ['getImages'] }),
				routing: { send: { type: 'query', property: 'language', value: commaListValue({ lowercase: true }) } },
			},
			{
				displayName: 'Image Types',
				name: 'imageTypes',
				type: 'string',
				default: '',
				displayOptions: showFor({ resource: 'test', operations: ['getImages'] }),
				routing: { send: { type: 'query', property: 'image_type', value: commaListValue() } },
			},
			{
				displayName: 'Watched With',
				name: 'watchedWith',
				type: 'string',
				default: '',
				displayOptions: showFor({ resource: 'test', operations: ['markShowWatched'] }),
				routing: { send: { type: 'body', property: 'watched_with', value: bodyListValue() } },
			},
		],
	},
};

const run = (parameters: Record<string, unknown>) =>
	route({
		nodeType: node,
		rows: rows.map((row) => ({ ...row, resource: 'test', resourceName: 'Test' })),
		parameters: { resource: 'test', ...parameters },
	});

describe('commaListValue', () => {
	it('lowercases when asked, and only then', async () => {
		const { requests } = await run({ operation: 'getImages', languages: 'EN, ,Fr', imageTypes: 'Poster' });
		expect(requests[0].qs).toEqual({ language: 'en,fr', image_type: 'Poster' });
	});
});

describe('bodyListValue', () => {
	it('sends a trimmed JSON list from comma-separated text or a list', async () => {
		const text = await run({ operation: 'markShowWatched', watchedWith: ' us_1, ,us_2' });
		expect(text.requests[0].body).toEqual({ watched_with: ['us_1', 'us_2'] });
		const list = await run({ operation: 'markShowWatched', watchedWith: '={{ ["us_3", " "] }}' });
		expect(list.requests[0].body).toEqual({ watched_with: ['us_3'] });
	});

	it('sends nothing when the list is empty', async () => {
		const { requests } = await run({ operation: 'markShowWatched', watchedWith: ' , ' });
		expect(requests[0].body).toBeUndefined();
	});
});
