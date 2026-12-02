/**
 * Create Many's Items field: the shared list field (1 to 200 JSON objects,
 * refused before sending otherwise), plus a check of each entry. Every entry
 * needs a content_type and a content_id (a number is sent as text) and holds
 * no run_mode, which belongs to the whole batch. Each date it holds is sent as
 * RFC 3339 in UTC, read in the workflow's time zone like every date field of
 * the node, so a sheet's local times arrive as the times meant.
 */
import type { IDataObject, INodeProperties } from 'n8n-workflow';
import { toRfc3339 } from '../../shared/dates';
import { listField } from '../../shared/fields';
import { resource } from './fields';

const LABEL = 'Items';
const REQUIRED = ['content_type', 'content_id'];
const DATES = ['watched_at', 'watched_day_ends_at'];

/**
 * Checks each entry of the list after the shared list check, and sends its
 * dates in UTC. Throws a plain Error naming the entry and what is wrong.
 */
export function checkEntries(items: IDataObject[], zone: string): IDataObject[] {
	return items.map((item, index) => {
		const entry = `${LABEL}: entry ${index + 1}`;
		// The batch's run_mode is the whole request's; the API refuses one in an
		// entry (invalid_for_batch_item), so it is refused here before sending.
		if ('run_mode' in item) {
			throw new Error(`${entry} cannot hold run_mode; set Run Mode under Additional Fields for the whole batch`);
		}
		const checked: IDataObject = { ...item };
		for (const key of REQUIRED) {
			const value = item[key];
			// A TMDB number read from a sheet arrives as a number; the API takes text.
			if (typeof value === 'number' && Number.isFinite(value)) checked[key] = String(value);
			else if (typeof value !== 'string' || value.trim() === '') throw new Error(`${entry} needs a ${key}`);
		}
		for (const key of DATES) {
			if (!(key in item)) continue;
			let problem: string | undefined;
			try {
				checked[key] = toRfc3339(item[key], zone);
			} catch (error) {
				problem = (error as Error).message;
			}
			if (problem !== undefined) throw new Error(`${entry}, ${key}: ${problem}`);
		}
		return checked;
	});
}

/** The Items field: the shared list field, with the entry check after the shared list check. */
export const itemsField: INodeProperties = listField({
	resource,
	operations: ['createMany'],
	name: 'items',
	label: LABEL,
	property: 'items',
	entries: 'objects',
	max: 200,
	check: (list, zone) => checkEntries(list as IDataObject[], zone),
	placeholder: 'e.g. [{"content_type": "episode", "content_id": "ep_4kq7x2mp"}]',
	description:
		'The episodes to log, as a JSON list of 1 to 200 objects, usually from an expression after an Aggregate node. Each holds content_type set to episode and a content_id, which Show Get Episodes outputs, and may hold kind (watch or skip), watched_at, watched_day_ends_at, rating, review, contains_spoiler, and watched_with. All entries share one kind, and Run Mode applies to the whole batch.',
});
