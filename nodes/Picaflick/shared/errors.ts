/**
 * What an API error shows in n8n.
 *
 * The one place a declarative node's code sees an API error is a pagination
 * function, which calls `makeRoutingRequest` itself and so can catch what it
 * throws. Every operation sends through one: `sendRequest` (one request), or
 * `cursorPagination` for Return All, and each passes a thrown error through
 * `describeApiError`. The one request an operation makes outside it, Settings
 * Update Streaming Services' read of the current list in a preSend, does the
 * same. (The pickers' errors show only in a dropdown, and are left as n8n
 * makes them.)
 * Status errors stay on: the error is n8n's own `NodeApiError`, with its
 * status, its raw answer in the error data, and Continue On Fail, Retry On
 * Fail, and the OAuth refresh on a 401 as before.
 *
 * Rejected: `ignoreHttpStatusErrors` with a `postReceive` that builds the
 * error, the pattern of n8n's Entra, Gong, and OpenAI nodes. With plain
 * `true`, a 401 never throws, so n8n's OAuth2 refresh never runs (Entra needs
 * `{ ignore: true, except: [401] }` for that); `cursorPagination`'s 429 retry
 * would never see a 429; and every error would be a `NodeApiError` built by
 * hand, its status, raw answer, and message mapping copied from n8n.
 *
 * Two errors gain text the API sends only in `details` or a header:
 *
 * - `batch_rejected` (Watch Create Many): the message names the refused
 *   items, and the description lists each with its reason.
 * - `missing_scope`: the message names the scope and what to do for the
 *   credential in use. The scope comes from `details.scope`, then from a
 *   `WWW-Authenticate: Bearer error="insufficient_scope", scope="..."`
 *   challenge, then from the operation row's route the request matched.
 */
import type {
	DeclarativeRestApiSettings,
	IExecutePaginationFunctions,
	INodeExecutionData,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import type { OperationRow, Route } from './operations';
import { PICAFLICK_ORIGIN } from './origin';

/** The most refused items the description lists; the rest are counted. */
export const MAX_LISTED_ITEM_ERRORS = 20;
/** The most refused items the message names by index. */
const MAX_NAMED_ITEMS = 3;

interface ItemError {
	index?: unknown;
	code?: unknown;
	message?: unknown;
}

interface ApiErrorBody {
	error?: { code?: unknown; message?: unknown; details?: { item_errors?: unknown; scope?: unknown } };
}

/** What `describeApiError` knows of the request beyond the error itself. */
export interface ErrorContext {
	/** The node's Authentication value: `accessToken` (a personal token) or `oAuth2`. */
	authentication?: unknown;
	/**
	 * The body's list a refused batch indexes: `items` (Watch Create Many) or
	 * `episodes` (Show Progress Add Run). Left out, `items`.
	 */
	list?: string;
	/** The scope the request needed, when the answer names none. */
	scope?: string;
}

/** A header of a response, by name in any case. */
export function header(headers: unknown, name: string): string | undefined {
	if (!headers || typeof headers !== 'object') return undefined;
	const getter = (headers as { get?: (key: string) => unknown }).get;
	if (typeof getter === 'function') {
		const value = getter.call(headers, name);
		if (value !== undefined && value !== null) return String(value);
	}
	for (const [key, value] of Object.entries(headers as Record<string, unknown>)) {
		if (key.toLowerCase() === name) return Array.isArray(value) ? String(value[0]) : String(value);
	}
	return undefined;
}

/** The response headers of an error: on its `cause` when n8n wrapped it, else on itself. */
export function headersOf(error: unknown): unknown {
	const { response, cause } = error as {
		response?: { headers?: unknown };
		cause?: { response?: { headers?: unknown } };
	};
	return cause?.response?.headers ?? response?.headers;
}

/** The `scope` of a `Bearer error="insufficient_scope"` challenge, if the error carries one. */
function challengedScope(error: unknown): string | undefined {
	const challenge = header(headersOf(error), 'www-authenticate');
	if (!challenge || !/error="insufficient_scope"/.test(challenge)) return undefined;
	return /scope="([^"]+)"/.exec(challenge)?.[1];
}

/** Every operation's routes, by `resource.operation`, registered by `operationOption`. */
const ROUTES = new Map<string, Route[]>();

/** Records an operation's routes and reads, for the scope of a refused request. */
export function registerRoutes(resource: string, row: OperationRow): void {
	ROUTES.set(`${resource}.${row.value}`, [...row.routes, ...(row.reads ?? [])]);
}

/**
 * The scope of the route an operation's request matched, by method and path.
 * A literal path wins over a placeholder (`/users/me` over `/users/{user_id}`).
 */
export function routeScope(resource: unknown, operation: unknown, method: unknown, url: unknown): string | undefined {
	const routes = ROUTES.get(`${String(resource)}.${String(operation)}`) ?? [];
	const path = String(url ?? '').split('?')[0];
	const matches = routes
		.filter((route) => route.method === String(method ?? 'GET').toUpperCase())
		.filter((route) => new RegExp(`^${route.path.replace(/\{\w+\}/g, '[^/]+')}$`).test(path))
		.sort((a, b) => a.path.split('{').length - b.path.split('{').length);
	return matches[0]?.scope;
}

function namesInProse(names: string[]): string {
	if (names.length <= 2) return names.join(' and ');
	return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

/**
 * A refused batch: the message names the refused items, and the description
 * adds each with its reason, joined with "; " since n8n's output panel drops
 * line breaks.
 */
function describeRefusedBatch(
	error: NodeApiError,
	itemErrors: ItemError[],
	apiMessage: string | undefined,
	list = 'items',
): void {
	const names = itemErrors.map((item) => `${list}[${String(item.index)}]`);
	const who = names.length <= MAX_NAMED_ITEMS ? namesInProse(names) : `${names.length} items`;
	error.message = `The batch was refused: ${who} could not be logged`;
	const entries = itemErrors
		.slice(0, MAX_LISTED_ITEM_ERRORS)
		.map((item) => `${list}[${String(item.index)}]: ${String(item.message ?? '')} (${String(item.code ?? '')})`);
	if (itemErrors.length > MAX_LISTED_ITEM_ERRORS) {
		entries.push(`and ${itemErrors.length - MAX_LISTED_ITEM_ERRORS} more, listed in the error data.`);
	}
	error.description = [apiMessage ?? error.description, entries.join('; ')].filter((part) => part).join(' ');
}

/**
 * The switch that grants each scope on Picaflick's consent screen, in the
 * screen's own words (the website's `api_consentApp*` strings). The OAuth2
 * credential asks for every scope, and the screen shows each as a switch of
 * its own, all on to start. A change switch keeps its see switch on, so
 * leaving the change on is enough for a write.
 */
export const CONSENT_SWITCHES: Readonly<Record<string, string>> = {
	'catalog:read': 'Look up movies, shows, and people',
	'watchlist:read': 'See your watchlist',
	'watchlist:write': 'Change your watchlist',
	'watches:read': 'See your watches',
	'watches:write': 'Log, edit, and delete watches',
	'lists:read': 'See your lists',
	'lists:write': 'Change your lists',
	'library:read': 'See your libraries',
	'library:write': 'Change your libraries',
	'profile:read': 'See your profile and settings',
	'profile:write': 'Change your settings',
	'friends:read': "See friends' content",
};

/**
 * How to get a missing scope, by credential. A token's scopes are fixed when
 * it is made, so a new token is needed. An OAuth2 connection holds the
 * switches left on at the consent screen, so it is connected again with the
 * scope's switch left on.
 */
function howToGrant(scope: string, token: boolean): string {
	if (token) {
		return `Make a new access token that holds ${scope} at ${PICAFLICK_ORIGIN}/account/api, and put it in the credential.`;
	}
	const label = CONSENT_SWITCHES[scope];
	const which = label ? `"${label}" switched on` : `the switch for ${scope} on`;
	return `Connect the credential again, and on the consent screen leave ${which}.`;
}

/**
 * Gives an API error the API's own words, and hands back the same error.
 *
 * n8n builds a `NodeApiError`'s message from the status alone ("Bad request -
 * please check your parameters"; `setDefaultStatusCodeMessage` runs when no
 * `message` option is given, which `httpRequestWithAuthentication` never
 * gives) and puts the API's text in `description`. Continue On Fail shows
 * only the message (`{ "error": <message> }`, WorkflowExecute's
 * `normalizeNodeErrors`), so the message becomes the API's `error.message`,
 * or the node's own sharper text for a refused batch and a missing scope,
 * and the description keeps the detail: the code and status, the refused
 * items, or how to get the missing scope with this credential. Anything
 * that is not a `NodeApiError`, or has no Picaflick error body, is handed
 * back untouched.
 */
export function describeApiError(error: unknown, context: ErrorContext = {}): unknown {
	if (!(error instanceof NodeApiError)) return error;
	const body = error.context?.data as ApiErrorBody | undefined;
	const code = typeof body?.error?.code === 'string' ? body.error.code : undefined;
	const apiMessage =
		typeof body?.error?.message === 'string' && body.error.message ? body.error.message : undefined;
	const details = body?.error?.details ?? {};
	if (code === 'batch_rejected' && Array.isArray(details.item_errors) && details.item_errors.length) {
		describeRefusedBatch(error, details.item_errors as ItemError[], apiMessage, context.list);
		return error;
	}
	const challenged = challengedScope(error);
	const scope =
		code === 'missing_scope' || challenged !== undefined
			? (typeof details.scope === 'string' && details.scope) || challenged || context.scope
			: undefined;
	if (scope) {
		error.message =
			context.authentication === 'accessToken'
				? `The credential does not hold the ${scope} scope`
				: `Reconnect the credential and grant the ${scope} scope`;
		error.description = howToGrant(scope, context.authentication === 'accessToken');
		return error;
	}
	if (apiMessage) {
		error.message = apiMessage;
		error.description = code ? `${code} (HTTP ${String(error.httpCode)})` : undefined;
	}
	return error;
}

/** The context of a request an operation sends: its credential, and its route's scope. */
export function operationContext(
	context: Pick<IExecutePaginationFunctions, 'getNodeParameter'>,
	requestOptions: DeclarativeRestApiSettings.ResultOptions,
): ErrorContext {
	const parameter = (name: string, fallback: string) => context.getNodeParameter(name, fallback);
	const body = requestOptions.options.body as Record<string, unknown> | undefined;
	return {
		authentication: parameter('authentication', 'oAuth2'),
		list: Array.isArray(body?.episodes) ? 'episodes' : 'items',
		scope: routeScope(
			parameter('resource', ''),
			parameter('operation', ''),
			requestOptions.options.method,
			requestOptions.options.url,
		),
	};
}

/**
 * One request through `makeRoutingRequest`, as n8n sends a request with no
 * pagination function, with an API error passed through `describeApiError`.
 * Any other error (a NodeOperationError from an output step) is thrown as it
 * came, for n8n to handle as it would have.
 */
export async function sendRequest(
	this: IExecutePaginationFunctions,
	requestOptions: DeclarativeRestApiSettings.ResultOptions,
): Promise<INodeExecutionData[]> {
	try {
		return await this.makeRoutingRequest(requestOptions);
	} catch (error) {
		throw describeApiError(error, operationContext(this, requestOptions));
	}
}
