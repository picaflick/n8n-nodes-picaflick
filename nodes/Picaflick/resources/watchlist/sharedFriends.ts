import { NodeOperationError, type IExecuteSingleFunctions, type IHttpRequestOptions } from 'n8n-workflow';

/** The most friends the shared read takes besides you (`maxItems` of `user_ids` in the spec). */
export const MAX_SHARED_FRIENDS = 10;

const LABEL = 'Friend Names or IDs';

/**
 * Why the API would refuse these friends for the shared read, or `undefined`
 * when it would take them. The backend refuses more than 10, the caller
 * (`me`, who is always compared), and anyone named twice, each with a 422
 * `invalid_parameter` that does not say which entry was wrong.
 */
export function sharedFriendsProblem(value: unknown): string | undefined {
	const ids = (Array.isArray(value) ? value : String(value ?? '').split(','))
		.map((entry) => String(entry ?? '').trim())
		.filter((entry) => entry);
	if (ids.length === 0) return `${LABEL} is empty; pick at least one friend`;
	if (ids.length > MAX_SHARED_FRIENDS) {
		return `${LABEL} holds ${ids.length} friends; pick at most ${MAX_SHARED_FRIENDS}`;
	}
	if (ids.some((id) => id.toLowerCase() === 'me')) {
		return `${LABEL} names me; leave yourself out, since your watchlist is always compared`;
	}
	const repeated = ids.find((id, index) => ids.indexOf(id) !== index);
	if (repeated !== undefined) return `${LABEL} names ${repeated} more than once`;
	return undefined;
}

/** The preSend that refuses, before sending, friends the shared read would refuse. */
export async function checkSharedFriends(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const problem = sharedFriendsProblem(this.getNodeParameter('friendIds'));
	if (problem) throw new NodeOperationError(this.getNode(), problem, { itemIndex: this.getItemIndex() });
	return requestOptions;
}
