import type { OperationRow } from '../../shared/operations';

/** The List Item operations. */
export const listItemOperations: OperationRow[] = [
	{
		value: 'add',
		name: 'Add',
		action: 'Add a movie, person, or text to a list',
		description:
			'Add a list item to the end of a list: a movie, a person, or a block of text, with an optional note. Lists hold no shows. Outputs one item, the new list item, with its item ID.',
		routes: [{ method: 'POST', path: '/lists/{list_id}/items', scope: 'lists:write' }],
		keyed: true,
	},
	{
		value: 'delete',
		name: 'Delete',
		action: 'Delete a list item',
		description: 'Delete a list item, taking it off its list. Outputs one item holding deleted: true.',
		routes: [{ method: 'DELETE', path: '/lists/{list_id}/items/{item_id}', scope: 'lists:write' }],
	},
	{
		value: 'getAll',
		name: 'Get Many',
		action: 'Get many list items',
		description: "Get many list items, in the list's order. Outputs one item per list item.",
		routes: [{ method: 'GET', path: '/lists/{list_id}/items', scope: 'lists:read' }],
		pages: true,
	},
	{
		value: 'reorder',
		name: 'Reorder',
		action: 'Reorder the items of a list',
		description: 'Set the order of every list item in a list, first to last. Outputs one item holding the item IDs in their new order.',
		routes: [{ method: 'PUT', path: '/lists/{list_id}/item-order', scope: 'lists:write' }],
	},
	{
		value: 'update',
		name: 'Update',
		action: 'Update a list item',
		description: 'Update the note of a list item, or the words of a block of text. Outputs one item, the list item as it is now.',
		routes: [{ method: 'PATCH', path: '/lists/{list_id}/items/{item_id}', scope: 'lists:write' }],
	},
];
