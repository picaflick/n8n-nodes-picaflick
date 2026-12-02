import { describe, expect, it } from 'vitest';
import { route } from '../harness';

describe('Streaming Service: Get Many', () => {
	it('reads every service in one request, as one item per service', async () => {
		const { requests, output } = await route({
			parameters: { resource: 'streamingService', operation: 'getAll' },
			responses: [
				{
					body: {
						items: [
							{ id: 'pv_8', name: 'Netflix' },
							{ id: 'pv_9', name: 'Amazon Prime Video' },
						],
						next_cursor: null,
					},
				},
			],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/streaming-services');
		expect(requests[0].qs).toEqual({});
		expect(output).toEqual([
			{ id: 'pv_8', name: 'Netflix' },
			{ id: 'pv_9', name: 'Amazon Prime Video' },
		]);
	});

	it('sends the external IDs include when picked', async () => {
		const { requests } = await route({
			parameters: {
				resource: 'streamingService',
				operation: 'getAll',
				include: ['external_ids'],
			},
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(requests[0].qs).toEqual({ include: 'external_ids' });
	});

	it('is the default operation of the resource', async () => {
		const { requests } = await route({
			parameters: { resource: 'streamingService' },
			responses: [{ body: { items: [], next_cursor: null } }],
		});
		expect(requests[0].path).toBe('/streaming-services');
	});
});
