import type { OperationRow } from '../../shared/operations';

export const personOperations: OperationRow[] = [
	{
		value: 'get',
		name: 'Get',
		action: 'Get a person',
		description: 'Get a person by ID, such as an actor or a director. Outputs one item, the person.',
		routes: [{ method: 'GET', path: '/people/{person_id}', scope: 'catalog:read' }],
	},
	{
		value: 'getCredits',
		name: 'Get Credits',
		action: "Get a person's credits",
		description:
			'Get the movies and shows a person acted in or worked on, most popular first. Outputs one item per title, with the title in content_id and every role the person had on it in roles.',
		routes: [{ method: 'GET', path: '/people/{person_id}/credits', scope: 'catalog:read' }],
		pages: true,
	},
];
