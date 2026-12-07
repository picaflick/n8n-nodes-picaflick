// Writes the node's output schema previews, nodes/Picaflick/__schema__/, from
// spec/v1-public.json and the operations table in docs/operations.md.
//
//   npm run gen:schemas
//
// n8n shows these before a node runs (the output panel's schema view) and
// builds mock data from them. It looks them up at
// `__schema__/v<X.Y.Z>/<resource>/<operation>.json` beside the node file, the
// node's version padded to three parts (version 1 is `v1.0.0`). Each file
// describes ONE output item as the node outputs it, after its own processing,
// not the API's answer:
//
// - a list (paged, one page, or Create Many's 201) is split into one item per
//   record, so the file is the record's schema;
// - Mark Season Watched and Mark Show Watched keep their `{ items }` answer whole;
// - a 204 delete outputs `{ "deleted": true }`;
// - a 200-or-204 write would be described by its 200 answer and the item the
//   node outputs for the 204 together, since n8n picks a file by parameter
//   values only and nothing picks the 204 (NO_CONTENT_OUTPUTS; none today);
// - a two-route row is described by both routes' items together (User Get's
//   `/users/me` and `/users/{user_id}`; List Get Many's two give one shape).
//
// Every field an item can carry is listed, the ones only an Include group adds
// too (the spec marks them "Present only with `include=...`"), so people see
// everything they can map: n8n's preview reads one
// file per operation, and a variant file cannot follow Include, a list. No
// field is required, as in n8n's own files. Only `type`, `properties`, and `items` are kept,
// as n8n's own files do, plus `"version": 1`: n8n's editor reads nothing else,
// and it expands only a plain `"type": "object"` or `"array"`, so a nullable
// type keeps its non-null part.
//
// test/schemas.test.ts regenerates every file in memory and fails if one
// differs from the committed file, is missing, or is left over.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The node's version (`version: 1` in Picaflick.node.ts), padded as n8n pads it. */
export const NODE_VERSION = '1.0.0';

/**
 * Rows that answer `{ items }` but output the answer whole. Mark Season and
 * Mark Show Watched: the answer is empty when every aired episode was already
 * watched, and an empty split would output nothing and stop the workflow.
 * List Item Reorder: its `items` is the stored order, a list of IDs, not
 * records.
 */
export const KEEPS_ITEMS_WHOLE = new Set(['listItem reorder', 'watch markSeasonWatched', 'watch markShowWatched']);

/**
 * The item a 200-or-204 write outputs for the 204, listed beside the 200
 * answer's fields. A 200-or-204 row missing here stops the generator. None
 * today: Update Run, the last one, answers 200 with your show progress every
 * time since the runs rework.
 */
export const NO_CONTENT_OUTPUTS = {};

const ROW = /^\| `(\w+)` \| `(\w+)` \| ([^|]+?) \| ([^|]+?) \| ([^|]+?) \|$/;

/** The operations table of docs/operations.md, as `{ resource, value, routes }` rows. */
export function readOperations(markdown) {
	const rows = markdown
		.split('\n')
		.map((line) => ROW.exec(line.trim()))
		.filter((match) => match !== null)
		.map(([, resource, value, , , cell]) => ({
			resource,
			value,
			routes: cell
				.split('; reads ')[0]
				.split(',')
				.map((route) => route.trim().replace(/^`|`$/g, ''))
				.filter(Boolean)
				.map((route) => {
					const [method, path] = route.split(' ');
					return { method, path };
				}),
		}));
	if (rows.length === 0) throw new Error('docs/operations.md has no operations table');
	return rows;
}

function schemaFor(spec, schema) {
	let current = schema;
	const refs = [];
	while (current?.$ref) {
		const name = current.$ref.replace('#/components/schemas/', '');
		refs.push(name);
		current = spec.components.schemas[name];
		if (!current) throw new Error(`The spec has no schema ${name}`);
	}
	return { schema: current ?? {}, refs };
}

function isNull(schema) {
	return schema && schema.type === 'null' && !schema.$ref;
}

/**
 * One schema from several that describe the same value (`allOf` parts,
 * `oneOf`/`anyOf` branches, a two-route row's items): objects merge their
 * properties, arrays their item schemas, each at any depth, and an integer
 * beside a number reads as a number. A part with no type adds nothing. Types
 * that cannot merge (an object and a string) stop the generator, naming the
 * field, since n8n's preview takes one type and a silent pick would hide the
 * other.
 */
function merge(parts, path = '') {
	const typed = parts.filter((part) => part.type);
	if (typed.length === 0) return parts[0] ?? {};
	let types = [...new Set(typed.map((part) => part.type))];
	if (types.length === 2 && types.includes('integer') && types.includes('number')) types = ['number'];
	if (types.length > 1) {
		throw new Error(`${path || 'the output item'}: its branches are ${types.join(' and ')}, which cannot merge`);
	}
	const [type] = types;
	if (type === 'object') {
		const values = {};
		for (const part of typed) {
			for (const [key, value] of Object.entries(part.properties ?? {})) (values[key] ??= []).push(value);
		}
		const properties = {};
		for (const [key, list] of Object.entries(values)) {
			properties[key] = list.length === 1 ? list[0] : merge(list, path ? `${path}.${key}` : key);
		}
		return objectSchema(properties);
	}
	if (type === 'array') {
		const items = typed.map((part) => part.items).filter(Boolean);
		return items.length === 0 ? { type } : { type, items: merge(items, `${path}[]`) };
	}
	return { type };
}

function objectSchema(properties) {
	const sorted = Object.fromEntries(Object.keys(properties).sort().map((key) => [key, properties[key]]));
	return { type: 'object', properties: sorted };
}

/**
 * A spec schema as n8n's preview reads it: `$ref`s followed, `allOf` and
 * object `oneOf`/`anyOf` branches merged, null branches dropped, and every
 * other keyword dropped. Include-only properties stay.
 */
export function previewSchema(spec, input, seen = [], path = '') {
	const { schema, refs } = schemaFor(spec, input);
	if (refs.some((name) => seen.includes(name))) return { type: 'object' };
	const stack = [...seen, ...refs];

	if (schema.allOf) {
		const own = { ...schema };
		delete own.allOf;
		const parts = schema.allOf.map((part) => previewSchema(spec, part, stack, path));
		if (own.properties || own.type) parts.push(previewSchema(spec, own, stack, path));
		return merge(parts, path);
	}
	const branches = schema.oneOf ?? schema.anyOf;
	if (branches) {
		const parts = branches.filter((part) => !isNull(part)).map((part) => previewSchema(spec, part, stack, path));
		return parts.length === 1 ? parts[0] : merge(parts, path);
	}

	const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
	const type = types.find((name) => name !== 'null') ?? (schema.properties ? 'object' : undefined);
	if (type === 'object') {
		const properties = {};
		for (const [key, value] of Object.entries(schema.properties ?? {})) {
			properties[key] = previewSchema(spec, value, stack, path ? `${path}.${key}` : key);
		}
		return objectSchema(properties);
	}
	if (type === 'array') {
		return schema.items ? { type: 'array', items: previewSchema(spec, schema.items, stack, `${path}[]`) } : { type: 'array' };
	}
	return type ? { type } : {};
}

/**
 * What a row outputs:
 * `deleted` for a 204-only write, `split` when it outputs one item per record
 * of an `{ items }` answer, `whole` otherwise, with the route and status whose
 * answer is described.
 */
export function outputOf(spec, row, route = row.routes[0]) {
	const operation = spec.paths[route.path]?.[route.method.toLowerCase()];
	if (!operation) throw new Error(`The spec has no ${route.method} ${route.path}`);
	const statuses = Object.keys(operation.responses ?? {})
		.filter((status) => /^2\d\d$/.test(status))
		.sort();
	const status = statuses.find((candidate) => operation.responses[candidate].content?.['application/json']);
	if (!status) {
		if (statuses.length === 1 && statuses[0] === '204') return { kind: 'deleted', route, status: '204' };
		throw new Error(`${route.method} ${route.path} answers no JSON and is not a 204 delete`);
	}
	const answer = schemaFor(spec, operation.responses[status].content['application/json'].schema).schema;
	const listAnswer = Boolean(answer.properties?.items);
	const whole = !listAnswer || KEEPS_ITEMS_WHOLE.has(`${row.resource} ${row.value}`);
	return { kind: whole ? 'whole' : 'split', route, status, answer, noContent: statuses.includes('204') };
}

/** The schema of one output item of a row, as the file holds it: every route's item, merged. */
export function outputSchema(spec, row) {
	const outputs = row.routes.map((route) => outputOf(spec, row, route));
	if (new Set(outputs.map((output) => output.kind)).size > 1) {
		throw new Error(`${row.resource} ${row.value}: its routes' answers become items differently`);
	}
	const key = `${row.resource} ${row.value}`;
	const items = outputs.flatMap((output) => {
		if (output.kind === 'deleted') return [objectSchema({ deleted: { type: 'boolean' } })];
		const item =
			output.kind === 'split'
				? previewSchema(spec, output.answer.properties.items.items)
				: previewSchema(spec, output.answer);
		if (!output.noContent) return [item];
		if (!NO_CONTENT_OUTPUTS[key]) {
			throw new Error(`${key}: it may answer 204, and NO_CONTENT_OUTPUTS does not say what it outputs then`);
		}
		return [item, objectSchema(NO_CONTENT_OUTPUTS[key])];
	});
	let schema;
	try {
		schema = merge(items);
	} catch (error) {
		throw new Error(`${key}: ${error.message}`);
	}
	if (schema.type !== 'object' || !schema.properties || Object.keys(schema.properties).length === 0) {
		throw new Error(`${row.resource} ${row.value}: an output item must be an object with properties`);
	}
	return { ...schema, version: 1 };
}

/** Every schema file, as its path under `__schema__/` and its text. */
export function generateSchemas(spec, markdown) {
	const files = new Map();
	for (const row of readOperations(markdown)) {
		const path = `v${NODE_VERSION}/${row.resource}/${row.value}.json`;
		files.set(path, `${JSON.stringify(outputSchema(spec, row), null, '\t')}\n`);
	}
	return files;
}

const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

export const schemaDir = root('nodes/Picaflick/__schema__');

export function readSpec() {
	return JSON.parse(readFileSync(root('spec/v1-public.json'), 'utf8'));
}

export function readGuide() {
	return readFileSync(root('docs/operations.md'), 'utf8');
}

function filesUnder(dir) {
	let entries;
	try {
		entries = readdirSync(dir, { withFileTypes: true });
	} catch {
		return [];
	}
	return entries.flatMap((entry) =>
		entry.isDirectory() ? filesUnder(join(dir, entry.name)) : [join(dir, entry.name)],
	);
}

/** The committed files, as their path under `__schema__/` and their text. */
export function readCommittedSchemas(dir = schemaDir) {
	return new Map(
		filesUnder(dir)
			.map((file) => [relative(dir, file).split('\\').join('/'), readFileSync(file, 'utf8')])
			.sort(([a], [b]) => a.localeCompare(b)),
	);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
	const files = generateSchemas(readSpec(), readGuide());
	rmSync(schemaDir, { recursive: true, force: true });
	for (const [path, text] of files) {
		const file = join(schemaDir, path);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, text);
	}
	console.log(`${files.size} schema files written to nodes/Picaflick/__schema__`);
}
