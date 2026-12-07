/**
 * The output schema previews in nodes/Picaflick/__schema__/ (scripts/gen-schemas.mjs):
 * the committed files are what the generator makes, one per operation, at the
 * path n8n looks them up by; each describes what the node outputs, which the
 * node's own routing and harness runs confirm.
 */
import type { INodePropertyOptions, INodePropertyRouting, PostReceiveAction } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import {
	KEEPS_ITEMS_WHOLE,
	NODE_VERSION,
	generateSchemas,
	outputOf,
	outputSchema,
	previewSchema,
	readCommittedSchemas,
	readGuide,
	readSpec,
	schemaDir,
} from '../scripts/gen-schemas.mjs';
import { resolveOutputSchemaPath } from 'n8n-core';
import { Picaflick } from '../nodes/Picaflick/Picaflick.node';
import { deletedOutput } from '../nodes/Picaflick/shared/fields';
import { operations } from '../nodes/Picaflick/shared/operations';
import { route, type FakeResponse } from './harness';
import { KEEPS_ITEMS_WHOLE as CONTRACT_KEEPS_ITEMS_WHOLE } from './support/contract';
import { nodeProperties, operationOptionFor } from './support/description';

interface PreviewSchema {
	type?: string;
	properties?: Record<string, PreviewSchema>;
	items?: PreviewSchema;
	version?: number;
}

interface SpecSchema {
	$ref?: string;
	allOf?: SpecSchema[];
	oneOf?: SpecSchema[];
	anyOf?: SpecSchema[];
	type?: string | string[];
	properties?: Record<string, SpecSchema>;
	items?: SpecSchema;
	example?: unknown;
	description?: string;
}

const spec = readSpec();
const committed = readCommittedSchemas();
const generated = generateSchemas(spec, readGuide());

function fileOf(resource: string, operation: string): PreviewSchema {
	const text = committed.get(`v${NODE_VERSION}/${resource}/${operation}.json`);
	if (!text) throw new Error(`No schema file for ${resource} ${operation}`);
	return JSON.parse(text) as PreviewSchema;
}

describe('the output schema files', () => {
	it('are what the generator makes from the pinned spec and the guide, byte for byte (run npm run gen:schemas)', () => {
		expect(Object.fromEntries(committed)).toEqual(Object.fromEntries(generated));
	});

	it("are where n8n's own resolver looks for each operation of this node version", () => {
		const version = new Picaflick().description.version as number;
		for (const row of operations) {
			const path = resolveOutputSchemaPath({
				nodeDir: schemaDir.replace(/[\\/]__schema__$/, ''),
				version,
				resource: row.resource,
				operation: row.value,
			});
			expect(path, `${row.resource} ${row.value}`).toBeDefined();
			expect(path!.startsWith(schemaDir), `${row.resource} ${row.value}`).toBe(true);
			const key = path!.slice(schemaDir.length + 1).split('\\').join('/');
			expect(committed.has(key), `${row.resource} ${row.value}: ${key}`).toBe(true);
		}
	});

	it('are one per operation of the node, at <resource>/<operation>.json, and nothing else', () => {
		const expected = operations.map((row) => `v${NODE_VERSION}/${row.resource}/${row.value}.json`).sort();
		expect([...committed.keys()].sort()).toEqual(expected);
	});

	it("are each a non-empty object, as n8n's editor needs to show a preview, holding only the keywords it reads", () => {
		const allowed = new Set(['type', 'properties', 'items']);
		const problems: string[] = [];
		const check = (schema: PreviewSchema, path: string) => {
			for (const key of Object.keys(schema)) {
				if (!allowed.has(key)) problems.push(`${path} has ${key}`);
			}
			if (Array.isArray(schema.type)) problems.push(`${path} has a list of types`);
			for (const [key, value] of Object.entries(schema.properties ?? {})) check(value, `${path}.${key}`);
			if (schema.items) check(schema.items, `${path}[]`);
		};
		for (const [path, text] of committed) {
			const { version, ...schema } = JSON.parse(text) as PreviewSchema;
			expect(version, path).toBe(1);
			expect(schema.type, path).toBe('object');
			expect(Object.keys(schema.properties ?? {}).length, path).toBeGreaterThan(0);
			check(schema, path);
		}
		expect(problems).toEqual([]);
	});

	it('list what an Include group adds beside the core fields, and require nothing', () => {
		const movie = fileOf('movie', 'get').properties ?? {};
		expect(movie).toHaveProperty('title');
		for (const group of ['genres', 'details', 'where_to_watch', 'my_status']) expect(movie).toHaveProperty(group);
		expect(fileOf('watch', 'markShowWatched').properties).toHaveProperty('total_count');
		for (const text of committed.values()) expect(text).not.toContain('"required"');
	});

	it("describe a two-route row by both routes' items: User Get's you and another user", () => {
		const user = fileOf('user', 'get').properties ?? {};
		expect(user).toHaveProperty('timezone'); // GET /users/me
		expect(user).toHaveProperty('display_name'); // GET /users/{user_id}
	});
});

const INCLUDE_MARK = /Present only with `include=([a-z_]+)`/;

/**
 * Where each include group's fields sit in a spec schema, by the spec's
 * "Present only with `include=...`" marks: group -> paths like `.person.external_ids`.
 */
function includePaths(input: SpecSchema, path = '', found = new Map<string, Set<string>>(), depth = 0) {
	if (depth > 12) return found;
	for (const part of [input, ...(input.oneOf ?? [])]) {
		const group = INCLUDE_MARK.exec(part.description ?? '')?.[1];
		if (group) found.set(group, (found.get(group) ?? new Set()).add(path));
	}
	let schema = input;
	while (schema.$ref) schema = components[schema.$ref.replace('#/components/schemas/', '')];
	for (const part of [...(schema.allOf ?? []), ...(schema.oneOf ?? []), ...(schema.anyOf ?? [])]) {
		includePaths(part, path, found, depth + 1);
	}
	for (const [key, value] of Object.entries(schema.properties ?? {})) {
		includePaths(value, `${path}.${key}`, found, depth + 1);
	}
	if (schema.items) includePaths(schema.items, `${path}[]`, found, depth + 1);
	return found;
}

/** Whether a path like `.person.external_ids` or `.buy[].external_ids` is in a file's schema. */
function describes(schema: PreviewSchema, path: string): boolean {
	let current: PreviewSchema | undefined = schema;
	for (const token of path.match(/\.\w+|\[\]/g) ?? []) {
		current = token === '[]' ? current?.items : current?.properties?.[token.slice(1)];
		if (!current) return false;
	}
	return true;
}

/** The include values a route takes, from the spec's `include` parameter. */
function includeValues(method: string, path: string): string[] {
	const operation = (spec as { paths: Record<string, Record<string, { parameters?: Array<{ name: string; schema?: { items?: { enum?: string[] } } }> }>> })
		.paths[path]?.[method.toLowerCase()];
	return operation?.parameters?.find((parameter) => parameter.name === 'include')?.schema?.items?.enum ?? [];
}

/**
 * The include groups the node offers on a row: its Include field, or Include
 * in its Options. A page-level group the node leaves out (Get Social
 * Activity's my_latest_watch, Person Get Credits' counts) never reaches an item.
 */
function offeredIncludes(resource: string, operation: string): string[] {
	const shown = nodeProperties.filter(
		(property) =>
			(property.displayOptions?.show?.resource as string[] | undefined)?.includes(resource) &&
			(property.displayOptions?.show?.operation as string[] | undefined)?.includes(operation),
	);
	const include =
		shown.find((property) => property.name === 'include') ??
		(shown.find((property) => property.name === 'options')?.options ?? []).find(
			(option) => (option as { name: string }).name === 'include',
		);
	return ((include as { options?: INodePropertyOptions[] } | undefined)?.options ?? []).map((option) =>
		String(option.value),
	);
}

const INCLUDE_ROWS = operations.flatMap((row) =>
	row.routes
		.filter((candidate) => includeValues(candidate.method, candidate.path).length > 0)
		.map((candidate) => [`${row.resource} ${row.value} (${candidate.method} ${candidate.path})`, row, candidate] as const),
);

describe("every Include group's fields", () => {
	it('are checked on every route that takes include', () => {
		expect(INCLUDE_ROWS.map(([name]) => name)).toEqual(
			expect.arrayContaining([
				'movie get (GET /movies/{movie_id})',
				'show get (GET /shows/{show_id})',
				'person get (GET /people/{person_id})',
				'watch getAll (GET /users/{user_id}/watches)',
				'user get (GET /users/{user_id})',
			]),
		);
	});

	it.each(INCLUDE_ROWS)('%s: are in its file', (_name, row, candidate) => {
		const output = outputOf(spec, row, candidate);
		const item = (output.kind === 'split' ? output.answer.properties.items.items : output.answer) as SpecSchema;
		const found = includePaths(item);
		const file = fileOf(row.resource, row.value);
		const offered = offeredIncludes(row.resource, row.value);
		for (const group of includeValues(candidate.method, candidate.path)) {
			if (!offered.includes(group)) continue;
			// total_count describes the page, which a split list does not output.
			if (group === 'total_count' && output.kind === 'split') continue;
			const paths = [...(found.get(group) ?? [])];
			expect(paths.length, `include=${group} marks no field of the item`).toBeGreaterThan(0);
			for (const path of paths) expect(describes(file, path), `include=${group} adds ${path}`).toBe(true);
		}
	});
});

function postReceives(routing: INodePropertyRouting | undefined): PostReceiveAction[] {
	return (routing?.output?.postReceive ?? []).flatMap((entry) =>
		typeof entry === 'object' && entry !== null && 'actions' in entry
			? (entry.actions as PostReceiveAction[])
			: [entry as PostReceiveAction],
	);
}

function splitsItems(routing: INodePropertyRouting | undefined): boolean {
	return postReceives(routing).some(
		(action) =>
			typeof action === 'object' && action.type === 'rootProperty' && action.properties.property === 'items',
	);
}

describe("the generator's reading of each answer", () => {
	it('keeps the same answers whole as the contract test', () => {
		expect([...KEEPS_ITEMS_WHOLE].sort()).toEqual([...CONTRACT_KEEPS_ITEMS_WHOLE].sort());
	});

	it.each(operations.map((row) => [`${row.resource} ${row.value}`, row] as const))(
		'%s: matches what the node does with the answer',
		(_name, row) => {
			const entry = ((operationOptionFor(row.resource)?.options ?? []) as INodePropertyOptions[]).find(
				(option) => option.value === row.value,
			);
			const routing = entry?.routing;
			const { kind } = outputOf(spec, row);
			const deletes = JSON.stringify(routing?.output) === JSON.stringify(deletedOutput().output);
			const splits = Boolean(row.pages) || splitsItems(routing);
			expect(kind === 'deleted', 'a 204 delete outputs { deleted }').toBe(deletes);
			expect(kind === 'split', 'a list outputs one item per record').toBe(splits);
		},
	);
});

/** The spec's components, to build a full answer from a route's schema. */
const components = (spec as { components: { schemas: Record<string, SpecSchema> } }).components.schemas;

/**
 * A full answer for a spec schema, as the API sends it with no include (or,
 * `withIncludes`, with every include): every property with its example or a
 * value of its type; the first non-null branch of a `oneOf`.
 */
function sample(input: SpecSchema, depth = 0, withIncludes = false): unknown {
	let schema = input;
	while (schema.$ref) schema = components[schema.$ref.replace('#/components/schemas/', '')];
	if (depth > 8) return null;
	if (schema.allOf) {
		return Object.assign({}, ...schema.allOf.map((part) => sample(part, depth + 1, withIncludes) as object), {
			...(schema.properties ? (sample({ ...schema, allOf: undefined }, depth + 1, withIncludes) as object) : {}),
		});
	}
	const branches = schema.oneOf ?? schema.anyOf;
	if (branches) {
		const branch = branches.find((part) => part.type !== 'null') ?? branches[0];
		return sample(branch, depth + 1, withIncludes);
	}
	if (schema.example !== undefined) return schema.example;
	const types = Array.isArray(schema.type) ? schema.type : [schema.type];
	const type = types.find((name) => name && name !== 'null') ?? (schema.properties ? 'object' : 'string');
	if (type === 'object') {
		return Object.fromEntries(
			Object.entries(schema.properties ?? {})
				.filter(([, value]) => withIncludes || !includeOnly(value))
				.map(([key, value]) => [key, sample(value, depth + 1, withIncludes)]),
		);
	}
	if (type === 'array') return schema.items ? [sample(schema.items, depth + 1, withIncludes)] : [];
	if (type === 'integer') return 1;
	if (type === 'number') return 1.5;
	if (type === 'boolean') return true;
	return 'text';
}

function includeOnly(schema: SpecSchema): boolean {
	return [schema.description, ...(schema.oneOf ?? []).map((part) => part.description)].some((text) =>
		text?.includes('Present only with `include='),
	);
}

/** Every key and value in an output item that its schema does not describe. */
function undescribed(value: unknown, schema: PreviewSchema | undefined, path: string): string[] {
	if (!schema) return [`${path} is not in the schema`];
	if (value === null) return [];
	if (Array.isArray(value)) {
		if (schema.type !== 'array') return [`${path} is a list, the schema says ${schema.type}`];
		return value.flatMap((entry, index) => undescribed(entry, schema.items, `${path}[${index}]`));
	}
	if (typeof value === 'object') {
		if (schema.type !== 'object') return [`${path} is an object, the schema says ${schema.type}`];
		return Object.entries(value as Record<string, unknown>).flatMap(([key, entry]) =>
			undescribed(entry, schema.properties?.[key], `${path}.${key}`),
		);
	}
	const type = typeof value === 'number' ? ['integer', 'number'] : [typeof value];
	return type.includes(schema.type ?? '') ? [] : [`${path} is a ${typeof value}, the schema says ${schema.type}`];
}

function rowOf(resource: string, operation: string) {
	const row = operations.find((candidate) => candidate.resource === resource && candidate.value === operation);
	if (!row) throw new Error(`No row ${resource} ${operation}`);
	return row;
}

function answerFor(resource: string, operation: string, routeIndex = 0, withIncludes = false): FakeResponse {
	const row = rowOf(resource, operation);
	const output = outputOf(spec, row, row.routes[routeIndex]);
	if (output.kind === 'deleted') return { statusCode: 204 };
	const body = sample(output.answer as SpecSchema, 0, withIncludes) as Record<string, unknown>;
	if ('next_cursor' in body) body.next_cursor = null;
	return { statusCode: Number(output.status), body };
}

/**
 * One run per kind of answer, with no include: a page, a record, a one-page
 * list, Create Many's 201, the answers kept whole, a delete, a 200-or-204
 * write, and a two-route row on its default.
 */
const RUNS: Array<[string, string, Record<string, unknown>]> = [
	['catalog', 'search', { query: 'The Matrix' }],
	['movie', 'get', { movieId: 'mo_4kq7x2mp' }],
	['movie', 'getCredits', { movieId: 'mo_4kq7x2mp' }],
	['show', 'getSeasons', { showId: 'sh_4kq7x2mp' }],
	['watch', 'createMany', { items: JSON.stringify([{ content_type: 'episode', content_id: 'ep_1' }]) }],
	['watch', 'markSeasonWatched', { seasonId: 'se_4kq7x2mp' }],
	['list', 'delete', { listId: 'li_1' }],
	['showProgress', 'updateRewatch', { showId: 'sh_4kq7x2mp' }],
	['showProgress', 'getAll', {}],
	['user', 'get', {}],
	['settings', 'getStreamingServices', {}],
];

describe('a harness run with a full answer from the spec', () => {
	it.each(RUNS)('%s %s, with no include, outputs only what its schema describes', async (resource, operation, parameters) => {
		const { output } = await route({
			parameters: { resource, operation, ...parameters },
			responses: [answerFor(resource, operation)],
		});
		expect(output.length).toBeGreaterThan(0);
		const schema = fileOf(resource, operation);
		const problems = output.flatMap((item, index) => undescribed(item, schema, `item ${index}`));
		expect(problems).toEqual([]);
		// The run outputs the record, not the page around it, where the node splits.
		if (outputOf(spec, rowOf(resource, operation)).kind === 'split') expect(output[0]).not.toHaveProperty('next_cursor');
	});

	it.each([
		['movie', 'get', { movieId: 'mo_4kq7x2mp', include: includeValues('GET', '/movies/{movie_id}') }, 0],
		['user', 'get', { userId: 'us_0f3k1hdc', include: includeValues('GET', '/users/{user_id}') }, 1],
	] as const)('%s %s, with every include, outputs only what its schema describes', async (resource, operation, parameters, routeIndex) => {
		const { output } = await route({
			parameters: { resource, operation, ...parameters, include: [...parameters.include] },
			responses: [answerFor(resource, operation, routeIndex, true)],
		});
		expect(Object.keys(output[0])).toEqual(expect.arrayContaining(['my_status', 'details']));
		const problems = output.flatMap((item, index) => undescribed(item, fileOf(resource, operation), `item ${index}`));
		expect(problems).toEqual([]);
	});
});

describe('merging the branches of a spec schema', () => {
	const specWith = (schemas: Record<string, SpecSchema>) => ({ components: { schemas } }) as never;
	const preview = (schema: SpecSchema, schemas: Record<string, SpecSchema> = {}) =>
		previewSchema(specWith(schemas), schema) as PreviewSchema;

	it("merges an array's item schemas across branches", () => {
		expect(
			preview({
				oneOf: [
					{ type: 'object', properties: { tags: { type: 'array', items: { type: 'object', properties: { a: { type: 'string' } } } } } },
					{ type: 'object', properties: { tags: { type: 'array', items: { type: 'object', properties: { b: { type: 'integer' } } } } } },
				],
			}),
		).toEqual({
			type: 'object',
			properties: {
				tags: { type: 'array', items: { type: 'object', properties: { a: { type: 'string' }, b: { type: 'integer' } } } },
			},
		});
	});

	it('merges a property two branches share whatever its depth, and keeps a property only one has', () => {
		expect(
			preview({
				anyOf: [
					{ type: 'object', properties: { x: { type: 'object', properties: { y: { type: 'array', items: { type: 'string' } } } } } },
					{ type: 'object', properties: { x: { type: 'object', properties: { z: { type: 'boolean' } } }, w: { type: 'string' } } },
				],
			}),
		).toEqual({
			type: 'object',
			properties: {
				w: { type: 'string' },
				x: { type: 'object', properties: { y: { type: 'array', items: { type: 'string' } }, z: { type: 'boolean' } } },
			},
		});
	});

	it('reads an integer in one branch and a number in another as a number', () => {
		expect(
			preview({
				oneOf: [
					{ type: 'object', properties: { n: { type: 'integer' } } },
					{ type: 'object', properties: { n: { type: 'number' } } },
				],
			}).properties?.n,
		).toEqual({ type: 'number' });
	});

	it('fails, naming the field, on branches it cannot merge', () => {
		expect(() =>
			preview({
				oneOf: [
					{ type: 'object', properties: { value: { type: 'object', properties: { a: { type: 'string' } } } } },
					{ type: 'object', properties: { value: { type: 'string' } } },
				],
			}),
		).toThrow(/value: .*object.*string/);
		expect(() =>
			preview({
				oneOf: [
					{ type: 'object', properties: { list: { type: 'array', items: { type: 'string' } } } },
					{ type: 'object', properties: { list: { type: 'array', items: { type: 'object', properties: {} } } } },
				],
			}),
		).toThrow(/list\[\]/);
	});

	it('fails on a 200-or-204 write whose 204 output it does not know', () => {
		const spec = {
			components: { schemas: {} },
			paths: {
				'/things': {
					patch: {
						responses: {
							'200': { content: { 'application/json': { schema: { type: 'object', properties: { id: { type: 'string' } } } } } },
							'204': {},
						},
					},
				},
			},
		} as never;
		expect(() => outputSchema(spec, { resource: 'thing', value: 'update', routes: [{ method: 'PATCH', path: '/things' }] })).toThrow(
			/thing update: .*204/,
		);
	});
});
