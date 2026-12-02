/** Get Many's Filters: every query filter `GET /users/{user_id}/watches` takes. */
import type { INodeProperties } from 'n8n-workflow';
import { MEDIA_TYPES, QUERY_ENUMS } from '../../generated/enums';
import {
	catalogIdField,
	commaListValue,
	showFor,
	TRIMMED_OR_NOTHING,
} from '../../shared/fields';
import { resource } from './fields';

const ROUTE = 'GET /users/{user_id}/watches';
const scope = { resource, operations: ['getAll'] };

export const watchFilters: INodeProperties = {
	displayName: 'Filters',
	name: 'filters',
	type: 'collection',
	placeholder: 'Add Filter',
	default: {},
	displayOptions: showFor(scope),
	options: [
		{
			displayName: 'Kind',
			name: 'kind',
			type: 'options',
			options: QUERY_ENUMS[ROUTE].kind,
			default: 'watch',
			description: 'Only watches, or only skipped episodes. Left out, both are returned.',
			routing: { send: { type: 'query', property: 'kind' } },
		},
		{
			displayName: 'Media Types',
			name: 'mediaTypes',
			type: 'multiOptions',
			options: MEDIA_TYPES[ROUTE],
			default: [],
			description: 'Only movies, or only shows. From an expression, give movie or tv. Left empty, both are returned.',
			routing: { send: { type: 'query', property: 'media_type', value: commaListValue() } },
		},
		{
			displayName: 'Participant Status',
			name: 'participantStatus',
			type: 'options',
			options: QUERY_ENUMS[ROUTE].participant_status,
			default: 'creator',
			description:
				"Only watches where the user's own place on the watch has this status. Left out, Creator and Accepted count. Only your own history takes Invited and Declined.",
			routing: { send: { type: 'query', property: 'participant_status' } },
		},
		{
			displayName: 'Shared With Friend Name or ID',
			name: 'sharedWith',
			type: 'options',
			typeOptions: { loadOptionsMethod: 'getFriends' },
			default: '',
			description:
				'Only watches this friend was also on, as the person who logged it or a guest who accepted. Works on your own history only. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			routing: { send: { type: 'query', property: 'shared_with', value: TRIMMED_OR_NOTHING } },
		},
		catalogIdField({
			nested: true,
			required: false,
			name: 'showId',
			label: 'Show ID',
			kind: 'show',
			intro: 'Only watches of this show, its seasons, and its episodes',
			send: { type: 'query', property: 'show_id' },
		}),
		catalogIdField({
			nested: true,
			required: false,
			name: 'contentId',
			label: 'Title ID',
			kind: 'content',
			intro: 'Only watches of exactly this title',
			send: { type: 'query', property: 'content_id' },
		}),
	],
};
