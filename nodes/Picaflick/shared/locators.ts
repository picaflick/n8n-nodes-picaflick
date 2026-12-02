/**
 * Resource locators: the picaflick.app addresses an id field reads, and the
 * modes the fields offer. A catalog id field (Movie, Show, Season, Episode,
 * Person, the watchlist's Title, List Item Add's Movie or Person) has By ID
 * and By URL; the List field has From List and By ID. `catalogIdField` and
 * `listIdField` in `fields.ts` build the fields.
 *
 * The addresses, from the website (`website/src/routes`, `website/src/params`,
 * and `website/src/lib/server/route-params.ts` on picaflick main):
 *
 * - A short link, `/<bare id>`, for a movie, show, season, episode, or person.
 * - `/movie/<id>`, `/show/<id>`, and `/person/<id>`, where `<id>` is any form
 *   the API reads for that kind. The site links them by the bare id, and
 *   moves any other form to it.
 * - `/show/<id>/season/<n>` and `/show/<id>/season/<n>/episode/<m>`, which
 *   name the show and the numbers, not the season's or episode's own id.
 * - `/list/<12 hex characters>`, the list's stored id, which the API does not
 *   read (it takes `li_` ids), so no field takes a list address.
 *
 * A trailing slash (the site moves it away), a query, and a fragment are read
 * past, and so are spaces around the address.
 */
import type { INodeProperties, INodePropertyMode } from 'n8n-workflow';
import { PICAFLICK_ORIGIN } from './origin';

/**
 * A bare catalog id: the eight characters after a catalog id's prefix, from
 * Picaflick's lowercase alphabet (digits and letters less i, l, o, and u),
 * with at least one letter, and never an IMDb id's shape (`tt` or `nm` and
 * digits). The website takes exactly this (`isBareId` in
 * `website/src/lib/catalogId.ts`), so an eight-digit TMDB number or
 * `tt012345` is never read as one. No group of its own.
 */
const BARE = '(?!(?:tt|nm)[0-9]{6}(?![0-9a-z]))(?=[0-9]*[a-hjkmnp-tv-z])[0-9a-hjkmnp-tv-z]{8}';

function escapeRegex(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

/** Spaces, then the origin and the slash after it: built from PICAFLICK_ORIGIN, so a build pointed at another Picaflick server, such as a local or test one, reads its own host and no other. */
const HEAD = `\\s*${escapeRegex(PICAFLICK_ORIGIN)}\\/`;
/** A trailing slash, a query, a fragment, and spaces, each optional. */
const END = '\\/?(?:[?#]\\S*)?\\s*';
/** A show page's season or episode part, which names numbers only. */
const SEASON_OR_EPISODE = '(?:\\/season\\/[0-9]{1,6}(?:\\/episode\\/[0-9]{1,6})?)?';

const TMDB = '(?:tmdb:)?[1-9][0-9]{0,9}';

/**
 * The parts of an address a field may take: a short link, a kind's page in
 * any id form its route reads (`route-params.ts`, `catalogIdParam`), or a
 * kind's page by its Picaflick ID only (for the watchlist, which needs a
 * Picaflick ID and gets the prefix back from the page's kind).
 */
const ADDRESSES = {
	short: BARE,
	movie: `movie\\/(?:(?:pf:)?(?:mo_)?${BARE}|${TMDB}|(?:imdb:)?tt[0-9]{1,10})`,
	show: `show\\/(?:(?:pf:)?(?:sh_)?${BARE}|${TMDB}|(?:imdb:)?tt[0-9]{1,10}|tvdb:[1-9][0-9]{0,9})${SEASON_OR_EPISODE}`,
	person: `person\\/(?:(?:pf:)?(?:pe_)?${BARE}|${TMDB}|(?:imdb:)?nm[0-9]{1,10})`,
	moviePicaflickId: `movie\\/(?:mo_)?${BARE}`,
	showPicaflickId: `show\\/(?:sh_)?${BARE}${SEASON_OR_EPISODE}`,
} as const;

export type AddressKind = keyof typeof ADDRESSES;

/**
 * The pattern By URL checks in the editor, for the addresses a field takes.
 * No anchors: n8n's mode validation adds `^` and `$` itself.
 */
export function addressPattern(kinds: readonly AddressKind[]): string {
	return `${HEAD}(?:${kinds.map((kind) => ADDRESSES[kind]).join('|')})${END}`;
}

/**
 * Every address any field takes, for reading one at run time. Groups: 1 the
 * page's kind (movie or person), 2 its id, 3 a show page's id, 4 a short
 * link's bare id. The id grammar is the website's (`[0-9a-z_:]`, at most 32);
 * the editor's pattern has already held By URL to the field's own kind.
 */
export const ADDRESS_REGEX = `^${HEAD}(?:(movie|person)\\/([0-9a-z_:]{1,32})|show\\/([0-9a-z_:]{1,32})${SEASON_OR_EPISODE}|(${BARE}))${END}$`;

const BARE_REGEX = `^${BARE}$`;
const PREFIX: Record<string, string> = { movie: 'mo_', person: 'pe_', show: 'sh_' };

/**
 * The id a picaflick.app address names, as By ID would send it, or the text
 * as it is when it is no address. A short link gives its bare id, which the
 * API reads wherever the kind is known (a `movie_id` path, or a body beside
 * `content_type`). A page gives the id it holds, and a bare id there gets the
 * page's prefix back (`/movie/4kq7x2mp` gives `mo_4kq7x2mp`), so a field that
 * needs a Picaflick ID with its prefix (the watchlist's Title) reads a page
 * address too. `catalogIdCode` is the same reading, inside an expression.
 */
export function catalogIdFrom(text: string): string {
	const match = new RegExp(ADDRESS_REGEX).exec(text);
	if (!match) return text;
	if (match[4] !== undefined) return match[4];
	const id = match[2] ?? match[3];
	const prefix = PREFIX[match[3] !== undefined ? 'show' : match[1]];
	return new RegExp(BARE_REGEX).test(id) ? `${prefix}${id}` : id;
}

/**
 * `catalogIdFrom` as n8n expression code, for a value read inside an
 * expression: `pathValue` passes `$parameter["movieId"]`, and a body or query
 * id passes `$value`. The value is trimmed first. It names `value` once, so
 * the URL test can find `pathValue`'s shape.
 */
export function catalogIdCode(value: string): string {
	const address = JSON.stringify(ADDRESS_REGEX);
	const bare = JSON.stringify(BARE_REGEX);
	const withPrefix = `((id, prefix) => (new RegExp(${bare}).test(id) ? prefix : "") + id)(m[2] ?? m[3], m[3] !== undefined ? "sh_" : m[1] === "movie" ? "mo_" : "pe_")`;
	return `((v) => ((m) => m ? (m[4] ?? ${withPrefix}) : v)(new RegExp(${address}).exec(v)))(String(${value} ?? "").trim())`;
}

/** What By URL takes on one field, and what the editor says otherwise. */
export interface AddressMode {
	addresses: readonly AddressKind[];
	placeholder: string;
	invalid: string;
}

/**
 * A catalog id field's modes: By ID, any id form the field takes, as its
 * description lists them, and By URL, the picaflick.app addresses of the
 * field's own kind. There is no From List: an id field takes an id, and
 * Catalog Search is there to find one.
 *
 * By URL has no `extractValue`. n8n applies one only at run time, only to a
 * field with its own routing, and a regex group cannot put a prefix back, so
 * the node reads every address itself, in every mode (`catalogIdCode`), and
 * By URL's pattern keeps the editor to the field's own kind.
 *
 * The modes are written under a `modes` key, where n8n's lint knows them from
 * node parameters (which need a `default`; modes have none).
 */
export function catalogLocatorModes(idPlaceholder: string, url: AddressMode): INodePropertyMode[] {
	const field: Pick<INodeProperties, 'modes'> = {
		modes: [
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: idPlaceholder,
			},
			{
				displayName: 'By URL',
				name: 'url',
				type: 'string',
				placeholder: url.placeholder,
				validation: [
					{
						type: 'regex',
						properties: { regex: addressPattern(url.addresses), errorMessage: url.invalid },
					},
				],
			},
		],
	};
	return field.modes ?? [];
}

/** The List field's modes: From List, filled by a `listSearch` method, and By ID. */
export function listLocatorModes(search: string, listPlaceholder: string): INodePropertyMode[] {
	const field: Pick<INodeProperties, 'modes'> = {
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: listPlaceholder,
				typeOptions: { searchListMethod: search, searchable: true },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. li_0b9k2m4q6s',
			},
		],
	};
	return field.modes ?? [];
}
