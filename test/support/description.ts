/**
 * Static helpers over node descriptions, for the tests that check every
 * operation at once (the spec contract test, the hint test, the URL test).
 * Per-operation routing is tested through the harness instead.
 */
import type {
	INodeProperties,
	INodePropertyCollection,
	INodePropertyOptions,
} from 'n8n-workflow';
import { Picaflick } from '../../nodes/Picaflick/Picaflick.node';
import { cursorPagination } from '../../nodes/Picaflick/shared/pagination';

export const nodeProperties: INodeProperties[] = new Picaflick().description.properties;

type AnyProperty = INodeProperties | INodePropertyOptions | INodePropertyCollection;

/** Every property, option, and collection entry in a description, nested ones included. */
export function walk(properties: readonly AnyProperty[]): AnyProperty[] {
	const found: AnyProperty[] = [];
	const visit = (entry: AnyProperty) => {
		found.push(entry);
		if ('options' in entry && Array.isArray(entry.options)) {
			for (const option of entry.options) visit(option as AnyProperty);
		}
		if ('values' in entry && Array.isArray(entry.values)) {
			for (const value of entry.values) visit(value);
		}
	};
	for (const property of properties) visit(property);
	return found;
}

function shownFor(property: INodeProperties, resource: string, operation: string): boolean {
	const show = property.displayOptions?.show;
	const resources = show?.resource as string[] | undefined;
	const operations = show?.operation as string[] | undefined;
	if (!resources || !resources.includes(resource)) return false;
	return !operations || operations.includes(operation);
}

/** The top-level properties shown for one operation (by `show.resource` and `show.operation`). */
export function propertiesFor(
	resource: string,
	operation: string,
	properties: INodeProperties[] = nodeProperties,
): INodeProperties[] {
	return properties.filter(
		(property) => property.name !== 'operation' && shownFor(property, resource, operation),
	);
}

/** The Operation option of one resource. */
export function operationOptionFor(
	resource: string,
	properties: INodeProperties[] = nodeProperties,
): INodeProperties | undefined {
	return properties.find(
		(property) =>
			property.name === 'operation' &&
			(property.displayOptions?.show?.resource as string[] | undefined)?.includes(resource),
	);
}

/**
 * The query parameter names an operation can send: every `routing.send` of
 * type `query` and every `routing.request.qs` key on its fields, nested fields
 * included, and on its Operation option entry. A paging operation also sends
 * `cursor` (from `cursorPagination`).
 */
export function queryParametersFor(
	resource: string,
	operation: string,
	properties: INodeProperties[] = nodeProperties,
): Set<string> {
	const names = new Set<string>();
	const operationEntry = (operationOptionFor(resource, properties)?.options ?? []).find(
		(option) => 'value' in option && option.value === operation,
	);
	const entries = walk([
		...propertiesFor(resource, operation, properties),
		...(operationEntry ? [operationEntry as INodePropertyOptions] : []),
	]);
	for (const entry of entries) {
		const routing = 'routing' in entry ? entry.routing : undefined;
		if (!routing) continue;
		const send = routing.send;
		if (send?.type === 'query' && typeof send.property === 'string') {
			names.add(send.property);
		}
		for (const action of send?.preSend ?? []) {
			const target = (action as { sends?: { where: string; property: string } }).sends;
			if (target?.where === 'query') names.add(target.property);
		}
		if (routing.operations?.pagination === cursorPagination) {
			names.add('cursor');
		}
		for (const key of Object.keys(routing.request?.qs ?? {})) {
			names.add(key);
		}
	}
	return names;
}

/** The Limit field shown for an operation, if it has one. */
export function limitFieldFor(
	resource: string,
	operation: string,
	properties: INodeProperties[] = nodeProperties,
): INodeProperties | undefined {
	return propertiesFor(resource, operation, properties).find(
		(property) => property.name === 'limit',
	);
}
