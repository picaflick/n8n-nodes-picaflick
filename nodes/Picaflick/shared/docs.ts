import { PICAFLICK_ORIGIN } from './origin';

/**
 * Links to the Picaflick API docs, one constant per page, all built from the
 * origin. A field links to a page from its `hint` through `docsLink`, never by
 * writing a URL itself: `test/hints.test.ts` refuses any link in a hint that
 * is not one of these, so the link check covers every link the node shows.
 */
const concept = (slug: string) => `${PICAFLICK_ORIGIN}/docs/api/concepts/${slug}`;

export const DOCS_CATALOG_IDS = concept('catalog-ids');
export const DOCS_INCLUDES = concept('includes');
export const DOCS_PAGINATION = concept('pagination');
export const DOCS_IDEMPOTENCY_KEYS = concept('idempotency-keys');
export const DOCS_WATCHLIST_LEVELS = concept('watchlist-levels');
export const DOCS_EPISODE_STATUS = concept('episode-status');
export const DOCS_RUNS = concept('runs');
export const DOCS_SHARED_WATCHLISTS = concept('shared-watchlists');
export const DOCS_TEXT_FORMATTING = concept('text-formatting');
export const DOCS_AUTHENTICATION = `${PICAFLICK_ORIGIN}/docs/api/authentication`;

/** Every docs URL above, for the tests and the link check. */
export const DOCS_PAGES: readonly string[] = [
	DOCS_CATALOG_IDS,
	DOCS_INCLUDES,
	DOCS_PAGINATION,
	DOCS_IDEMPOTENCY_KEYS,
	DOCS_WATCHLIST_LEVELS,
	DOCS_EPISODE_STATUS,
	DOCS_RUNS,
	DOCS_SHARED_WATCHLISTS,
	DOCS_TEXT_FORMATTING,
	DOCS_AUTHENTICATION,
];

/** The package's README on GitHub. */
export const README_URL = 'https://github.com/picaflick/n8n-nodes-picaflick';
/** The README section the Reorder notice links to (its "Reordering a list" heading). */
export const README_REORDERING_A_LIST = `${README_URL}#reordering-a-list`;
/** The access token credential's documentationUrl: the README's setup steps for a token. */
export const README_ACCESS_TOKEN = `${README_URL}#connecting-with-an-access-token`;
/** The OAuth2 credential's documentationUrl: the README's setup steps for OAuth2. */
export const README_OAUTH2 = `${README_URL}#connecting-with-oauth2`;

/**
 * Every page the node may link to from a hint or a notice: the docs pages and
 * the README sections. `test/hints.test.ts` refuses any other link.
 */
export const LINKED_PAGES: readonly string[] = [...DOCS_PAGES, README_REORDERING_A_LIST];

/** An anchor that opens `url` in a new tab: for a notice, or inside `docsHint`. */
export function docsLink(url: string, text: string): string {
	return `<a href="${url}" target="_blank">${text}</a>`;
}

/**
 * Each docs page's hint text. n8n draws a hint's link almost like plain text,
 * so a hint that links is the link and nothing else, and says it is one.
 * At most 120 characters.
 */
const HINT_TEXT: Readonly<Record<string, string>> = {
	[DOCS_CATALOG_IDS]: 'Click here to understand which IDs work',
	[DOCS_INCLUDES]: 'Click here to see what each group adds',
	[DOCS_PAGINATION]: 'Click here to learn how Return All reads pages',
	[DOCS_IDEMPOTENCY_KEYS]: 'Click here to learn how idempotency keys work',
	[DOCS_WATCHLIST_LEVELS]: 'Click here to see what each level means',
	[DOCS_EPISODE_STATUS]: 'Click here to see what each episode status means',
	[DOCS_RUNS]: 'Click here to learn how runs work',
	[DOCS_SHARED_WATCHLISTS]: 'Click here to learn how shared watchlists work',
	[DOCS_TEXT_FORMATTING]: 'Click here to see the text formatting you can use',
	[DOCS_AUTHENTICATION]: 'Click here to learn how to connect to Picaflick',
};

/** A field's `hint` linking to a docs page: one whole link, `Click here to ...`. */
export function docsHint(url: string): string {
	const text = HINT_TEXT[url];
	if (!text) throw new Error(`${url} has no hint text in shared/docs.ts`);
	return docsLink(url, text);
}
