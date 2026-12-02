import type { INodeProperties } from 'n8n-workflow';
import type { ResourceModule } from '../types';
import {
	deletedOutput,
	idempotencyOption,
	listIdField,
	operationOption,
	pathParam,
	pathValue,
	returnAllAndLimit,
	showFor,
	singlePage,
	TRIMMED_OR_NOTHING,
	userIdField,
} from '../../shared/fields';
import { listSettings } from './fields';
import { clearFieldsSupport } from '../../shared/updateFields';
import { listOperations } from './operations';

const resource = 'list';

function sortedByName(fields: INodeProperties[]): INodeProperties[] {
	return [...fields].sort((a, b) => a.displayName.localeCompare(b.displayName));
}

/** Get Many reads `/lists` for Me, and `/users/{user_id}/lists` for a specific user. */
const owner: INodeProperties = {
	displayName: 'Owner',
	name: 'owner',
	type: 'options',
	noDataExpression: true,
	options: [
		{
			name: 'Me',
			value: 'me',
			description:
				'The lists you own or joined, and the lists of friends you can see',
		},
		{
			name: 'Specific User',
			value: 'other',
			description: 'Only the lists one user owns that you can see',
		},
	],
	default: 'me',
	description: 'Whose lists to read',
	displayOptions: showFor({ resource, operations: ['getAll'] }),
};

const ownerId = userIdField({
	resource,
	operations: ['getAll'],
	show: { owner: ['other'] },
	description:
		'The user whose lists to read, as a Picaflick user ID like us_0f3k1hdc, or me for only the lists you own',
});

const name: INodeProperties = {
	displayName: 'Name',
	name: 'name',
	type: 'string',
	required: true,
	default: '',
	placeholder: 'e.g. Heist Movies',
	description: "The list's title, between 1 and 200 characters",
	displayOptions: showFor({ resource, operations: ['create'] }),
	routing: { send: { type: 'body', property: 'name', value: '={{ String($value ?? "").trim() }}' } },
};

const additionalFields: INodeProperties = {
	displayName: 'Additional Fields',
	name: 'additionalFields',
	type: 'collection',
	placeholder: 'Add Field',
	default: {},
	displayOptions: showFor({ resource, operations: ['create'] }),
	options: listSettings(false),
};

/** Only the description clears: the API reads null on every other list field as "keep it". */
const { clearFieldsField, refuseEmptyUpdate } = clearFieldsSupport({
	clearable: [{ field: 'description', parameter: 'description', name: 'Description' }],
	parameters: [
		'defaultView',
		'description',
		'hasNotes',
		'isArchived',
		'isNumbered',
		'isOrdered',
		'name',
		'visibility',
	],
	description: 'The fields to empty on the list. A field cannot be both set and cleared.',
});

const updateFields: INodeProperties = {
	displayName: 'Update Fields',
	name: 'updateFields',
	type: 'collection',
	placeholder: 'Add Field',
	default: {},
	displayOptions: showFor({ resource, operations: ['update'] }),
	options: sortedByName([
		{
			displayName: 'Archived',
			name: 'isArchived',
			type: 'boolean',
			default: false,
			description: 'Whether the list is archived, which takes it off its public page',
			routing: { send: { type: 'body', property: 'is_archived' } },
		},
		clearFieldsField,
		...listSettings(true),
		{
			displayName: 'Name',
			name: 'name',
			type: 'string',
			default: '',
			placeholder: 'e.g. Heist Movies',
			description: "The list's new title, between 1 and 200 characters. Left empty, the title stays as it is.",
			routing: { send: { type: 'body', property: 'name', value: TRIMMED_OR_NOTHING } },
		},
	]),
};

export const listResource: ResourceModule = {
	value: resource,
	name: 'List',
	operations: listOperations,
	properties: [
		operationOption(
			resource,
			listOperations,
			{
				create: { request: { method: 'POST', url: '/lists' } },
				delete: {
					request: { method: 'DELETE', url: `=/lists/${pathParam('listId')}` },
					...deletedOutput(),
				},
				get: { request: { method: 'GET', url: `=/lists/${pathParam('listId')}` } },
				getAll: {
					request: {
						method: 'GET',
						url: `={{ $parameter["owner"] === "me" ? "/lists" : "/users/" + ${pathValue('userId')} + "/lists" }}`,
					},
				},
				getLastChange: {
					request: { method: 'GET', url: `=/lists/${pathParam('listId')}/version` },
				},
				getMembers: {
					request: { method: 'GET', url: `=/lists/${pathParam('listId')}/members` },
					...singlePage(),
				},
				update: {
					request: { method: 'PATCH', url: `=/lists/${pathParam('listId')}` },
					send: { preSend: [refuseEmptyUpdate] },
				},
			},
			'get',
		),
		listIdField({ resource, operations: ['get', 'getLastChange', 'getMembers'] }),
		// Only the owner may delete or update a list, so From List offers only yours.
		listIdField({ resource, operations: ['delete', 'update'] }, { ownOnly: true }),
		owner,
		ownerId,
		...returnAllAndLimit({ resource, operations: ['getAll'], max: 100 }),
		name,
		additionalFields,
		idempotencyOption({ resource, operations: ['create'] }),
		updateFields,
	],
};
