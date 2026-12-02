/**
 * The canvas subtitle: the operation and resource by their display names,
 * "Reorder: List Item", not their values ("reorder: listItem").
 */
import { describe, expect, it } from 'vitest';
import { Workflow, type INode, type INodeParameters, type INodeTypes } from 'n8n-workflow';
import { Picaflick } from '../nodes/Picaflick/Picaflick.node';
import { resources } from '../nodes/Picaflick/resources';

const picaflick = new Picaflick();
const { subtitle } = picaflick.description;

function subtitleFor(parameters: INodeParameters): unknown {
	const node: INode = {
		id: 'node-1',
		name: 'Picaflick',
		type: 'picaflick',
		typeVersion: 1,
		position: [0, 0],
		parameters,
	};
	const nodeTypes = {
		getByName: () => picaflick,
		getByNameAndVersion: () => picaflick,
		getKnownTypes: () => ({}),
	} as unknown as INodeTypes;
	const workflow = new Workflow({ nodes: [node], connections: {}, active: false, nodeTypes });
	return workflow.expression.getSimpleParameterValue(node, String(subtitle), 'internal', {});
}

describe('the subtitle', () => {
	it.each([
		['listItem', 'reorder', 'Reorder: List Item'],
		['movie', 'get', 'Get: Movie'],
		['watch', 'createMany', 'Create Many: Watch'],
		['catalog', 'lookUpId', 'Look Up ID: Catalog'],
		['streamingService', 'getAll', 'Get Many: Streaming Service'],
	])('%s %s reads "%s"', (resource, operation, expected) => {
		expect(subtitleFor({ resource, operation })).toBe(expected);
	});

	it('is one expression naming every operation of every resource', () => {
		expect(String(subtitle)).toMatch(/^=\{\{[^]*\}\}$/);
		for (const resource of resources) {
			for (const row of resource.operations) {
				expect(subtitleFor({ resource: resource.value, operation: row.value })).toBe(`${row.name}: ${resource.name}`);
			}
		}
	});
});
