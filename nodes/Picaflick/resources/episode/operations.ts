import type { OperationRow } from '../../shared/operations';
import { socialActivityRow } from '../../shared/socialActivity';

export const episodeOperations: OperationRow[] = [
	{
		value: 'get',
		name: 'Get',
		action: 'Get an episode',
		description: "Get an episode of a show by the episode's own ID. Outputs one item, the episode.",
		routes: [{ method: 'GET', path: '/episodes/{episode_id}', scope: 'catalog:read' }],
	},
	{
		value: 'getReviewActivity',
		name: 'Get Review Activity',
		action: 'Get the reviews of an episode',
		description: 'Get the reviews of an episode you can see, with their comment counts. For everything else you and your friends did with it, use Get Social Activity. Outputs one item per review.',
		routes: [{ method: 'GET', path: '/episodes/{episode_id}/review-activity', scope: 'watches:read' }],
		pages: true,
	},
	socialActivityRow('episode'),
];
