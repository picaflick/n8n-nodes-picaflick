import type { OperationRow } from '../../shared/operations';
import { socialActivityRow } from '../../shared/socialActivity';

export const movieOperations: OperationRow[] = [
	{
		value: 'get',
		name: 'Get',
		action: 'Get a movie',
		description:
			'Get a movie by its Picaflick ID, TMDB number, or IMDb ID. Outputs one item, the movie, with the groups picked in Include.',
		routes: [{ method: 'GET', path: '/movies/{movie_id}', scope: 'catalog:read' }],
	},
	{
		value: 'getCredits',
		name: 'Get Credits',
		action: "Get a movie's credits",
		description: "Get a movie's cast and crew, the cast first in billing order. Outputs one item per credit, with the person in it.",
		routes: [{ method: 'GET', path: '/movies/{movie_id}/credits', scope: 'catalog:read' }],
		pages: true,
	},
	{
		value: 'getImages',
		name: 'Get Images',
		action: "Get a movie's images",
		description: "Get a movie's posters, backdrops, and logos, highest rated first. Outputs one item per image.",
		routes: [{ method: 'GET', path: '/movies/{movie_id}/images', scope: 'catalog:read' }],
		pages: true,
	},
	{
		value: 'getReviewActivity',
		name: 'Get Review Activity',
		action: 'Get the reviews of a movie',
		description:
			'Get the reviews of a movie you can see, yours first, with their comment counts. For everything else you and your friends did with it, use Get Social Activity. Outputs one item per review, with its watch ID and reviewer ID.',
		routes: [{ method: 'GET', path: '/movies/{movie_id}/review-activity', scope: 'watches:read' }],
		pages: true,
	},
	socialActivityRow('movie'),
	{
		value: 'getSimilar',
		name: 'Get Similar',
		action: 'Get movies similar to a movie',
		description: 'Get up to 20 movies like a movie, most similar first. Outputs one item per movie.',
		routes: [{ method: 'GET', path: '/movies/{movie_id}/similar', scope: 'catalog:read' }],
		pages: true,
	},
	{
		value: 'getVideos',
		name: 'Get Videos',
		action: "Get a movie's videos",
		description:
			"Get a movie's trailers, teasers, clips, and featurettes on YouTube, oldest first. Outputs one item per video, with its URL.",
		routes: [{ method: 'GET', path: '/movies/{movie_id}/videos', scope: 'catalog:read' }],
		pages: true,
	},
	{
		value: 'getWhereToWatch',
		name: 'Get Where to Watch',
		action: 'Get where a movie streams',
		description:
			'Get the services that stream, rent, sell, or show a movie free with ads in one country. Outputs one item, with a list of services in each of streaming, rent, buy, and free_with_ads.',
		routes: [{ method: 'GET', path: '/movies/{movie_id}/where-to-watch', scope: 'catalog:read' }],
	},
];
