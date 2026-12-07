import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	NodeApiError,
	type DeclarativeRestApiSettings,
	type IDataObject,
	type IExecutePaginationFunctions,
	type INode,
	type INodeExecutionData,
	type INodeType,
	type JsonObject,
} from 'n8n-workflow';
import {
	MAX_PAGES,
	cursorPagination,
	pageSize,
	rateLimitWaitSeconds,
} from '../nodes/Picaflick/shared/pagination';
import { route } from './harness';

const node: INode = {
	id: 'node-1',
	name: 'Picaflick',
	type: 'picaflick',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

/** The error n8n's makeRoutingRequest throws for an HTTP error status. */
function httpError(status: number, headers: Record<string, string> = {}) {
	const cause = Object.assign(new Error(`Request failed with status code ${status}`), {
		isAxiosError: true,
		response: { status, headers, data: { error: { code: 'rate_limited' } } },
	});
	return new NodeApiError(node, cause as unknown as JsonObject);
}

type Answer = IDataObject | Error;

/** A fake makeRoutingRequest that answers in order and records each page's query. */
function fakePaging(answers: Answer[] | ((index: number) => Answer), signal?: AbortSignal) {
	const sent: IDataObject[] = [];
	const makeRoutingRequest = vi.fn(
		async (requestOptions: DeclarativeRestApiSettings.ResultOptions) => {
			sent.push({ ...(requestOptions.options.qs as IDataObject) });
			const answer = typeof answers === 'function' ? answers(sent.length - 1) : answers.shift();
			if (!answer) throw new Error('No answer left');
			if (answer instanceof Error) throw answer;
			return [{ json: answer }] as INodeExecutionData[];
		},
	);
	const context = {
		makeRoutingRequest,
		getNode: () => node,
		getExecutionCancelSignal: () => signal,
		getNodeParameter: (name: string) => name === 'returnAll',
	} as unknown as IExecutePaginationFunctions;
	return { context, sent, makeRoutingRequest };
}

function options(url: string, qs: IDataObject = {}): DeclarativeRestApiSettings.ResultOptions {
	return { options: { url, qs }, preSend: [], postReceive: [] };
}

describe('cursorPagination', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('returns every item in order, sending the cursor on pages 2 and 3 only', async () => {
		const { context, sent } = fakePaging([
			{ items: [{ id: 1 }, { id: 2 }], next_cursor: 'c2' },
			{ items: [{ id: 3 }], next_cursor: 'c3' },
			{ items: [{ id: 4 }], next_cursor: null },
		]);
		const items = await cursorPagination.call(context, options('/people/x/credits'));
		expect(items.map((item) => item.json.id)).toEqual([1, 2, 3, 4]);
		expect(sent).toEqual([{ limit: 100 }, { limit: 100, cursor: 'c2' }, { limit: 100, cursor: 'c3' }]);
	});

	it('keeps the filters on every page', async () => {
		const { context, sent } = fakePaging([
			{ items: [{ id: 1 }], next_cursor: 'c2' },
			{ items: [{ id: 2 }], next_cursor: null },
		]);
		await cursorPagination.call(
			context,
			options('/people/x/credits', { credit_type: 'cast', include: 'content' }),
		);
		for (const query of sent) {
			expect(query).toMatchObject({ credit_type: 'cast', include: 'content' });
		}
	});

	it('asks search for pages of 15', async () => {
		const { context, sent } = fakePaging([{ items: [], next_cursor: null }]);
		await cursorPagination.call(context, options('/search', { query: 'dune' }));
		expect(sent[0]).toEqual({ query: 'dune', limit: 15 });
	});

	// Search leaves out titles not fetched in time, so a page can be short and
	// still have more after it.
	it('follows the cursor after a search page shorter than its limit', async () => {
		const { context, sent } = fakePaging([
			{ items: [{ id: 1 }, { id: 2 }], next_cursor: 'c2' },
			{ items: [{ id: 3 }], next_cursor: null },
		]);
		const items = await cursorPagination.call(context, options('/search', { query: 'dune' }));
		expect(sent).toEqual([
			{ query: 'dune', limit: 15 },
			{ query: 'dune', limit: 15, cursor: 'c2' },
		]);
		expect(items.map((item) => item.json.id)).toEqual([1, 2, 3]);
	});

	it('waits out a 429 with Retry-After: 2 once, for 2 seconds, and loses no page', async () => {
		const { context, makeRoutingRequest } = fakePaging([
			{ items: [{ id: 1 }], next_cursor: 'c2' },
			httpError(429, { 'retry-after': '2' }),
			{ items: [{ id: 2 }], next_cursor: null },
		]);
		const done = cursorPagination.call(context, options('/people/x/credits'));
		await vi.advanceTimersByTimeAsync(1999);
		expect(makeRoutingRequest).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(1);
		const items = await done;
		expect(makeRoutingRequest).toHaveBeenCalledTimes(3);
		expect(makeRoutingRequest.mock.calls[2][0].options.qs).toMatchObject({ cursor: 'c2' });
		expect(items.map((item) => item.json.id)).toEqual([1, 2]);
	});

	it('surfaces the error after four 429s in a row', async () => {
		const { context, makeRoutingRequest } = fakePaging([
			httpError(429, { 'retry-after': '1' }),
			httpError(429, { 'retry-after': '1' }),
			httpError(429, { 'retry-after': '1' }),
			httpError(429, { 'retry-after': '1' }),
		]);
		const done = cursorPagination.call(context, options('/people/x/credits'));
		const caught = done.catch((error: unknown) => error);
		await vi.advanceTimersByTimeAsync(3000);
		const error = await caught;
		expect(error).toBeInstanceOf(NodeApiError);
		expect((error as NodeApiError).httpCode).toBe('429');
		expect(makeRoutingRequest).toHaveBeenCalledTimes(4);
	});

	it('does not retry any other error, and hands it on unchanged', async () => {
		const forbidden = httpError(403);
		const { context, makeRoutingRequest } = fakePaging([forbidden]);
		await expect(cursorPagination.call(context, options('/people/x/credits'))).rejects.toBe(
			forbidden,
		);
		expect(makeRoutingRequest).toHaveBeenCalledTimes(1);
	});

	it('stops with an error when a page hands back a cursor it has already followed', async () => {
		const { context, sent } = fakePaging([
			{ items: [{ id: 1 }], next_cursor: 'c2' },
			{ items: [{ id: 2 }], next_cursor: 'c3' },
			{ items: [{ id: 3 }], next_cursor: 'c2' },
		]);
		await expect(cursorPagination.call(context, options('/x'))).rejects.toThrow(
			'Stopped reading pages: the API sent a page cursor it had already sent',
		);
		expect(sent).toHaveLength(3);
	});

	it(`stops with an error after ${MAX_PAGES} pages`, async () => {
		const { context, sent } = fakePaging((index) => ({ items: [{ id: index }], next_cursor: `c${index + 2}` }));
		await expect(cursorPagination.call(context, options('/x'))).rejects.toThrow(
			`Return All stopped after ${MAX_PAGES} pages`,
		);
		expect(sent).toHaveLength(MAX_PAGES);
	});

	it('stops waiting out a 429 when the execution is cancelled', async () => {
		const controller = new AbortController();
		const { context, sent } = fakePaging(
			[{ items: [{ id: 1 }], next_cursor: 'c2' }, httpError(429, { 'retry-after': '60' })],
			controller.signal,
		);
		const done = cursorPagination.call(context, options('/x'));
		const outcome = expect(done).rejects.toThrow('cancelled');
		await vi.advanceTimersByTimeAsync(1000);
		controller.abort(new Error('cancelled'));
		await outcome;
		expect(sent).toHaveLength(2);
	});

	it('returns no items and no error for an empty first page', async () => {
		const { context } = fakePaging([{ items: [], next_cursor: null }]);
		expect(await cursorPagination.call(context, options('/people/x/credits'))).toEqual([]);
	});
});

describe('one page with Return All off', () => {
	it('waits out a busy 503 and sends the request again', async () => {
		vi.useFakeTimers();
		try {
			const { context, makeRoutingRequest } = fakePaging([
				httpError(503, { 'retry-after': '1' }),
				{ items: [{ id: 1 }], next_cursor: 'c2' },
			]);
			const onePage = { ...context, getNodeParameter: () => false } as unknown as IExecutePaginationFunctions;
			const done = cursorPagination.call(onePage, options('/search', { query: 'Heat', limit: 10 }));
			await vi.advanceTimersByTimeAsync(1000);
			expect(await done).toEqual([{ json: { items: [{ id: 1 }], next_cursor: 'c2' } }]);
			expect(makeRoutingRequest).toHaveBeenCalledTimes(2);
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('a busy 503 on a write', () => {
	it('is never sent again, since the write may have been made', async () => {
		const { context, makeRoutingRequest } = fakePaging([httpError(503, { 'retry-after': '1' })]);
		const write: DeclarativeRestApiSettings.ResultOptions = {
			options: { url: '/things', method: 'POST', qs: {} },
			preSend: [],
			postReceive: [],
		};
		await expect(cursorPagination.call(context, write)).rejects.toThrow();
		expect(makeRoutingRequest).toHaveBeenCalledTimes(1);
	});
});

describe('rateLimitWaitSeconds', () => {
	it('reads Retry-After in seconds, whatever its case', () => {
		expect(rateLimitWaitSeconds(httpError(429, { 'Retry-After': '7' }))).toBe(7);
	});

	it('reads Retry-After as an HTTP date', () => {
		const now = Date.parse('2026-11-30T12:00:00Z');
		const error = httpError(429, { 'retry-after': 'Mon, 30 Nov 2026 12:00:09 GMT' });
		expect(rateLimitWaitSeconds(error, now)).toBe(9);
	});

	it('waits at most 60 seconds', () => {
		expect(rateLimitWaitSeconds(httpError(429, { 'retry-after': '600' }))).toBe(60);
	});

	it('waits 5 seconds when there is no Retry-After', () => {
		expect(rateLimitWaitSeconds(httpError(429))).toBe(5);
	});

	it('waits out a busy 503 that says when to ask again, and no other 503', () => {
		expect(rateLimitWaitSeconds(httpError(503, { 'Retry-After': '1' }))).toBe(1);
		expect(rateLimitWaitSeconds(httpError(503))).toBeUndefined();
	});

	it('is undefined for anything but a 429 or a busy 503', () => {
		expect(rateLimitWaitSeconds(httpError(500))).toBeUndefined();
		expect(rateLimitWaitSeconds(new Error('network'))).toBeUndefined();
	});

	it('reads an unwrapped HTTP error too', () => {
		const bare = { response: { status: 429, headers: { 'retry-after': '3' } } };
		expect(rateLimitWaitSeconds(bare)).toBe(3);
	});
});

describe('pageSize', () => {
	it('is 15 for search and 100 for the rest', () => {
		expect(pageSize(options('/search'))).toBe(15);
		expect(pageSize(options('/searches'))).toBe(100);
		expect(pageSize(options('/users/me/watches'))).toBe(100);
	});
});

/** A 429 thrown inside n8n's own RoutingNode reaches the paginator with its headers. */
describe('cursorPagination inside n8n', () => {
	const pagedNode: INodeType = {
		description: {
			displayName: 'Paged',
			name: 'paged',
			group: ['input'],
			version: 1,
			description: 'A paged list for the test',
			defaults: { name: 'Paged' },
			inputs: ['main'],
			outputs: ['main'],
			requestDefaults: { baseURL: 'https://picaflick.app/api/v1' },
			properties: [
				{
					displayName: 'Return All',
					name: 'returnAll',
					type: 'boolean',
					default: true,
					routing: {
						request: { method: 'GET', url: '/people/x/credits' },
						send: { paginate: '={{ $value }}' },
						operations: { pagination: cursorPagination },
					},
				},
			],
		},
	};

	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('fails at once on a 503 with no Retry-After', async () => {
		await expect(
			route({
				nodeType: pagedNode,
				parameters: {},
				responses: [{ statusCode: 503, body: { error: { code: 'service_unavailable', message: 'Down' } } }],
			}),
		).rejects.toThrow('Down');
	});

	it('waits out a 429 and carries on', async () => {
		const done = route({
			nodeType: pagedNode,
			parameters: {},
			responses: [
				{ body: { items: [{ id: 1 }], next_cursor: 'c2' } },
				{ statusCode: 429, headers: { 'retry-after': '2' }, body: { error: { code: 'rate_limited' } } },
				{ body: { items: [{ id: 2 }], next_cursor: null } },
			],
		});
		await vi.advanceTimersByTimeAsync(2000);
		const { requests, output } = await done;
		expect(output).toEqual([{ id: 1 }, { id: 2 }]);
		expect(requests.map((r) => r.qs)).toEqual([
			{ limit: 100 },
			{ limit: 100, cursor: 'c2' },
			{ limit: 100, cursor: 'c2' },
		]);
	});
});
