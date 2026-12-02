/**
 * Ties every request the node sends to the operation row it was sent for.
 *
 * The harness runs `requestProblems` over every recorded request of a run (see
 * `route` in test/harness.ts), so a resource test that sends a request its row
 * does not describe fails even when the test asserts nothing about it. The
 * static contract test checks the description; this checks what goes on the
 * wire.
 */
import type { OperationRow, Route } from '../../nodes/Picaflick/shared/operations';
import type { RecordedRequest } from '../harness';
import {
	schemaProperties,
	specOperation,
	specQueryParameters,
	specRequestBody,
	type SpecSchema,
} from './spec';

/**
 * Query parameters the API refuses together, which the spec does not say.
 * `GET /users/{user_id}/shows` answers 400 invalid_parameter, "limit does not
 * go with show_ids, which is never paged", and the same for cursor.
 */
export const EXCLUSIVE_QUERY: Record<string, Array<{ parameter: string; refuses: string[] }>> = {
	'GET /users/{user_id}/shows': [{ parameter: 'show_ids', refuses: ['limit', 'cursor'] }],
};

function templatePattern(path: string): RegExp {
	const escaped = path
		.split(/(\{[^}]+\})/)
		.map((part) => (part.startsWith('{') ? '[^/]+' : part.replace(/[.*+?^$()|[\]\\]/g, '\\$&')))
		.join('');
	return new RegExp(`^${escaped}$`);
}

function placeholders(path: string): number {
	return (path.match(/\{[^}]+\}/g) ?? []).length;
}

/**
 * The route of `row` a request was sent to: same method, and a path that fits
 * the route's template. When two fit, the one with fewer placeholders wins, so
 * `/users/me` matches `GET /users/me` rather than `GET /users/{user_id}`.
 */
export function matchRoute(row: OperationRow, request: RecordedRequest): Route | undefined {
	return [...row.routes, ...(row.reads ?? [])]
		.filter(
			(route) =>
				route.method.toUpperCase() === request.method && templatePattern(route.path).test(request.path),
		)
		.sort((a, b) => placeholders(a.path) - placeholders(b.path))[0];
}

function userIdSegment(route: Route, path: string): string | undefined {
	const template = route.path.split('/');
	const actual = path.split('/');
	const index = template.indexOf('{user_id}');
	return index === -1 ? undefined : actual[index];
}

function hasHeader(headers: Record<string, unknown>, name: string): boolean {
	return Object.keys(headers).some((key) => key.toLowerCase() === name.toLowerCase());
}

function bodyIsObject(body: unknown): body is Record<string, unknown> {
	return typeof body === 'object' && body !== null && !Array.isArray(body);
}

function schemaTakesNull(schema: SpecSchema | undefined): boolean {
	return (schema?.oneOf ?? []).some((part) => part.type === 'null');
}

/**
 * What is wrong with one request, given the row of the operation that sent
 * it. An empty list means the request is one the row describes:
 *
 * - it goes to one of the row's routes, by method and path template;
 * - every query key is one that route takes (not merely one another route of
 *   the row takes), and no query value is a list, since n8n would send a list
 *   as `x[0]=a&x[1]=b` (use `commaListValue` from shared/fields.ts);
 * - the route's required query parameters are there, and no two it refuses
 *   together (`EXCLUSIVE_QUERY`) are sent;
 * - every top-level body key is a property of the route's request body schema,
 *   and a route with no body schema gets no body;
 * - the `Idempotency-Key` header is there exactly when the row is keyed;
 * - a write to a route with `{user_id}` in its path sends `me` there.
 */
export function requestProblems(row: OperationRow, request: RecordedRequest): string[] {
	const label = `${request.method} ${request.path}`;
	const route = matchRoute(row, request);
	if (!route) {
		return [
			`${label} matches none of the row's routes (${[...row.routes, ...(row.reads ?? [])]
				.map((candidate) => `${candidate.method} ${candidate.path}`)
				.join(', ')})`,
		];
	}
	const operation = specOperation(route.method, route.path);
	if (!operation) return [`${route.method} ${route.path} is not in the spec`];
	const routeLabel = `${route.method} ${route.path}`;
	const problems: string[] = [];

	const query = specQueryParameters(operation);
	for (const [key, value] of Object.entries(request.qs)) {
		if (!query.has(key)) problems.push(`${label} sends query ${key}, which ${routeLabel} does not take`);
		if (Array.isArray(value)) {
			problems.push(`${label} sends query ${key} as a list; send one comma-separated value`);
		} else if (typeof value === 'object' && value !== null) {
			problems.push(`${label} sends query ${key} as an object`);
		}
	}
	for (const { parameter, refuses } of EXCLUSIVE_QUERY[routeLabel] ?? []) {
		if (!(parameter in request.qs)) continue;
		for (const other of refuses) {
			if (other in request.qs) problems.push(`${label} sends ${other} with ${parameter}, which ${routeLabel} refuses`);
		}
	}
	for (const [name, parameter] of query) {
		if (parameter.required && !(name in request.qs)) {
			problems.push(`${label} leaves out query ${name}, which ${routeLabel} requires`);
		}
	}

	const bodySchema = specRequestBody(operation);
	if (request.body !== undefined) {
		if (!bodySchema) {
			problems.push(`${label} sends a body, but ${routeLabel} takes none`);
		} else if (!bodyIsObject(request.body)) {
			problems.push(`${label} sends a body that is not a JSON object`);
		} else {
			const properties = schemaProperties(bodySchema);
			for (const key of Object.keys(request.body)) {
				if (!properties.has(key)) {
					problems.push(`${label} sends body field ${key}, which ${routeLabel} does not take`);
				}
			}
		}
	} else if (bodySchema && !schemaTakesNull(bodySchema) && route.method !== 'GET') {
		problems.push(`${label} sends no body, but ${routeLabel} needs one`);
	}

	const keyed = hasHeader(request.headers, 'Idempotency-Key');
	const isRead = (row.reads ?? []).includes(route);
	if (isRead) {
		if (keyed) problems.push(`${label} is a read before the write, and sends an Idempotency-Key`);
		return problems;
	}
	if (row.keyed && !keyed) problems.push(`${label} has no Idempotency-Key, but its row is keyed`);
	if (!row.keyed && keyed) problems.push(`${label} sends an Idempotency-Key, but its row is not keyed`);

	if (route.method !== 'GET') {
		const user = userIdSegment(route, request.path);
		if (user !== undefined && user !== 'me') {
			problems.push(`${label} writes to user ${user}; a write always goes to me`);
		}
	}
	return problems;
}
