import { describe, expect, it } from 'vitest';
import type { INodeProperties } from 'n8n-workflow';
import { route, routeOne } from '../harness';
import { defaultKey, suppliedKey } from '../../nodes/Picaflick/shared/idempotency';
import { listItemResource } from '../../nodes/Picaflick/resources/listItem';

const listItem = (parameters: Record<string, unknown>) => ({
	parameters: { resource: 'listItem', ...parameters },
});

const page = (ids: string[], nextCursor: string | null = null) => ({
	body: { items: ids.map((id) => ({ id })), next_cursor: nextCursor },
});

describe('List Item: Get Many', () => {
	it('reads one page of items, up to the Limit, as one item per list item', async () => {
		const { requests, output } = await route({
			...listItem({ operation: 'getAll', listId: 'li_1', limit: 2 }),
			responses: [page(['lt_1', 'lt_2'], 'c2')],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].path).toBe('/lists/li_1/items');
		expect(requests[0].qs).toEqual({ limit: 2 });
		expect(output).toEqual([{ id: 'lt_1' }, { id: 'lt_2' }]);
	});

	it('pages through every item with Return All', async () => {
		const { requests, output } = await route({
			...listItem({ operation: 'getAll', listId: 'li_1', returnAll: true }),
			responses: [page(['lt_1'], 'c2'), page(['lt_2'])],
		});
		expect(requests.map((r) => r.qs)).toEqual([{ limit: 100 }, { limit: 100, cursor: 'c2' }]);
		expect(output).toEqual([{ id: 'lt_1' }, { id: 'lt_2' }]);
	});

	it("sends Filters' Movie ID as content_id, trimmed, beside the Limit", async () => {
		const request = await routeOne({
			...listItem({ operation: 'getAll', listId: 'li_1', limit: 5, filters: { contentId: ' mo_4kq7x2mp ' } }),
			responses: [page([])],
		});
		expect(request.path).toBe('/lists/li_1/items');
		expect(request.qs).toEqual({ limit: 5, content_id: 'mo_4kq7x2mp' });
	});

	it('sends no content_id when the filter is empty or only spaces', async () => {
		const request = await routeOne({
			...listItem({ operation: 'getAll', listId: 'li_1', limit: 5, filters: { contentId: '  ' } }),
			responses: [page([])],
		});
		expect(request.qs).toEqual({ limit: 5 });
	});

	it('encodes a list ID that has a slash in it', async () => {
		const request = await routeOne({
			...listItem({ operation: 'getAll', listId: 'a/b' }),
			responses: [page([])],
		});
		expect(request.path).toBe('/lists/a%2Fb/items');
	});

	it('is the default operation of the resource', async () => {
		const request = await routeOne({ ...listItem({ listId: 'li_1' }), responses: [page([])] });
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/lists/li_1/items');
	});
});

describe('List Item: Add', () => {
	const key = defaultKey({
		executionId: 'exec-1',
		nodeId: 'node-1',
		runIndex: 0,
		itemIndex: 0,
		operation: 'listItem.add',
	});

	it('adds a movie by ID, sending the default idempotency key', async () => {
		const { requests, output } = await route({
			...listItem({ operation: 'add', listId: 'li_1', contentId: 'tt0133093' }),
			responses: [{ statusCode: 201, body: { id: 'lt_1', content_id: 'mo_4kq7x2mp' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('POST');
		expect(requests[0].path).toBe('/lists/li_1/items');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toEqual({ content_type: 'movie', content_id: 'tt0133093' });
		expect(requests[0].headers['Idempotency-Key']).toBe(key);
		expect(output).toEqual([{ id: 'lt_1', content_id: 'mo_4kq7x2mp' }]);
	});

	it('adds a person with a note, trimming the ID', async () => {
		const request = await routeOne(
			listItem({
				operation: 'add',
				listId: 'li_1',
				itemType: 'person',
				contentId: ' nm0000206 ',
				additionalFields: { note: 'Best in **John Wick**' },
			}),
		);
		expect(request.body).toEqual({
			content_type: 'person',
			content_id: 'nm0000206',
			note: 'Best in **John Wick**',
		});
	});

	it('adds a block of text, with no content type or ID', async () => {
		const request = await routeOne(
			listItem({
				operation: 'add',
				listId: 'li_1',
				itemType: 'text',
				contentId: 'mo_ignored',
				text: 'The 2000s',
			}),
		);
		expect(request.body).toEqual({ text: 'The 2000s' });
	});

	it('takes the title ID from the input item', async () => {
		const request = await routeOne({
			...listItem({ operation: 'add', listId: 'li_1', contentId: '={{ $json.tmdb }}' }),
			items: [{ tmdb: 'tmdb:603' }],
		});
		expect(request.body).toEqual({ content_type: 'movie', content_id: 'tmdb:603' });
	});

	it('sends the Idempotency Key option as a key scoped to the node', async () => {
		const request = await routeOne(
			listItem({
				operation: 'add',
				listId: 'li_1',
				contentId: '603',
				options: { idempotencyKey: 'row-17' },
			}),
		);
		expect(request.headers['Idempotency-Key']).toBe(suppliedKey('row-17', 'node-1', 'listItem.add'));
	});

	it('sends a number from an expression as a text ID', async () => {
		const request = await routeOne({
			...listItem({ operation: 'add', listId: 'li_1', contentId: '={{ $json.tmdb }}' }),
			items: [{ tmdb: 603 }],
		});
		expect(request.body).toEqual({ content_type: 'movie', content_id: '603' });
	});

	it('sends a number from an expression as text, for a block of text and a note', async () => {
		const request = await routeOne({
			...listItem({
				operation: 'add',
				listId: 'li_1',
				itemType: 'text',
				text: '={{ $json.year }}',
				additionalFields: { note: '={{ $json.rank }}' },
			}),
			items: [{ year: 1999, rank: 1 }],
		});
		expect(request.body).toEqual({ text: '1999', note: '1' });
	});
});

describe('List Item: Update', () => {
	it('changes the note and the words, and outputs the item', async () => {
		const { requests, output } = await route({
			...listItem({
				operation: 'update',
				listId: 'li_1',
				itemId: 'lt_4kq7',
				updateFields: { note: 'Still great', text: 'The 1990s' },
			}),
			responses: [{ body: { id: 'lt_4kq7', note: 'Still great' } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('PATCH');
		expect(requests[0].path).toBe('/lists/li_1/items/lt_4kq7');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].headers['Idempotency-Key']).toBeUndefined();
		expect(requests[0].body).toEqual({ note: 'Still great', text: 'The 1990s' });
		expect(output).toEqual([{ id: 'lt_4kq7', note: 'Still great' }]);
	});

	it('keeps a field left empty as it is, sending only what is set', async () => {
		const request = await routeOne(
			listItem({
				operation: 'update',
				listId: 'li_1',
				itemId: 'lt_1',
				updateFields: { note: '', text: 'The 1990s' },
			}),
		);
		expect(request.body).toEqual({ text: 'The 1990s' });
	});

	it('clears the note picked in Clear Fields by sending null', async () => {
		const request = await routeOne(
			listItem({
				operation: 'update',
				listId: 'li_1',
				itemId: 'lt_1',
				updateFields: { text: 'The 1990s', clearFields: ['note'] },
			}),
		);
		expect(request.body).toEqual({ text: 'The 1990s', note: null });
	});

	it('takes Clear Fields as comma-separated text from an expression', async () => {
		const request = await routeOne(
			listItem({ operation: 'update', listId: 'li_1', itemId: 'lt_1', updateFields: { clearFields: '={{ "note" }}' } }),
		);
		expect(request.body).toEqual({ note: null });
	});

	it.each([
		['no Update Fields', {}],
		['only empty values', { note: '', text: '', clearFields: [] }],
	])('refuses an Update with %s, before sending anything', async (_case, updateFields) => {
		await expect(
			route({
				...listItem({ operation: 'update', listId: 'li_1', itemId: 'lt_1', updateFields }),
				responses: [],
			}),
		).rejects.toThrow('Pick at least one field to change or clear in Update Fields');
	});

	it('refuses a field that is both set and cleared, before sending anything', async () => {
		await expect(
			route({
				...listItem({
					operation: 'update',
					listId: 'li_1',
					itemId: 'lt_1',
					updateFields: { note: 'Still great', clearFields: ['note'] },
				}),
				responses: [],
			}),
		).rejects.toThrow('Note is both set and cleared; pick one');
	});

	it('refuses a Clear Fields entry it does not know, before sending anything', async () => {
		await expect(
			route({
				...listItem({
					operation: 'update',
					listId: 'li_1',
					itemId: 'lt_1',
					updateFields: { clearFields: '={{ "text" }}' },
				}),
				responses: [],
			}),
		).rejects.toThrow('Clear Fields cannot clear text');
	});

	it('encodes an item ID that has a slash in it', async () => {
		const request = await routeOne(
			listItem({ operation: 'update', listId: 'li_1', itemId: 'a/b', updateFields: { note: 'x' } }),
		);
		expect(request.path).toBe('/lists/li_1/items/a%2Fb');
	});
});

describe('List Item: Delete', () => {
	it('takes the item off the list and outputs deleted: true for its 204', async () => {
		const { requests, output } = await route({
			...listItem({ operation: 'delete', listId: 'li_1', itemId: 'lt_4kq7' }),
			responses: [{ statusCode: 204 }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('DELETE');
		expect(requests[0].path).toBe('/lists/li_1/items/lt_4kq7');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].body).toBeUndefined();
		expect(output).toEqual([{ deleted: true }]);
	});
});

describe('List Item: Reorder', () => {
	it('sends every item ID from JSON text as item_ids', async () => {
		const { requests, output } = await route({
			...listItem({ operation: 'reorder', listId: 'li_1', itemIds: '["lt_4kq8", "lt_4kq7"]' }),
			responses: [{ body: { item_ids: ['lt_4kq8', 'lt_4kq7'] } }],
		});
		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('PUT');
		expect(requests[0].path).toBe('/lists/li_1/item-order');
		expect(requests[0].qs).toEqual({});
		expect(requests[0].headers['Idempotency-Key']).toBeUndefined();
		expect(requests[0].body).toEqual({ item_ids: ['lt_4kq8', 'lt_4kq7'] });
		expect(output).toEqual([{ item_ids: ['lt_4kq8', 'lt_4kq7'] }]);
	});

	it('takes the list from an expression', async () => {
		const request = await routeOne({
			...listItem({ operation: 'reorder', listId: 'li_1', itemIds: '={{ $json.ids }}' }),
			items: [{ ids: ['lt_3', 'lt_1', 'lt_2'] }],
		});
		expect(request.body).toEqual({ item_ids: ['lt_3', 'lt_1', 'lt_2'] });
	});

	it('takes comma-separated text from an expression', async () => {
		const request = await routeOne({
			...listItem({ operation: 'reorder', listId: 'li_1', itemIds: '={{ $json.ids }}' }),
			items: [{ ids: 'lt_2, lt_1' }],
		});
		expect(request.body).toEqual({ item_ids: ['lt_2', 'lt_1'] });
	});

	it('refuses an empty list before anything is sent', async () => {
		await expect(
			route({
				...listItem({ operation: 'reorder', listId: 'li_1', itemIds: '[]' }),
				responses: [],
			}),
		).rejects.toThrow('Item IDs must hold at least one entry, and it holds 0');
	});

	it('refuses an entry that is not an ID before anything is sent', async () => {
		await expect(
			route({
				...listItem({ operation: 'reorder', listId: 'li_1', itemIds: '["lt_1", 2]' }),
				responses: [],
			}),
		).rejects.toThrow('Item IDs: entry 2 must be an ID');
	});

	it('shows the notice only for Reorder, just above Item IDs, linking to the README', () => {
		const properties = listItemResource.properties;
		const notices = properties.filter((p: INodeProperties) => p.type === 'notice');
		expect(notices).toHaveLength(1);
		const [notice] = notices;
		expect(notice.displayOptions?.show).toEqual({ resource: ['listItem'], operation: ['reorder'] });
		// n8n draws a notice's link in the notice's own color, so the address is
		// written out as the link text, where it can be seen.
		expect(notice.displayName.replace(/<[^>]*>/g, '')).toBe(
			'Send every item in the list, in the new order. Read how to build this list before using Reorder: github.com/picaflick/n8n-nodes-picaflick#reordering-a-list',
		);
		expect(notice.displayName).toMatch(/>github\.com\/picaflick\/n8n-nodes-picaflick#reordering-a-list<\/a>$/);
		expect(notice.displayName).toContain(
			'href="https://github.com/picaflick/n8n-nodes-picaflick#reordering-a-list"',
		);
		const index = properties.indexOf(notice);
		expect(properties[index + 1].name).toBe('itemIds');
	});
});
