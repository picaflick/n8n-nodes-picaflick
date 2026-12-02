import {
	NodeConnectionTypes,
	type INodeProperties,
	type INodeType,
	type INodeTypeDescription,
} from 'n8n-workflow';
import { methods } from './methods';
import { resources } from './resources';
import { API_BASE } from './shared/origin';

const resourceOption: INodeProperties = {
	displayName: 'Resource',
	name: 'resource',
	type: 'options',
	noDataExpression: true,
	// Built from `resources`, whose order is deliberate: by common use, not by
	// name, since n8n's actions panel groups by it. See resources/index.ts.
	options: resources.map((resource) => ({ name: resource.name, value: resource.value })),
	// The first resource. A literal, as the lint rule asks; test/naming.test.ts holds it to resources[0].
	default: 'movie',
};

/**
 * The canvas subtitle, "Reorder: List Item": the operation and resource by
 * their display names, from two flat maps built from the rows, in one
 * expression. A value with no name (a resource added later) shows as itself.
 */
const OPERATION_NAMES = Object.fromEntries(
	resources.flatMap((resource) => resource.operations.map((row) => [`${resource.value}.${row.value}`, row.name])),
);
const RESOURCE_NAMES = Object.fromEntries(resources.map((resource) => [resource.value, resource.name]));
const SUBTITLE =
	'={{ ((operations, names) => ' +
	'(operations[$parameter["resource"] + "." + $parameter["operation"]] ?? $parameter["operation"]) + ": " + ' +
	'(names[$parameter["resource"]] ?? $parameter["resource"]))(' +
	`${JSON.stringify(OPERATION_NAMES)}, ${JSON.stringify(RESOURCE_NAMES)}) }}`;

export class Picaflick implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Picaflick',
		name: 'picaflick',
		icon: { light: 'file:../../icons/picaflick.svg', dark: 'file:../../icons/picaflick.dark.svg' },
		group: ['input'],
		version: 1,
		subtitle: SUBTITLE,
		description: 'Search movies and shows, log watches, and manage watchlists and lists in Picaflick',
		defaults: {
			name: 'Picaflick',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'picaflickOAuth2Api',
				required: true,
				displayOptions: {
					show: {
						authentication: ['oAuth2'],
					},
				},
			},
			{
				name: 'picaflickApi',
				required: true,
				displayOptions: {
					show: {
						authentication: ['accessToken'],
					},
				},
			},
		],
		requestDefaults: {
			baseURL: API_BASE,
			headers: {
				Accept: 'application/json',
				'Content-Type': 'application/json',
			},
		},
		properties: [
			{
				displayName: 'Authentication',
				name: 'authentication',
				type: 'options',
				options: [
					{
						name: 'OAuth2',
						value: 'oAuth2',
					},
					{
						name: 'Access Token',
						value: 'accessToken',
					},
				],
				default: 'oAuth2',
			},
			resourceOption,
			...resources.flatMap((resource) => resource.properties),
		],
	};

	methods = methods;
}
