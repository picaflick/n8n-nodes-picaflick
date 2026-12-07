import type { IDataObject, IExecuteSingleFunctions, INodeProperties, PreSendAction } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { readList, showFor } from '../../shared/fields';
import { API_BASE } from '../../shared/origin';
import { describeApiError, routeScope } from '../../shared/errors';
import { credentialTypeFor } from '../../shared/transport';

const LABEL = 'Streaming Service Names or IDs';

/** The path Update Streaming Services reads the current list from, and writes the new one to. */
const CHOICES_PATH = '/users/me/settings/streaming-services';

/** The most choices the PUT takes, services and libraries together. */
const MAX_CHOICES = 1000;

/** A streaming service ID: `pv_` and more. A library ID (`lb_`) or a bare number is not one. */
const SERVICE_ID = /^pv_[^\s,]+$/;

/** One choice as the PUT takes it: exactly one of the two ids, and nothing else. */
type ChoiceInput = { streaming_service_id: string } | { library_id: string };

/**
 * Reads the services parameter with the shared `readList`: a list (the
 * picker's, or one from an expression), JSON text holding a list, or
 * comma-separated text, trimmed with empty entries dropped (1 to 1000 IDs). Each must be a streaming service ID; a
 * repeated ID is kept once, in its first place. Throws a plain Error saying
 * what is wrong.
 */
export function readServiceIds(value: unknown): string[] {
	const ids = readList(value, { label: LABEL, entries: 'ids', min: 1, max: MAX_CHOICES }) as string[];
	for (const [index, id] of ids.entries()) {
		if (!SERVICE_ID.test(id)) {
			throw new Error(`${LABEL}: entry ${index + 1} must be a streaming service ID like pv_0008`);
		}
	}
	return [...new Set(ids)];
}

/**
 * The new list: the current one walked in order, each library kept in its
 * place and each streaming service place given the next service picked.
 * Services picked beyond the old service places go at the end; old service
 * places left over are dropped. Only the id fields are sent.
 */
export function mergeChoices(current: IDataObject[], picked: string[]): ChoiceInput[] {
	const merged: ChoiceInput[] = [];
	let next = 0;
	for (const choice of current) {
		if (typeof choice.library_id === 'string' && choice.library_id !== '') {
			merged.push({ library_id: choice.library_id });
		} else if (next < picked.length) {
			merged.push({ streaming_service_id: picked[next++] });
		}
	}
	for (; next < picked.length; next++) merged.push({ streaming_service_id: picked[next] });
	return merged;
}

/** The caller's current choices, read with the node's credential. */
async function currentChoices(this: IExecuteSingleFunctions): Promise<IDataObject[]> {
	const authentication = this.getNodeParameter('authentication', 'oAuth2');
	let answer: IDataObject | undefined;
	try {
		answer = (await this.helpers.httpRequestWithAuthentication.call(
			this,
			credentialTypeFor(authentication),
			{ method: 'GET', baseURL: API_BASE, url: CHOICES_PATH, json: true },
		)) as IDataObject | undefined;
	} catch (error) {
		// This read runs in a preSend, before the operation's pagination
		// function, so it describes its own error (shared/errors.ts).
		throw describeApiError(error, {
			authentication,
			scope: routeScope('settings', 'updateStreamingServices', 'GET', CHOICES_PATH),
		});
	}
	const items = answer?.items;
	if (!Array.isArray(items)) {
		throw new NodeOperationError(
			this.getNode(),
			'Could not read the current streaming services, so nothing was changed',
			{ itemIndex: this.getItemIndex() },
		);
	}
	return items as IDataObject[];
}

const sendServices: PreSendAction = async function (this, requestOptions) {
	let picked: string[];
	try {
		picked = readServiceIds(this.getNodeParameter('streamingServiceIds', []));
	} catch (error) {
		throw new NodeOperationError(this.getNode(), (error as Error).message, {
			itemIndex: this.getItemIndex(),
		});
	}
	const items = mergeChoices(await currentChoices.call(this), picked);
	if (items.length > MAX_CHOICES) {
		throw new NodeOperationError(
			this.getNode(),
			`${LABEL}: with the libraries kept, the list would hold ${items.length} entries, and the API takes at most ${MAX_CHOICES}`,
			{ itemIndex: this.getItemIndex() },
		);
	}
	requestOptions.body = { ...((requestOptions.body as IDataObject | undefined) ?? {}), items };
	return requestOptions;
};

/** Update Streaming Services' services, from the streaming services picker, sent as `items`. */
export const streamingServiceIdsField: INodeProperties = {
	displayName: LABEL,
	name: 'streamingServiceIds',
	type: 'multiOptions',
	typeOptions: { loadOptionsMethod: 'getStreamingServices' },
	required: true,
	default: [],
	description:
		'The streaming services to save, first choice first, as the IDs Streaming Service Get Many outputs. They take the places of the services in your list, in this order, and any extra go at the end. Libraries in your list keep their place. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	displayOptions: showFor({ resource: 'settings', operations: ['updateStreamingServices'] }),
	routing: { send: { preSend: [sendServices] } },
};
