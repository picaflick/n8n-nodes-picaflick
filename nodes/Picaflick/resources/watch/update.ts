/**
 * Update's fields. The API leaves out a field the body leaves out and clears
 * one sent as null, so Update Fields holds the values to set and Clear Fields
 * names the ones to clear, through the shared `clearFieldsSupport`.
 */
import type { INodeProperties } from 'n8n-workflow';
import { showFor } from '../../shared/fields';
import { clearFieldsSupport } from '../../shared/updateFields';
import { containsSpoilerField, ratingField, resource, reviewField, watchedAtFields } from './fields';

/**
 * What Clear Fields can clear: the API's field, its Update Fields parameter,
 * and its display name.
 *
 * Clearing Watched At sends only `watched_at: null`. The API does not refuse
 * that while a day end is stored: a date write that leaves out watched_day_ends_at
 * clears the stored day end too, so no extra null is needed.
 *
 * Contains Spoiler is not clearable: the API refuses `contains_spoiler: null`,
 * so it is set to false instead, in Update Fields.
 */
const CLEARABLE = [
	{ field: 'rating', parameter: 'rating', name: 'Rating' },
	{ field: 'review', parameter: 'review', name: 'Review' },
	{ field: 'watched_at', parameter: 'watchedAt', name: 'Watched At' },
	{ field: 'watched_day_ends_at', parameter: 'watchedDayEndsAt', name: 'Watched Day Ends At' },
];

export const { clearFieldsField, refuseEmptyUpdate } = clearFieldsSupport({
	clearable: CLEARABLE,
	parameters: CLEARABLE.map((entry) => entry.parameter),
	description:
		'The fields to empty on the watch. Clearing Watched At leaves the watch with no date. A field cannot be both set and cleared.',
});

export const updateFields: INodeProperties = {
	displayName: 'Update Fields',
	name: 'updateFields',
	type: 'collection',
	placeholder: 'Add Field',
	default: {},
	displayOptions: showFor({ resource, operations: ['update'] }),
	options: [
		clearFieldsField,
		containsSpoilerField,
		ratingField,
		reviewField,
		...watchedAtFields(
			'updateFields',
			'When the watch happened. Only the person who logged the watch can change its date, and a show or season watch takes none. Changing it without Watched Day Ends At clears the stored day end.',
		),
	],
};
