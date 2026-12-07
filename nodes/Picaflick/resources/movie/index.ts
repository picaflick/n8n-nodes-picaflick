import type { INodeProperties } from 'n8n-workflow';
import type { ResourceModule } from '../types';
import { QUERY_ENUMS } from '../../generated/enums';
import {
	catalogIdField,
	commaListValue,
	includeField,
	includeOptions,
	operationOption,
	optionsCollection,
	pathParam,
	regionField,
	regionOption,
	returnAllAndLimit,
	showFor,
	TRIMMED_OR_NOTHING,
} from '../../shared/fields';
import { socialActivityFields } from '../../shared/socialActivity';
import { movieOperations } from './operations';

const GET_REGION_DESCRIPTION =
	"The country for the Where to Watch include, as a two-letter code like US or GB. Used only when that include is picked. Left empty, your own region is used.";

const resource = 'movie';

const creditFilters: INodeProperties = {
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
			options: QUERY_ENUMS['GET /movies/{movie_id}/credits'].credit_type,
			default: 'cast',
			description: 'Only parts played on screen, or only jobs behind the camera',
			routing: { send: { type: 'query', property: 'credit_type' } },
		},
		{
			displayName: 'Department',
			name: 'department',
			type: 'string',
			default: '',
			placeholder: 'e.g. Directing',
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

const imageFilters: INodeProperties = {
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
			options: QUERY_ENUMS['GET /movies/{movie_id}/images'].image_type,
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
				'Only images in these languages, as two-letter codes like en separated by commas, or none for images without text',
			routing: { send: { type: 'query', property: 'language', value: commaListValue({ lowercase: true }) } },
		},
	],
};

export const movieResource: ResourceModule = {
	value: resource,
	name: 'Movie',
	operations: movieOperations,
	properties: [
		operationOption(
			resource,
			movieOperations,
			{
				get: { request: { method: 'GET', url: `=/movies/${pathParam('movieId')}` } },
				getCredits: { request: { method: 'GET', url: `=/movies/${pathParam('movieId')}/credits` } },
				getImages: { request: { method: 'GET', url: `=/movies/${pathParam('movieId')}/images` } },
				getReviewActivity: {
					request: { method: 'GET', url: `=/movies/${pathParam('movieId')}/review-activity` },
				},
				getSocialActivity: {
					request: { method: 'GET', url: `=/movies/${pathParam('movieId')}/social-activity` },
				},
				getSimilar: { request: { method: 'GET', url: `=/movies/${pathParam('movieId')}/similar` } },
				getVideos: { request: { method: 'GET', url: `=/movies/${pathParam('movieId')}/videos` } },
				getWhereToWatch: {
					request: { method: 'GET', url: `=/movies/${pathParam('movieId')}/where-to-watch` },
				},
			},
			'get',
		),
		catalogIdField({
			resource,
			operations: movieOperations.map((row) => row.value),
			name: 'movieId',
			label: 'Movie ID',
			kind: 'movie',
		}),
		includeField('GET /movies/{movie_id}', { resource, operations: ['get'] }),
		// Region is rarely needed on Get, so it sits in Options; on Get Where to
		// Watch it is the operation's main choice and stays a field of its own.
		optionsCollection({ resource, operations: ['get'] }, [regionOption(GET_REGION_DESCRIPTION)]),
		regionField({ resource, operations: ['getWhereToWatch'] }),
		...returnAllAndLimit({
			resource,
			operations: ['getCredits', 'getImages', 'getReviewActivity', 'getVideos'],
			max: 100,
		}),
		...returnAllAndLimit({
			resource,
			operations: ['getSimilar'],
			max: 100,
			returnAllByDefault: true,
		}),
		creditFilters,
		includeOptions('GET /movies/{movie_id}/credits', { resource, operations: ['getCredits'] }),
		imageFilters,
		includeOptions('GET /movies/{movie_id}/images', { resource, operations: ['getImages'] }),
		includeOptions('GET /movies/{movie_id}/review-activity', { resource, operations: ['getReviewActivity'] }),
		includeOptions('GET /movies/{movie_id}/similar', { resource, operations: ['getSimilar'] }),
		includeOptions('GET /movies/{movie_id}/videos', { resource, operations: ['getVideos'] }),
		...socialActivityFields(resource, 'movie'),
		includeField('GET /movies/{movie_id}/where-to-watch', {
			resource,
			operations: ['getWhereToWatch'],
		}),
	],
};
