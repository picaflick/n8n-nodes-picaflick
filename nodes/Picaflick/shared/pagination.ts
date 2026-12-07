/**
 * Cursor pagination for every Return All.
 *
 * Every Picaflick list answers `{ items, next_cursor }`. `cursorPagination`
 * asks for the largest page the route allows, sends each page's `next_cursor`
 * as the next request's `cursor`, and returns every item as its own n8n item.
 * The cursor never reaches the user.
 *
 * Rate limits. A person's budget holds 100 requests and refills at 25 a
 * minute, so a long Return All can hit a 429 part way through. The paginator
 * then waits and asks for the same page again, at most three times. The wait
 * ends early, with the execution, when the user cancels it.
 *
 * Two guards against a server that never stops, each a NodeOperationError: a
 * page that hands back a cursor already followed, and more than MAX_PAGES
 * pages (100,000 records at 100 a page), with an error that says to use
 * Limit or a filter.
 *
 * How a 429 reaches this function (read from n8n-core
 * 2.49.9 and run through the routing harness in test/pagination.test.ts):
 * `makeRoutingRequest` calls `helpers.httpRequestWithAuthentication`, whose
 * HTTP client throws an Axios-style error for any status of 400 or more, and
 * `httpRequestWithAuthentication` wraps that in a `NodeApiError` (for the
 * token credential and the OAuth2 one alike). So the error caught here is a
 * `NodeApiError` with `httpCode` '429', and the response headers sit on its
 * `cause`: `error.cause.response.headers['retry-after']`. Axios lowercases
 * header names; the lookup below ignores case anyway, and also reads an
 * unwrapped error's `response` in case a future n8n stops wrapping.
 */
import type {
	DeclarativeRestApiSettings,
	IDataObject,
	IExecutePaginationFunctions,
	INode,
	INodeExecutionData,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError, sleep } from 'n8n-workflow';
import { describeApiError, header, headersOf, operationContext } from './errors';

/** The page size a Return All asks for: the most the API allows. */
export const PAGE_SIZE = 100;
/** Search allows at most 15 per page. */
export const SEARCH_PAGE_SIZE = 15;
/** The most a 429 makes the paginator wait, in seconds, whatever Retry-After says. */
export const MAX_RATE_LIMIT_WAIT_SECONDS = 60;
/** The wait when a 429 carries no usable Retry-After, in seconds. */
export const DEFAULT_RATE_LIMIT_WAIT_SECONDS = 5;
/** How many times one page is asked for again after a 429. */
export const MAX_RATE_LIMIT_RETRIES = 3;
/**
 * The most pages one Return All reads: 100,000 records at 100 a page, far
 * more than any one account holds, and about 67 minutes of the rate budget's
 * refill. Past it the paginator stops with an error rather than run on.
 */
export const MAX_PAGES = 1000;

interface Page {
	items?: IDataObject[];
	next_cursor?: string | null;
}

/** The page size for a request: 15 for search, 100 for everything else. */
export function pageSize(requestOptions: DeclarativeRestApiSettings.ResultOptions): number {
	const url = String(requestOptions.options.url ?? '');
	return /^\/search(?:[/?]|$)/.test(url) ? SEARCH_PAGE_SIZE : PAGE_SIZE;
}

function statusOf(error: unknown): number | undefined {
	if (!error || typeof error !== 'object') return undefined;
	const { httpCode, response, cause } = error as {
		httpCode?: unknown;
		response?: { status?: unknown };
		cause?: { response?: { status?: unknown } };
	};
	const status = Number(httpCode ?? response?.status ?? cause?.response?.status);
	return Number.isFinite(status) ? status : undefined;
}

/**
 * How long to wait before asking again after `error`, in seconds, or
 * undefined when the error is not worth waiting out: a 429, or a 503 that
 * carries Retry-After (Search answers one while it is busy, and asks to be
 * asked again). Reads Retry-After as seconds or as an HTTP date, and never
 * waits more than 60 seconds. Only reads are retried this way, so nothing is
 * written twice.
 */
export function rateLimitWaitSeconds(error: unknown, now: number = Date.now()): number | undefined {
	const status = statusOf(error);
	const retryAfter = header(headersOf(error), 'retry-after')?.trim();
	if (status !== 429 && !(status === 503 && retryAfter)) return undefined;
	let seconds = DEFAULT_RATE_LIMIT_WAIT_SECONDS;
	if (retryAfter && /^\d+(?:\.\d+)?$/.test(retryAfter)) {
		seconds = Number(retryAfter);
	} else if (retryAfter) {
		const date = Date.parse(retryAfter);
		if (!Number.isNaN(date)) seconds = Math.max(0, Math.ceil((date - now) / 1000));
	}
	return Math.min(seconds, MAX_RATE_LIMIT_WAIT_SECONDS);
}

async function requestPage(
	this: IExecutePaginationFunctions,
	requestOptions: DeclarativeRestApiSettings.ResultOptions,
): Promise<INodeExecutionData[]> {
	for (let retries = 0; ; retries++) {
		try {
			return await this.makeRoutingRequest(requestOptions);
		} catch (error) {
			const read = String(requestOptions.options.method ?? 'GET').toUpperCase() === 'GET';
			// A write that answered 503 may have been written, so it is never sent again.
			const wait = statusOf(error) === 503 && !read ? undefined : rateLimitWaitSeconds(error);
			if (wait === undefined || retries >= MAX_RATE_LIMIT_RETRIES) {
				// Hands back the same error when it is a NodeApiError already, as it is
				// for every HTTP error.
				throw describeApiError(
					new NodeApiError(this.getNode(), error as JsonObject),
					operationContext(this, requestOptions),
				);
			}
			// Ends early, with the abort's error, when the execution is cancelled.
			await sleep(wait * 1000, this.getExecutionCancelSignal?.());
		}
	}
}

/**
 * The error for a page that hands back a cursor already followed: the API
 * would answer the same pages again, forever. Shared with the pickers.
 */
export function repeatedCursor(node: INode): NodeOperationError {
	return new NodeOperationError(node, 'Stopped reading pages: the API sent a page cursor it had already sent', {
		description: 'Nothing was returned, since the list read so far may be incomplete. Try again.',
	});
}

/**
 * The pagination function for every Return All. Wire it through
 * `returnAllAndLimit` in shared/fields.ts rather than by hand.
 *
 * n8n uses a field's pagination function whenever the field is shown, and
 * every operation sends through a pagination function (`sendRequest`, see
 * shared/errors.ts), so this one also runs with Return All off: it then sends
 * the one request, with the same waits as a page of Return All.
 */
export async function cursorPagination(
	this: IExecutePaginationFunctions,
	requestOptions: DeclarativeRestApiSettings.ResultOptions,
): Promise<INodeExecutionData[]> {
	if (this.getNodeParameter('returnAll', false) !== true) {
		// One page, waiting out a 429 or a busy 503 as Return All does.
		return await requestPage.call(this, requestOptions);
	}
	const qs = (requestOptions.options.qs ??= {}) as IDataObject;
	qs.limit = pageSize(requestOptions);
	delete qs.cursor;
	const results: INodeExecutionData[] = [];
	const followed = new Set<string>();
	let cursor: string | undefined;
	for (let pages = 0; ; pages++) {
		if (pages === MAX_PAGES) {
			throw new NodeOperationError(
				this.getNode(),
				`Return All stopped after ${MAX_PAGES} pages (${MAX_PAGES * PAGE_SIZE} records at most)`,
				{ description: 'Turn Return All off and set a Limit, or add a filter, to read fewer records.' },
			);
		}
		if (cursor) {
			qs.cursor = cursor;
			followed.add(cursor);
		}
		const [response] = await requestPage.call(this, requestOptions);
		const page = (response?.json ?? {}) as Page;
		results.push(...(page.items ?? []).map((json) => ({ json })));
		cursor = page.next_cursor ?? undefined;
		if (!cursor) break;
		// A cursor already followed would read the same pages again, forever.
		if (followed.has(cursor)) throw repeatedCursor(this.getNode());
	}
	return results;
}
