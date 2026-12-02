import type {
	IDataObject,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	RequestPath,
	WithRequestTarget,
} from 'n8n-workflow';
import { API_BASE } from './origin';
import { NodeOperationError } from 'n8n-workflow';
import { PAGE_SIZE, repeatedCursor } from './pagination';

/**
 * The credential type for a value of the node's Authentication option:
 * `accessToken` uses picaflickApi, and `oAuth2` (the default) picaflickOAuth2Api.
 */
export function credentialTypeFor(authentication: unknown): string {
	return authentication === 'accessToken' ? 'picaflickApi' : 'picaflickOAuth2Api';
}

/**
 * The one request helper for `loadOptions` and `listSearch` methods. Operations
 * never call it: they are declarative and go through `requestDefaults` and
 * `routing`. Build the path with `requestPath`, which encodes every value put
 * into it: requestPath`/users/${userId}/friends`.
 */
export async function picaflickRequest(
	this: ILoadOptionsFunctions,
	method: IHttpRequestMethods,
	path: RequestPath,
	qs: IDataObject = {},
	body?: IDataObject,
): Promise<IDataObject> {
	const authentication = this.getNodeParameter('authentication', 'oAuth2');
	const options: WithRequestTarget<IHttpRequestOptions> = {
		method,
		baseURL: API_BASE,
		url: path,
		qs,
		json: true,
	};
	if (body !== undefined) {
		options.body = body;
	}
	return (await this.helpers.httpRequestWithAuthentication.call(
		this,
		credentialTypeFor(authentication),
		options,
	)) as IDataObject;
}

/** The most pages a picker reads: 5,000 entries at 100 a page, more than any dropdown can show. */
export const MAX_PICKER_PAGES = 50;

/**
 * Every item of a paged list, following `next_cursor` page by page, for the
 * pickers. `qs` is sent on every page. Like `cursorPagination`, it refuses a
 * cursor it has already followed, and stops with an error past
 * MAX_PICKER_PAGES pages.
 */
export async function picaflickRequestAll(
	this: ILoadOptionsFunctions,
	path: RequestPath,
	qs: IDataObject = {},
): Promise<IDataObject[]> {
	const items: IDataObject[] = [];
	const followed = new Set<string>();
	let cursor: string | undefined;
	for (let pages = 0; ; pages++) {
		if (pages === MAX_PICKER_PAGES) {
			throw new NodeOperationError(
				this.getNode(),
				`The list stopped after ${MAX_PICKER_PAGES} pages (${MAX_PICKER_PAGES * PAGE_SIZE} entries)`,
				{ description: 'Specify the IDs using an expression instead.' },
			);
		}
		if (cursor) followed.add(cursor);
		const page = await picaflickRequest.call(this, 'GET', path, {
			...qs,
			limit: PAGE_SIZE,
			...(cursor ? { cursor } : {}),
		});
		items.push(...((page.items as IDataObject[] | undefined) ?? []));
		cursor = (page.next_cursor as string | null | undefined) ?? undefined;
		if (!cursor) break;
		if (followed.has(cursor)) throw repeatedCursor(this.getNode());
	}
	return items;
}

/** The API's error code (`missing_scope`, `plus_required`) on an error from a request, if any. */
export function apiErrorCode(error: unknown): string | undefined {
	if (!error || typeof error !== 'object') return undefined;
	const { context, cause, response } = error as {
		context?: { data?: { error?: { code?: unknown } } };
		cause?: { response?: { data?: { error?: { code?: unknown } } } };
		response?: { data?: { error?: { code?: unknown } } };
	};
	const code =
		context?.data?.error?.code ?? cause?.response?.data?.error?.code ?? response?.data?.error?.code;
	return typeof code === 'string' ? code : undefined;
}
