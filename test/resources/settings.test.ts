import { describe, expect, it } from 'vitest';
import type { IDataObject, INodeProperties } from 'n8n-workflow';
import { route, routeOne, type FakeResponse, type RecordedRequest } from '../harness';
import { propertiesFor } from '../support/description';
import { resolveSchema, specOperation, specRequestBody } from '../support/spec';
import { SETTINGS_FIELDS } from '../../nodes/Picaflick/generated/enums';
import { onlyTokenSettings } from '../../nodes/Picaflick/resources/settings/updateFields';

const settings = (parameters: Record<string, unknown>) => ({
	parameters: { resource: 'settings', ...parameters },
});

const SETTINGS_ANSWER = { poster_overlays: true, streaming_locale: 'US', watch_list_privacy: 'public' };

describe('Settings: Get', () => {
	it('reads the settings of the connected account', async () => {
		const { requests, output } = await route({
			...settings({ operation: 'get' }),
			responses: [{ body: SETTINGS_ANSWER }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/users/me/settings');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toBeUndefined();
		expect(output).toEqual([SETTINGS_ANSWER]);
	});

	it('is the default operation of the resource', async () => {
		const request = await routeOne(settings({}));
		expect(request.path).toBe('/users/me/settings');
	});
});

describe('Settings: Get Streaming Services', () => {
	it('reads every choice in one request, as one item per choice', async () => {
		const items = [
			{ streaming_service_id: 'pv_8', library_id: null, name: 'Netflix', logo: null },
			{ streaming_service_id: null, library_id: 'lb_3h', name: 'Shelf', logo: null },
		];
		const { requests, output } = await route({
			...settings({ operation: 'getStreamingServices' }),
			responses: [{ body: { items } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/users/me/settings/streaming-services');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toBeUndefined();
		expect(output).toEqual(items);
	});
});

/** The Update Fields collection of Settings Update. */
function updateFields(): INodeProperties[] {
	const collection = propertiesFor('settings', 'update').find((field) => field.name === 'updateFields');
	return (collection?.options ?? []) as INodeProperties[];
}

/** The settings fields the spec says only the app changes. */
function appOnlyFields(): string[] {
	const body = resolveSchema(specRequestBody(specOperation('PATCH', '/users/me/settings')!));
	const properties = (body?.properties ?? {}) as Record<string, { description?: string }>;
	return Object.entries(properties)
		.filter(([, schema]) => (schema.description ?? '').includes('Only the app changes it'))
		.map(([name]) => name);
}

describe('Settings: Update', () => {
	it('sends the settings picked to PATCH /users/me/settings', async () => {
		const { requests, output } = await route({
			...settings({
				operation: 'update',
				updateFields: {
					posterOverlays: false,
					showImdbButton: true,
					defaultHomeTab: 'lists',
					streamingLocale: ' gb ',
				},
			}),
			responses: [{ body: SETTINGS_ANSWER }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('PATCH');
		expect(requests[0].path).toBe('/users/me/settings');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toEqual({
			poster_overlays: false,
			show_imdb_button: true,
			default_home_tab: 'lists',
			streaming_locale: 'GB',
		});
		expect(output).toEqual([SETTINGS_ANSWER]);
	});

	it('sends every field it offers, each under its API name', async () => {
		const values: IDataObject = {};
		const expected: IDataObject = {};
		for (const field of updateFields()) {
			const property = field.routing?.send?.property as string;
			const value =
				field.type === 'boolean'
					? true
					: field.type === 'options'
						? (field.options as Array<{ value: string }>).at(-1)!.value
						: 'US';
			values[field.name] = value;
			expected[property] = value;
		}
		const request = await routeOne(settings({ operation: 'update', updateFields: values }));
		expect(request.body).toEqual(expected);
		expect(Object.keys(expected).sort()).toEqual(SETTINGS_FIELDS.map((field) => field.field).sort());
	});

	it('offers exactly the fields a token may change, and none the spec keeps for the app', () => {
		const sent = updateFields().map((field) => field.routing?.send?.property);
		expect([...sent].sort()).toEqual(SETTINGS_FIELDS.map((field) => field.field).sort());
		const appOnly = appOnlyFields();
		expect(appOnly).toContain('watch_list_privacy');
		expect(appOnly).toContain('allow_followers');
		for (const field of appOnly) expect(sent).not.toContain(field);
	});

	it('never sends a field outside the token list, even one set on the parameters by hand', async () => {
		const request = await routeOne(
			settings({
				operation: 'update',
				updateFields: {
					posterOverlays: true,
					watchListPrivacy: 'private',
					watch_list_privacy: 'private',
					allowFollowers: false,
				},
			}),
		);
		expect(request.body).toEqual({ poster_overlays: true });
	});

	it('drops any body field outside the token list in its last step before sending', async () => {
		const context = { getNode: () => ({ name: 'Picaflick' }), getItemIndex: () => 0 };
		const sent = await onlyTokenSettings.call(context as never, {
			url: '/users/me/settings',
			body: { poster_overlays: true, watch_list_privacy: 'private', allow_followers: false, made_up: 1 },
		});
		expect(sent.body).toEqual({ poster_overlays: true });
		await expect(
			onlyTokenSettings.call(context as never, { url: '/users/me/settings', body: { watch_list_privacy: 'private' } }),
		).rejects.toThrow('Pick at least one field to change in Update Fields');
	});

	it('describes every on-off setting starting with Whether', () => {
		const booleans = updateFields().filter((field) => field.type === 'boolean');
		expect(booleans.length).toBeGreaterThan(20);
		for (const field of booleans) expect(field.description).toMatch(/^Whether /);
	});

	it('shows each setting under a readable name, sorted by it', () => {
		const names = updateFields().map((field) => field.displayName);
		expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
		expect(names).toContain('Movie Page Watchlist Button Options');
		expect(names).not.toContain('Movie Screen Watch List Btn Extended Options');
	});

	it('refuses to run with no setting picked, and sends nothing', async () => {
		await expect(
			route({ ...settings({ operation: 'update', updateFields: {} }), responses: [] }),
		).rejects.toThrow('Pick at least one field to change in Update Fields');
	});

	it('refuses a streaming country left empty as no change at all', async () => {
		await expect(
			route({ ...settings({ operation: 'update', updateFields: { streamingLocale: ' ' } }), responses: [] }),
		).rejects.toThrow('Pick at least one field to change in Update Fields');
	});
});

type Choice = { streaming_service_id: string | null; library_id: string | null; name: string; logo: null };
const service = (id: string): Choice => ({ streaming_service_id: id, library_id: null, name: id, logo: null });
const library = (id: string): Choice => ({ streaming_service_id: null, library_id: id, name: id, logo: null });

/** Runs Update Streaming Services over the current choices given, and answers its PUT. */
async function updateServices(current: Choice[], streamingServiceIds: unknown, items?: IDataObject[]) {
	const putAnswer = { items: [service('pv_8')] };
	return route({
		...settings({ operation: 'updateStreamingServices', streamingServiceIds }),
		items,
		responses: [{ body: { items: current } }, { body: putAnswer }],
	});
}

/** The PUT's items of a run. */
function sentItems(requests: RecordedRequest[]): unknown {
	return (requests[1]?.body as IDataObject | undefined)?.items;
}

/** Expects the run to be refused with `message`, having sent nothing at all. */
async function expectRefusedBeforeAnyRequest(streamingServiceIds: unknown, message: string, items?: IDataObject[]) {
	const sent: RecordedRequest[] = [];
	await expect(
		route({
			...settings({ operation: 'updateStreamingServices', streamingServiceIds }),
			items,
				responses: (request): FakeResponse => {
				sent.push(request);
				return { body: { items: [] } };
			},
		}),
	).rejects.toThrow(message);
	expect(sent).toEqual([]);
}

describe('Settings: Update Streaming Services', () => {
	it('reads the current list, then puts the services picked in order, as one item per choice', async () => {
		const { requests, output } = await updateServices([service('pv_1'), service('pv_2')], ['pv_9', 'pv_8']);
		expect(requests).toHaveLength(2);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/users/me/settings/streaming-services');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toBeUndefined();
		expect(requests[1].method).toBe('PUT');
		expect(requests[1].path).toBe('/users/me/settings/streaming-services');
		expect(requests[1].qs).toEqual({});
		expect(requests[1].body).toEqual({
			items: [{ streaming_service_id: 'pv_9' }, { streaming_service_id: 'pv_8' }],
		});
		expect(output).toEqual([service('pv_8')]);
	});

	it('keeps each library in its place, filling the service places in the order picked', async () => {
		const { requests } = await updateServices(
			[service('pv_1'), library('lb_a'), service('pv_2'), library('lb_b')],
			['pv_9', 'pv_8'],
		);
		expect(sentItems(requests)).toEqual([
			{ streaming_service_id: 'pv_9' },
			{ library_id: 'lb_a' },
			{ streaming_service_id: 'pv_8' },
			{ library_id: 'lb_b' },
		]);
	});

	it('puts services picked beyond the old service places at the end', async () => {
		const { requests } = await updateServices([library('lb_a'), service('pv_1')], ['pv_7', 'pv_8', 'pv_9']);
		expect(sentItems(requests)).toEqual([
			{ library_id: 'lb_a' },
			{ streaming_service_id: 'pv_7' },
			{ streaming_service_id: 'pv_8' },
			{ streaming_service_id: 'pv_9' },
		]);
	});

	it('drops the old service places left over when fewer are picked', async () => {
		const { requests } = await updateServices(
			[service('pv_1'), library('lb_a'), service('pv_2'), service('pv_3'), library('lb_b')],
			['pv_9'],
		);
		expect(sentItems(requests)).toEqual([
			{ streaming_service_id: 'pv_9' },
			{ library_id: 'lb_a' },
			{ library_id: 'lb_b' },
		]);
	});

	it('sends just the services when the list holds no libraries, or nothing yet', async () => {
		const some = await updateServices([service('pv_1'), service('pv_2'), service('pv_3')], ['pv_5']);
		expect(sentItems(some.requests)).toEqual([{ streaming_service_id: 'pv_5' }]);
		const none = await updateServices([], ['pv_5', 'pv_6']);
		expect(sentItems(none.requests)).toEqual([
			{ streaming_service_id: 'pv_5' },
			{ streaming_service_id: 'pv_6' },
		]);
	});

	it('adds the services after the libraries when the list holds only libraries', async () => {
		const { requests } = await updateServices([library('lb_a'), library('lb_b')], ['pv_8']);
		expect(sentItems(requests)).toEqual([
			{ library_id: 'lb_a' },
			{ library_id: 'lb_b' },
			{ streaming_service_id: 'pv_8' },
		]);
	});

	it.each([
		['accessToken', 'The credential does not hold the profile:read scope'],
		['oAuth2', 'Reconnect the credential and grant the profile:read scope'],
	])('names the scope when the read of the current list is refused for it (%s), and puts nothing', async (authentication, message) => {
		const sent: RecordedRequest[] = [];
		await expect(
			route({
				...settings({ operation: 'updateStreamingServices', authentication, streamingServiceIds: ['pv_8'] }),
				responses: (request): FakeResponse => {
					sent.push(request);
					return {
						statusCode: 403,
						body: {
							error: {
								code: 'missing_scope',
								message: 'The credential does not hold the scope this endpoint needs. Use a credential that holds it.',
								details: { scope: 'profile:read' },
							},
						},
					};
				},
			}),
		).rejects.toMatchObject({ name: 'NodeApiError', httpCode: '403', message });
		expect(sent.map((request) => request.method)).toEqual(['GET']);
	});

	it('stops with the API error when the current list cannot be read, and puts nothing', async () => {
		const sent: RecordedRequest[] = [];
		await expect(
			route({
				...settings({ operation: 'updateStreamingServices', streamingServiceIds: ['pv_8'] }),
						responses: (request): FakeResponse => {
					sent.push(request);
					return { statusCode: 403, body: { error: { code: 'missing_scope', message: 'Needs profile:read' } } };
				},
			}),
		).rejects.toMatchObject({ name: 'NodeApiError', httpCode: '403' });
		expect(sent.map((request) => request.method)).toEqual(['GET']);
	});

	it('refuses a current list it cannot read, and puts nothing', async () => {
		const sent: RecordedRequest[] = [];
		await expect(
			route({
				...settings({ operation: 'updateStreamingServices', streamingServiceIds: ['pv_8'] }),
						responses: (request): FakeResponse => {
					sent.push(request);
					return { body: { choices: [] } };
				},
			}),
		).rejects.toThrow('current streaming services');
		expect(sent.map((request) => request.method)).toEqual(['GET']);
	});

	it('takes comma-separated IDs from an expression', async () => {
		const { requests } = await updateServices([], '={{ $json.ids }}', [{ ids: 'pv_8, pv_337 ,' }]);
		expect(sentItems(requests)).toEqual([
			{ streaming_service_id: 'pv_8' },
			{ streaming_service_id: 'pv_337' },
		]);
	});

	it('takes a list of IDs, or JSON text of one, from an expression', async () => {
		const list = await updateServices([], '={{ $json.ids }}', [{ ids: ['pv_8', ' pv_9'] }]);
		expect(sentItems(list.requests)).toEqual([
			{ streaming_service_id: 'pv_8' },
			{ streaming_service_id: 'pv_9' },
		]);
		const json = await updateServices([], '={{ $json.ids }}', [{ ids: '["pv_8","pv_9"]' }]);
		expect(sentItems(json.requests)).toEqual([
			{ streaming_service_id: 'pv_8' },
			{ streaming_service_id: 'pv_9' },
		]);
	});

	it('sends a repeated ID once, in its first place', async () => {
		const { requests } = await updateServices([], ['pv_8', 'pv_9', 'pv_8', ' pv_9 ']);
		expect(sentItems(requests)).toEqual([
			{ streaming_service_id: 'pv_8' },
			{ streaming_service_id: 'pv_9' },
		]);
	});

	it('refuses an empty list, before reading or writing anything', async () => {
		await expectRefusedBeforeAnyRequest([], 'must hold 1 to 1000 entries, and it holds 0');
		await expectRefusedBeforeAnyRequest('={{ " , " }}', 'must hold 1 to 1000 entries, and it holds 0');
	});

	it('refuses more than 1000 services, before reading or writing anything', async () => {
		const ids = Array.from({ length: 1001 }, (_, index) => `pv_${index}`);
		await expectRefusedBeforeAnyRequest(ids, 'must hold 1 to 1000 entries, and it holds 1001');
	});

	it('refuses a list that grows past 1000 with the libraries kept, and puts nothing', async () => {
		const ids = Array.from({ length: 999 }, (_, index) => `pv_${index}`);
		const sent: RecordedRequest[] = [];
		await expect(
			route({
				...settings({ operation: 'updateStreamingServices', streamingServiceIds: ids }),
						responses: (request): FakeResponse => {
					sent.push(request);
					return { body: { items: [library('lb_a'), library('lb_b')] } };
				},
			}),
		).rejects.toThrow('1001');
		expect(sent.map((request) => request.method)).toEqual(['GET']);
	});

	it('refuses an entry that is not a streaming service ID, naming the form, before any request', async () => {
		const items = (ids: unknown[]) => [{ ids }];
		await expectRefusedBeforeAnyRequest('={{ $json.ids }}', 'entry 2 must be an ID', items(['pv_8', { id: 'pv_9' }]));
		await expectRefusedBeforeAnyRequest('={{ $json.ids }}', 'entry 1 must be an ID', items([8]));
		await expectRefusedBeforeAnyRequest(
			'={{ $json.ids }}',
			'entry 2 must be a streaming service ID like pv_0008',
			items(['pv_8', 'lb_3h']),
		);
		await expectRefusedBeforeAnyRequest('netflix', 'entry 1 must be a streaming service ID like pv_0008');
	});

	it('refuses text that is not valid JSON, before any request', async () => {
		await expectRefusedBeforeAnyRequest('["pv_8",', 'is not valid JSON');
	});
});
