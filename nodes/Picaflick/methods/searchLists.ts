import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchItems,
	INodeListSearchResult,
	RequestPath,
} from 'n8n-workflow';
import { requestPath } from 'n8n-workflow';
import { PICAFLICK_ORIGIN } from '../shared/origin';
import { PAGE_SIZE, repeatedCursor } from '../shared/pagination';
import { picaflickRequest } from '../shared/transport';

/**
 * The most pages one filtered search reads before it hands the rest on as a
 * pagination token: 500 lists. n8n does no filtering of its own in a resource
 * locator; it calls the search again on every keystroke, so the cap keeps each
 * call short.
 */
export const FILTER_PAGES = 5;

/**
 * Every list you can see, for the List field's From List: the lists you own,
 * the ones you joined, and your friends' lists (`GET /lists`). A list you do
 * not own reads "Movie Night (shared with you)": the answer carries the
 * owner's id but no name, and your own id comes from `GET /users/me`. When
 * that is refused (a token without profile:read), the lists go unmarked.
 */
export async function searchLists(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const [me, page] = await Promise.all([
		picaflickRequest.call(this, 'GET', requestPath`/users/me`).then(
			(account) => (typeof account.id === 'string' ? account.id : undefined),
			() => undefined,
		),
		readLists.call(this, requestPath`/lists`, filter, paginationToken),
	]);
	return resultOf(page, (list) =>
		me !== undefined && typeof list.owner_id === 'string' && list.owner_id !== me
			? `${nameOf(list)} (shared with you)`
			: nameOf(list),
	);
}

/**
 * Only the lists you own (`GET /users/me/lists`), for List Delete and List
 * Update, which the API allows the owner alone.
 */
export async function searchOwnLists(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	return resultOf(await readLists.call(this, requestPath`/users/me/lists`, filter, paginationToken), nameOf);
}

interface ListPage {
	lists: IDataObject[];
	next?: string;
}

/**
 * The lists from `paginationToken` on. With no filter it reads one page and
 * hands on its cursor, so the editor loads more as you scroll. The API takes
 * no search text, so with a filter it reads up to FILTER_PAGES pages and keeps
 * the lists whose name holds the filter, in any case.
 */
async function readLists(
	this: ILoadOptionsFunctions,
	path: RequestPath,
	filter: string | undefined,
	paginationToken: string | undefined,
): Promise<ListPage> {
	const text = String(filter ?? '').trim().toLowerCase();
	const lists: IDataObject[] = [];
	const followed = new Set<string>();
	let cursor = paginationToken || undefined;
	for (let pages = 0; pages < (text ? FILTER_PAGES : 1); pages++) {
		if (cursor) followed.add(cursor);
		const page = await picaflickRequest.call(this, 'GET', path, {
			limit: PAGE_SIZE,
			...(cursor ? { cursor } : {}),
		});
		const items = (page.items as IDataObject[] | undefined) ?? [];
		lists.push(...items.filter((list) => !text || nameOf(list).toLowerCase().includes(text)));
		cursor = (page.next_cursor as string | null | undefined) || undefined;
		if (!cursor) break;
		if (followed.has(cursor)) throw repeatedCursor(this.getNode());
	}
	return { lists, next: cursor };
}

function nameOf(list: IDataObject): string {
	return String(list.name ?? list.id);
}

/** The picker's entries, sorted by name within what one call read, each linked to its page. */
function resultOf(page: ListPage, label: (list: IDataObject) => string): INodeListSearchResult {
	const results: INodeListSearchItems[] = page.lists
		.map((list) => {
			const entry: INodeListSearchItems = { name: label(list), value: String(list.id) };
			if (typeof list.share_path === 'string' && list.share_path.startsWith('/')) {
				entry.url = `${PICAFLICK_ORIGIN}${list.share_path}`;
			}
			return entry;
		})
		.sort((a, b) => a.name.localeCompare(b.name));
	return page.next ? { results, paginationToken: page.next } : { results };
}
