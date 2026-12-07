import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchItems,
	INodeListSearchResult,
} from 'n8n-workflow';
import { requestPath } from 'n8n-workflow';
import { catalogIdFrom } from '../shared/locators';
import { picaflickRequest } from '../shared/transport';

/**
 * Your runs of the show in the Show ID field, for the Run field's From List
 * (Show Progress Update Run and Delete Run): `GET /users/me/shows/{id}/runs`,
 * which answers every run in one page, current first. With no show yet, the
 * list is empty. The filter matches the label, in any case.
 */
export async function searchRuns(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const show = catalogIdFrom(
		String(this.getCurrentNodeParameter('showId', { extractValue: true }) ?? '').trim(),
	);
	if (!show) return { results: [] };
	const page = await picaflickRequest.call(this, 'GET', requestPath`/users/me/shows/${show}/runs`);
	const text = String(filter ?? '').trim().toLowerCase();
	const results: INodeListSearchItems[] = ((page.items as IDataObject[] | undefined) ?? [])
		.map((run) => ({ name: runLabel(run), value: String(run.id) }))
		.filter((entry) => !text || entry.name.toLowerCase().includes(text));
	return { results };
}

/**
 * `Run 2 (current): watching, 5 watched, 2026-11-01 to 2026-11-20`. The
 * status is the API's own word, and the dates are the run's first and last
 * dated watch, when it has any.
 */
export function runLabel(run: IDataObject): string {
	const parts = [`Run ${String(run.run_number ?? '?')}${run.is_current ? ' (current)' : ''}`];
	const details = [String(run.status ?? '').replace(/_/g, ' ')];
	if (typeof run.watched_episode_count === 'number') {
		details.push(`${run.watched_episode_count} watched`);
	}
	const first = run.first_watched_date;
	const last = run.last_watched_date;
	if (typeof first === 'string' && typeof last === 'string') {
		details.push(first === last ? first : `${first} to ${last}`);
	}
	return `${parts[0]}: ${details.filter(Boolean).join(', ')}`;
}
