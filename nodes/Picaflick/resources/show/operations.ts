import type { OperationRow } from '../../shared/operations';
import { socialActivityRow } from '../../shared/socialActivity';

/**
 * The Show operations. Show has 11, so each description says which IDs it
 * takes: a show's ID, plus a season number, plus an episode number.
 */
export const showOperations: OperationRow[] = [
	{
		value: 'get',
		name: 'Get',
		action: 'Get a show',
		description: "Get a show by the show's ID. Outputs one item, the show, with the groups picked in Include.",
		routes: [{ method: 'GET', path: '/shows/{show_id}', scope: 'catalog:read' }],
	},
	{
		value: 'getCredits',
		name: 'Get Credits',
		action: "Get a show's credits",
		description: "Get the cast and crew of a show, by the show's ID. Outputs one item per credit, with the person in it.",
		routes: [{ method: 'GET', path: '/shows/{show_id}/credits', scope: 'catalog:read' }],
		pages: true,
	},
	{
		value: 'getEpisode',
		name: 'Get Episode',
		action: 'Get an episode of a show',
		description:
			"Get one episode of a show, by the show's ID, a season number, and an episode number. Outputs one item, the episode, with its own episode ID.",
		routes: [
			{
				method: 'GET',
				path: '/shows/{show_id}/seasons/{season_number}/episodes/{episode_number}',
				scope: 'catalog:read',
			},
		],
	},
	{
		value: 'getEpisodes',
		name: 'Get Episodes',
		action: "Get a show's episodes",
		description:
			"Get the episodes of a show, or only those changed since a time, by the show's ID. Outputs one item per episode, by season and then episode number.",
		routes: [{ method: 'GET', path: '/shows/{show_id}/episodes', scope: 'catalog:read' }],
		pages: true,
	},
	{
		value: 'getImages',
		name: 'Get Images',
		action: "Get a show's images",
		description: "Get the posters, backdrops, and logos of a show, by the show's ID. Outputs one item per image.",
		routes: [{ method: 'GET', path: '/shows/{show_id}/images', scope: 'catalog:read' }],
		pages: true,
	},
	{
		value: 'getReviewActivity',
		name: 'Get Review Activity',
		action: 'Get the reviews of a show',
		description:
			"Get the reviews of a show you can see, with their comment counts, by the show's ID. For everything else you and your friends did with it, use Get Social Activity. Outputs one item per review.",
		routes: [{ method: 'GET', path: '/shows/{show_id}/review-activity', scope: 'watches:read' }],
		pages: true,
	},
	socialActivityRow('show'),
	{
		value: 'getSeason',
		name: 'Get Season',
		action: 'Get a season of a show',
		description:
			"Get one season of a show, by the show's ID and a season number. Outputs one item, the season, with its own season ID.",
		routes: [{ method: 'GET', path: '/shows/{show_id}/seasons/{season_number}', scope: 'catalog:read' }],
	},
	{
		value: 'getSeasons',
		name: 'Get Seasons',
		action: "Get a show's seasons",
		description: "Get every season of a show, by the show's ID. Outputs one item per season.",
		routes: [{ method: 'GET', path: '/shows/{show_id}/seasons', scope: 'catalog:read' }],
	},
	{
		value: 'getSimilar',
		name: 'Get Similar',
		action: 'Get shows similar to a show',
		description: "Get up to 20 shows like a show, most similar first, by the show's ID. Outputs one item per show.",
		routes: [{ method: 'GET', path: '/shows/{show_id}/similar', scope: 'catalog:read' }],
		pages: true,
	},
	{
		value: 'getVideos',
		name: 'Get Videos',
		action: "Get a show's videos",
		description:
			"Get the trailers, teasers, clips, and featurettes of a show, by the show's ID. Outputs one item per video, with its URL.",
		routes: [{ method: 'GET', path: '/shows/{show_id}/videos', scope: 'catalog:read' }],
		pages: true,
	},
	{
		value: 'getWhereToWatch',
		name: 'Get Where to Watch',
		action: 'Get where a show streams',
		description:
			"Get the services that stream, rent, sell, or show it free with ads in one country, by the show's ID. Outputs one item, with a list of services in each of streaming, rent, buy, and free_with_ads.",
		routes: [{ method: 'GET', path: '/shows/{show_id}/where-to-watch', scope: 'catalog:read' }],
	},
];
