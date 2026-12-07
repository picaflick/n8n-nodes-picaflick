/**
 * The shared field builders. Every resource writes its Operation option and
 * its common fields through these, so the whole node reads the same way and a
 * later change (how id fields read a link, for one) lands in one place.
 */
import type {
	IDataObject,
	IDisplayOptions,
	INodeProperties,
	IHttpRequestOptions,
	INodePropertyOptions,
	INodePropertyRouting,
	PreSendAction,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { INCLUDE_SCOPES, INCLUDES, type EnumOption } from '../generated/enums';
import { DOCS_CATALOG_IDS, DOCS_IDEMPOTENCY_KEYS, DOCS_INCLUDES, docsHint } from './docs';
import { toRfc3339 } from './dates';
import { setIdempotencyKey } from './idempotency';
import type { OperationRow } from './operations';
import { registerRoutes, sendRequest } from './errors';
import { cursorPagination } from './pagination';
import { type AddressMode, catalogIdCode, catalogLocatorModes, listLocatorModes } from './locators';
import { PICAFLICK_ORIGIN } from './origin';

/** Which resource and operations a field shows for. */
export interface FieldScope {
	resource: string;
	operations: string[];
}

/** `displayOptions` for a field shown for these operations of this resource, plus any extra conditions. */
export function showFor(
	scope: FieldScope,
	extra: NonNullable<IDisplayOptions['show']> = {},
): IDisplayOptions {
	return { show: { resource: [scope.resource], operation: scope.operations, ...extra } };
}

/**
 * The expression code for an id field's value in a URL path. The value is
 * trimmed, so a stray space or newline from a sheet still names the id, a
 * picaflick.app address becomes the id it names (`catalogIdFrom` in
 * `locators.ts`: a short link its bare id, a page its id), and
 * `toPathSegment` refuses an id that is empty (only spaces included) before
 * anything is sent. Use it inside a larger expression, as a two-route
 * operation does. For a plain path, use `pathParam`.
 *
 * It reads a resource locator and a plain string alike: n8n's `$parameter`
 * gives a locator's `value` (whatever its mode), and a workflow saved before
 * the field became a locator still holds the id as a string.
 */
export function pathValue(name: string): string {
	return `toPathSegment(${catalogIdCode(`$parameter["${name}"]`)})`;
}

/**
 * An id field's value as a URL fragment: `=/people/${pathParam('personId')}`.
 * Operations never write `$parameter` into a URL themselves (a test checks),
 * so a field can become a resource locator by changing only `pathValue`.
 */
export function pathParam(name: string): string {
	return `{{ ${pathValue(name)} }}`;
}

/**
 * The `routing.send.value` for a catalog id sent in a query or body by a
 * locator (List Item Add's movie or person): trimmed, a picaflick.app address
 * read as the id it names however it came (By URL, By ID, plain text, an
 * expression, or `$fromAI`), as `pathValue` reads a path id, and nothing when
 * empty.
 */
export const CATALOG_ID_OR_NOTHING = `={{ ${catalogIdCode('$value')} || undefined }}`;

/** The `routing.send.value` for a text value sent trimmed, or nothing when it is empty. */
export const TRIMMED_OR_NOTHING = '={{ String($value ?? "").trim() || undefined }}';

/** The `routing.send.value` for a text value sent as it is (a number as text), or nothing when it is empty. */
export const TEXT_OR_NOTHING = '={{ String($value ?? "") || undefined }}';

/** The expression code for a parameter's value as a list of trimmed, non-empty entries. */
function listEntries(lowercase = false): string {
	const entry = lowercase ? 'String(entry ?? "").trim().toLowerCase()' : 'String(entry ?? "").trim()';
	return `(Array.isArray($value) ? $value : String($value ?? "").split(",")).map((entry) => ${entry}).filter((entry) => entry)`;
}

export interface CommaListOptions {
	/** Lowercases each entry, for a parameter the API reads only in lowercase (language codes). */
	lowercase?: boolean;
}

/**
 * The `routing.send.value` for a list sent in the query as one
 * comma-separated value: `include=genres,keywords`. Every list in a query goes
 * through it, because n8n would send a list as `include[0]=genres&include[1]=...`,
 * which the API refuses. It takes a list (a multi-select) or text that is
 * already comma-separated (an expression), trims each entry, drops empty ones,
 * and sends nothing when nothing is left.
 */
export function commaListValue(options: CommaListOptions = {}): string {
	return `={{ ${commaListCode(options.lowercase)} }}`;
}

/** The expression code inside `commaListValue`, for use within a larger expression. */
function commaListCode(lowercase = false): string {
	return `${listEntries(lowercase)}.join(",") || undefined`;
}

/**
 * The `routing.send.value` for a list sent in the body as a JSON array, such
 * as `watched_with`. Like `commaListValue`, it takes a list or comma-separated
 * text, trims each entry, drops empty ones, and sends nothing when nothing is
 * left.
 */
export function bodyListValue(): string {
	return `={{ ((list) => list.length ? list : undefined)(${listEntries()}) }}`;
}

/** The output step that turns `{ items: [...] }` into one n8n item per entry. */
const SPLIT_ITEMS: INodePropertyRouting['output'] = {
	postReceive: [{ type: 'rootProperty', properties: { property: 'items' } }],
};

/**
 * The routing for a list the API answers in one page and that takes no
 * `limit` (Streaming Service Get Many, Show Get Seasons): give it to
 * `operationOption` as that operation's `output`.
 */
export function singlePage(): Pick<INodePropertyRouting, 'output'> {
	return { output: SPLIT_ITEMS };
}

/**
 * The output of a write the API answers with 204 and no body (the four
 * deletes): one item, `{ "deleted": true }`, instead of an empty one. Spread
 * it into that operation's routing in `operationOption`.
 */
export function deletedOutput(): Pick<INodePropertyRouting, 'output'> {
	return {
		output: { postReceive: [{ type: 'set', properties: { value: '={{ { "deleted": true } }}' } }] },
	};
}

/**
 * The Operation option of a resource, one entry per row, sorted by name.
 * `routing` gives each operation's request (and `singlePage()` output when it
 * needs one); every row needs an entry and every entry a row. A keyed row
 * gets the Idempotency-Key `preSend` here, so it is never forgotten.
 */
export function operationOption(
	resource: string,
	rows: OperationRow[],
	routing: Record<string, INodePropertyRouting>,
	defaultOperation: string = rows[0]?.value ?? '',
	/** `rows` keeps the rows' order; only Catalog does, so Search, the common one, comes first. */
	order: 'name' | 'rows' = 'name',
): INodeProperties {
	const values = new Set(rows.map((row) => row.value));
	for (const value of Object.keys(routing)) {
		if (!values.has(value)) {
			throw new Error(`${resource}: routing for ${value}, which has no operation row`);
		}
	}
	const options: INodePropertyOptions[] = rows.map((row) => {
		const own = routing[row.value];
		if (!own?.request) {
			throw new Error(`${resource}: operation ${row.value} has no routing request`);
		}
		if (own.operations) {
			throw new Error(
				`${resource}: operation ${row.value} sets routing.operations, which would replace sendRequest`,
			);
		}
		registerRoutes(resource, row);
		// Every request goes through a pagination function, the one place a
		// node sees an API error (shared/errors.ts). Return All's own,
		// `cursorPagination`, replaces `sendRequest` where it is shown. This
		// `paginate: true` is the only one: n8n keeps the first `paginate` set,
		// and the Operation option comes before every field.
		const send = {
			...own.send,
			paginate: true,
			...(row.keyed ? { preSend: [...(own.send?.preSend ?? []), setIdempotencyKey] } : {}),
		};
		return {
			name: row.name,
			value: row.value,
			action: row.action,
			description: row.description,
			routing: { ...own, send, operations: { pagination: sendRequest } },
		};
	});
	if (order === 'name') options.sort((a, b) => a.name.localeCompare(b.name));
	return {
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [resource] } },
		options,
		default: defaultOperation,
	};
}

/**
 * The kinds of catalog id a field takes, with the id forms each reads, as the
 * catalog ids page lists them (DOCS_CATALOG_IDS):
 *
 * - A parameter that names one kind (`movie_id`, `season_id`) reads the
 *   Picaflick ID with or without its prefix (`mo_4kq7x2mp`, `4kq7x2mp`), either
 *   with `pf:` before it, and a TMDB number (`603`, `tmdb:603`). Movies and
 *   shows also read an IMDb `tt` ID, people an IMDb `nm` ID, and shows a TVDB
 *   number (`tvdb:81189`).
 * - `content`: a `content_id` in a path or query names no kind, so it needs
 *   the Picaflick ID with its prefix (movie, show, season, or episode).
 * - `contentAnyForm`: a `content_id` in a body sits beside a `content_type`
 *   that names the kind, so it reads every form that kind reads.
 * - `movieOrShow`: the watchlist's path `content_id`, a `content` id the
 *   backend takes only for movies and shows.
 * - `movieOrPerson`: List Item Add's body `content_id`, beside a content type
 *   of movie or person.
 * - `anyKind`: Catalog Look Up ID, which reads any kind in any form, with a
 *   Kind option for a bare TMDB number.
 */
const CATALOG_KINDS = {
	movie: {
		example: 'mo_4kq7x2mp',
		forms: 'The movie, as a Picaflick ID like mo_4kq7x2mp or 4kq7x2mp (either may start with pf:), a TMDB number like 603 or tmdb:603, or an IMDb ID like tt0133093 or imdb:tt0133093. Catalog Search finds a movie\'s ID by its title.',
	},
	show: {
		example: 'sh_4kq7x2mp',
		forms: 'The show, as a Picaflick ID like sh_4kq7x2mp or 4kq7x2mp (either may start with pf:), a TMDB number like 1399 or tmdb:1399, an IMDb ID like tt0944947 or imdb:tt0944947, or a TVDB number like tvdb:121361. Catalog Search finds a show\'s ID by its title.',
	},
	season: {
		example: 'se_4kq7x2mp',
		forms: 'The season, as a Picaflick ID like se_4kq7x2mp or 4kq7x2mp (either may start with pf:), or a TMDB number like 3624 or tmdb:3624. Show Get Season gives a season\'s ID from its show and season number.',
	},
	episode: {
		example: 'ep_4kq7x2mp',
		forms: 'The episode, as a Picaflick ID like ep_4kq7x2mp or 4kq7x2mp (either may start with pf:), or a TMDB number like 63056 or tmdb:63056. Show Get Episode gives an episode\'s ID from its show, season number, and episode number.',
	},
	person: {
		example: 'pe_4kq7x2mp',
		forms: 'The person, as a Picaflick ID like pe_4kq7x2mp or 4kq7x2mp (either may start with pf:), a TMDB number like 6384 or tmdb:6384, or an IMDb ID like nm0000206 or imdb:nm0000206. Catalog Search finds a person\'s ID by name.',
	},
	content: {
		example: 'mo_4kq7x2mp',
		forms: 'The movie, show, season, or episode, as a Picaflick ID with its prefix (mo_, sh_, se_, or ep_) like mo_4kq7x2mp, which may start with pf:. Catalog Search finds a movie or show by its title, and Catalog Look Up ID turns a TMDB or IMDb ID into one.',
	},
	contentAnyForm: {
		example: 'mo_4kq7x2mp',
		forms: 'The title, in any form its content type reads: a Picaflick ID like mo_4kq7x2mp or 4kq7x2mp (either may start with pf:), a TMDB number like 603 or tmdb:603, an IMDb ID (tt for a movie or show, nm for a person) like tt0133093, or for a show a TVDB number like tvdb:121361. Catalog Search finds a movie or show by its title, and Show Get Season and Show Get Episode give a season\'s or an episode\'s ID from its show and numbers.',
	},
	movieOrShow: {
		example: 'mo_4kq7x2mp',
		forms: 'The movie or show, as a Picaflick ID with its prefix (mo_ or sh_) like mo_4kq7x2mp, which may start with pf:. Catalog Search finds one by its title, and Catalog Look Up ID turns a TMDB or IMDb ID into one.',
	},
	movieWithPrefix: {
		example: 'mo_4kq7x2mp',
		forms: 'The movie, as a Picaflick ID with its prefix like mo_4kq7x2mp, which may start with pf:. Catalog Search finds a movie by its title, and Catalog Look Up ID turns a TMDB or IMDb ID into one.',
	},
	movieOrPerson: {
		example: 'mo_4kq7x2mp',
		forms: 'The movie or person, as a Picaflick ID like mo_4kq7x2mp, pe_4kq7x2mp, or 4kq7x2mp (any may start with pf:), a TMDB number like 603 or tmdb:603, or an IMDb ID (tt for a movie, nm for a person) like tt0133093. Catalog Search finds one by its title or name.',
	},
	anyKind: {
		example: 'tt0133093',
		forms: 'The movie, show, season, episode, or person, in any form the API reads: a Picaflick ID like mo_4kq7x2mp or 4kq7x2mp (either may start with pf:), a TMDB number like 603 or tmdb:603, an IMDb ID like tt0133093 or nm0000206, or a TVDB number like tvdb:121361. A TMDB number needs a Kind.',
	},
} as const;

export type CatalogKind = keyof typeof CATALOG_KINDS;

export interface CatalogIdFieldOptions extends Partial<FieldScope> {
	/** The parameter name, in camelCase: `personId`. */
	name: string;
	/** The display name: `Person ID`. */
	label: string;
	/**
	 * Which kind of catalog id it takes, which sets the description and the
	 * placeholder (see CATALOG_KINDS): `movie`, `show`, `season`, `episode`,
	 * or `person` for a parameter that names its kind; `content`,
	 * `movieOrShow`, or `movieWithPrefix` for a `content_id` in a path or
	 * query (prefix needed);
	 * `contentAnyForm` or `movieOrPerson` for a `content_id` in a body, beside
	 * its `content_type`; `anyKind` for Look Up ID.
	 */
	kind: CatalogKind;
	/** Default true. */
	required?: boolean;
	/**
	 * A sentence put before the kind's id forms, for a field whose purpose
	 * the forms alone do not say: `Only watches of this show, its seasons, and
	 * its episodes`. The forms themselves are never replaced.
	 */
	intro?: string;
	/**
	 * Sends the id in the query or body, trimmed, and nothing when empty. Left
	 * out, the id goes into the path through `pathParam(name)`.
	 */
	send?: { type: 'query' | 'body'; property: string };
	/**
	 * The field sits inside a collection: it then has no `displayOptions` (the
	 * collection shows it), and `resource` and `operations` are not needed.
	 */
	nested?: boolean;
	/** More display conditions, such as `{ itemType: ['movie', 'person'] }`. */
	show?: NonNullable<IDisplayOptions['show']>;
}

/** A description of one or more sentences, ending as n8n's period rule wants. */
function joinSentences(first: string, second: string): string {
	const end = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);
	return `${end(first)} ${end(second)}`;
}

/**
 * The sentence every text id in a URL ends with. An id that is empty or only
 * spaces fails in n8n's `toPathSegment` before anything is sent, with an
 * error that cannot name the field (the URL is built before any preSend
 * runs, and an expression's own error does not reach the user), so the
 * field's description says it.
 */
export const PATH_ID_SENTENCE = 'It cannot be empty';

/** A path id's description: `text`, then `PATH_ID_SENTENCE` when `inPath`. */
export function pathIdDescription(text: string, inPath = true): string {
	return inPath ? joinSentences(text, PATH_ID_SENTENCE) : text;
}

/**
 * The kinds whose top-level fields are resource locators: By ID (the default)
 * and By URL, with the picaflick.app addresses each takes (`locators.ts`) and
 * the sentence its description adds. No catalog field has From List: an id
 * field takes an id, and Catalog Search is there to find one.
 *
 * - Movie, Show, and Person take their page and their short link; Show also
 *   takes a season or episode page, which names the show.
 * - Season and Episode take their short link only: a season or episode page
 *   names the show and the numbers, and turning those into the season's or
 *   episode's id would take a request.
 * - The watchlist's Title needs a Picaflick ID with its prefix, so it takes a
 *   movie or show page by its Picaflick ID (the page's kind gives the prefix)
 *   and no short link, which does not say its kind.
 * - List Item Add's Movie or Person takes either page, or a short link beside
 *   the Item Type.
 *
 * The other kinds stay text: Watch Create's title (a content type of any
 * title), the filters inside a collection, and Look Up ID (any kind, any
 * form, there to turn outside ids into Picaflick ones).
 */
const LOCATOR_KINDS: Partial<Record<CatalogKind, AddressMode & { sentence: string }>> = {
	movie: {
		addresses: ['short', 'movie'],
		placeholder: `e.g. ${PICAFLICK_ORIGIN}/movie/4kq7x2mp`,
		invalid: `Not a picaflick.app link to a movie, like ${PICAFLICK_ORIGIN}/movie/4kq7x2mp or ${PICAFLICK_ORIGIN}/4kq7x2mp`,
		sentence: "A picaflick.app link to the movie, its page or its short link, copied in full, works too",
	},
	show: {
		addresses: ['short', 'show'],
		placeholder: `e.g. ${PICAFLICK_ORIGIN}/show/4kq7x2mp`,
		invalid: `Not a picaflick.app link to a show, like ${PICAFLICK_ORIGIN}/show/4kq7x2mp or ${PICAFLICK_ORIGIN}/4kq7x2mp`,
		sentence:
			"A picaflick.app link to the show, its page, one of its season or episode pages, or its short link, copied in full, works too",
	},
	season: {
		addresses: ['short'],
		placeholder: `e.g. ${PICAFLICK_ORIGIN}/4kq7x2mp`,
		invalid: `Not a season's picaflick.app short link, like ${PICAFLICK_ORIGIN}/4kq7x2mp. A season page's own address names its show.`,
		sentence:
			"The season's picaflick.app short link, copied in full, works too. Its page's address does not, since that names the show",
	},
	episode: {
		addresses: ['short'],
		placeholder: `e.g. ${PICAFLICK_ORIGIN}/4kq7x2mp`,
		invalid: `Not an episode's picaflick.app short link, like ${PICAFLICK_ORIGIN}/4kq7x2mp. An episode page's own address names its show.`,
		sentence:
			"The episode's picaflick.app short link, copied in full, works too. Its page's address does not, since that names the show",
	},
	person: {
		addresses: ['short', 'person'],
		placeholder: `e.g. ${PICAFLICK_ORIGIN}/person/4kq7x2mp`,
		invalid: `Not a picaflick.app link to a person, like ${PICAFLICK_ORIGIN}/person/4kq7x2mp or ${PICAFLICK_ORIGIN}/4kq7x2mp`,
		sentence: "A picaflick.app link to the person, their page or their short link, copied in full, works too",
	},
	movieOrShow: {
		addresses: ['moviePicaflickId', 'showPicaflickId'],
		placeholder: `e.g. ${PICAFLICK_ORIGIN}/movie/4kq7x2mp`,
		invalid: `Not a picaflick.app link to a movie or show page, like ${PICAFLICK_ORIGIN}/movie/4kq7x2mp. A short link does not say which it is.`,
		sentence:
			"A picaflick.app link to the movie's or show's page, copied in full, works too. A short link does not, since it does not say which it is",
	},
	movieOrPerson: {
		addresses: ['short', 'movie', 'person'],
		placeholder: `e.g. ${PICAFLICK_ORIGIN}/movie/4kq7x2mp`,
		invalid: `Not a picaflick.app link to a movie or person, like ${PICAFLICK_ORIGIN}/movie/4kq7x2mp, ${PICAFLICK_ORIGIN}/person/4kq7x2mp, or ${PICAFLICK_ORIGIN}/4kq7x2mp`,
		sentence: "A picaflick.app link to the movie or person, a page or a short link, copied in full, works too",
	},
};

/** A locator's display name: the thing it picks, `Movie`, not `Movie ID`, as n8n's own locators read. */
function locatorLabel(label: string): string {
	return label.replace(/ ID$/, '');
}

/**
 * A catalog id field. A path id reaches the URL through `pathParam(name)`; a
 * query or body id is sent through `send`. The description lists exactly the
 * id forms the kind reads, and the hint links to the catalog ids page.
 *
 * A top-level field of a kind in LOCATOR_KINDS is a resource locator: By ID
 * (the default) takes every form the description lists, and By URL takes the
 * picaflick.app addresses of the field's kind. Its display name drops "ID"
 * (`Movie ID` shows as `Movie`); its parameter name and what it sends are
 * unchanged, and a workflow that saved the id as text still runs.
 */
export function catalogIdField(options: CatalogIdFieldOptions): INodeProperties {
	const kind = CATALOG_KINDS[options.kind];
	const { resource, operations } = options;
	if (!options.nested && (!resource || !operations)) {
		throw new Error(`${options.name}: a catalog id field needs resource and operations, or nested`);
	}
	const placeholder = `e.g. ${kind.example}`;
	const locator = options.nested ? undefined : LOCATOR_KINDS[options.kind];
	const forms = locator ? joinSentences(kind.forms, locator.sentence) : kind.forms;
	const shared = {
		name: options.name,
		required: options.required ?? true,
		description: pathIdDescription(
			options.intro ? joinSentences(options.intro, forms) : forms,
			!options.send && !options.nested,
		),
		hint: docsHint(DOCS_CATALOG_IDS),
		...(options.nested || !resource || !operations
			? {}
			: { displayOptions: showFor({ resource, operations }, options.show) }),
		...(options.send
			? {
					routing: {
						send: { ...options.send, value: locator ? CATALOG_ID_OR_NOTHING : TRIMMED_OR_NOTHING },
					},
				}
			: {}),
	};
	if (locator) {
		return {
			displayName: locatorLabel(options.label),
			type: 'resourceLocator',
			default: { mode: 'id', value: '' },
			modes: catalogLocatorModes(placeholder, locator),
			...shared,
		};
	}
	return { displayName: options.label, type: 'string', default: '', placeholder, ...shared };
}

export interface PathNumberFieldOptions extends FieldScope {
	/** The parameter name: `seasonNumber`. */
	name: string;
	/** The display name: `Season Number`. */
	label: string;
	description: string;
}

/**
 * A whole number in the URL path, such as a season or episode number: a
 * required number field from 1. Its value reaches the URL through
 * `pathParam(name)`, like an id.
 */
export function pathNumberField(options: PathNumberFieldOptions): INodeProperties {
	return {
		displayName: options.label,
		name: options.name,
		type: 'number',
		required: true,
		default: 1,
		typeOptions: { minValue: 1, numberPrecision: 0 },
		description: options.description,
		displayOptions: showFor(options),
	};
}

/**
 * The expression code that is true when a parameter, trimmed, equals a value:
 * `String($parameter["userId"] ?? "").trim() === "me"`. A two-route URL picks
 * its path with it, and `includeField`'s `unless` uses the same test, so the
 * path and what is sent never disagree. The URL test allows it in a URL.
 */
export function parameterIs(name: string, value: string): string {
	return `String($parameter["${name}"] ?? "").trim() === "${value}"`;
}

export interface UserIdFieldOptions extends FieldScope {
	/** Default `userId`. */
	name?: string;
	/** Default `User ID`. */
	label?: string;
	description?: string;
	/** More display conditions, such as List Get Many's `{ owner: ['other'] }`. */
	show?: NonNullable<IDisplayOptions['show']>;
}

/** Where an AI agent or a workflow finds another user's ID, said by every user id field. */
const USER_ID_SOURCE = "User Get Friends outputs your friends' IDs";

/** A user id field, `me` by default. Its value goes into the URL through `pathParam`. */
export function userIdField(options: UserIdFieldOptions): INodeProperties {
	return {
		displayName: options.label ?? 'User ID',
		name: options.name ?? 'userId',
		type: 'string',
		required: true,
		default: 'me',
		placeholder: 'e.g. us_0f3k1hdc',
		description: pathIdDescription(
			joinSentences(
				options.description ?? 'The user to read, as a Picaflick user ID like us_0f3k1hdc, or me for you',
				USER_ID_SOURCE,
			),
		),
		displayOptions: showFor(options, options.show),
	};
}

/**
 * The List field, for List and List Item: a resource locator with From List
 * and By ID. From List offers every list you can see (`searchLists`), or with
 * `ownOnly` the lists you own (`searchOwnLists`), for an operation the API
 * allows the owner alone. Its value reaches the URL through
 * `pathParam('listId')`; it has no routing of its own. A workflow that saved
 * the id as text still runs.
 */
export function listIdField(scope: FieldScope, { ownOnly = false } = {}): INodeProperties {
	return {
		displayName: 'List',
		name: 'listId',
		type: 'resourceLocator',
		required: true,
		default: { mode: 'list', value: '' },
		modes: listLocatorModes(
			ownOnly ? 'searchOwnLists' : 'searchLists',
			ownOnly ? 'Select one of your lists...' : 'Select a list...',
		),
		description: pathIdDescription(
			'The list, as its Picaflick list ID like li_0b9k2m4q6s, which List Create and List Get Many output',
		),
		displayOptions: showFor(scope),
	};
}

function byName(options: EnumOption[]): EnumOption[] {
	return [...options].sort((a, b) => a.name.localeCompare(b.name));
}

export interface IncludeFieldOptions {
	/**
	 * For a two-route row whose other route takes no include (User Get's
	 * `/users/me`): the field is hidden while `parameter` is `value`, and sends
	 * nothing when an expression gives that value. `note` is the sentence the
	 * description adds to say so.
	 */
	unless?: { parameter: string; value: string; note: string };
	/**
	 * Include groups left out of the field: groups that add to the page, not to
	 * each record (Person Get Credits' `counts`, Social Activity's
	 * `people_count`). A list read outputs one item per record, so a page's
	 * field would never reach an item. Each must be a value the route takes.
	 */
	omit?: string[];
}

/**
 * Include as an option, for an Options collection: the same field as
 * `includeField`, with no display options of its own.
 */
export function includeOption(route: string, options: IncludeFieldOptions = {}): INodeProperties {
	const field = includeField(route, { resource: '', operations: [] }, options);
	delete field.displayOptions;
	return field;
}

/**
 * The Options collection of a secondary list read (Get Credits, Images,
 * Videos, Similar, Review Activity, and Show Get Episodes), holding Include,
 * which those reads rarely need, so it stays collapsed. Get operations and
 * Get Where to Watch keep Include as a field of its own.
 */
export function includeOptions(
	route: string,
	scope: FieldScope,
	options: IncludeFieldOptions = {},
): INodeProperties {
	return optionsCollection(scope, [includeOption(route, options)]);
}

/**
 * The Include multi-select for a route, from `generated/enums.ts`, sent as one
 * comma-separated `include`. Left empty, nothing is sent and the API answers
 * with the core fields only. `route` is the spec's: 'GET /people/{person_id}'.
 */
export function includeField(
	route: string,
	scope: FieldScope,
	options: IncludeFieldOptions = {},
): INodeProperties {
	const all = INCLUDES[route];
	if (!all) throw new Error(`${route} takes no include`);
	const { unless, omit = [] } = options;
	for (const value of omit) {
		if (!all.some((option) => option.value === value)) {
			throw new Error(`${route} has no include ${value} to leave out`);
		}
	}
	const values = all.filter((option) => !omit.includes(option.value));
	const description = includeDescription(
		byName(values).map((value) => value.value),
		INCLUDE_SCOPES[route],
	);
	return {
		displayName: 'Include',
		name: 'include',
		type: 'multiOptions',
		options: byName(values),
		default: [],
		description: unless ? `${description} ${unless.note.replace(/\.?$/, '.')}` : description,
		hint: docsHint(DOCS_INCLUDES),
		displayOptions: unless
			? { ...showFor(scope), hide: { [unless.parameter]: [unless.value] } }
			: showFor(scope),
		routing: {
			send: {
				type: 'query',
				property: 'include',
				value: unless
					? `={{ ${parameterIs(unless.parameter, unless.value)} ? undefined : (${commaListCode()}) }}`
					: commaListValue(),
			},
		},
	};
}

/**
 * Include's description, naming each value, since a value set by an expression
 * (or by an AI agent) cannot see the list's options.
 */
function includeDescription(values: string[], scopes: Record<string, string[]> = {}): string {
	const last = values[values.length - 1];
	const named =
		values.length === 1
			? `give the value ${last}`
			: values.length === 2
				? `give ${values[0]}, ${last}, or both, separated by commas`
				: `give any of ${values.slice(0, -1).join(', ')}, and ${last}, separated by commas`;
	const needs = values
		.filter((value) => scopes[value]?.length)
		.map((value) => ` From a token, ${value} also needs ${listed(scopes[value])}.`)
		.join('');
	return `Extra groups of data to add to each record. From an expression, ${named}. Left empty, each record holds its core fields only.${needs}`;
}

/** `a`, `a and b`, `a, b, and c`. */
function listed(items: string[]): string {
	if (items.length < 3) return items.join(' and ');
	return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

const REGION_DESCRIPTION =
	'The country for streaming data, as a two-letter code like US or GB. Left empty, your own region is used.';

/** Region's field: a two-letter country code, sent as `region` in capitals, or nothing when empty. */
function regionProperties(description: string): INodeProperties {
	return {
		displayName: 'Region',
		name: 'region',
		type: 'string',
		default: '',
		placeholder: 'e.g. US',
		description,
		routing: {
			send: {
				type: 'query',
				property: 'region',
				value: '={{ String($value ?? "").trim().toUpperCase() || undefined }}',
			},
		},
	};
}

/**
 * Region as a field of its own, for Get Where to Watch, where the country is
 * the operation's main choice. Left empty, your own region is used.
 */
export function regionField(scope: FieldScope): INodeProperties {
	return { ...regionProperties(REGION_DESCRIPTION), displayOptions: showFor(scope) };
}

/**
 * Region as an option, for an Options collection: on a read where the
 * country is rarely needed (Movie and Show Get, for the Where to Watch
 * include).
 */
export function regionOption(description: string = REGION_DESCRIPTION): INodeProperties {
	return regionProperties(description);
}

export interface ReturnAllOptions extends FieldScope {
	/** The route's `limit` maximum from the spec: 100, or 15 for search. The contract test checks it. */
	max: number;
	/**
	 * Turns Return All on by default. Only for a route that pages but answers
	 * one short stored page in practice (Movie and Show Get Similar: at most 20
	 * recommendations), so the default is everything in one request. The
	 * contract test allows it on those two rows only.
	 */
	returnAllByDefault?: boolean;
	/**
	 * Limit's starting value when it is not 50, n8n's usual one: the API's own
	 * default where the route's maximum is lower (Search: 10 of at most 15).
	 */
	limitDefault?: number;
	/** More display conditions for both fields, such as Show Progress Get Many's `{ shows: ['all'] }`. */
	show?: NonNullable<IDisplayOptions['show']>;
}

/**
 * Return All, wired to `cursorPagination`, and Limit (shown when Return All is
 * off: default 50, from 1 to `max`, sent as `limit`). Either way the node
 * outputs one item per record. Put no `postReceive` on any other field of a
 * paging operation: `cursorPagination` needs each page whole to read its
 * `next_cursor`.
 */
export function returnAllAndLimit(options: ReturnAllOptions): INodeProperties[] {
	const start = options.limitDefault ?? 50;
	if (start < 1 || start > options.max) {
		throw new Error(`Limit cannot start at ${start}: the route takes 1 to ${options.max}`);
	}
	const returnAll: INodeProperties = {
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: showFor(options, options.show),
		// No `send.paginate`: the Operation option's `true` comes first and n8n
		// keeps it, so `cursorPagination` reads Return All's value itself.
		routing: { operations: { pagination: cursorPagination } },
	};
	const limit: INodeProperties = {
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		default: 50,
		typeOptions: { minValue: 1, maxValue: options.max },
		description: 'Max number of results to return',
		displayOptions: showFor(options, { ...options.show, returnAll: [false] }),
		routing: {
			send: { type: 'query', property: 'limit' },
			output: SPLIT_ITEMS,
		},
	};
	return [
		options.returnAllByDefault ? { ...returnAll, default: true } : returnAll,
		// 50, n8n's usual Limit, unless the route asks for another (Search: 10).
		// A Limit that starts above the route's maximum is refused.
		options.limitDefault !== undefined ? { ...limit, default: options.limitDefault } : limit,
	];
}

/**
 * An Options collection: settings that change how a read or write behaves
 * but are not filters or body fields. The idempotency key on a keyed write
 * (`idempotencyOption`), and read settings rarely needed, such as Region on
 * Movie and Show Get. An operation has one, sorted by display name.
 */
export function optionsCollection(scope: FieldScope, options: INodeProperties[]): INodeProperties {
	return {
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: showFor(scope),
		options: [...options].sort((a, b) => a.displayName.localeCompare(b.displayName)),
	};
}

/**
 * The Options collection of a keyed write, holding the Idempotency Key option
 * and any other options the operation has. `operationOption` wires the key
 * itself for every keyed row; this only lets the user set their own.
 */
export function idempotencyOption(
	scope: FieldScope,
	more: INodeProperties[] = [],
): INodeProperties {
	const key: INodeProperties = {
		displayName: 'Idempotency Key',
		name: 'idempotencyKey',
		type: 'string',
		default: '',
		placeholder: 'e.g. row-17',
		description:
			'Any text that names this write, such as a spreadsheet row ID. Sent again by this node within 24 hours, the same key returns the first answer instead of writing twice. Left empty, the node makes a key per execution and item, so Retry On Fail never writes twice.',
		hint: docsHint(DOCS_IDEMPOTENCY_KEYS),
	};
	return optionsCollection(scope, [key, ...more]);
}

/** Puts one value into the request body or query, keeping what is there. */
function place(
	requestOptions: IHttpRequestOptions,
	where: 'body' | 'query',
	property: string,
	value: IDataObject[string],
): IHttpRequestOptions {
	if (where === 'query') {
		requestOptions.qs = { ...(requestOptions.qs ?? {}), [property]: value };
	} else {
		requestOptions.body = { ...((requestOptions.body as IDataObject | undefined) ?? {}), [property]: value };
	}
	return requestOptions;
}

/**
 * The format every date-time field takes, which `toRfc3339` reads: an ISO date
 * and time, with or without an offset, or a date alone.
 */
const DATE_SENTENCE =
	"Give it as an ISO date and time like 2026-11-30T20:00:00Z. Without an offset it is read in the workflow's time zone, and a date alone means the start of that day";

export interface DateTimeFieldOptions extends Partial<FieldScope> {
	/** The parameter name: `watchedAt`. */
	name: string;
	/** The display name: `Watched At`. */
	label: string;
	/** The API's name for it: `watched_at`. */
	property: string;
	/** Where it goes. */
	sendAs: 'body' | 'query';
	description: string;
	/**
	 * The full parameter path when the field sits in a collection:
	 * `additionalFields.watchedAt`. The field then has no `displayOptions` (the
	 * collection shows it; n8n hides a nested field whose `displayOptions` name
	 * the resource). Without `path`, `resource` and `operations` are required.
	 */
	path?: string;
	required?: boolean;
}

/**
 * Where a preSend puts the value it sends. The routing of such a field has no
 * `send.property` (the preSend writes the request itself), so the preSend
 * carries this as `sends`, and the contract tests read it.
 */
export interface PreSendTarget {
	where: 'body' | 'query';
	property: string;
}

/**
 * The preSend that sends a date-time parameter as RFC 3339 in UTC, reading a
 * value with no offset in the workflow's time zone. Sends nothing when the
 * value is empty; refuses a value that is not a date with a NodeOperationError,
 * before anything is sent.
 */
export function dateTimePreSend(
	path: string,
	label: string,
	where: 'body' | 'query',
	property: string,
): PreSendAction & { sends: PreSendTarget } {
	const action: PreSendAction = async function (this, requestOptions) {
		let value: string | undefined;
		try {
			value = toRfc3339(this.getNodeParameter(path, ''), this.getTimezone());
		} catch (error) {
			throw new NodeOperationError(this.getNode(), `${label}: ${(error as Error).message}`, {
				itemIndex: this.getItemIndex(),
			});
		}
		return value === undefined ? requestOptions : place(requestOptions, where, property, value);
	};
	return Object.assign(action, { sends: { where, property } });
}

/**
 * A date-time field (`watched_at`, Updated Since), sent as RFC 3339 in UTC
 * through `dateTimePreSend`. Use it for every date-time the API takes, so no
 * value reaches the API without an offset. Inside a collection, give `path`.
 */
export function dateTimeField(options: DateTimeFieldOptions): INodeProperties {
	const { resource, operations } = options;
	if (!options.path && (!resource || !operations)) {
		throw new Error(`${options.name}: a top-level date-time field needs resource and operations`);
	}
	return {
		displayName: options.label,
		name: options.name,
		type: 'dateTime',
		required: options.required ?? false,
		default: '',
		description: joinSentences(options.description, DATE_SENTENCE),
		...(options.path || !resource || !operations
			? {}
			: { displayOptions: showFor({ resource, operations }) }),
		routing: {
			send: {
				preSend: [
					dateTimePreSend(options.path ?? options.name, options.label, options.sendAs, options.property),
				],
			},
		},
	};
}

export interface ListFieldOptions extends FieldScope {
	/** The parameter name: `itemIds`. */
	name: string;
	/** The display name: `Item IDs`. */
	label: string;
	/** The body property the list is sent as: `items`. */
	property: string;
	description: string;
	placeholder: string;
	/** What each entry is: an id (text) or a JSON object. */
	entries: 'ids' | 'objects';
	/** The fewest entries the API takes. Default 1. */
	min?: number;
	/** The most entries the API takes: 200 for Create Many. */
	max?: number;
	/**
	 * Checks and maps the list after the shared checks, before it is sent:
	 * Create Many's per-entry check. Throw a plain Error saying what is wrong;
	 * it is refused as a NodeOperationError before anything is sent. `zone` is
	 * the workflow's time zone, for an entry's dates.
	 */
	check?: (list: unknown[], zone: string) => unknown[];
}

function parseList(value: unknown, entries: 'ids' | 'objects'): unknown {
	if (typeof value !== 'string') return value;
	const text = value.trim();
	if (text.startsWith('[') || text.startsWith('{')) return JSON.parse(text);
	if (entries === 'ids') return text === '' ? [] : text.split(',');
	return JSON.parse(text);
}

/**
 * Reads a list parameter and checks it: a list (from JSON text, an
 * expression, or, for ids, comma-separated text), of ids or objects as asked,
 * with between `min` and `max` entries. Throws a plain Error saying what is
 * wrong.
 */
export function readList(
	value: unknown,
	options: Pick<ListFieldOptions, 'label' | 'entries' | 'min' | 'max'>,
): unknown[] {
	let list: unknown;
	let parsed = true;
	try {
		list = parseList(value, options.entries);
	} catch {
		parsed = false;
	}
	if (!parsed) throw new Error(`${options.label} is not valid JSON`);
	if (!Array.isArray(list)) throw new Error(`${options.label} must be a list`);
	// Ids are trimmed and empty ones dropped, as commaListValue and bodyListValue do.
	const items =
		options.entries === 'ids'
			? list.map((entry) => (typeof entry === 'string' ? entry.trim() : entry)).filter((entry) => entry !== '')
			: list;
	const min = options.min ?? 1;
	if (items.length < min || (options.max !== undefined && items.length > options.max)) {
		const range =
			options.max !== undefined
				? `${min} to ${options.max} entries`
				: min === 1
					? 'at least one entry'
					: `at least ${min} entries`;
		throw new Error(`${options.label} must hold ${range}, and it holds ${items.length}`);
	}
	for (const [index, entry] of items.entries()) {
		const ok =
			options.entries === 'ids'
				? typeof entry === 'string' && entry !== ''
				: typeof entry === 'object' && entry !== null && !Array.isArray(entry);
		if (!ok) {
			throw new Error(
				`${options.label}: entry ${index + 1} must be ${options.entries === 'ids' ? 'an ID' : 'a JSON object'}`,
			);
		}
	}
	return items;
}

/**
 * A required list field (Create Many's items, Reorder's item IDs), sent in the
 * body as `property`. It is a `json` field, which n8n's lint allows when it is
 * required, and usually takes an expression such as `{{ $json.items }}` after
 * an Aggregate node. Its preSend checks the list with `readList` and refuses a
 * bad one with a NodeOperationError before anything is sent.
 */
export function listField(options: ListFieldOptions): INodeProperties {
	return {
		displayName: options.label,
		name: options.name,
		type: 'json',
		required: true,
		default: '[]',
		placeholder: options.placeholder,
		description: options.description,
		displayOptions: showFor(options),
		routing: {
			send: {
				preSend: [
					async function (this, requestOptions) {
						let list: unknown[];
						try {
							list = readList(this.getNodeParameter(options.name), options);
							if (options.check) list = options.check(list, this.getTimezone());
						} catch (error) {
							throw new NodeOperationError(this.getNode(), (error as Error).message, {
								itemIndex: this.getItemIndex(),
							});
						}
						return place(requestOptions, 'body', options.property, list as IDataObject[]);
					},
				],
			},
		},
	};
}
