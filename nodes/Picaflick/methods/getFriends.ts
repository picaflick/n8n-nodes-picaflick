import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, requestPath } from 'n8n-workflow';
import { apiErrorCode, picaflickRequestAll } from '../shared/transport';

export function friendName(friend: IDataObject): string {
	const displayName = friend.display_name as string | null | undefined;
	const username = friend.username as string | null | undefined;
	if (displayName && username) return `${displayName} (@${username})`;
	return displayName || (username ? `@${username}` : String(friend.id));
}

/**
 * The caller's friends, as name and user id: for Watched With and Get Shared.
 * A credential without friends:read gets an empty list rather than an error,
 * so the field still takes user ids from an expression.
 */
export async function getFriends(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	let friends: IDataObject[];
	try {
		friends = await picaflickRequestAll.call(this, requestPath`/users/me/friends`);
	} catch (error) {
		if (apiErrorCode(error) === 'missing_scope') return [];
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
	return friends
		.map((friend) => ({ name: friendName(friend), value: String(friend.id) }))
		.sort((a, b) => a.name.localeCompare(b.name));
}
