/** The list and date-time builders, unit tested and run inside n8n through the harness. */
import { describe, expect, it } from 'vitest';
import { DateTime } from 'luxon';
import type { INodeProperties, INodeType } from 'n8n-workflow';
import { toRfc3339 } from '../nodes/Picaflick/shared/dates';
import {
	dateTimeField,
	idempotencyOption,
	listField,
	operationOption,
	readList,
	showFor,
} from '../nodes/Picaflick/shared/fields';
import type { OperationRow } from '../nodes/Picaflick/shared/operations';
import { route } from './harness';

describe('toRfc3339', () => {
	it('reads a value with no offset in the zone given, and answers in UTC', () => {
		expect(toRfc3339('2026-11-30T12:00:00', 'America/New_York')).toBe('2026-11-30T17:00:00Z');
		expect(toRfc3339('2026-07-01T12:00:00', 'Europe/London')).toBe('2026-07-01T11:00:00Z');
	});

	it('keeps an offset the value already has', () => {
		expect(toRfc3339('2026-11-30T12:00:00+02:00', 'America/New_York')).toBe('2026-11-30T10:00:00Z');
		expect(toRfc3339('2026-11-30T12:00:00Z', 'Asia/Tokyo')).toBe('2026-11-30T12:00:00Z');
	});

	it('takes a luxon DateTime and a Date, as expressions give them', () => {
		const dateTime = DateTime.fromISO('2026-11-30T12:00:00', { zone: 'Europe/Paris' });
		expect(toRfc3339(dateTime, 'America/New_York')).toBe('2026-11-30T11:00:00Z');
		expect(toRfc3339(new Date(Date.UTC(2026, 10, 30, 9, 30)), 'America/New_York')).toBe(
			'2026-11-30T09:30:00Z',
		);
	});

	it('takes a date with no time as midnight in the zone', () => {
		expect(toRfc3339('2026-11-30', 'UTC')).toBe('2026-11-30T00:00:00Z');
	});

	it('gives nothing for an empty value and refuses one that is not a date', () => {
		expect(toRfc3339('', 'UTC')).toBeUndefined();
		expect(toRfc3339(undefined, 'UTC')).toBeUndefined();
		expect(() => toRfc3339('last tuesday', 'UTC')).toThrow('"last tuesday" is not a date and time');
	});
});

describe('readList', () => {
	const ids = { label: 'Item IDs', entries: 'ids' as const };
	const objects = { label: 'Items', entries: 'objects' as const, max: 200 };

	it('reads a list from JSON text, an expression, or comma-separated IDs', () => {
		expect(readList('["li_1", "li_2"]', ids)).toEqual(['li_1', 'li_2']);
		expect(readList(['li_1', ' li_2 '], ids)).toEqual(['li_1', 'li_2']);
		expect(readList('li_1, li_2', ids)).toEqual(['li_1', 'li_2']);
		expect(readList('[{"episode_id": "ep_1"}]', objects)).toEqual([{ episode_id: 'ep_1' }]);
	});

	it('refuses text that is not JSON, and a value that is not a list', () => {
		expect(() => readList('[{', objects)).toThrow('Items is not valid JSON');
		expect(() => readList('{"a": 1}', objects)).toThrow('Items must be a list');
	});

	it('refuses too few or too many entries', () => {
		expect(() => readList('[]', objects)).toThrow('Items must hold 1 to 200 entries, and it holds 0');
		const many = JSON.stringify(Array.from({ length: 201 }, () => ({})));
		expect(() => readList(many, objects)).toThrow('Items must hold 1 to 200 entries, and it holds 201');
		expect(readList(JSON.stringify(Array.from({ length: 200 }, () => ({}))), objects)).toHaveLength(200);
		expect(() => readList('', ids)).toThrow('Item IDs must hold at least one entry, and it holds 0');
	});

	it('refuses an entry of the wrong kind', () => {
		expect(() => readList('["a", 2]', ids)).toThrow('Item IDs: entry 2 must be an ID');
		expect(() => readList('[{}, "x"]', objects)).toThrow('Items: entry 2 must be a JSON object');
	});
});

const rows: OperationRow[] = [
	{
		value: 'reorder',
		name: 'Reorder',
		action: 'Reorder list items',
		description: 'Set the order of every item in a list',
		routes: [{ method: 'PUT', path: '/lists/{list_id}/item-order', scope: 'lists:write' }],
	},
	{
		value: 'createMany',
		name: 'Create Many',
		action: 'Create many watches',
		description: 'Log up to 200 episode watches',
		routes: [{ method: 'POST', path: '/watches/batch', scope: 'watches:write' }],
		keyed: true,
	},
	{
		value: 'create',
		name: 'Create',
		action: 'Create a watch',
		description: 'Log a watch',
		routes: [{ method: 'POST', path: '/watches', scope: 'watches:write' }],
		keyed: true,
	},
	{
		value: 'getEpisodes',
		name: 'Get Episodes',
		action: "Get a show's episodes",
		description: 'Get the episodes of a show',
		routes: [{ method: 'GET', path: '/shows/{show_id}/episodes', scope: 'catalog:read' }],
	},
];

const scope = (...operations: string[]) => ({ resource: 'test', operations });

const properties: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [{ name: 'Test', value: 'test' }],
		default: 'test',
	},
	operationOption('test', rows, {
		reorder: { request: { method: 'PUT', url: '/lists/li_1/item-order' } },
		createMany: { request: { method: 'POST', url: '/watches/batch' } },
		create: {
			request: { method: 'POST', url: '/watches', body: { content_type: 'movie', content_id: 'mo_1' } },
		},
		getEpisodes: { request: { method: 'GET', url: '/shows/sh_1/episodes' } },
	}),
	listField({
		...scope('reorder'),
		name: 'itemIds',
		label: 'Item IDs',
		property: 'item_ids',
		entries: 'ids',
		placeholder: 'e.g. ["lt_4kq7", "lt_4kq8"]',
		description: 'Every item ID of the list, first to last',
	}),
	listField({
		...scope('createMany'),
		name: 'items',
		label: 'Items',
		property: 'items',
		entries: 'objects',
		max: 200,
		placeholder: 'e.g. [{"episode_id": "ep_4kq7x2mp"}]',
		description: 'The watches to log, 1 to 200',
	}),
	idempotencyOption(scope('createMany')),
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(scope('create')),
		options: [
			dateTimeField({
				name: 'watchedAt',
				label: 'Watched At',
				property: 'watched_at',
				sendAs: 'body',
				path: 'additionalFields.watchedAt',
				description: 'When the title was watched',
			}),
		],
	},
	idempotencyOption(scope('create')),
	dateTimeField({
		...scope('getEpisodes'),
		name: 'updatedSince',
		label: 'Updated Since',
		property: 'updated_since',
		sendAs: 'query',
		description: 'Only episodes changed after this time',
	}),
];

const inputsNode: INodeType = {
	description: {
		displayName: 'Inputs',
		name: 'inputs',
		group: ['input'],
		version: 1,
		description: 'A node made from the list and date builders',
		defaults: { name: 'Inputs' },
		inputs: ['main'],
		outputs: ['main'],
		requestDefaults: { baseURL: 'https://picaflick.app/api/v1' },
		properties,
	},
};

const run = (parameters: Record<string, unknown>, extra: Partial<Parameters<typeof route>[0]> = {}) =>
	route({
		nodeType: inputsNode,
		rows: rows.map((row) => ({ ...row, resource: 'test', resourceName: 'Test' })),
		parameters: { resource: 'test', ...parameters },
		...extra,
	});

describe('listField check', () => {
	const checked = listField({
		resource: 'test',
		operations: ['reorder'],
		name: 'itemIds',
		label: 'Item IDs',
		property: 'item_ids',
		entries: 'ids',
		placeholder: 'e.g. ["a"]',
		description: 'IDs',
		check: (list, zone) => {
			if (list.includes('bad')) throw new Error('Item IDs: bad is not allowed');
			return list.map((id) => `${String(id)}@${zone}`);
		},
	});
	const checkedNode: INodeType = {
		description: { ...inputsNode.description, properties: [properties[0], properties[1], checked] },
	};
	const runChecked = (itemIds: string, extra: Partial<Parameters<typeof route>[0]> = {}) =>
		route({
			nodeType: checkedNode,
			rows: rows.map((row) => ({ ...row, resource: 'test', resourceName: 'Test' })),
			parameters: { resource: 'test', operation: 'reorder', itemIds },
			timezone: 'UTC',
			...extra,
		});

	it('maps the list after the shared checks, with the workflow time zone', async () => {
		const { requests } = await runChecked('a, b');
		expect(requests[0].body).toEqual({ item_ids: ['a@UTC', 'b@UTC'] });
	});

	it('refuses what the check throws, before anything is sent', async () => {
		await expect(runChecked('a, bad', { responses: [] })).rejects.toThrow('Item IDs: bad is not allowed');
	});
});

describe('listField inside n8n', () => {
	it('sends the IDs as a list in the body', async () => {
		const { requests } = await run({ operation: 'reorder', itemIds: '["lt_1", "lt_2"]' });
		expect(requests[0].body).toEqual({ item_ids: ['lt_1', 'lt_2'] });
	});

	it('takes the list from an expression, as after an Aggregate node', async () => {
		const { requests } = await run(
			{ operation: 'createMany', items: '={{ $json.items }}' },
			{ items: [{ items: [{ episode_id: 'ep_1' }, { episode_id: 'ep_2' }] }] },
		);
		expect(requests[0].body).toEqual({ items: [{ episode_id: 'ep_1' }, { episode_id: 'ep_2' }] });
	});

	it('refuses a list of 201 before anything is sent', async () => {
		const items = JSON.stringify(Array.from({ length: 201 }, (_, i) => ({ episode_id: `ep_${i}` })));
		await expect(run({ operation: 'createMany', items }, { responses: [] })).rejects.toThrow(
			'Items must hold 1 to 200 entries, and it holds 201',
		);
	});

	it('refuses an empty list before anything is sent', async () => {
		await expect(run({ operation: 'reorder', itemIds: '[]' }, { responses: [] })).rejects.toThrow(
			'Item IDs must hold at least one entry, and it holds 0',
		);
	});
});

describe('dateTimeField inside n8n', () => {
	it("sends a body date in UTC, read in the workflow's time zone", async () => {
		const { requests } = await run(
			{ operation: 'create', additionalFields: { watchedAt: '2026-11-30T12:00:00' } },
			{ timezone: 'Europe/Berlin' },
		);
		expect(requests[0].body).toEqual({
			content_type: 'movie',
			content_id: 'mo_1',
			watched_at: '2026-11-30T11:00:00Z',
		});
	});

	it('sends a query date from an expression', async () => {
		const { requests } = await run({
			operation: 'getEpisodes',
			updatedSince: '={{ DateTime.fromISO("2026-11-30T08:00:00", { zone: "UTC" }) }}',
		});
		expect(requests[0].qs).toEqual({ updated_since: '2026-11-30T08:00:00Z' });
	});

	it('sends nothing when the date is empty', async () => {
		const { requests } = await run({ operation: 'getEpisodes' });
		expect(requests[0].qs).toEqual({});
	});

	it('needs a scope when it is not inside a collection', () => {
		expect(() =>
			dateTimeField({ name: 'x', label: 'X', property: 'x', sendAs: 'query', description: 'X' }),
		).toThrow('a top-level date-time field needs resource and operations');
	});

	it('refuses a value that is not a date before anything is sent', async () => {
		await expect(
			run({ operation: 'getEpisodes', updatedSince: '={{ "soon" }}' }, { responses: [] }),
		).rejects.toThrow('Updated Since: "soon" is not a date and time');
	});
});
