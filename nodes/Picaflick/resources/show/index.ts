import type { ResourceModule } from '../types';
import {
	catalogIdField,
	dateTimeField,
	includeField,
	includeOptions,
	operationOption,
	optionsCollection,
	pathParam,
	regionField,
	regionOption,
	returnAllAndLimit,
	showFor,
	singlePage,
} from '../../shared/fields';
import { creditFilters, episodeNumberField, imageFilters, seasonNumberField } from './fields';
import { socialActivityFields } from '../../shared/socialActivity';
import { showOperations } from './operations';

const GET_REGION_DESCRIPTION =
	"The country for the Where to Watch include, as a two-letter code like US or GB. Used only when that include is picked. Left empty, your own region is used.";

const resource = 'show';
const showUrl = `=/shows/${pathParam('showId')}`;

export const showResource: ResourceModule = {
	value: resource,
	name: 'Show',
	operations: showOperations,
	properties: [
		operationOption(
			resource,
			showOperations,
			{
				get: { request: { method: 'GET', url: showUrl } },
				getCredits: { request: { method: 'GET', url: `${showUrl}/credits` } },
				getEpisode: {
					request: {
						method: 'GET',
						url: `${showUrl}/seasons/${pathParam('seasonNumber')}/episodes/${pathParam('episodeNumber')}`,
					},
				},
				getEpisodes: { request: { method: 'GET', url: `${showUrl}/episodes` } },
				getImages: { request: { method: 'GET', url: `${showUrl}/images` } },
				getReviewActivity: { request: { method: 'GET', url: `${showUrl}/review-activity` } },
				getSocialActivity: { request: { method: 'GET', url: `${showUrl}/social-activity` } },
				getSeason: {
					request: { method: 'GET', url: `${showUrl}/seasons/${pathParam('seasonNumber')}` },
				},
				getSeasons: { request: { method: 'GET', url: `${showUrl}/seasons` }, ...singlePage() },
				getSimilar: { request: { method: 'GET', url: `${showUrl}/similar` } },
				getVideos: { request: { method: 'GET', url: `${showUrl}/videos` } },
				getWhereToWatch: { request: { method: 'GET', url: `${showUrl}/where-to-watch` } },
			},
			'get',
		),
		catalogIdField({
			resource,
			operations: showOperations.map((row) => row.value),
			name: 'showId',
			label: 'Show ID',
			kind: 'show',
		}),
		seasonNumberField,
		episodeNumberField,

		// Get
		includeField('GET /shows/{show_id}', { resource, operations: ['get'] }),
		// Region is rarely needed on Get, so it sits in Options; on Get Where to
		// Watch it is the operation's main choice and stays a field of its own.
		optionsCollection({ resource, operations: ['get'] }, [regionOption(GET_REGION_DESCRIPTION)]),
		regionField({ resource, operations: ['getWhereToWatch'] }),

		// The paged reads
		...returnAllAndLimit({
			resource,
			operations: ['getCredits', 'getEpisodes', 'getImages', 'getReviewActivity', 'getVideos'],
			max: 100,
		}),
		...returnAllAndLimit({ resource, operations: ['getSimilar'], max: 100, returnAllByDefault: true }),

		// Get Credits
		creditFilters,
		includeOptions('GET /shows/{show_id}/credits', { resource, operations: ['getCredits'] }),

		// Get Episode
		includeField('GET /shows/{show_id}/seasons/{season_number}/episodes/{episode_number}', {
			resource,
			operations: ['getEpisode'],
		}),

		// Get Episodes
		{
			displayName: 'Filters',
			name: 'filters',
			type: 'collection',
			placeholder: 'Add Filter',
			default: {},
			displayOptions: showFor({ resource, operations: ['getEpisodes'] }),
			options: [
				dateTimeField({
					name: 'updatedSince',
					label: 'Updated Since',
					property: 'updated_since',
					sendAs: 'query',
					path: 'filters.updatedSince',
					description:
						"Only episodes whose stored copy changed after this time. Every refresh of the show's data counts as a change. Left empty, every episode is returned.",
				}),
			],
		},
		includeOptions('GET /shows/{show_id}/episodes', { resource, operations: ['getEpisodes'] }),

		// Get Images
		imageFilters,
		includeOptions('GET /shows/{show_id}/images', { resource, operations: ['getImages'] }),

		// Get Review Activity
		includeOptions('GET /shows/{show_id}/review-activity', { resource, operations: ['getReviewActivity'] }),
		...socialActivityFields(resource, 'show'),

		// Get Season
		includeField('GET /shows/{show_id}/seasons/{season_number}', { resource, operations: ['getSeason'] }),

		// Get Similar
		includeOptions('GET /shows/{show_id}/similar', { resource, operations: ['getSimilar'] }),

		// Get Videos
		includeOptions('GET /shows/{show_id}/videos', { resource, operations: ['getVideos'] }),

		// Get Where to Watch
		includeField('GET /shows/{show_id}/where-to-watch', { resource, operations: ['getWhereToWatch'] }),
	],
};
