import type { OperationRow } from '../../shared/operations';
import { socialActivityRow } from '../../shared/socialActivity';

export const seasonOperations: OperationRow[] = [
	{
		value: 'get',
		name: 'Get',
		action: 'Get a season',
		description: "Get a season of a show by the season's own ID. Outputs one item, the season.",
		routes: [{ method: 'GET', path: '/seasons/{season_id}', scope: 'catalog:read' }],
	},
	{
		value: 'getReviewActivity',
		name: 'Get Review Activity',
		action: 'Get the reviews of a season',
		description: 'Get the reviews of a season you can see, with their comment counts. For everything else you and your friends did with it, use Get Social Activity. Outputs one item per review.',
		routes: [{ method: 'GET', path: '/seasons/{season_id}/review-activity', scope: 'watches:read' }],
		pages: true,
	},
	socialActivityRow('season'),
];
