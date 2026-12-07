// Writes nodes/Picaflick/generated/enums.ts from spec/v1-public.json: the
// option lists the node offers (includes, media types, watchlist levels, and
// so on), so they never drift from the API.
//
//   npm run gen
//
// test/enums.test.ts regenerates the file from the pinned spec and fails if it
// differs from the committed one, so a spec pull without a regenerate fails CI.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

/** Words the option names spell their own way. */
const WORDS = {
	id: 'ID',
	ids: 'IDs',
	api: 'API',
	mcp: 'MCP',
	ui: 'UI',
	imdb: 'IMDb',
	tmdb: 'TMDB',
	ddd: 'DDD',
	tv: 'TV',
	pg: 'PG',
	nc: 'NC',
};

/** Words that stay lowercase inside a title, as n8n writes `Where to Watch`. */
const SMALL_WORDS = new Set(['a', 'an', 'and', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);

/** `must_watch` -> `Must Watch`, `external_ids` -> `External IDs`, `where_to_watch` -> `Where to Watch`. */
export function displayName(value) {
	return value
		.replace(/^-/, '')
		.split(/[_\s]+/)
		.filter(Boolean)
		.map((word, index) => {
			const lower = word.toLowerCase();
			if (WORDS[lower]) return WORDS[lower];
			if (index > 0 && SMALL_WORDS.has(lower)) return lower;
			return word.charAt(0).toUpperCase() + word.slice(1);
		})
		.join(' ');
}

/**
 * n8n's lint wants a one-sentence description without a final period, and a
 * longer one with it.
 */
export function sentenceEnd(text) {
	const trimmed = text.replace(/[.\s]+$/, '');
	return /[.!?]\s/.test(trimmed) ? `${trimmed}.` : trimmed;
}

/** n8n's lint refuses backticks in a description: `title` -> title. */
export function withoutBackticks(text) {
	return text.replace(/`([^`]*)`/g, '$1').replace(/`/g, '');
}

/** n8n's lint wants a boolean's description to start with "Whether". */
export function whether(text) {
	if (/^Whether\s/.test(text)) return text;
	const rest = text.replace(/^True (?:when|if)\s+/i, '');
	return `Whether ${rest.charAt(0).toLowerCase()}${rest.slice(1)}`;
}

/** The `- \`value\`: text` lines of a spec description, as value -> text. */
export function valueDescriptions(description = '') {
	const found = new Map();
	for (const line of description.split('\n')) {
		const match = /^- `([^`]+)`: (.+)$/.exec(line.trim());
		if (!match) continue;
		let text = match[2].trim();
		text = text.charAt(0).toUpperCase() + text.slice(1);
		found.set(match[1], sentenceEnd(withoutBackticks(text)));
	}
	return found;
}

/**
 * Enum values as n8n options, sorted by name as n8n's lint wants, unless
 * `ordered` keeps the spec's order because the order means something
 * (watchlist levels, lowest first).
 */
function options(values, description, ordered = false) {
	const descriptions = valueDescriptions(description);
	const sortable = values.some((value) => value.startsWith('-'));
	const list = values.map((value) => {
		let name = displayName(value);
		if (sortable) name += value.startsWith('-') ? ' (Descending)' : ' (Ascending)';
		const option = { name, value };
		const text = descriptions.get(value);
		// n8n's lint refuses a description that only repeats the name.
		const bare = text?.replace(/^The\s/, '').replace(/\.$/, '').toLowerCase();
		if (text && bare !== name.toLowerCase()) option.description = text;
		return option;
	});
	return ordered ? list : list.sort((a, b) => a.name.localeCompare(b.name));
}

/** Schemas whose values keep the spec's order: it means something. */
const ORDERED_SCHEMAS = new Set(['WireWatchlistLevel']);

/**
 * A parameter's or schema's values, when they are text. A flag the API takes
 * only as `true` (search's `on_my_services`) has `enum: [true]`: the node
 * offers it as a boolean, so it has no option list.
 */
function enumOf(schema) {
	const values = schema?.enum ?? schema?.items?.enum;
	return values?.every((value) => typeof value === 'string') ? values : undefined;
}

function resolve(spec, schema) {
	const ref = schema?.$ref;
	if (!ref) return schema;
	return spec.components.schemas[ref.replace('#/components/schemas/', '')];
}

function routes(spec) {
	const found = [];
	for (const [path, operations] of Object.entries(spec.paths)) {
		for (const method of METHODS) {
			if (operations[method]) found.push([`${method.toUpperCase()} ${path}`, operations[method]]);
		}
	}
	return found;
}

/** `the text` -> 'the text', with backslashes and quotes escaped. */
function quote(text) {
	return `'${String(text).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
}

function key(name) {
	return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name) ? name : quote(name);
}

/** Serializes a value as TypeScript with tabs and single quotes. */
function literal(value, indent = 0) {
	const pad = '\t'.repeat(indent + 1);
	const end = '\t'.repeat(indent);
	if (Array.isArray(value)) {
		if (value.length === 0) return '[]';
		return `[\n${value.map((item) => `${pad}${literal(item, indent + 1)},`).join('\n')}\n${end}]`;
	}
	if (value && typeof value === 'object') {
		const entries = Object.entries(value);
		if (entries.length === 0) return '{}';
		if (entries.every(([, v]) => typeof v !== 'object') && entries.length <= 3) {
			const inline = `{ ${entries.map(([k, v]) => `${key(k)}: ${literal(v)}`).join(', ')} }`;
			if (inline.length + indent * 2 <= 90) return inline;
		}
		return `{\n${entries
			.map(([k, v]) => `${pad}${key(k)}: ${literal(v, indent + 1)},`)
			.join('\n')}\n${end}}`;
	}
	if (typeof value === 'string') return quote(value);
	return String(value);
}

export function generateEnums(spec) {
	const schemas = spec.components.schemas;
	const includes = {};
	const includeScopes = {};
	const mediaTypes = {};
	const queryEnums = {};
	for (const [route, operation] of routes(spec)) {
		for (const parameter of operation.parameters ?? []) {
			if (parameter.in !== 'query') continue;
			const values = enumOf(parameter.schema);
			if (!values) continue;
			const list = options(values, parameter.description);
			if (parameter.name === 'include') {
				includes[route] = list;
				if (parameter['x-token-scopes']) includeScopes[route] = parameter['x-token-scopes'];
			} else if (parameter.name === 'media_type') mediaTypes[route] = list;
			else (queryEnums[route] ??= {})[parameter.name] = list;
		}
	}

	const schemaEnums = {};
	for (const [name, schema] of Object.entries(schemas)) {
		if (name === 'ErrorCode' || !schema.enum) continue;
		schemaEnums[name] = options(schema.enum, schema.description, ORDERED_SCHEMAS.has(name));
	}

	const settingsFields = [];
	for (const [name, property] of Object.entries(schemas.SettingsChanges.properties)) {
		const description = property.description ?? '';
		if (description.includes('Only the app changes it')) continue;
		const target = resolve(spec, property);
		const kind = target.enum ? 'options' : target.type;
		const text = sentenceEnd(withoutBackticks(description.split('\n\n')[0].trim()));
		const field = {
			field: name,
			label: displayName(name),
			kind,
			description: kind === 'boolean' ? whether(text) : text,
		};
		if (target.enum) {
			field.options = options(target.enum, target.description, ORDERED_SCHEMAS.has(property.$ref?.split('/').pop()));
		}
		settingsFields.push(field);
	}

	const named = (schema) => literal(schemaEnums[schema]);
	return `// Generated by scripts/gen-enums.mjs from spec/v1-public.json. Do not edit:
// change the spec (npm run spec:pull), then run npm run gen.
// test/enums.test.ts fails when this file and the spec disagree.

export interface EnumOption {
	name: string;
	value: string;
	description?: string;
}

// The keys are not name, displayName, and type, so n8n's lint does not take a
// settings field for a node parameter.
export interface SettingsField {
	/** The field's name in the API, in snake_case. */
	field: string;
	/** A display name built from the field's name. A resource may show a better one. */
	label: string;
	kind: 'boolean' | 'string' | 'options';
	/** The spec's description of the field. */
	description: string;
	options?: EnumOption[];
}

/** The values of each route's \`include\`, by route ('GET /people/{person_id}'). */
export const INCLUDES: Record<string, EnumOption[]> = ${literal(includes)};

/**
 * The include groups that need scopes beyond the route's own, by route, then
 * group (the spec's \`x-token-scopes\`): \`my_status\` on the catalog reads.
 */
export const INCLUDE_SCOPES: Record<string, Record<string, string[]>> = ${literal(includeScopes)};

/** The values of each route's \`media_type\` filter, by route. */
export const MEDIA_TYPES: Record<string, EnumOption[]> = ${literal(mediaTypes)};

/** Every other query parameter with fixed values, by route, then parameter name. */
export const QUERY_ENUMS: Record<string, Record<string, EnumOption[]>> = ${literal(queryEnums)};

/** Every named enum in the spec's schemas (all but ErrorCode), by schema name. */
export const SCHEMA_ENUMS: Record<string, EnumOption[]> = ${literal(schemaEnums)};

/** Watchlist levels, lowest first (WireWatchlistLevel). */
export const WATCHLIST_LEVELS: EnumOption[] = ${named('WireWatchlistLevel')};

/** Who can see a list (ListVisibility). */
export const LIST_VISIBILITY: EnumOption[] = ${named('ListVisibility')};

/** Where a person stands on a watch (ParticipantStatus). */
export const PARTICIPANT_STATUS: EnumOption[] = ${named('ParticipantStatus')};

/** What a watch records (WatchKind). */
export const WATCH_KINDS: EnumOption[] = ${named('WatchKind')};

/** What a write does to a show the caller stopped watching (RunMode). */
export const RUN_MODES: EnumOption[] = ${named('RunMode')};

/**
 * The settings a token may change: the SettingsChanges fields whose
 * description does not say only the app changes them.
 */
export const SETTINGS_FIELDS: SettingsField[] = ${literal(settingsFields)};
`;
}

export const specFile = fileURLToPath(new URL('../spec/v1-public.json', import.meta.url));
export const enumsFile = fileURLToPath(
	new URL('../nodes/Picaflick/generated/enums.ts', import.meta.url),
);

export function readSpec() {
	return JSON.parse(readFileSync(specFile, 'utf8'));
}

export function readCommittedEnums() {
	return readFileSync(enumsFile, 'utf8');
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
	writeFileSync(enumsFile, generateEnums(readSpec()));
	console.log('nodes/Picaflick/generated/enums.ts written');
}
