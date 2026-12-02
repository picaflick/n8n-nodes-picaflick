/** Proves the spec contract checks catch what they should, on made-up rows. */
import { describe, expect, it } from 'vitest';
import type { INodeProperties } from 'n8n-workflow';
import { cursorPagination } from '../nodes/Picaflick/shared/pagination';
import type { ResourceOperationRow } from '../nodes/Picaflick/shared/operations';
import { contractProblems } from './support/contract';

const show = (operation: string) => ({ show: { resource: ['person'], operation: [operation] } });

function properties(limitMax = 100, extraQuery?: string): INodeProperties[] {
	return [
		{
			displayName: 'Operation',
			name: 'operation',
			type: 'options',
			default: 'getCredits',
			displayOptions: { show: { resource: ['person'] } },
			options: [{ name: 'Get Credits', value: 'getCredits' }],
		},
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			default: false,
			displayOptions: show('getCredits'),
			routing: { send: { paginate: '={{ $value }}' }, operations: { pagination: cursorPagination } },
		},
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			default: 50,
			typeOptions: { minValue: 1, maxValue: limitMax },
			displayOptions: show('getCredits'),
			routing: { send: { type: 'query', property: 'limit' } },
		},
		{
			displayName: 'Filters',
			name: 'filters',
			type: 'collection',
			default: {},
			displayOptions: show('getCredits'),
			options: [
				{
					displayName: 'Sort',
					name: 'sort',
					type: 'string',
					default: '',
					routing: { send: { type: 'query', property: extraQuery ?? 'sort' } },
				},
			],
		},
	];
}

const credits: ResourceOperationRow = {
	resource: 'person',
	resourceName: 'Person',
	value: 'getCredits',
	name: 'Get Credits',
	action: "Get a person's credits",
	description: 'Get the movies and shows a person worked on',
	routes: [{ method: 'GET', path: '/people/{person_id}/credits', scope: 'catalog:read' }],
	pages: true,
};

describe('the spec contract checks', () => {
	it('pass a row that matches the spec', () => {
		expect(contractProblems(credits, properties())).toEqual([]);
	});

	it('catch a route that is not in the spec, or has another method', () => {
		const row = { ...credits, routes: [{ ...credits.routes[0], method: 'POST' as const }] };
		expect(contractProblems(row, properties())).toEqual([
			'person getCredits: POST /people/{person_id}/credits is not in the spec',
			'person getCredits sends query parameter cursor, which its routes do not take',
			'person getCredits sends query parameter limit, which its routes do not take',
			'person getCredits sends query parameter sort, which its routes do not take',
		]);
	});

	it('catch a wrong scope', () => {
		const row = { ...credits, routes: [{ ...credits.routes[0], scope: 'watches:read' as const }] };
		expect(contractProblems(row, properties())).toEqual([
			'person getCredits: GET /people/{person_id}/credits names scope watches:read, the spec says catalog:read',
		]);
	});

	it('catch a query parameter the route does not take', () => {
		expect(contractProblems(credits, properties(100, 'order'))).toEqual([
			'person getCredits sends query parameter order, which its routes do not take',
		]);
	});

	it('catch a Limit maximum that differs from the spec', () => {
		expect(contractProblems(credits, properties(50))).toEqual([
			'person getCredits: Limit stops at 50, the spec allows 100',
		]);
	});

	it('catch a keyed row whose route takes no key, and the reverse', () => {
		expect(contractProblems({ ...credits, keyed: true }, properties())).toEqual([
			'person getCredits: GET /people/{person_id}/credits takes no Idempotency-Key, but the row is keyed',
		]);
		const createList: ResourceOperationRow = {
			resource: 'list',
			resourceName: 'List',
			value: 'create',
			name: 'Create',
			action: 'Create a list',
			description: 'Create a list',
			routes: [{ method: 'POST', path: '/lists', scope: 'lists:write' }],
		};
		expect(contractProblems(createList, [])).toEqual([
			'list create: POST /lists takes an Idempotency-Key, but the row is not keyed',
		]);
	});

	it('catch a paging row on a route that does not page', () => {
		const row: ResourceOperationRow = {
			...credits,
			value: 'getSeasons',
			routes: [{ method: 'GET', path: '/shows/{show_id}/seasons', scope: 'catalog:read' }],
		};
		expect(contractProblems(row, [])).toEqual([
			'person getSeasons: GET /shows/{show_id}/seasons does not page (no limit and cursor), but the row pages',
		]);
	});

	it('check a read before a write against the spec', () => {
		const row: ResourceOperationRow = {
			...credits,
			pages: false,
			reads: [{ method: 'POST', path: '/users/me/settings/streaming-services', scope: 'profile:read' }],
		};
		expect(contractProblems(row, properties())).toEqual(
			expect.arrayContaining([
				'person getCredits: reads POST /users/me/settings/streaming-services, which is not in the spec',
				'person getCredits: reads POST /users/me/settings/streaming-services, which is not a GET',
			]),
		);
	});

	it('let a two-route row send a parameter only one of its routes takes', () => {
		const userGet: ResourceOperationRow = {
			resource: 'user',
			resourceName: 'User',
			value: 'get',
			name: 'Get',
			action: 'Get a user',
			description: 'Get a user',
			routes: [
				{ method: 'GET', path: '/users/me', scope: 'profile:read' },
				{ method: 'GET', path: '/users/{user_id}', scope: 'friends:read' },
			],
		};
		const include: INodeProperties = {
			displayName: 'Include',
			name: 'include',
			type: 'string',
			default: '',
			displayOptions: { show: { resource: ['user'], operation: ['get'] } },
			routing: { send: { type: 'query', property: 'include' } },
		};
		expect(contractProblems(userGet, [include])).toEqual([]);
	});
});
