import { describe, expect, it } from 'vitest';
import type { IHttpRequestOptions, INodeType } from 'n8n-workflow';
import { route, routeOne } from './harness';

/** A two-operation node in the style the Picaflick resources use. */
const fakeNode: INodeType = {
	description: {
		displayName: 'Fake',
		name: 'fake',
		group: ['input'],
		version: 1,
		description: 'A fake node for the harness tests',
		defaults: { name: 'Fake' },
		inputs: ['main'],
		outputs: ['main'],
		credentials: [
			{ name: 'picaflickOAuth2Api', required: true, displayOptions: { show: { authentication: ['oAuth2'] } } },
			{ name: 'picaflickApi', required: true, displayOptions: { show: { authentication: ['accessToken'] } } },
		],
		requestDefaults: { baseURL: 'https://picaflick.app/api/v1' },
		properties: [
			{
				displayName: 'Authentication',
				name: 'authentication',
				type: 'options',
				options: [
					{ name: 'OAuth2', value: 'oAuth2' },
					{ name: 'Access Token', value: 'accessToken' },
				],
				default: 'oAuth2',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Get',
						value: 'get',
						action: 'Get a thing',
						routing: {
							request: {
								method: 'GET',
								url: '=/things/{{ toPathSegment($parameter["thingId"]) }}',
							},
						},
					},
					{
						name: 'Create',
						value: 'create',
						action: 'Create a thing',
						routing: {
							request: { method: 'POST', url: '/things' },
							send: {
								preSend: [
									async function (this, requestOptions: IHttpRequestOptions) {
										requestOptions.headers = {
											...requestOptions.headers,
											'X-Run': String(this.getWorkflowDataProxy(0).$runIndex),
										};
										return requestOptions;
									},
								],
							},
						},
					},
				],
				default: 'get',
			},
			{
				displayName: 'Thing ID',
				name: 'thingId',
				type: 'string',
				default: '',
				displayOptions: { show: { operation: ['get'] } },
			},
			{
				displayName: 'Region',
				name: 'region',
				type: 'string',
				default: '',
				displayOptions: { show: { operation: ['get'] } },
				routing: { send: { type: 'query', property: 'region', value: '={{ $value || undefined }}' } },
			},
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				default: '',
				displayOptions: { show: { operation: ['create'] } },
				routing: { send: { type: 'body', property: 'name' } },
			},
			{
				// A displayed field's postReceive runs whatever its value is.
				displayName: 'Split',
				name: 'split',
				type: 'boolean',
				default: true,
				displayOptions: { show: { operation: ['get'] } },
				routing: {
					output: {
						postReceive: [{ type: 'rootProperty', properties: { property: 'items' } }],
					},
				},
			},
		],
	},
};

describe('the routing harness', () => {
	it('records the method, path, and query of a read', async () => {
		const request = await routeOne({
			nodeType: fakeNode,
			parameters: { operation: 'get', thingId: 'mo_4kq7x2mp', region: 'GB' },
		});
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/things/mo_4kq7x2mp');
		expect(request.url).toBe('https://picaflick.app/api/v1/things/mo_4kq7x2mp');
		expect(request.qs).toEqual({ region: 'GB' });
		expect(request.body).toBeUndefined();
	});

	it('encodes a path value with a slash through toPathSegment', async () => {
		const request = await routeOne({
			nodeType: fakeNode,
			parameters: { operation: 'get', thingId: 'a/b c' },
		});
		expect(request.path).toBe('/things/a%2Fb%20c');
	});

	it('evaluates expressions against the input item', async () => {
		const request = await routeOne({
			nodeType: fakeNode,
			parameters: { operation: 'get', thingId: '={{ $json.id }}' },
			items: [{ id: 'tt0133093' }],
		});
		expect(request.path).toBe('/things/tt0133093');
	});

	it('leaves out a field that is not displayed for the operation', async () => {
		const request = await routeOne({
			nodeType: fakeNode,
			parameters: { operation: 'create', name: 'Dune', region: 'GB' },
		});
		expect(request.method).toBe('POST');
		expect(request.path).toBe('/things');
		expect(request.qs).toEqual({});
		expect(request.body).toEqual({ name: 'Dune' });
	});

	it('records the request after preSend hooks, which see the run index', async () => {
		const request = await routeOne({
			nodeType: fakeNode,
			parameters: { operation: 'create', name: 'Dune' },
			runIndex: 3,
		});
		expect(request.headers['X-Run']).toBe('3');
	});

	it('sends one request per input item', async () => {
		const { requests } = await route({
			nodeType: fakeNode,
			parameters: { operation: 'get', thingId: '={{ $json.id }}' },
			items: [{ id: '1' }, { id: '2' }],
		});
		expect(requests.map((r) => r.path)).toEqual(['/things/1', '/things/2']);
	});

	it('returns what the postReceive chain makes of a canned response', async () => {
		const { output } = await route({
			nodeType: fakeNode,
			parameters: { operation: 'get', thingId: 'x' },
			responses: [{ body: { items: [{ id: 1 }, { id: 2 }], next_cursor: null } }],
		});
		expect(output).toEqual([{ id: 1 }, { id: 2 }]);
	});

	it('returns the body as one item without a postReceive', async () => {
		const { output } = await route({
			nodeType: fakeNode,
			parameters: { operation: 'create', name: 'Dune' },
			responses: [{ body: { id: 'x', title: 'Dune' } }],
		});
		expect(output).toEqual([{ id: 'x', title: 'Dune' }]);
	});

	it('throws an error response as the NodeApiError n8n throws', async () => {
		await expect(
			route({
				nodeType: fakeNode,
				parameters: { operation: 'get', thingId: 'x' },
				responses: [
					{
						statusCode: 403,
						body: { error: { code: 'missing_scope', message: 'This needs catalog:read.' } },
					},
				],
			}),
		).rejects.toMatchObject({ httpCode: '403' });
	});

	it('fails when the node sends more requests than there are responses', async () => {
		await expect(
			route({
				nodeType: fakeNode,
				parameters: { operation: 'get', thingId: '={{ $json.id }}' },
				items: [{ id: '1' }, { id: '2' }],
				responses: [{ body: {} }],
			}),
		).rejects.toThrow(/only 1 responses were given/);
	});
});
