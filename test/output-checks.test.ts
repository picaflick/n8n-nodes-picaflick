/** Proves the output checks (paging, 204 writes, one-page lists, keyed options) catch what they should. */
import { describe, expect, it } from 'vitest';
import type { INodeProperties } from 'n8n-workflow';
import {
	deletedOutput,
	idempotencyOption,
	noContentOutput,
	operationOption,
	returnAllAndLimit,
	singlePage,
	showFor,
} from '../nodes/Picaflick/shared/fields';
import type { OperationRow, ResourceOperationRow } from '../nodes/Picaflick/shared/operations';
import { contractProblems, outputProblems } from './support/contract';

function rowsOf(resource: string, resourceName: string, rows: OperationRow[]): ResourceOperationRow[] {
	return rows.map((row) => ({ ...row, resource, resourceName }));
}

const similar: OperationRow = {
	value: 'getSimilar',
	name: 'Get Similar',
	action: 'Get similar movies',
	description: 'Get movies like a movie',
	routes: [{ method: 'GET', path: '/movies/{movie_id}/similar', scope: 'catalog:read' }],
	pages: true,
};

const videos: OperationRow = {
	...similar,
	value: 'getVideos',
	name: 'Get Videos',
	routes: [{ method: 'GET', path: '/movies/{movie_id}/videos', scope: 'catalog:read' }],
};

const url = { method: 'GET' as const, url: '/x' };

function movie(extra: INodeProperties[] = [], routing: Record<string, object> = {}): INodeProperties[] {
	return [
		operationOption('movie', [similar, videos], {
			getSimilar: { request: url, ...routing.getSimilar },
			getVideos: { request: url, ...routing.getVideos },
		}),
		...returnAllAndLimit({ resource: 'movie', operations: ['getSimilar'], max: 100, returnAllByDefault: true }),
		...returnAllAndLimit({ resource: 'movie', operations: ['getVideos'], max: 100 }),
		...extra,
	];
}

const [movieSimilar, movieVideos] = rowsOf('movie', 'Movie', [similar, videos]);

describe('the paging checks', () => {
	it('pass paging rows built with returnAllAndLimit', () => {
		expect(outputProblems(movieSimilar, movie())).toEqual([]);
		expect(outputProblems(movieVideos, movie())).toEqual([]);
	});

	it('catch an output step on a paging row', () => {
		expect(outputProblems(movieVideos, movie([], { getVideos: singlePage() }))).toEqual([
			'movie getVideos pages, so its Operation entry must not change the output',
		]);
	});

	it('catch a field that changes the output while Return All is on', () => {
		const simplify: INodeProperties = {
			displayName: 'Simplify',
			name: 'simplify',
			type: 'boolean',
			default: true,
			description: 'Whether to simplify',
			displayOptions: showFor({ resource: 'movie', operations: ['getVideos'] }),
			routing: { output: { postReceive: [{ type: 'rootProperty', properties: { property: 'items' } }] } },
		};
		expect(outputProblems(movieVideos, movie([simplify]))).toEqual([
			'movie getVideos: Simplify changes the output while Return All is on',
		]);
	});

	it('allow an output step on a field another condition keeps apart from Return All', () => {
		const props = (showsForIds: string[]) => [
			operationOption('movie', [videos], { getVideos: { request: url } }),
			...returnAllAndLimit({ resource: 'movie', operations: ['getVideos'], max: 100, show: { shows: ['all'] } }),
			{
				displayName: 'Show IDs',
				name: 'showIds',
				type: 'string' as const,
				default: '',
				displayOptions: showFor({ resource: 'movie', operations: ['getVideos'] }, { shows: showsForIds }),
				routing: { ...singlePage() },
			},
		];
		expect(outputProblems(movieVideos, props(['specific']))).toEqual([]);
		expect(outputProblems(movieVideos, props(['all', 'specific']))).toEqual([
			'movie getVideos: Show IDs changes the output while Return All is on',
		]);
	});

	it('allow Return All on by default for Get Similar only', () => {
		const properties = [
			operationOption('movie', [videos], { getVideos: { request: url } }),
			...returnAllAndLimit({ resource: 'movie', operations: ['getVideos'], max: 100, returnAllByDefault: true }),
		];
		expect(outputProblems(movieVideos, properties)).toEqual([
			'movie getVideos: Return All is on by default, which only Get Similar may do',
		]);
		const off = [
			operationOption('movie', [similar], { getSimilar: { request: url } }),
			...returnAllAndLimit({ resource: 'movie', operations: ['getSimilar'], max: 100 }),
		];
		expect(outputProblems(movieSimilar, off)).toEqual([
			'movie getSimilar: Return All is on by default here (returnAllByDefault)',
		]);
	});

	it('catch a row on a paging route that does not page', () => {
		const row = { ...movieVideos, pages: false };
		expect(contractProblems(row, [])).toContain(
			'movie getVideos: GET /movies/{movie_id}/videos pages (limit and cursor), but the row does not',
		);
	});
});

describe('the write output checks', () => {
	const remove: OperationRow = {
		value: 'delete',
		name: 'Delete',
		action: 'Delete a list',
		description: 'Delete a list',
		routes: [{ method: 'DELETE', path: '/lists/{list_id}', scope: 'lists:write' }],
	};
	const [listDelete] = rowsOf('list', 'List', [remove]);

	it('want deletedOutput() on a 204 delete', () => {
		const without = [operationOption('list', [remove], { delete: { request: url } })];
		expect(outputProblems(listDelete, without)).toEqual([
			'list delete: DELETE /lists/{list_id} answers 204, so its output is deletedOutput()',
		]);
		const withIt = [operationOption('list', [remove], { delete: { request: url, ...deletedOutput() } })];
		expect(outputProblems(listDelete, withIt)).toEqual([]);
	});

	const updateRewatch: OperationRow = {
		value: 'updateRewatch',
		name: 'Update Rewatch',
		action: 'Update a rewatch',
		description: 'Update a rewatch',
		routes: [
			{ method: 'PATCH', path: '/users/{user_id}/shows/{show_id}/runs/current', scope: 'watches:write' },
		],
		keyed: true,
	};
	const [progressUpdateRewatch] = rowsOf('showProgress', 'Show Progress', [updateRewatch]);

	it('want an output that handles a 204 on a 200-or-204 write, and the key option on a keyed row', () => {
		const without = [operationOption('showProgress', [updateRewatch], { updateRewatch: { request: url } })];
		expect(outputProblems(progressUpdateRewatch, without)).toEqual([
			'showProgress updateRewatch is keyed but shows no Options > Idempotency Key (idempotencyOption)',
			'showProgress updateRewatch: PATCH /users/{user_id}/shows/{show_id}/runs/current may answer 204, so its output handles that (noContentOutput)',
		]);
		const withIt = [
			operationOption('showProgress', [updateRewatch], {
				updateRewatch: { request: url, ...noContentOutput({ no_run_left: true }) },
			}),
			idempotencyOption({ resource: 'showProgress', operations: ['updateRewatch'] }),
		];
		expect(outputProblems(progressUpdateRewatch, withIt)).toEqual([]);
	});
});

describe('the one-page list check', () => {
	const members: OperationRow = {
		value: 'getMembers',
		name: 'Get Members',
		action: "Get a list's members",
		description: 'Get the members of a list',
		routes: [{ method: 'GET', path: '/lists/{list_id}/members', scope: 'lists:read' }],
	};
	const [listMembers] = rowsOf('list', 'List', [members]);

	it('wants a one-page { items } answer split into one item per record', () => {
		expect(outputProblems(listMembers, [operationOption('list', [members], { getMembers: { request: url } })])).toEqual([
			'list getMembers: GET /lists/{list_id}/members answers { items } in one page, so it outputs one item per record (singlePage)',
		]);
		expect(
			outputProblems(listMembers, [
				operationOption('list', [members], { getMembers: { request: url, ...singlePage() } }),
			]),
		).toEqual([]);
	});

	it('leaves the mark-watched answers whole', () => {
		const mark: OperationRow = {
			value: 'markShowWatched',
			name: 'Mark Show Watched',
			action: 'Mark a show watched',
			description: 'Mark every aired episode of a show watched',
			routes: [{ method: 'POST', path: '/shows/{show_id}/mark-watched', scope: 'watches:write' }],
			keyed: true,
		};
		const [watchMark] = rowsOf('watch', 'Watch', [mark]);
		expect(
			outputProblems(watchMark, [
				operationOption('watch', [mark], { markShowWatched: { request: url } }),
				idempotencyOption({ resource: 'watch', operations: ['markShowWatched'] }),
			]),
		).toEqual([]);
	});
});
