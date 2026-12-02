import { describe, expect, it } from 'vitest';
import type { INodeType } from 'n8n-workflow';
import {
	defaultKey,
	hashToUuid,
	setIdempotencyKey,
	suppliedKey,
} from '../nodes/Picaflick/shared/idempotency';
import { route, routeWithRetry } from './harness';

/** UUID shape with version 8 and the RFC 4122 variant. */
const UUID_V8 = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const inputs = {
	executionId: 'exec-1',
	nodeId: 'node-1',
	runIndex: 0,
	itemIndex: 0,
	operation: 'watch.create',
};

describe('defaultKey', () => {
	it('is the same for the same inputs, so a retry sends the same key', () => {
		expect(defaultKey(inputs)).toBe(defaultKey({ ...inputs }));
	});

	it('differs for another item, run, execution, node, or operation', () => {
		const key = defaultKey(inputs);
		expect(defaultKey({ ...inputs, itemIndex: 1 })).not.toBe(key);
		expect(defaultKey({ ...inputs, runIndex: 1 })).not.toBe(key);
		expect(defaultKey({ ...inputs, executionId: 'exec-2' })).not.toBe(key);
		expect(defaultKey({ ...inputs, nodeId: 'node-2' })).not.toBe(key);
		expect(defaultKey({ ...inputs, operation: 'list.create' })).not.toBe(key);
	});

	it('always has the UUID shape', () => {
		for (let i = 0; i < 200; i++) {
			expect(defaultKey({ ...inputs, itemIndex: i })).toMatch(UUID_V8);
		}
	});
});

describe('suppliedKey', () => {
	const supplied = (value: string, nodeId = 'node-1', operation = 'watch.create') =>
		suppliedKey(value, nodeId, operation);

	it('turns the same text on the same node and operation into the same UUID every time', () => {
		expect(supplied('row-17')).toMatch(UUID_V8);
		expect(supplied('row-17')).toBe(supplied('row-17'));
		expect(supplied(' row-17 ')).toBe(supplied('row-17'));
		expect(supplied('row-17')).not.toBe(supplied('row-18'));
	});

	it('gives the same text on another node, or for another operation, another key', () => {
		expect(supplied('row-17', 'node-2')).not.toBe(supplied('row-17'));
		expect(supplied('row-17', 'node-1', 'list.create')).not.toBe(supplied('row-17'));
	});

	it('scopes a UUID to its node too', () => {
		const uuid = '2f1c6a1e-8b5d-4c3a-9f7e-1a2b3c4d5e6f';
		expect(supplied(uuid)).toMatch(UUID_V8);
		expect(supplied(uuid)).not.toBe(supplied(uuid, 'node-2'));
	});

	it('never collides with a default key', () => {
		expect(supplied('exec-1')).not.toBe(defaultKey(inputs));
	});
});

describe('hashToUuid', () => {
	it('keeps the parts apart', () => {
		expect(hashToUuid('ab', 'c')).not.toBe(hashToUuid('a', 'bc'));
	});
});

/** A keyed write, wired the way operationOption and idempotencyOption wire it. */
const keyedNode: INodeType = {
	description: {
		displayName: 'Keyed',
		name: 'keyed',
		group: ['input'],
		version: 1,
		description: 'A keyed write for the idempotency tests',
		defaults: { name: 'Keyed' },
		inputs: ['main'],
		outputs: ['main'],
		requestDefaults: { baseURL: 'https://picaflick.app/api/v1' },
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				options: [{ name: 'Watch', value: 'watch' }],
				default: 'watch',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				options: [
					{
						name: 'Create',
						value: 'create',
						routing: {
							request: { method: 'POST', url: '/watches' },
							send: { preSend: [setIdempotencyKey] },
						},
					},
				],
				default: 'create',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				default: {},
				options: [
					{ displayName: 'Idempotency Key', name: 'idempotencyKey', type: 'string', default: '' },
				],
			},
		],
	},
};

async function keysSent(options: Parameters<typeof route>[0]) {
	const { requests } = await route(options);
	return requests.map((request) => request.headers['Idempotency-Key']);
}

describe('setIdempotencyKey inside n8n', () => {
	it('sends the default key for the execution, node, run, item, and operation', async () => {
		const [key] = await keysSent({ nodeType: keyedNode, parameters: {} });
		expect(key).toBe(defaultKey(inputs));
	});

	it('sends the same key when the same item runs again (Retry On Fail)', async () => {
		const first = await keysSent({ nodeType: keyedNode, parameters: {} });
		const retry = await keysSent({ nodeType: keyedNode, parameters: {} });
		expect(retry).toEqual(first);
	});

	it('sends a different key per item, per run, and per execution', async () => {
		const [a, b] = await keysSent({ nodeType: keyedNode, parameters: {}, items: [{}, {}] });
		expect(a).not.toBe(b);
		const [nextRun] = await keysSent({ nodeType: keyedNode, parameters: {}, runIndex: 1 });
		expect(nextRun).toBe(defaultKey({ ...inputs, runIndex: 1 }));
		const [nextExecution] = await keysSent({
			nodeType: keyedNode,
			parameters: {},
			executionId: 'exec-2',
		});
		expect(nextExecution).toBe(defaultKey({ ...inputs, executionId: 'exec-2' }));
	});

	it('sends the Idempotency Key option when it is set, from an expression too', async () => {
		const [key] = await keysSent({
			nodeType: keyedNode,
			parameters: { options: { idempotencyKey: '={{ $json.row }}' } },
			items: [{ row: 'row-17' }],
		});
		expect(key).toBe(suppliedKey('row-17', 'node-1', 'watch.create'));
	});

	it('sends another key for the same text on another node, and the same key in the next execution', async () => {
		const parameters = { options: { idempotencyKey: 'row-17' } };
		const [first] = await keysSent({ nodeType: keyedNode, parameters });
		const [otherNode] = await keysSent({ nodeType: keyedNode, parameters, nodeId: 'node-2' });
		const [nextExecution] = await keysSent({ nodeType: keyedNode, parameters, executionId: 'exec-2' });
		expect(otherNode).not.toBe(first);
		expect(nextExecution).toBe(first);
	});

	it('uses a random UUID in place of a missing execution id', async () => {
		const [a] = await keysSent({ nodeType: keyedNode, parameters: {}, executionId: '' });
		const [b] = await keysSent({ nodeType: keyedNode, parameters: {}, executionId: '' });
		expect(a).toMatch(UUID_V8);
		expect(a).not.toBe(b);
		expect(a).not.toBe(defaultKey({ ...inputs, executionId: '' }));
	});
});

describe('Retry On Fail, run by n8n', () => {
	it('retries a failed write with the same key', async () => {
		const { requests, output } = await routeWithRetry({
			nodeType: keyedNode,
			parameters: {},
			maxTries: 2,
			responses: [{ statusCode: 503, body: { error: { code: 'unavailable' } } }, { statusCode: 201, body: { id: 'wa_1' } }],
		});
		expect(requests).toHaveLength(2);
		const keys = requests.map((request) => request.headers['Idempotency-Key']);
		expect(keys[0]).toBe(defaultKey(inputs));
		expect(keys[1]).toBe(keys[0]);
		expect(output).toEqual([{ id: 'wa_1' }]);
	});

	it('stops after Max. Tries and passes the last error on', async () => {
		await expect(
			routeWithRetry({
				nodeType: keyedNode,
				parameters: {},
				maxTries: 2,
				responses: [{ statusCode: 503 }, { statusCode: 503 }],
			}),
		).rejects.toThrow();
	});
});
