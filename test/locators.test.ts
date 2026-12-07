/**
 * The resource locators: Movie, Show, Season, Episode, Person, the
 * watchlist's Title, and List Item Add's Movie or Person have By ID and By URL
 * (no From List: an id field takes an id); List and Show Progress's Run have
 * From List and By ID. Each
 * mode reaches the route through the harness, whose request check also holds
 * every request to its operation row; the resource tests, which give ids as
 * plain text, show that a workflow saved before the change still runs.
 */
import { describe, expect, it } from 'vitest';
import type { IDataObject, IHttpRequestOptions, ILoadOptionsFunctions, INodeProperties, INodeParameters } from 'n8n-workflow';
import { Picaflick } from '../nodes/Picaflick/Picaflick.node';
import { route } from './harness';
import { nodeProperties } from './support/description';
import { catalogIdFrom } from '../nodes/Picaflick/shared/locators';

const BARE = '4kq7x2mp';
const O = 'https://picaflick.app';
const SHORT = `${O}/${BARE}`;

type Mode = 'list' | 'id' | 'url';

/** A locator value as the editor saves it. */
const locator = (mode: Mode, value: string) => ({ __rl: true, mode, value });

interface Case {
	resource: string;
	operation: string;
	/** The locator's parameter name. */
	field: string;
	/** An id By ID takes, in a form other than a Picaflick ID where the field reads one. */
	byId: string;
	/** A Picaflick ID, as a workflow saved with From List holds it. */
	picaflickId: string;
	/** The request path for an id. */
	path: (id: string) => string;
	method: string;
	/** Other parameters the operation needs to send anything. */
	extra?: INodeParameters;
	/** Each address By URL takes, and the id it sends. */
	urls: Array<[string, string]>;
}

/** The addresses each kind's By URL takes, and what each sends. */
const URLS: Record<string, Array<[string, string]>> = {
	movie: [
		[SHORT, BARE],
		[`${O}/movie/${BARE}`, `mo_${BARE}`],
		[`${O}/movie/${BARE}/`, `mo_${BARE}`],
		[`${O}/movie/${BARE}?utm_source=share#cast`, `mo_${BARE}`],
		[`${O}/movie/603`, '603'],
		[`${O}/movie/mo_${BARE}`, `mo_${BARE}`],
	],
	show: [
		[`${SHORT}/`, BARE],
		[`${O}/show/${BARE}`, `sh_${BARE}`],
		[`${O}/show/${BARE}/season/2`, `sh_${BARE}`],
		[`${O}/show/${BARE}/season/2/episode/3/?utm_source=share`, `sh_${BARE}`],
		[`${O}/show/tvdb:121361#seasons`, 'tvdb:121361'],
	],
	person: [
		[`${SHORT}?utm_source=share`, BARE],
		[`${O}/person/${BARE}`, `pe_${BARE}`],
		[`${O}/person/nm0000206/`, 'nm0000206'],
	],
	season: [[SHORT, BARE], [`${SHORT}#x`, BARE]],
	episode: [[SHORT, BARE], [`${SHORT}/`, BARE]],
	watchlist: [
		[`${O}/movie/${BARE}`, `mo_${BARE}`],
		[`${O}/show/${BARE}/season/1/`, `sh_${BARE}`],
		[`${O}/show/sh_${BARE}?utm_source=share`, `sh_${BARE}`],
	],
	list: [],
};

const movie = (operation: string, suffix = ''): Case => ({
	resource: 'movie',
	operation,
	field: 'movieId',
	byId: 'tt0133093',
	picaflickId: 'mo_4kq7x2mp',
	path: (id) => `/movies/${id}${suffix}`,
	method: 'GET',
	urls: URLS.movie,
});

const show = (operation: string, suffix = ''): Case => ({
	resource: 'show',
	operation,
	field: 'showId',
	byId: 'tvdb:121361',
	picaflickId: 'sh_4kq7x2mp',
	path: (id) => `/shows/${id}${suffix}`,
	method: 'GET',
	urls: URLS.show,
});

const person = (operation: string, suffix = ''): Case => ({
	resource: 'person',
	operation,
	field: 'personId',
	byId: 'nm0000206',
	picaflickId: 'pe_4kq7x2mp',
	path: (id) => `/people/${id}${suffix}`,
	method: 'GET',
	urls: URLS.person,
});

const numbered = (resource: 'season' | 'episode', operation: string, suffix = ''): Case => ({
	resource,
	operation,
	field: `${resource}Id`,
	byId: 'tmdb:3624',
	picaflickId: `${resource === 'season' ? 'se' : 'ep'}_4kq7x2mp`,
	path: (id) => `/${resource}s/${id}${suffix}`,
	method: 'GET',
	urls: URLS[resource],
});

const progress = (operation: string, method: string, suffix = ''): Case => ({
	resource: 'showProgress',
	operation,
	field: 'showId',
	byId: '1399',
	picaflickId: 'sh_4kq7x2mp',
	path: (id) => `/users/me/shows/${id}${suffix}`,
	method,
	urls: URLS.show,
});

const watchlist = (operation: string, method: string, suffix = ''): Case => ({
	resource: 'watchlist',
	operation,
	field: 'contentId',
	byId: 'mo_4kq7x2mp',
	picaflickId: 'sh_4kq7x2mp',
	path: (id) => `/users/me/watchlist/${id}${suffix}`,
	method,
	urls: URLS.watchlist,
});

const list = (resource: string, operation: string, method: string, suffix = '', extra?: INodeParameters): Case => ({
	resource,
	operation,
	field: 'listId',
	byId: 'li_7c1d3f5h8j',
	picaflickId: 'li_0b9k2m4q6s',
	path: (id) => `/lists/${id}${suffix}`,
	method,
	extra,
	urls: URLS.list,
});

const run = (operation: string, method: string): Case => ({
	resource: 'showProgress',
	operation,
	field: 'runId',
	byId: 'ru_0001',
	picaflickId: 'ru_0002',
	path: (id) => `/users/me/shows/sh_1/runs/${id}`,
	method,
	extra: { showId: 'sh_1' },
	urls: [],
});

/** The fields with From List: your own records, named by their IDs. */
const LISTED = ['listId', 'runId'];

const cases: Case[] = [
	movie('get'),
	movie('getCredits', '/credits'),
	movie('getImages', '/images'),
	movie('getReviewActivity', '/review-activity'),
	movie('getSimilar', '/similar'),
	movie('getSocialActivity', '/social-activity'),
	movie('getVideos', '/videos'),
	movie('getWhereToWatch', '/where-to-watch'),
	show('get'),
	show('getCredits', '/credits'),
	show('getEpisode', '/seasons/1/episodes/1'),
	show('getEpisodes', '/episodes'),
	show('getImages', '/images'),
	show('getReviewActivity', '/review-activity'),
	show('getSeason', '/seasons/1'),
	show('getSeasons', '/seasons'),
	show('getSimilar', '/similar'),
	show('getSocialActivity', '/social-activity'),
	show('getVideos', '/videos'),
	show('getWhereToWatch', '/where-to-watch'),
	numbered('season', 'get'),
	numbered('season', 'getReviewActivity', '/review-activity'),
	numbered('season', 'getSocialActivity', '/social-activity'),
	numbered('episode', 'get'),
	numbered('episode', 'getReviewActivity', '/review-activity'),
	numbered('episode', 'getSocialActivity', '/social-activity'),
	person('get'),
	person('getCredits', '/credits'),
	progress('addRun', 'POST', '/runs'),
	{ ...progress('deleteRun', 'DELETE', '/runs/ru_0001'), extra: { runId: 'ru_0001' } },
	progress('get', 'GET'),
	progress('getRatings', 'GET', '/ratings'),
	progress('getRuns', 'GET', '/runs'),
	progress('startRewatch', 'POST', '/runs'),
	progress('update', 'PATCH'),
	progress('updateRewatch', 'PATCH', '/runs/current'),
	run('updateRewatch', 'PATCH'),
	run('deleteRun', 'DELETE'),
	{ ...show('markShowWatched', '/mark-watched'), resource: 'watch', method: 'POST', byId: 'tt0944947' },
	{ ...numbered('season', 'markSeasonWatched', '/mark-watched'), resource: 'watch', method: 'POST' },
	watchlist('upsert', 'PUT'),
	watchlist('remove', 'DELETE'),
	watchlist('restore', 'POST', '/restore'),
	list('list', 'delete', 'DELETE'),
	list('list', 'get', 'GET'),
	list('list', 'getLastChange', 'GET', '/version'),
	list('list', 'getMembers', 'GET', '/members'),
	list('list', 'update', 'PATCH', '', { updateFields: { name: 'Weekend' } }),
	list('listItem', 'add', 'POST', '/items', { itemType: 'text', text: 'The 2000s' }),
	list('listItem', 'delete', 'DELETE', '/items/lt_4kq7', { itemId: 'lt_4kq7' }),
	list('listItem', 'getAll', 'GET', '/items'),
	list('listItem', 'reorder', 'PUT', '/item-order', { itemIds: '["lt_4kq7"]' }),
	list('listItem', 'update', 'PATCH', '/items/lt_4kq7', { itemId: 'lt_4kq7', updateFields: { note: 'Hi' } }),
];

async function requestFor(c: Case, value: unknown, items?: Array<Record<string, unknown>>) {
	const { requests } = await route({
		parameters: { resource: c.resource, operation: c.operation, ...c.extra, [c.field]: value } as INodeParameters,
		...(items ? { items } : {}),
	});
	expect(requests).toHaveLength(1);
	expect(requests[0].method).toBe(c.method);
	return requests[0];
}

const label = (c: Case) => `${c.resource} ${c.operation}${c.field === 'runId' ? ' (run)' : ''}`;
const each = (rows: Case[]) => rows.map((c) => [label(c), c] as const);
const pathOf = (c: Case, id: string) => c.path(encodeURIComponent(id));

describe('every locator reaches its route in each mode', () => {
	it.each(each(cases))('%s: By ID, trimmed', async (_label, c) => {
		expect((await requestFor(c, locator('id', ` ${c.byId}\n`))).path).toBe(pathOf(c, c.byId));
	});

	it.each(each(cases.filter((c) => c.urls.length > 0)))(
		'%s: By URL, as the id the address names',
		async (_label, c) => {
			for (const [url, id] of c.urls) {
				expect((await requestFor(c, locator('url', url))).path, url).toBe(pathOf(c, id));
			}
		},
	);

	it.each(each(cases.filter((c) => LISTED.includes(c.field))))('%s: From List', async (_label, c) => {
		expect((await requestFor(c, locator('list', c.picaflickId))).path).toBe(c.path(c.picaflickId));
	});

	it.each(each(cases))(
		'%s: an expression inside the locator, a plain string, and a value saved with From List',
		async (_label, c) => {
			const fromJson = await requestFor(c, locator('id', '={{ $json.id }}'), [{ id: c.byId }]);
			expect(fromJson.path).toBe(pathOf(c, c.byId));
			expect((await requestFor(c, c.byId)).path).toBe(pathOf(c, c.byId));
			expect((await requestFor(c, '={{ $json.id }}', [{ id: c.picaflickId }])).path).toBe(c.path(c.picaflickId));
			// A workflow saved while catalog fields had From List keeps its pick.
			expect((await requestFor(c, locator('list', c.picaflickId))).path).toBe(c.path(c.picaflickId));
		},
	);

	it('covers every operation that shows a resource locator', () => {
		const shown = new Set<string>();
		for (const property of nodeProperties.filter((p) => p.type === 'resourceLocator')) {
			const resource = (property.displayOptions?.show?.resource as string[])[0];
			for (const operation of property.displayOptions?.show?.operation as string[]) {
				// List Item Add's movie or person is a body id, covered below.
				if (property.name === 'contentId' && resource === 'listItem') continue;
				shown.add(`${resource} ${operation} ${property.name}`);
			}
		}
		expect([...shown].sort()).toEqual(cases.map((c) => `${c.resource} ${c.operation} ${c.field}`).sort());
	});

	it('refuses an empty id before sending, in every mode', async () => {
		for (const mode of ['id', 'url'] as const) {
			await expect(
				route({ parameters: { resource: 'movie', operation: 'get', movieId: locator(mode, '  ') }, responses: [] }),
			).rejects.toThrow('Invalid identifier: "" is not allowed');
		}
		// Left at its default, the locator holds an empty value.
		await expect(route({ parameters: { resource: 'movie', operation: 'get' }, responses: [] })).rejects.toThrow(
			'Invalid identifier',
		);
	});

	it('reads an address given By ID or from an expression too', async () => {
		const { requests } = await route({
			parameters: { resource: 'person', operation: 'get', personId: '={{ $json.link }}' },
			items: [{ link: `  ${O}/person/${BARE}?utm_source=share  ` }],
		});
		expect(requests[0].path).toBe(`/people/pe_${BARE}`);
		const byId = await route({
			parameters: { resource: 'movie', operation: 'get', movieId: locator('id', SHORT) },
		});
		expect(byId.requests[0].path).toBe(`/movies/${BARE}`);
	});

	it('sends anything else as it is, for the API to refuse', async () => {
		for (const text of ['https://example.com/4kq7x2mp', `${O}/list/0b9a2c4d6e8f`, `${O}/movie/${BARE}/cast`]) {
			const { requests } = await route({
				parameters: { resource: 'movie', operation: 'get', movieId: locator('url', text) },
			});
			expect(requests[0].path).toBe(`/movies/${encodeURIComponent(text)}`);
		}
	});
});

describe("List Item Add's movie or person", () => {
	const add = (contentId: unknown, itemType = 'movie', items?: Array<Record<string, unknown>>) =>
		route({
			parameters: { resource: 'listItem', operation: 'add', listId: 'li_1', itemType, contentId } as INodeParameters,
			...(items ? { items } : {}),
		});
	const body = async (value: unknown, itemType = 'movie', items?: Array<Record<string, unknown>>) =>
		(await add(value, itemType, items)).requests[0].body;

	it('sends the id in the body in each mode', async () => {
		expect(await body(locator('id', ' nm0000206 '), 'person')).toEqual({ content_type: 'person', content_id: 'nm0000206' });
		expect(await body(locator('url', SHORT), 'person')).toEqual({ content_type: 'person', content_id: BARE });
		expect(await body(locator('url', `${O}/movie/${BARE}/`))).toEqual({ content_type: 'movie', content_id: `mo_${BARE}` });
		expect(await body(locator('url', `${O}/person/nm0000206?utm_source=share`), 'person')).toEqual({
			content_type: 'person',
			content_id: 'nm0000206',
		});
		expect(await body('tt0133093')).toEqual({ content_type: 'movie', content_id: 'tt0133093' });
		expect(await body(locator('list', 'mo_4kq7x2mp'))).toEqual({ content_type: 'movie', content_id: 'mo_4kq7x2mp' });
	});

	it('takes the id from an expression inside the locator', async () => {
		expect(await body(locator('id', '={{ $json.imdb }}'), 'movie', [{ imdb: 'tt0133093' }])).toEqual({
			content_type: 'movie',
			content_id: 'tt0133093',
		});
	});

	it('reads an address given By ID, as plain text, or from an expression, as By URL does', async () => {
		const sent = { content_type: 'movie', content_id: BARE };
		expect(await body(locator('id', ` ${SHORT}?utm_source=share `))).toEqual(sent);
		expect(await body(SHORT)).toEqual(sent);
		expect(await body(locator('id', '={{ $json.link }}'), 'movie', [{ link: SHORT }])).toEqual(sent);
		expect(await body('={{ $json.link }}', 'movie', [{ link: `${O}/movie/${BARE}` }])).toEqual({
			content_type: 'movie',
			content_id: `mo_${BARE}`,
		});
	});

	it('refuses an id or page of the other kind before sending', async () => {
		await expect(add(locator('id', ' pe_7c1d3f5h '), 'movie')).rejects.toThrow(
			'Movie or Person: pe_7c1d3f5h is a person, but Item Type is Movie',
		);
		await expect(add(locator('url', `${O}/movie/${BARE}`), 'person')).rejects.toThrow(
			`Movie or Person: mo_${BARE} is a movie, but Item Type is Person`,
		);
		await expect(add('={{ $json.id }}', 'movie', [{ id: 'pf:pe_7c1d3f5h' }])).rejects.toThrow(/is a person/);
		await expect(add(locator('id', 'sh_4kq7x2mp'), 'movie')).rejects.toThrow(
			'Movie or Person: sh_4kq7x2mp is a show, and lists hold movies and people',
		);
		await expect(add(locator('id', `${O}/show/${BARE}`), 'movie')).rejects.toThrow(/is a show/);
	});

	it('sends an id whose kind its form does not show, for the API to judge', async () => {
		expect(await body(locator('id', 'nm0000206'), 'movie')).toEqual({ content_type: 'movie', content_id: 'nm0000206' });
		expect(await body(locator('url', SHORT), 'movie')).toEqual({ content_type: 'movie', content_id: BARE });
	});

	it('refuses By URL text that is no picaflick.app address before sending', async () => {
		for (const text of ['https://example.com/4kq7x2mp', `${O}/list/0b9a2c4d6e8f`]) {
			await expect(
				route({
					parameters: { resource: 'listItem', operation: 'add', listId: 'li_1', contentId: locator('url', text) },
					responses: [],
				}),
			).rejects.toThrow('Movie or Person: By URL takes a picaflick.app link to a movie or person');
		}
	});
});

/** Each locator field, by resource and name. */
const locators = nodeProperties.filter((p) => p.type === 'resourceLocator');
const named = (resource: string, name: string) =>
	locators.find((p) => p.name === name && (p.displayOptions?.show?.resource as string[])[0] === resource)!;

/** As n8n checks a By URL value in the editor: the mode's pattern between ^ and $. */
function validIn(field: INodeProperties, text: string): boolean {
	const url = field.modes?.find((mode) => mode.name === 'url');
	const rule = url?.validation?.[0] as { properties: { regex: string } } | undefined;
	if (!rule) throw new Error(`${field.name} has no By URL`);
	return new RegExp(`^${rule.properties.regex}$`).test(text);
}

describe('By URL in the editor', () => {
	const fields = {
		movie: named('movie', 'movieId'),
		show: named('show', 'showId'),
		season: named('season', 'seasonId'),
		episode: named('episode', 'episodeId'),
		person: named('person', 'personId'),
		title: named('watchlist', 'contentId'),
		movieOrPerson: named('listItem', 'contentId'),
	};
	const takes: Record<keyof typeof fields, string[]> = {
		movie: [
			SHORT,
			`${SHORT}/`,
			`${SHORT}?utm_source=share`,
			`${SHORT}#cast`,
			` ${SHORT} `,
			`${O}/movie/${BARE}`,
			`${O}/movie/${BARE}/`,
			`${O}/movie/${BARE}?utm_source=share`,
			`${O}/movie/${BARE}#cast`,
			`${O}/movie/603`,
			`${O}/movie/tt0133093`,
			`${O}/movie/mo_${BARE}`,
			`${O}/movie/tmdb:603`,
		],
		show: [
			SHORT,
			`${O}/show/${BARE}`,
			`${O}/show/${BARE}/`,
			`${O}/show/${BARE}?utm_source=share#seasons`,
			`${O}/show/${BARE}/season/2`,
			`${O}/show/${BARE}/season/2/episode/3`,
			`${O}/show/${BARE}/season/2/episode/3/?x=1`,
			`${O}/show/tvdb:121361`,
		],
		season: [SHORT, `${SHORT}/`, `${SHORT}?utm_source=share`, `${SHORT}#x`],
		episode: [SHORT, `${SHORT}/`],
		person: [SHORT, `${O}/person/${BARE}`, `${O}/person/${BARE}/`, `${O}/person/nm0000206?x=1#y`],
		title: [
			`${O}/movie/${BARE}`,
			`${O}/movie/mo_${BARE}/`,
			`${O}/show/${BARE}?utm_source=share`,
			`${O}/show/${BARE}/season/1/episode/2#x`,
		],
		movieOrPerson: [SHORT, `${O}/movie/${BARE}`, `${O}/person/${BARE}/`, `${O}/movie/603#cast`],
	};
	const refuses: Record<keyof typeof fields, string[]> = {
		movie: [
			`${O}/show/${BARE}`,
			`${O}/person/${BARE}`,
			`${O}/movie/sh_${BARE}`,
			`${O}/movie/nm0000206`,
			`${O}/movie/${BARE}/cast`,
			`${O}/movie/`,
			`${O}/movie/${BARE}/season/1`,
		],
		show: [`${O}/movie/${BARE}`, `${O}/show/${BARE}/season/x`, `${O}/show/${BARE}/episode/1`, `${O}/show/mo_${BARE}`],
		season: [`${O}/show/${BARE}/season/2`, `${O}/movie/${BARE}`],
		episode: [`${O}/show/${BARE}/season/2/episode/3`],
		person: [`${O}/movie/${BARE}`, `${O}/person/tt0133093`],
		title: [SHORT, `${O}/movie/603`, `${O}/movie/tt0133093`, `${O}/person/${BARE}`, `${O}/show/tvdb:121361`],
		movieOrPerson: [`${O}/show/${BARE}`, `${O}/person/tt0133093`],
	};
	/** Refused by every field: another host, and shapes that are no address. */
	const refusedEverywhere = [
		`https://example.com/${BARE}`,
		`https://example.com/movie/${BARE}`,
		`https://picaflick.app.example.com/movie/${BARE}`,
		`https://www.picaflick.app/${BARE}`,
		`https://picaflick.app@example.com/${BARE}`,
		`http://picaflick.app/movie/${BARE}`,
		`picaflick.app/movie/${BARE}`,
		`${O}/4kq7x2m`,
		`${O}/4kq7x2mpq`,
		`${O}/4KQ7X2MP`,
		`${O}/4kq7x2mo`,
		`${O}/mo_${BARE}`,
		`${O}/12345678`,
		`${O}/tt012345`,
		`${O}/${BARE}/cast`,
		`${O}/list/0b9a2c4d6e8f`,
		BARE,
		'',
	];

	for (const [kind, field] of Object.entries(fields) as Array<[keyof typeof fields, INodeProperties]>) {
		it.each(takes[kind])(`${kind} takes %s`, (text) => {
			expect(validIn(field, text)).toBe(true);
		});
		it.each([...refuses[kind], ...refusedEverywhere])(`${kind} refuses %s`, (text) => {
			expect(validIn(field, text)).toBe(false);
		});
	}

	it('says which addresses work when it refuses one', () => {
		const message = (field: INodeProperties) =>
			(field.modes?.find((mode) => mode.name === 'url')?.validation?.[0] as { properties: { errorMessage: string } })
				.properties.errorMessage;
		expect(message(fields.movie)).toBe(
			`Not a picaflick.app link to a movie, like ${O}/movie/4kq7x2mp or ${O}/4kq7x2mp`,
		);
		expect(message(fields.season)).toMatch(/short link/);
		expect(message(fields.title)).toMatch(/A short link does not say which it is/);
	});

	it('every address the editor takes, the node reads to an id with no address left in it', () => {
		for (const [kind, texts] of Object.entries(takes)) {
			for (const text of texts) expect(catalogIdFrom(text.trim()), `${kind} ${text}`).not.toMatch(/[/?#]/);
		}
	});
});

describe('the locator fields', () => {
	const modes = (field: INodeProperties) => (field.modes ?? []).map((mode) => mode.name);

	it('are the catalog id fields, List, and Run, and nothing else', () => {
		expect(
			locators.map((p) => `${(p.displayOptions?.show?.resource as string[])[0]}.${p.name}: ${p.displayName}`).sort(),
		).toEqual([
			'episode.episodeId: Episode',
			'list.listId: List',
			'list.listId: List',
			'listItem.contentId: Movie or Person',
			'listItem.listId: List',
			'movie.movieId: Movie',
			'person.personId: Person',
			'season.seasonId: Season',
			'show.showId: Show',
			'showProgress.runId: Run',
			'showProgress.runId: Run',
			'showProgress.showId: Show',
			'watch.seasonId: Season',
			'watch.showId: Show',
			'watchlist.contentId: Title',
		]);
	});

	it('give a catalog id By ID (the default) and By URL, and no From List', () => {
		for (const field of locators.filter((p) => !LISTED.includes(p.name))) {
			expect(modes(field), field.displayName).toEqual(['id', 'url']);
			expect(field.default, field.displayName).toEqual({ mode: 'id', value: '' });
		}
	});

	it('give List From List (the default) and By ID', () => {
		for (const field of locators.filter((p) => p.name === 'listId')) {
			expect(modes(field)).toEqual(['list', 'id']);
			expect(field.default).toEqual({ mode: 'list', value: '' });
		}
	});

	it('give Run From List and By ID, current by default on Update Run and empty on Delete Run', () => {
		const runs = locators.filter((p) => p.name === 'runId');
		expect(runs).toHaveLength(2);
		for (const field of runs) expect(modes(field)).toEqual(['list', 'id']);
		const on = (operation: string) =>
			runs.find((p) => (p.displayOptions?.show?.operation as string[]).includes(operation))?.default;
		expect(on('updateRewatch')).toEqual({ mode: 'id', value: 'current' });
		expect(on('deleteRun')).toEqual({ mode: 'list', value: '' });
	});

	it('read lists for List, and nothing for a catalog id', async () => {
		const searched = async (field: INodeProperties) => {
			const sent: string[] = [];
			const ctx = {
				getNode: () => ({ name: 'Picaflick' }),
				getNodeParameter: () => 'accessToken',
				helpers: {
					httpRequestWithAuthentication: async (_credential: string, options: IHttpRequestOptions) => {
						sent.push(String(options.url));
						return { items: [], next_cursor: null } as IDataObject;
					},
				},
			} as unknown as ILoadOptionsFunctions;
			const method = field.modes?.find((mode) => mode.name === 'list')?.typeOptions?.searchListMethod as string;
			await new Picaflick().methods!.listSearch![method].call(ctx, '');
			return sent.sort().join(' ');
		};
		expect(await searched(named('listItem', 'listId'))).toBe('/lists /users/me');
		for (const field of locators.filter((p) => !LISTED.includes(p.name))) {
			expect(field.modes?.some((mode) => mode.typeOptions?.searchListMethod)).toBe(false);
		}
	});

	it('keep the id forms in the description, and give each mode its example', () => {
		const field = named('movie', 'movieId');
		expect(field.description).toMatch(
			/^The movie, as a Picaflick ID like mo_4kq7x2mp .+ A picaflick\.app link to the movie, its page or its short link, copied in full, works too\. It cannot be empty\.$/,
		);
		expect(field.modes?.find((mode) => mode.name === 'id')?.placeholder).toBe('e.g. mo_4kq7x2mp');
		expect(field.modes?.find((mode) => mode.name === 'url')?.placeholder).toBe(`e.g. ${O}/movie/4kq7x2mp`);
		expect(named('season', 'seasonId').modes?.find((mode) => mode.name === 'url')?.placeholder).toBe(`e.g. ${SHORT}`);
		expect(named('list', 'listId').description).toBe(
			'The list, as its Picaflick list ID like li_0b9k2m4q6s, which List Create and List Get Many output. It cannot be empty.',
		);
	});

	it('read every address to an id of the right kind', () => {
		expect(catalogIdFrom(SHORT)).toBe(BARE);
		expect(catalogIdFrom(`${O}/movie/${BARE}`)).toBe(`mo_${BARE}`);
		expect(catalogIdFrom(`${O}/show/${BARE}/season/1/episode/2`)).toBe(`sh_${BARE}`);
		expect(catalogIdFrom(`${O}/person/${BARE}/`)).toBe(`pe_${BARE}`);
		expect(catalogIdFrom(`${O}/movie/tt0133093?x`)).toBe('tt0133093');
		expect(catalogIdFrom('tt0133093')).toBe('tt0133093');
		expect(catalogIdFrom(`https://example.com/movie/${BARE}`)).toBe(`https://example.com/movie/${BARE}`);
	});
});
