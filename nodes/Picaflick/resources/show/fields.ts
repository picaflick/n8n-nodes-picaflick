import type { INodeProperties } from 'n8n-workflow';
import { QUERY_ENUMS } from '../../generated/enums';
import {
	commaListValue,
	pathNumberField,
	showFor,
	TRIMMED_OR_NOTHING,
} from '../../shared/fields';

const resource = 'show';

export const seasonNumberField = pathNumberField({
	resource,
	operations: ['getEpisode', 'getSeason'],
	name: 'seasonNumber',
	label: 'Season Number',
	description: "The season's number in its show, from 1. Specials (season 0) are not listed.",
});

export const episodeNumberField = pathNumberField({
	resource,
	operations: ['getEpisode'],
	name: 'episodeNumber',
	label: 'Episode Number',
	description: "The episode's number in its season, from 1",
});

export const creditFilters: INodeProperties = {
	displayName: 'Filters',
	name: 'filters',
	type: 'collection',
	placeholder: 'Add Filter',
	default: {},
	displayOptions: showFor({ resource, operations: ['getCredits'] }),
	options: [
		{
			displayName: 'Credit Type',
			name: 'creditType',
			type: 'options',
			options: QUERY_ENUMS['GET /shows/{show_id}/credits'].credit_type,
			default: 'cast',
			description: 'Only parts played on screen, or only jobs behind the camera',
			routing: { send: { type: 'query', property: 'credit_type' } },
		},
		{
			displayName: 'Department',
			name: 'department',
			type: 'string',
			default: '',
			placeholder: 'e.g. Writing',
			description: 'Only credits in this department, matched exactly, like Directing or Writing',
			routing: {
				send: {
					type: 'query',
					property: 'department',
					value: TRIMMED_OR_NOTHING,
				},
			},
		},
	],
};

export const imageFilters: INodeProperties = {
	displayName: 'Filters',
	name: 'filters',
	type: 'collection',
	placeholder: 'Add Filter',
	default: {},
	displayOptions: showFor({ resource, operations: ['getImages'] }),
	options: [
		{
			displayName: 'Image Type',
			name: 'imageType',
			type: 'options',
			options: QUERY_ENUMS['GET /shows/{show_id}/images'].image_type,
			default: 'poster',
			description: 'Only posters, only backdrops, or only logos',
			routing: { send: { type: 'query', property: 'image_type' } },
		},
		{
			displayName: 'Languages',
			name: 'languages',
			type: 'string',
			default: '',
			placeholder: 'e.g. en, none',
			description:
				'Only images in these languages, as two-letter codes like en separated by commas, or none for images without text. At most 100.',
			routing: {
				send: {
					type: 'query',
					property: 'language',
					value: commaListValue({ lowercase: true }),
				},
			},
		},
	],
};
