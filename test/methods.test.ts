import { describe, expect, it, vi } from 'vitest';
import {
	NodeApiError,
	type IDataObject,
	type IHttpRequestOptions,
	type ILoadOptionsFunctions,
	type INode,
	type JsonObject,
} from 'n8n-workflow';
import { Picaflick } from '../nodes/Picaflick/Picaflick.node';
import { friendName } from '../nodes/Picaflick/methods/getFriends';
import { nodeProperties } from './support/description';
import { FILTER_PAGES } from '../nodes/Picaflick/methods/searchLists';

const node: INode = {
	id: 'node-1',
	name: 'Picaflick',
	type: 'picaflick',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

function apiError(status: number, code: string) {
	const cause = Object.assign(new Error(`Request failed with status code ${status}`), {
		isAxiosError: true,
		response: { status, headers: {}, data: { error: { code, message: code } } },
	});
	return new NodeApiError(node, cause as unknown as JsonObject);
}

/** A load options context whose requests are answered by `answer`, recording each. */
function context(answer: (path: string, qs: IDataObject) => IDataObject | Error) {
	const sent: Array<{ credential: string; path: string; qs: IDataObject }> = [];
	const httpRequestWithAuthentication = vi.fn(
		async (credential: string, options: IHttpRequestOptions) => {
			const path = String(options.url);
			const qs = { ...(options.qs as IDataObject) };
			sent.push({ credential, path, qs });
			const response = answer(path, qs);
			if (response instanceof Error) throw response;
			return response;
		},
	);
	const ctx = {
		getNode: () => node,
		getNodeParameter: () => 'accessToken',
		helpers: { httpRequestWithAuthentication },
	} as unknown as ILoadOptionsFunctions;
	return { ctx, sent };
}

const { loadOptions, listSearch } = new Picaflick().methods ?? {};

describe('the registered methods', () => {
	it('include every picker a field names, and no other', () => {
		const pickers = new Set<string>();
		const visit = (value: unknown): void => {
			if (Array.isArray(value)) value.forEach(visit);
			else if (value && typeof value === 'object') {
				const method = (value as { typeOptions?: { loadOptionsMethod?: string } }).typeOptions?.loadOptionsMethod;
				if (method) pickers.add(method);
				Object.values(value).forEach(visit);
			}
		};
		visit(nodeProperties);
		expect([...pickers].sort()).toEqual(Object.keys(loadOptions ?? {}).sort());
	});

	it('include every search a locator names, and no other', () => {
		const named = new Set(
			nodeProperties
				.filter((property) => property.type === 'resourceLocator')
				.flatMap((property) => property.modes ?? [])
				.map((mode) => mode.typeOptions?.searchListMethod)
				.filter(Boolean),
		);
		expect([...named].sort()).toEqual(Object.keys(listSearch ?? {}).sort());
	});
});

describe('getFriends', () => {
	it('reads every page of the caller friends, as name and user id, sorted by name', async () => {
		const { ctx, sent } = context((_path, qs) =>
			qs.cursor
				? { items: [{ id: 'us_2', username: 'ada', display_name: 'Ada' }], next_cursor: null }
				: { items: [{ id: 'us_1', username: 'zed', display_name: null }], next_cursor: 'c2' },
		);
		const options = await loadOptions!.getFriends.call(ctx);
		expect(options).toEqual([
			{ name: '@zed', value: 'us_1' },
			{ name: 'Ada (@ada)', value: 'us_2' },
		]);
		expect(sent).toEqual([
			{ credential: 'picaflickApi', path: '/users/me/friends', qs: { limit: 100 } },
			{ credential: 'picaflickApi', path: '/users/me/friends', qs: { limit: 100, cursor: 'c2' } },
		]);
	});

	it('gives an empty list, not an error, when the credential lacks friends:read', async () => {
		const { ctx } = context(() => apiError(403, 'missing_scope'));
		expect(await loadOptions!.getFriends.call(ctx)).toEqual([]);
	});

	it('passes any other error on', async () => {
		const { ctx } = context(() => apiError(402, 'plus_required'));
		await expect(loadOptions!.getFriends.call(ctx)).rejects.toMatchObject({ httpCode: '402' });
	});

	it('names a friend by display name and username, whichever they have', () => {
		expect(friendName({ id: 'us_1', display_name: 'Ada', username: 'ada' })).toBe('Ada (@ada)');
		expect(friendName({ id: 'us_1', display_name: 'Ada', username: null })).toBe('Ada');
		expect(friendName({ id: 'us_1', display_name: null, username: 'ada' })).toBe('@ada');
		expect(friendName({ id: 'us_1', display_name: null, username: null })).toBe('us_1');
	});
});

describe('getStreamingServices', () => {
	it('reads the services in one request, as name and service id, sorted by name', async () => {
		const { ctx, sent } = context(() => ({
			items: [
				{ id: 'pv_8', name: 'Netflix' },
				{ id: 'pv_9', name: 'Amazon Prime Video' },
			],
			next_cursor: null,
		}));
		expect(await loadOptions!.getStreamingServices.call(ctx)).toEqual([
			{ name: 'Amazon Prime Video', value: 'pv_9' },
			{ name: 'Netflix', value: 'pv_8' },
		]);
		expect(sent).toEqual([{ credential: 'picaflickApi', path: '/streaming-services', qs: {} }]);
	});
});

describe('searchLists', () => {
	const ME = { id: 'us_me', username: 'me', time_zone: 'UTC' };
	const page1 = {
		items: [
			{ id: 'li_1', name: 'Weekend', owner_id: 'us_me', share_path: '/list/aa11' },
			{ id: 'li_4', name: 'Movie Night', owner_id: 'us_sam', share_path: '/list/dd44' },
		],
		next_cursor: 'c2',
	};
	const page2 = {
		items: [
			{ id: 'li_2', name: 'Ghibli', owner_id: 'us_me', share_path: '/list/bb22' },
			{ id: 'li_3', name: 'Weekend horror', owner_id: 'us_me' },
		],
		next_cursor: null,
	};
	const answer = (path: string, qs: IDataObject) =>
		path === '/users/me' ? ME : qs.cursor === 'c2' ? page2 : page1;

	it('reads one page with no filter, marks lists you do not own, links each to its page, and hands on the cursor', async () => {
		const { ctx, sent } = context(answer);
		expect(await listSearch!.searchLists.call(ctx)).toEqual({
			results: [
				{ name: 'Movie Night (shared with you)', value: 'li_4', url: 'https://picaflick.app/list/dd44' },
				{ name: 'Weekend', value: 'li_1', url: 'https://picaflick.app/list/aa11' },
			],
			paginationToken: 'c2',
		});
		expect(sent).toContainEqual({ credential: 'picaflickApi', path: '/lists', qs: { limit: 100 } });
		expect(sent).toContainEqual({ credential: 'picaflickApi', path: '/users/me', qs: {} });
		expect(sent).toHaveLength(2);
	});

	it('reads the next page from the pagination token, and ends with no token', async () => {
		const { ctx, sent } = context(answer);
		expect(await listSearch!.searchLists.call(ctx, '', 'c2')).toEqual({
			results: [
				{ name: 'Ghibli', value: 'li_2', url: 'https://picaflick.app/list/bb22' },
				{ name: 'Weekend horror', value: 'li_3' },
			],
		});
		expect(sent).toContainEqual({ credential: 'picaflickApi', path: '/lists', qs: { limit: 100, cursor: 'c2' } });
	});

	it('with a filter, reads on past a page and keeps the lists whose name holds it, in any case', async () => {
		const { ctx } = context(answer);
		expect(await listSearch!.searchLists.call(ctx, '  WEEKEND ')).toEqual({
			results: [
				{ name: 'Weekend', value: 'li_1', url: 'https://picaflick.app/list/aa11' },
				{ name: 'Weekend horror', value: 'li_3' },
			],
		});
	});

	it('matches the filter against the name alone, not the mark', async () => {
		const { ctx } = context(answer);
		expect((await listSearch!.searchLists.call(ctx, 'shared')).results).toEqual([]);
	});

	it(`stops a filtered read after ${FILTER_PAGES} pages and hands on the cursor`, async () => {
		let page = 0;
		const { ctx, sent } = context((path) =>
			path === '/users/me'
				? ME
				: { items: [{ id: `li_${++page}`, name: 'Weekend', owner_id: 'us_me' }], next_cursor: `c${page + 1}` },
		);
		const result = await listSearch!.searchLists.call(ctx, 'weekend');
		expect(result.results).toHaveLength(FILTER_PAGES);
		expect(result.paginationToken).toBe(`c${FILTER_PAGES + 1}`);
		expect(sent.filter((request) => request.path === '/lists')).toHaveLength(FILTER_PAGES);
	});

	it('refuses a cursor it has already followed', async () => {
		const { ctx } = context((path) =>
			path === '/users/me' ? ME : { items: [{ id: 'li_1', name: 'Weekend' }], next_cursor: 'c2' },
		);
		await expect(listSearch!.searchLists.call(ctx, 'weekend', 'c2')).rejects.toThrow(/cursor/i);
	});

	it('leaves every list unmarked when your account cannot be read', async () => {
		const { ctx } = context((path, qs) => (path === '/users/me' ? apiError(403, 'missing_scope') : answer(path, qs)));
		expect((await listSearch!.searchLists.call(ctx)).results.map((list) => list.name)).toEqual([
			'Movie Night',
			'Weekend',
		]);
	});
});

describe('searchOwnLists', () => {
	it('reads only your own lists, with no mark and no account read', async () => {
		const { ctx, sent } = context(() => ({
			items: [{ id: 'li_1', name: 'Weekend', owner_id: 'us_me', share_path: '/list/aa11' }],
			next_cursor: null,
		}));
		expect(await listSearch!.searchOwnLists.call(ctx)).toEqual({
			results: [{ name: 'Weekend', value: 'li_1', url: 'https://picaflick.app/list/aa11' }],
		});
		expect(sent).toEqual([{ credential: 'picaflickApi', path: '/users/me/lists', qs: { limit: 100 } }]);
	});
});

describe('the List field', () => {
	const listField = (resource: string, operation: string) =>
		nodeProperties.find(
			(property) =>
				property.name === 'listId' &&
				(property.displayOptions?.show?.resource as string[]).includes(resource) &&
				(property.displayOptions?.show?.operation as string[]).includes(operation),
		)!;
	const search = (resource: string, operation: string) =>
		listField(resource, operation).modes?.find((mode) => mode.name === 'list')?.typeOptions?.searchListMethod;

	it('offers only your own lists where only the owner may act: List Delete and List Update', () => {
		expect(search('list', 'delete')).toBe('searchOwnLists');
		expect(search('list', 'update')).toBe('searchOwnLists');
	});

	it('offers every list you can see for the reads, and for List Item, where editors may write', () => {
		for (const operation of ['get', 'getLastChange', 'getMembers']) expect(search('list', operation)).toBe('searchLists');
		for (const operation of ['add', 'delete', 'getAll', 'reorder', 'update']) {
			expect(search('listItem', operation)).toBe('searchLists');
		}
	});
});
