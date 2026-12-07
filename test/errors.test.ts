/**
 * What an API error shows in n8n. n8n's own message stays for
 * every error, with two additions: a refused batch names its refused items,
 * and missing_scope names the scope, with what to do for the credential in
 * use. The raw answer stays in the error's data either way.
 */
import { describe, expect, it } from 'vitest';
import { route, type RouteOptions } from './harness';
import { CONSENT_SWITCHES, describeApiError, MAX_LISTED_ITEM_ERRORS } from '../nodes/Picaflick/shared/errors';
import { operations } from '../nodes/Picaflick/shared/operations';
import { PicaflickOAuth2Api } from '../credentials/PicaflickOAuth2Api.credentials';

interface Thrown {
	message: string;
	description?: string;
	httpCode?: string;
	context?: { data?: unknown };
}

async function failure(options: RouteOptions): Promise<Thrown> {
	return route(options).then(
		() => {
			throw new Error('The node did not fail');
		},
		(thrown: unknown) => thrown as Thrown,
	);
}

const batchMessage =
	'Some items could not be logged, so nothing was. Fix the items `details.item_errors` names and send the batch again.';

const refusedBatch = (itemErrors: unknown[]) => ({
	statusCode: 422,
	body: {
		error: {
			code: 'batch_rejected',
			message: batchMessage,
			parameter: 'items',
			status: 422,
			request_id: 'req_1',
			details: { item_errors: itemErrors },
		},
	},
});

const missingScope = (details?: object) => ({
	statusCode: 403,
	body: {
		error: {
			code: 'missing_scope',
			message: 'The credential does not hold the scope this endpoint needs. Use a credential that holds it.',
			status: 403,
			request_id: 'req_2',
			...(details ? { details } : {}),
		},
	},
});

const createMany = (responses: RouteOptions['responses']): RouteOptions => ({
	parameters: {
		resource: 'watch',
		operation: 'createMany',
		items: JSON.stringify([
			{ content_type: 'episode', content_id: 'ep_1' },
			{ content_type: 'episode', content_id: 'ep_2' },
			{ content_type: 'episode', content_id: 'ep_3' },
		]),
	},
	responses,
});

describe('a refused batch names the items the API refused', () => {
	it('in the message and, with each reason, in the description', async () => {
		const error = await failure(
			createMany([
				refusedBatch([
					{ index: 1, code: 'episode_not_found', message: 'No such episode.' },
					{ index: 2, code: 'duplicate_item', message: 'The same episode is in the batch twice.' },
				]),
			]),
		);
		expect(error.message).toBe('The batch was refused: items[1] and items[2] could not be logged');
		// n8n's output panel drops line breaks, so the items are joined with "; ".
		expect(error.description).toBe(
			`${batchMessage} items[1]: No such episode. (episode_not_found); items[2]: The same episode is in the batch twice. (duplicate_item)`,
		);
		expect(error.httpCode).toBe('422');
		expect(JSON.stringify(error.context?.data)).toContain('episode_not_found');
	});

	it('with one refused item', async () => {
		const error = await failure(
			createMany([refusedBatch([{ index: 0, code: 'episode_not_found', message: 'No such episode.' }])]),
		);
		expect(error.message).toBe('The batch was refused: items[0] could not be logged');
	});

	it('names up to three in the message, with the Oxford comma', async () => {
		const error = await failure(
			createMany([
				refusedBatch(
					[0, 1, 2].map((index) => ({ index, code: 'episode_not_found', message: 'No such episode.' })),
				),
			]),
		);
		expect(error.message).toBe('The batch was refused: items[0], items[1], and items[2] could not be logged');
	});

	it(`lists at most ${MAX_LISTED_ITEM_ERRORS} items and counts the rest`, async () => {
		const many = Array.from({ length: MAX_LISTED_ITEM_ERRORS + 3 }, (_, index) => ({
			index,
			code: 'episode_not_found',
			message: 'No such episode.',
		}));
		const error = await failure(createMany([refusedBatch(many)]));
		expect(error.message).toBe(`The batch was refused: ${many.length} items could not be logged`);
		const description = String(error.description);
		expect(description).not.toContain('\n');
		expect(description.match(/items\[\d+\]: /g)).toHaveLength(MAX_LISTED_ITEM_ERRORS);
		expect(description.endsWith('items[19]: No such episode. (episode_not_found); and 3 more, listed in the error data.')).toBe(true);
	});
});

describe("Add Run's refused batch names its Episodes list", () => {
	it('as episodes, the list the request sent', async () => {
		const error = await failure({
			parameters: {
				resource: 'showProgress',
				operation: 'addRun',
				showId: 'sh_1',
				holds: 'episodes',
				episodes: JSON.stringify([{ episode_id: 'ep_1' }, { episode_id: 'ep_1', kind: 'skip' }]),
			},
			responses: [
				refusedBatch([
					{
						index: 1,
						code: 'already_watched',
						message: 'The episode is already watched in the current run, so it cannot be skipped.',
					},
				]),
			],
		});
		expect(error.message).toBe('The batch was refused: episodes[1] could not be logged');
		expect(error.description).toContain('episodes[1]: The episode is already watched');
	});
});

describe('missing_scope names the scope', () => {
	const token = { authentication: 'accessToken' };
	const oauth = { authentication: 'oAuth2' };

	it('from details.scope, for a token, on a Get', async () => {
		const error = await failure({
			parameters: { ...token, resource: 'movie', operation: 'get', movieId: 'mo_1' },
			responses: [missingScope({ scope: 'catalog:read' })],
		});
		expect(error.message).toBe('The credential does not hold the catalog:read scope');
		expect(error.httpCode).toBe('403');
	});

	it('from details.scope, for an OAuth credential, saying to reconnect', async () => {
		const error = await failure({
			parameters: { ...oauth, resource: 'movie', operation: 'get', movieId: 'mo_1' },
			responses: [missingScope({ scope: 'catalog:read' })],
		});
		expect(error.message).toBe('Reconnect the credential and grant the catalog:read scope');
	});

	it('on a Get Many with a Limit', async () => {
		const error = await failure({
			parameters: { ...token, resource: 'watchlist', operation: 'getAll' },
			responses: [missingScope({ scope: 'watchlist:read' })],
		});
		expect(error.message).toBe('The credential does not hold the watchlist:read scope');
	});

	it('on a Get Many with Return All, on a later page', async () => {
		const error = await failure({
			parameters: { ...token, resource: 'watchlist', operation: 'getAll', returnAll: true },
			responses: [{ body: { items: [{ content_id: 'mo_1' }], next_cursor: 'c2' } }, missingScope({ scope: 'watchlist:read' })],
		});
		expect(error.message).toBe('The credential does not hold the watchlist:read scope');
	});

	it('on a keyed write', async () => {
		const error = await failure({
			...createMany([missingScope({ scope: 'watches:write' })]),
			parameters: { ...createMany([]).parameters, ...token },
		});
		expect(error.message).toBe('The credential does not hold the watches:write scope');
	});

	it('from a WWW-Authenticate insufficient_scope challenge when the body names none', async () => {
		const error = await failure({
			parameters: { ...oauth, resource: 'watchlist', operation: 'getAll' },
			responses: [
				{
					...missingScope(),
					headers: { 'WWW-Authenticate': 'Bearer error="insufficient_scope", scope="watchlist:read"' },
				},
			],
		});
		expect(error.message).toBe('Reconnect the credential and grant the watchlist:read scope');
	});

	it('from the route the request matched when the answer names none', async () => {
		const error = await failure({
			parameters: { ...oauth, resource: 'user', operation: 'get', userId: 'us_2' },
			responses: [missingScope()],
		});
		expect(error.message).toBe('Reconnect the credential and grant the friends:read scope');
		const me = await failure({
			parameters: { ...token, resource: 'user', operation: 'get', userId: 'me' },
			responses: [missingScope()],
		});
		expect(me.message).toBe('The credential does not hold the profile:read scope');
	});

	it('says how to get the scope with a token: a new token that holds it', async () => {
		const error = await failure({
			parameters: { ...token, resource: 'movie', operation: 'get', movieId: 'mo_1' },
			responses: [missingScope({ scope: 'catalog:read' })],
		});
		expect(error.description).toBe(
			'Make a new access token that holds catalog:read at https://picaflick.app/account/api, and put it in the credential.',
		);
	});

	it.each([
		['watches:read', 'See your watches'],
		['watches:write', 'Log, edit, and delete watches'],
		['watchlist:write', 'Change your watchlist'],
		['catalog:read', 'Look up movies, shows, and people'],
		['friends:read', "See friends' content"],
	])('says how to get %s with OAuth2: connect again and leave its switch on', async (scope, label) => {
		const error = await failure({
			parameters: { ...oauth, resource: 'movie', operation: 'get', movieId: 'mo_1' },
			responses: [missingScope({ scope })],
		});
		expect(error.description).toBe(`Connect the credential again, and on the consent screen leave "${label}" switched on.`);
	});

	it('names a scope the consent screen has no switch for by its name', async () => {
		const error = await failure({
			parameters: { ...oauth, resource: 'movie', operation: 'get', movieId: 'mo_1' },
			responses: [missingScope({ scope: 'reviews:read' })],
		});
		expect(error.description).toBe('Connect the credential again, and on the consent screen leave the switch for reviews:read on.');
	});

	it("names the API's details.scope over the scope of the route the request matched", async () => {
		// Movie Get's route needs catalog:read; the answer names another scope, which wins.
		const error = await failure({
			parameters: { ...token, resource: 'movie', operation: 'get', movieId: 'mo_1' },
			responses: [missingScope({ scope: 'watches:read' })],
		});
		expect(error.message).toBe('The credential does not hold the watches:read scope');
		const viaOAuth = await failure({
			parameters: { ...oauth, resource: 'movie', operation: 'get', movieId: 'mo_1' },
			responses: [missingScope({ scope: 'watches:read' })],
		});
		expect(viaOAuth.message).toBe('Reconnect the credential and grant the watches:read scope');
		expect(viaOAuth.description).toBe('Connect the credential again, and on the consent screen leave "See your watches" switched on.');
	});

	it('has a consent screen switch for every scope an operation needs, and for every scope the credential asks for', () => {
		const needed = operations.flatMap((row) => [...row.routes, ...(row.reads ?? [])].map((r) => r.scope));
		const asked = String(
			new PicaflickOAuth2Api().properties.find((p) => p.name === 'scope')?.default ?? '',
		).split(' ');
		for (const scope of new Set([...needed, ...asked])) expect(CONSENT_SWITCHES[scope], scope).toBeTruthy();
		expect(Object.keys(CONSENT_SWITCHES).sort()).toEqual([...asked].sort());
	});
});

describe("every other API error carries the API's own message", () => {
	const notFound = {
		statusCode: 404,
		body: { error: { code: 'movie_not_found', message: 'No movie has that ID.', status: 404 } },
	};

	it('a 404: the message is the API\'s, and the description names the code and status', async () => {
		const error = await failure({
			parameters: { resource: 'movie', operation: 'get', movieId: 'mo_1' },
			responses: [notFound],
		});
		expect(error.httpCode).toBe('404');
		expect(error.message).toBe('No movie has that ID.');
		expect(error.description).toBe('movie_not_found (HTTP 404)');
	});

	it("an answer with no Picaflick error body keeps n8n's message", async () => {
		const error = await failure({
			parameters: { resource: 'movie', operation: 'get', movieId: 'mo_1' },
			responses: [{ statusCode: 502, body: '<html>Bad gateway</html>' }],
		});
		expect(error.httpCode).toBe('502');
		expect(error.message).not.toBe('');
	});
});

describe('Continue On Fail', () => {
	// n8n turns an error item into `{ "error": <message> }` (WorkflowExecute's
	// normalizeNodeErrors), so the message must carry what the API said.
	const continueOnFail = { onError: 'continueRegularOutput' as const };

	it("puts the API's message on the error item", async () => {
		const { items } = await route({
			parameters: { resource: 'movie', operation: 'get', movieId: 'mo_1' },
			responses: [{ statusCode: 404, body: { error: { code: 'movie_not_found', message: 'No movie has that ID.' } } }],
			nodeSettings: continueOnFail,
		});
		expect(items).toHaveLength(1);
		expect(items[0].error?.message).toBe('No movie has that ID.');
	});

	it('puts the refined message on the error item for a refused batch and a missing scope', async () => {
		const batch = await route({
			...createMany([refusedBatch([{ index: 1, code: 'episode_not_found', message: 'No such episode.' }])]),
			nodeSettings: continueOnFail,
		});
		expect(batch.items[0].error?.message).toBe('The batch was refused: items[1] could not be logged');
		const scope = await route({
			parameters: { authentication: 'accessToken', resource: 'movie', operation: 'get', movieId: 'mo_1' },
			responses: [missingScope({ scope: 'catalog:read' })],
			nodeSettings: continueOnFail,
		});
		expect(scope.items[0].error?.message).toBe('The credential does not hold the catalog:read scope');
	});
});

describe('errors that are not API errors', () => {

	it('leaves anything that is not an API error alone', () => {
		const plain = new Error('boom');
		expect(describeApiError(plain)).toBe(plain);
		expect(plain.message).toBe('boom');
	});
});
