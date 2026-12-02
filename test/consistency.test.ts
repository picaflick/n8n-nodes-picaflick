import { describe, expect, it } from 'vitest';
import type { INodeProperties } from 'n8n-workflow';
import { route } from './harness';
import { sendRequest } from '../nodes/Picaflick/shared/errors';
import { cursorPagination } from '../nodes/Picaflick/shared/pagination';
import { resources } from '../nodes/Picaflick/resources';
import {
	EMPTY_UPDATE,
	EMPTY_UPDATE_WITH_CLEAR,
} from '../nodes/Picaflick/shared/updateFields';

const isCollection = (property: INodeProperties) =>
	property.type === 'collection' || property.type === 'fixedCollection';

/** The properties an operation shows, in the order n8n draws them. */
function shown(resource: (typeof resources)[number], operation: string): INodeProperties[] {
	return resource.properties.filter((property) => {
		if (property.name === 'operation') return false;
		const operations = property.displayOptions?.show?.operation as string[] | undefined;
		return !operations || operations.includes(operation);
	});
}

const everyOperation = resources.flatMap((resource) =>
	resource.operations.map((row) => ({ resource, row, label: `${resource.name} ${row.name}` })),
);

/**
 * What an Options collection may hold: the idempotency key on a keyed write,
 * and read settings rarely needed (Region on Get, Kind on Look Up ID, and
 * Include on the secondary list reads).
 */
const OPTION_SETTINGS = ['idempotencyKey', 'include', 'kind', 'region'];

const isUpdate = (name: string) => name.startsWith('Update');
const isCreate = (name: string) => /^(Create|Add|Mark)\b/.test(name) && name !== 'Create or Update';

describe('collections are named the same way on every operation', () => {
	it.each(everyOperation)('$label', ({ resource, row }) => {
		for (const property of shown(resource, row.value).filter(isCollection)) {
			if (property.name === 'options') {
				// Settings that change how a read or write behaves, but are not
				// filters or body fields: the key on a keyed write, rarely needed
				// read settings such as Region.
				expect([property.displayName, property.placeholder]).toEqual(['Options', 'Add Option']);
				const names = (property.options ?? []).map((option) => (option as INodeProperties).name);
				expect(names.length).toBeGreaterThan(0);
				for (const name of names) expect(OPTION_SETTINGS).toContain(name);
				expect(names.includes('idempotencyKey')).toBe(row.keyed === true);
			} else if (property.name === 'filters') {
				expect(property.displayName).toBe('Filters');
			} else if (isUpdate(row.name)) {
				expect([property.name, property.displayName]).toEqual(['updateFields', 'Update Fields']);
			} else if (isCreate(row.name)) {
				expect([property.name, property.displayName]).toEqual(['additionalFields', 'Additional Fields']);
			} else {
				throw new Error(`${property.displayName} is not a collection this operation should have`);
			}
		}
	});

	it.each(everyOperation.filter(({ row }) => isUpdate(row.name)))(
		'$label: with no Update Fields, every field it shows besides Include is required',
		({ resource, row }) => {
			const properties = shown(resource, row.value);
			if (properties.some((property) => property.name === 'updateFields')) return;
			const optional = properties.filter(
				(property) => !isCollection(property) && property.name !== 'include' && !property.required,
			);
			expect(optional.map((property) => property.name)).toEqual([]);
		},
	);
});

describe('an Update that changes nothing is refused before sending, with one message', () => {
	const updates = everyOperation.filter(({ resource, row }) =>
		shown(resource, row.value).some((property) => property.name === 'updateFields'),
	);

	it('covers every Update with Update Fields', () => {
		expect(updates.map(({ label }) => label).sort()).toEqual([
			'List Item Update',
			'List Update',
			'Settings Update',
			'Watch Update',
		]);
	});

	it.each(updates)('$label', async ({ resource, row }) => {
		const properties = shown(resource, row.value);
		const required = Object.fromEntries(
			properties.filter((property) => property.required).map((property) => [property.name, 'id_1']),
		);
		const clears = (properties.find((property) => property.name === 'updateFields')?.options ?? []).some(
			(option) => (option as INodeProperties).name === 'clearFields',
		);
		await expect(
			route({
				parameters: { resource: resource.value, operation: row.value, ...required, updateFields: {} },
				responses: [],
			}),
		).rejects.toThrow(clears ? EMPTY_UPDATE_WITH_CLEAR : EMPTY_UPDATE);
	});
});

describe('every request goes through a pagination function', () => {
	/** Every field and option below a property, the property included. */
	function walk(property: INodeProperties): INodeProperties[] {
		const nested = (property.options ?? []).flatMap((option) =>
			'type' in option ? walk(option as INodeProperties) : 'values' in option ? option.values.flatMap(walk) : [],
		);
		return [property, ...nested];
	}

	it.each(everyOperation)('$label: sendRequest, or cursorPagination where Return All is shown', ({ resource, row }) => {
		const operation = resource.properties.find((property) => property.name === 'operation');
		const entry = (operation?.options ?? []).find((option) => 'value' in option && option.value === row.value) as
			| { routing?: INodeProperties['routing'] }
			| undefined;
		expect(entry?.routing?.send?.paginate).toBe(true);
		// n8n takes the pagination function of every field shown, in order, the last one winning.
		let effective = entry?.routing?.operations?.pagination;
		for (const property of shown(resource, row.value)) {
			for (const field of walk(property)) {
				const own = field.routing?.operations?.pagination;
				if (!own) continue;
				expect(field.name, `${field.displayName} sets a pagination function`).toBe('returnAll');
				effective = own;
			}
		}
		const returnAll = shown(resource, row.value).some((property) => property.name === 'returnAll');
		expect(effective).toBe(returnAll ? cursorPagination : sendRequest);
	});
});

describe('ids in a path', () => {
	// An id that is empty or only spaces fails in n8n's toPathSegment, whose
	// error cannot name the field, so the field's description says so.
	it.each(everyOperation)('$label: each text id in the URL says it cannot be empty', ({ resource, row }) => {
		const operation = resource.properties.find((property) => property.name === 'operation');
		const entry = (operation?.options ?? []).find((option) => 'value' in option && option.value === row.value) as
			| { routing?: INodeProperties['routing'] }
			| undefined;
		const url = String(entry?.routing?.request?.url ?? '');
		const names = [...url.matchAll(/\$parameter\["(\w+)"\]/g)].map((match) => match[1]);
		for (const name of new Set(names)) {
			const field = shown(resource, row.value).find((property) => property.name === name);
			expect(field, `${name} is in the URL but not shown`).toBeDefined();
			if (field?.type !== 'string' && field?.type !== 'resourceLocator') continue;
			expect(field.description, `${field.displayName}`).toMatch(/It cannot be empty\.$/);
		}
	});
});

describe('the order of fields', () => {
	it.each(everyOperation)('$label: collections come last, and Include above them', ({ resource, row }) => {
		const properties = shown(resource, row.value);
		const firstCollection = properties.findIndex(isCollection);
		if (firstCollection === -1) return;
		expect(properties.slice(firstCollection).filter((property) => !isCollection(property))).toEqual([]);
	});

	it('Updated Since sits in Filters wherever it appears, never top level or in another collection', () => {
		for (const resource of resources) {
			expect(resource.properties.map((property) => property.name), resource.name).not.toContain('updatedSince');
			for (const property of resource.properties.filter(isCollection)) {
				if (property.name === 'filters') continue;
				const names = (property.options ?? []).map((option) => (option as INodeProperties).name);
				expect(names, `${resource.name} ${property.displayName}`).not.toContain('updatedSince');
			}
		}
	});
});

describe('the default operation', () => {
	it.each(resources)('$name: Get when it has one, otherwise its list read', (resource) => {
		const values = resource.operations.map((row) => row.value);
		const expected = values.includes('get') ? 'get' : values.includes('getAll') ? 'getAll' : 'search';
		expect(values).toContain(expected);
		expect(resource.properties.find((property) => property.name === 'operation')?.default).toBe(expected);
	});
});

describe('text values', () => {
	/** Every `routing.send.value` in the node, collections included. */
	function values(properties: INodeProperties[], out: string[] = []): string[] {
		for (const property of properties) {
			const value = property.routing?.send?.value;
			if (typeof value === 'string') out.push(value);
			for (const option of property.options ?? []) {
				if ('type' in option) values([option as INodeProperties], out);
				else if ('values' in option) values(option.values, out);
			}
		}
		return out;
	}

	it('trim through String($value ?? "").trim(), so an empty or missing value never throws', () => {
		const all = values(resources.flatMap((resource) => resource.properties));
		const loose = all.filter((value) => value.replace(/String\([^()]*\?\? ""\)\.trim\(\)/g, '').includes('.trim()'));
		expect(loose).toEqual([]);
		expect(all.some((value) => value.includes('.trim()'))).toBe(true);
	});
});

describe('the voice', () => {
	/** Every string a person reads in the node's resource properties and operations. */
	function texts(value: unknown, out: string[] = []): string[] {
		if (Array.isArray(value)) value.forEach((entry) => texts(entry, out));
		else if (value && typeof value === 'object') {
			for (const [key, entry] of Object.entries(value)) {
				if (typeof entry === 'string' && ['displayName', 'name', 'description', 'hint', 'placeholder', 'action'].includes(key)) {
					out.push(entry);
				} else if (key !== 'routing') texts(entry, out);
			}
		}
		return out;
	}

	it('speaks to you, never of "the connected account" or "the account"', () => {
		const all = resources.flatMap((resource) => texts([resource.properties, resource.operations]));
		expect(all.filter((text) => /\b(connected account|the account|account's)\b/i.test(text))).toEqual([]);
	});
});
