import type { IExecuteSingleFunctions, IHttpRequestOptions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import type { ResourceModule } from '../types';
import { README_REORDERING_A_LIST, docsLink } from '../../shared/docs';
import { catalogIdFrom } from '../../shared/locators';
import {
	catalogIdField,
	deletedOutput,
	idempotencyOption,
	listField,
	listIdField,
	operationOption,
	pathIdDescription,
	pathParam,
	returnAllAndLimit,
	showFor,
	TEXT_OR_NOTHING,
} from '../../shared/fields';
import { TEXT_FORMATTING_HINT } from '../list/fields';
import { clearFieldsSupport } from '../../shared/updateFields';
import { listItemOperations } from './operations';

const resource = 'listItem';

const itemId: INodeProperties = {
	displayName: 'Item ID',
	name: 'itemId',
	type: 'string',
	required: true,
	default: '',
	placeholder: 'e.g. lt_4kq7',
	description: pathIdDescription(
		'The list item, as its ID like lt_4kq7, which List Item Add and List Item Get Many output',
	),
	displayOptions: showFor({ resource, operations: ['delete', 'update'] }),
};

/** What Add puts on the list. A movie or person sends `content_type`; a block of text sends none. */
const itemType: INodeProperties = {
	displayName: 'Item Type',
	name: 'itemType',
	type: 'options',
	noDataExpression: true,
	options: [
		{ name: 'Movie', value: 'movie', description: 'A movie, by ID' },
		{ name: 'Person', value: 'person', description: 'A person, such as an actor or a director, by ID' },
		{ name: 'Text Block', value: 'text', description: 'A block of text, such as a heading between titles' },
	],
	default: 'movie',
	description: 'What to add to the list. Lists hold movies and people, not shows.',
	displayOptions: showFor({ resource, operations: ['add'] }),
	routing: {
		send: {
			type: 'body',
			property: 'content_type',
			value: '={{ $value === "text" ? undefined : $value }}',
		},
	},
};

const contentId = catalogIdField({
	resource,
	operations: ['add'],
	show: { itemType: ['movie', 'person'] },
	name: 'contentId',
	label: 'Movie or Person ID',
	kind: 'movieOrPerson',
	intro: 'The movie or person to add, of the kind Item Type names',
	send: { type: 'body', property: 'content_id' },
});

const KINDS: Record<string, string> = { mo: 'movie', pe: 'person', sh: 'show' };
const ITEM_TYPE_NAMES: Record<string, string> = { movie: 'Movie', person: 'Person' };

/**
 * Refuses, before sending, a Movie or Person the API would refuse with a less
 * clear error: a Picaflick ID, or a picaflick.app page address, whose kind is
 * not Item Type's (a show's included, since lists hold movies and people),
 * and By URL text that is no picaflick.app address (only possible from an
 * expression, as the editor checks the mode). An id in another form
 * (`tt0133093`, a bare id, a short link) says nothing of its kind and goes to
 * the API.
 */
async function refuseOtherKind(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const itemType = String(this.getNodeParameter('itemType', 'movie'));
	if (itemType === 'text') return requestOptions;
	const raw = String(this.getNodeParameter('contentId', '', { extractValue: true }) ?? '').trim();
	const id = catalogIdFrom(raw);
	const mode = (this.getNodeParameter('contentId', '') as { mode?: unknown } | string | undefined) ?? '';
	if (typeof mode === 'object' && mode.mode === 'url' && id === raw && raw !== '') {
		throw new NodeOperationError(
			this.getNode(),
			'Movie or Person: By URL takes a picaflick.app link to a movie or person',
			{ description: `Got ${raw.slice(0, 200)}` },
		);
	}
	const kind = KINDS[/^(?:pf:)?(mo|pe|sh)_/.exec(id)?.[1] ?? ''];
	const plainId = id.replace(/^pf:/, '');
	if (kind === 'show') {
		throw new NodeOperationError(
			this.getNode(),
			`Movie or Person: ${plainId} is a show, and lists hold movies and people`,
		);
	}
	if (kind && kind !== itemType) {
		throw new NodeOperationError(
			this.getNode(),
			`Movie or Person: ${plainId} is a ${kind}, but Item Type is ${ITEM_TYPE_NAMES[itemType] ?? itemType}`,
			{ description: 'Give a movie or person of the kind Item Type names, or change Item Type.' },
		);
	}
	return requestOptions;
}

/** Get Many's Filters: the one filter `GET /lists/{list_id}/items` takes beside paging. */
const filters: INodeProperties = {
	displayName: 'Filters',
	name: 'filters',
	type: 'collection',
	placeholder: 'Add Filter',
	default: {},
	displayOptions: showFor({ resource, operations: ['getAll'] }),
	options: [
		catalogIdField({
			nested: true,
			required: false,
			name: 'contentId',
			label: 'Movie ID',
			kind: 'movieWithPrefix',
			intro:
				"Only this movie's item. A movie that is not on the list gives no items. People and blocks of text cannot be filtered on",
			send: { type: 'query', property: 'content_id' },
		}),
	],
};

const text: INodeProperties = {
	displayName: 'Text',
	name: 'text',
	type: 'string',
	typeOptions: { rows: 4 },
	required: true,
	default: '',
	placeholder: 'e.g. The 2000s',
	description: 'The words of the block of text, up to 5000 characters',
	hint: TEXT_FORMATTING_HINT,
	displayOptions: showFor({ resource, operations: ['add'] }, { itemType: ['text'] }),
	routing: { send: { type: 'body', property: 'text', value: '={{ String($value ?? "") }}' } },
};

const additionalFields: INodeProperties = {
	displayName: 'Additional Fields',
	name: 'additionalFields',
	type: 'collection',
	placeholder: 'Add Field',
	default: {},
	displayOptions: showFor({ resource, operations: ['add'] }),
	options: [
		{
			displayName: 'Note',
			name: 'note',
			type: 'string',
			typeOptions: { rows: 4 },
			default: '',
			description: 'What to say about the item, up to 2000 characters',
			hint: TEXT_FORMATTING_HINT,
			routing: { send: { type: 'body', property: 'note', value: TEXT_OR_NOTHING } },
		},
	],
};

/** Only the note clears: the API reads a null text as "keep it". */
const { clearFieldsField, refuseEmptyUpdate } = clearFieldsSupport({
	clearable: [{ field: 'note', parameter: 'note', name: 'Note' }],
	parameters: ['note', 'text'],
	description: 'The fields to empty on the list item. A field cannot be both set and cleared.',
});

const updateFields: INodeProperties = {
	displayName: 'Update Fields',
	name: 'updateFields',
	type: 'collection',
	placeholder: 'Add Field',
	default: {},
	displayOptions: showFor({ resource, operations: ['update'] }),
	options: [
		clearFieldsField,
		{
			displayName: 'Note',
			name: 'note',
			type: 'string',
			typeOptions: { rows: 4 },
			default: '',
			description:
				'The new note, up to 2000 characters. Left empty, it stays as it is; to remove it, pick it in Clear Fields.',
			hint: TEXT_FORMATTING_HINT,
			routing: { send: { type: 'body', property: 'note', value: TEXT_OR_NOTHING } },
		},
		{
			displayName: 'Text',
			name: 'text',
			type: 'string',
			typeOptions: { rows: 4 },
			default: '',
			description:
				'The new words of a block of text, up to 5000 characters. An item that names a title ignores them. Left empty, the words stay as they are.',
			hint: TEXT_FORMATTING_HINT,
			routing: { send: { type: 'body', property: 'text', value: TEXT_OR_NOTHING } },
		},
	],
};

const reorderNotice: INodeProperties = {
	// n8n draws a notice's link in the notice's own color with no underline,
	// so the address itself is the link text, where it can be seen.
	displayName: `Send every item in the list, in the new order. Read how to build this list before using Reorder: ${docsLink(
		README_REORDERING_A_LIST,
		README_REORDERING_A_LIST.replace(/^https:\/\//, ''),
	)}`,
	name: 'reorderNotice',
	type: 'notice',
	default: '',
	displayOptions: showFor({ resource, operations: ['reorder'] }),
};

export const listItemResource: ResourceModule = {
	value: resource,
	name: 'List Item',
	operations: listItemOperations,
	properties: [
		operationOption(
			resource,
			listItemOperations,
			{
				add: {
					request: { method: 'POST', url: `=/lists/${pathParam('listId')}/items` },
					send: { preSend: [refuseOtherKind] },
				},
				delete: {
					request: {
						method: 'DELETE',
						url: `=/lists/${pathParam('listId')}/items/${pathParam('itemId')}`,
					},
					...deletedOutput(),
				},
				getAll: { request: { method: 'GET', url: `=/lists/${pathParam('listId')}/items` } },
				reorder: { request: { method: 'PUT', url: `=/lists/${pathParam('listId')}/item-order` } },
				update: {
					request: {
						method: 'PATCH',
						url: `=/lists/${pathParam('listId')}/items/${pathParam('itemId')}`,
					},
					send: { preSend: [refuseEmptyUpdate] },
				},
			},
			'getAll',
		),
		listIdField({ resource, operations: ['add', 'delete', 'getAll', 'reorder', 'update'] }),
		itemId,
		...returnAllAndLimit({ resource, operations: ['getAll'], max: 100 }),
		filters,
		itemType,
		contentId,
		text,
		additionalFields,
		idempotencyOption({ resource, operations: ['add'] }),
		updateFields,
		reorderNotice,
		listField({
			resource,
			operations: ['reorder'],
			name: 'itemIds',
			label: 'Item IDs',
			property: 'item_ids',
			entries: 'ids',
			placeholder: 'e.g. ["lt_4kq7", "lt_4kq8"]',
			description:
				'Every item ID of the list, first to last, each once, as List Item Get Many outputs them. Takes a list, JSON text, or IDs separated by commas.',
		}),
	],
};
