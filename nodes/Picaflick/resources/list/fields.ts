import type { INodeProperties } from 'n8n-workflow';
import { LIST_VISIBILITY, SCHEMA_ENUMS } from '../../generated/enums';
import { DOCS_TEXT_FORMATTING, docsHint } from '../../shared/docs';
import { TEXT_OR_NOTHING } from '../../shared/fields';

/** The hint for a field that takes Picaflick's text formatting. */
export const TEXT_FORMATTING_HINT = docsHint(DOCS_TEXT_FORMATTING);

/** A body field sent as it is. */
const toBody = (property: string): INodeProperties['routing'] => ({
	send: { type: 'body', property },
});

/**
 * The settings Create and Update share, inside their collection. `forUpdate`
 * words the description for Update, where Clear Fields removes it.
 */
export function listSettings(forUpdate: boolean): INodeProperties[] {
	return [
		{
			displayName: 'Default View',
			name: 'defaultView',
			type: 'options',
			options: SCHEMA_ENUMS.ListView,
			default: 'posters',
			description: 'How the app shows the list when it opens',
			routing: toBody('default_view'),
		},
		{
			displayName: 'Description',
			name: 'description',
			type: 'string',
			typeOptions: { rows: 4 },
			default: '',
			description: forUpdate
				? 'What the list is about, up to 2000 characters. Left empty, it stays as it is; to remove it, pick it in Clear Fields.'
				: 'What the list is about, up to 2000 characters',
			hint: TEXT_FORMATTING_HINT,
			routing: { send: { type: 'body', property: 'description', value: TEXT_OR_NOTHING } },
		},
		{
			displayName: 'Numbered',
			name: 'isNumbered',
			type: 'boolean',
			default: false,
			description: "Whether each item shows its place in the list's order",
			routing: toBody('is_numbered'),
		},
		{
			displayName: 'Ordered by Hand',
			name: 'isOrdered',
			type: 'boolean',
			default: false,
			description: 'Whether the items are put in order by hand, with Reorder, instead of oldest first',
			routing: toBody('is_ordered'),
		},
		{
			displayName: 'Show Notes',
			name: 'hasNotes',
			type: 'boolean',
			default: false,
			description: 'Whether each item shows its note',
			routing: toBody('has_notes'),
		},
		{
			displayName: 'Visibility',
			name: 'visibility',
			type: 'options',
			options: LIST_VISIBILITY,
			default: 'private',
			description: 'Who can see the list',
			routing: toBody('visibility'),
		},
	];
}
