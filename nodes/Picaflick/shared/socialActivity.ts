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
				description:
					'Only these kinds of event. From an expression, give any of list_add, watch, watchlist_add, and watchlist_removal, separated by commas. Left empty, all four. Watchlist events need watchlist:read, and list adds lists:read.',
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
