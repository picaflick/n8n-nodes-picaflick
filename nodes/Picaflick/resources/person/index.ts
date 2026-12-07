import type { INodeProperties } from 'n8n-workflow';
import type { ResourceModule } from '../types';
import { MEDIA_TYPES, QUERY_ENUMS } from '../../generated/enums';
import {
	catalogIdField,
	commaListValue,
	includeField,
	includeOptions,
	operationOption,
	pathParam,
	returnAllAndLimit,
	showFor,
	TRIMMED_OR_NOTHING,
} from '../../shared/fields';
import { personOperations } from './operations';

const resource = 'person';

const creditFilters: INodeProperties = {
	displayName: 'Filters',
	name: 'filters',
	type: 'collection',
	placeholder: 'Add Filter',
	default: {},
	displayOptions: showFor({ resource, operations: ['getCredits'] }),
	options: [
		{
			displayName: 'Appearances',
			name: 'appearances',
			type: 'options',
			options: QUERY_ENUMS['GET /people/{person_id}/credits'].appearances,
			default: 'include',
			description:
				'Whether to list titles where the person only appears as themselves, in archive footage, or in a credit like Thanks: Include lists them with every title, Only lists them alone. Not added, they are left out.',
			routing: { send: { type: 'query', property: 'appearances' } },
		},
		{
			displayName: 'Credit Type',
			name: 'creditType',
			type: 'options',
			options: QUERY_ENUMS['GET /people/{person_id}/credits'].credit_type,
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
			description: 'Only titles where one of their roles is in this department, matched exactly, like Directing or Writing',
			routing: {
				send: {
					type: 'query',
					property: 'department',
					value: TRIMMED_OR_NOTHING,
				},
			},
		},
		{
			displayName: 'Media Types',
			name: 'mediaTypes',
			type: 'multiOptions',
			options: MEDIA_TYPES['GET /people/{person_id}/credits'],
			default: [],
			description: 'Only movies, or only shows. From an expression, give movie or tv. Left empty, both are returned.',
			routing: {
				send: {
					type: 'query',
					property: 'media_type',
					value: commaListValue(),
				},
			},
		},
	],
};

/** Sort is its own field, never a filter: it changes the order, not what is returned. */
const creditSort: INodeProperties = {
	displayName: 'Sort',
	name: 'sort',
	type: 'options',
	options: QUERY_ENUMS['GET /people/{person_id}/credits'].sort,
	default: '-popularity',
	description: 'The order of the titles',
	displayOptions: showFor({ resource, operations: ['getCredits'] }),
	routing: { send: { type: 'query', property: 'sort' } },
};

export const personResource: ResourceModule = {
	value: resource,
	name: 'Person',
	operations: personOperations,
	properties: [
		operationOption(
			resource,
			personOperations,
			{
				get: {
					request: { method: 'GET', url: `=/people/${pathParam('personId')}` },
				},
				getCredits: {
					request: { method: 'GET', url: `=/people/${pathParam('personId')}/credits` },
				},
			},
			'get',
		),
		catalogIdField({
			resource,
			operations: ['get', 'getCredits'],
			name: 'personId',
			label: 'Person ID',
			kind: 'person',
		}),
		includeField('GET /people/{person_id}', { resource, operations: ['get'] }),
		...returnAllAndLimit({ resource, operations: ['getCredits'], max: 100 }),
		creditSort,
		creditFilters,
		// total_count and counts describe the whole list, not one title, so no item would hold them.
		includeOptions('GET /people/{person_id}/credits', { resource, operations: ['getCredits'] }, { omit: ['counts', 'total_count'] }),
	],
};
