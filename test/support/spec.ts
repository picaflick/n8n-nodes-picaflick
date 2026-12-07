/** Reads the pinned spec, `spec/v1-public.json`. */
import spec from '../../spec/v1-public.json';

export interface SpecParameter {
	name: string;
	in: 'path' | 'query' | 'header';
	required?: boolean;
	description?: string;
	schema?: {
		maximum?: number;
		minimum?: number;
		maxItems?: number;
		enum?: string[];
		items?: { enum?: string[] };
	};
}

export interface SpecSchema {
	$ref?: string;
	oneOf?: SpecSchema[];
	anyOf?: SpecSchema[];
	allOf?: SpecSchema[];
	type?: string | string[];
	properties?: Record<string, SpecSchema>;
	required?: string[];
	items?: SpecSchema;
}

export interface SpecOperation {
	operationId: string;
	parameters?: SpecParameter[];
	security?: Array<{ bearer?: string[] }>;
	requestBody?: { content?: Record<string, { schema?: SpecSchema }> };
	responses?: Record<string, { content?: Record<string, { schema?: SpecSchema }> }>;
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

const paths = spec.paths as unknown as Record<string, Record<string, SpecOperation>>;

/** Every scope an app can ask for, as the spec's OAuth scheme lists them. */
export function specOAuthScopes(): string[] {
	const schemes = spec.components.securitySchemes as unknown as {
		oauth2: { flows: { authorizationCode: { scopes: Record<string, string> } } };
	};
	return Object.keys(schemes.oauth2.flows.authorizationCode.scopes);
}

export function specOperation(method: string, path: string): SpecOperation | undefined {
	return paths[path]?.[method.toLowerCase()];
}

/** Every route in the spec, as `GET /people/{person_id}`. */
export function specRoutes(): string[] {
	return Object.entries(paths).flatMap(([path, operations]) =>
		METHODS.filter((method) => operations[method]).map(
			(method) => `${method.toUpperCase()} ${path}`,
		),
	);
}

export function specQueryParameters(operation: SpecOperation): Map<string, SpecParameter> {
	return new Map(
		(operation.parameters ?? [])
			.filter((parameter) => parameter.in === 'query')
			.map((parameter) => [parameter.name, parameter]),
	);
}

export function specScope(operation: SpecOperation): string | undefined {
	return operation.security?.[0]?.bearer?.[0];
}

export function specTakesIdempotencyKey(operation: SpecOperation): boolean {
	return (operation.parameters ?? []).some(
		(parameter) => parameter.in === 'header' && parameter.name === 'Idempotency-Key',
	);
}

const schemas = (spec as unknown as { components: { schemas: Record<string, SpecSchema> } }).components
	.schemas;

/** A schema with its `$ref` followed, once or more. */
export function resolveSchema(schema: SpecSchema | undefined): SpecSchema | undefined {
	let current = schema;
	while (current?.$ref) {
		current = schemas[current.$ref.replace('#/components/schemas/', '')];
	}
	return current;
}

/** Every object property a schema can hold, across `oneOf`, `anyOf`, and `allOf`. */
export function schemaProperties(schema: SpecSchema | undefined): Set<string> {
	const resolved = resolveSchema(schema);
	const names = new Set<string>(Object.keys(resolved?.properties ?? {}));
	for (const part of [...(resolved?.oneOf ?? []), ...(resolved?.anyOf ?? []), ...(resolved?.allOf ?? [])]) {
		for (const name of schemaProperties(part)) names.add(name);
	}
	return names;
}

/** The JSON request body schema of a route, or undefined when it takes no body. */
export function specRequestBody(operation: SpecOperation): SpecSchema | undefined {
	return operation.requestBody?.content?.['application/json']?.schema;
}

/** The success statuses a route answers with: `['200']`, `['204']`, `['200', '204']`. */
export function specSuccessStatuses(operation: SpecOperation): string[] {
	return Object.keys(operation.responses ?? {}).filter((status) => /^2\d\d$/.test(status));
}

/** The JSON schema of a route's answer for one status, followed through `$ref`. */
export function specResponseSchema(operation: SpecOperation, status: string): SpecSchema | undefined {
	return resolveSchema(operation.responses?.[status]?.content?.['application/json']?.schema);
}
