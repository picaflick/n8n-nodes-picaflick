/**
 * Get Social Activity, on Movie, Show, Season, and Episode: what you and your
 * friends did with one title (watches, watchlist adds and removals, and list
 * adds), newest first. Each resource adds the operation row from
 * `socialActivityRow`, its routing, and these fields beside its own id field.
 *
 * The page's own include groups, `my_latest_watch` and `people_count`, are left
 * out: the node outputs one item per event, so a page's field would never
 * reach an item.
 */
import type { INodeProperties } from 'n8n-workflow';
import { QUERY_ENUMS } from '../generated/enums';
import { commaListValue, includeOptions, returnAllAndLimit, showFor } from './fields';
import type { OperationRow } from './operations';

/** The page-level include groups, which never reach an item. */
export const PAGE_INCLUDES = ['my_latest_watch', 'people_count'];

type Kind = 'movie' | 'show' | 'season' | 'episode';

const ARTICLE: Record<Kind, string> = { movie: 'a', show: 'a', season: 'a', episode: 'an' };

/** The route, as the spec writes it: `GET /movies/{movie_id}/social-activity`. */
export function socialActivityRoute(kind: Kind): string {
	const plural = { movie: 'movies', show: 'shows', season: 'seasons', episode: 'episodes' }[kind];
	return `GET /${plural}/{${kind}_id}/social-activity`;
}

export function socialActivityRow(kind: Kind): OperationRow {
	const route = socialActivityRoute(kind);
	return {
		value: 'getSocialActivity',
		name: 'Get Social Activity',
		action: `Get what you and your friends did with ${ARTICLE[kind]} ${kind}`,
		description: `Get what you and your friends did with ${ARTICLE[kind]} ${kind}, by the ${kind}'s ID: watches, watchlist adds and removals, and list adds, newest first. Without friends:read, only your own. For reviews and the comments on them, use Get Review Activity. Outputs one item per event, with its kind in type.`,
		routes: [{ method: 'GET', path: route.replace(/^GET /, ''), scope: 'watches:read' }],
		pages: true,
	};
}

/**
 * Event Types' help, from the kinds the route offers: a show, a season, or an
 * episode has fewer than a movie (lists hold movies and people, and only
 * movies and shows go on a watchlist).
 */
export function eventTypesDescription(kinds: string[]): string {
	const sorted = [...kinds].sort();
	const last = sorted[sorted.length - 1];
	const named =
		sorted.length === 1
			? `give ${last}`
			: sorted.length === 2
				? `give ${sorted[0]}, ${last}, or both, separated by commas`
				: `give any of ${sorted.slice(0, -1).join(', ')}, and ${last}, separated by commas`;
	const watchlist = sorted.some((kind) => kind.startsWith('watchlist_'));
	const lists = sorted.includes('list_add');
	const needs =
		watchlist && lists
			? 'Watchlist events need watchlist:read, and list adds lists:read.'
			: watchlist
				? 'Watchlist events need watchlist:read.'
				: lists
					? 'List adds need lists:read.'
					: '';
	return [`Only these kinds of event. From an expression, ${named}.`, sorted.length > 1 ? 'Left empty, every kind.' : '', needs]
		.filter(Boolean)
		.join(' ');
}

/** Return All, Limit, Filters, and Options (Include) for one resource's Get Social Activity. */
export function socialActivityFields(resource: string, kind: Kind): INodeProperties[] {
	const route = socialActivityRoute(kind);
	const scope = { resource, operations: ['getSocialActivity'] };
	const enums = QUERY_ENUMS[route];
	const filters: INodeProperties = {
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: showFor(scope),
		options: [
			{
				displayName: 'Event Types',
				name: 'type',
				type: 'multiOptions',
				options: enums.type,
				default: [],
				description: eventTypesDescription(enums.type.map((option) => option.value)),
				routing: { send: { type: 'query', property: 'type', value: commaListValue() } },
			},
			{
				displayName: 'From',
				name: 'from',
				type: 'options',
				options: enums.from,
				default: 'friends',
				description: 'Only your own events, or only your friends\'. Left out, both.',
				routing: { send: { type: 'query', property: 'from' } },
			},
		],
	};
	return [
		...returnAllAndLimit({ ...scope, max: 100 }),
		filters,
		includeOptions(route, scope, { omit: PAGE_INCLUDES }),
	];
}
