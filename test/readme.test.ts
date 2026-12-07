/**
 * README.md and examples/: the generated operations table agrees
 * with the node, every relative link and image path resolves, every anchor
 * names a heading (the Reorder notice's #reordering-a-list among them),
 * external links are well formed, and the example workflows hold no test
 * data and only operations and fields the node has.
 */
import { describe, expect, it } from 'vitest';
import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';
import { Picaflick } from '../nodes/Picaflick/Picaflick.node';
import { operations } from '../nodes/Picaflick/shared/operations';
import {
	README_ACCESS_TOKEN,
	README_OAUTH2,
	README_REORDERING_A_LIST,
	README_URL,
} from '../nodes/Picaflick/shared/docs';
import { listRepoDir, readDoc, readRepoFile, repoPathExists } from '../scripts/read-doc.mjs';
import {
	extractOperationsTable,
	renderOperationsTable,
	replaceOperationsTable,
	rowsFromDocs,
	scopeCell,
} from '../scripts/gen-readme.mjs';

const readme = readRepoFile('README.md');
const { description } = new Picaflick();
const CUSTOM_API_CALL = '__CUSTOM_API_CALL__';

/** The node's rows in the order n8n shows them: Resource option order, then each Operation option's order. */
function rowsFromNode() {
	const resourceOption = description.properties.find((p) => p.name === 'resource');
	const resources = (resourceOption?.options ?? []) as INodePropertyOptions[];
	return resources
		.filter((resource) => resource.value !== CUSTOM_API_CALL)
		.flatMap((resource) => {
			const operationOption = description.properties.find(
				(p) => p.name === 'operation' && p.displayOptions?.show?.resource?.includes(resource.value),
			);
			return ((operationOption?.options ?? []) as INodePropertyOptions[])
				.filter((option) => option.value !== CUSTOM_API_CALL)
				.map((option) => {
					const row = operations.find((r) => r.resource === resource.value && r.value === option.value);
					if (!row) throw new Error(`No row for ${resource.value} ${option.value}`);
					return {
						resourceName: resource.name,
						name: option.name,
						action: option.action,
						routes: row.routes,
						reads: row.reads ?? [],
					};
				});
		});
}

describe('the README operations table', () => {
	it('is what npm run gen:readme writes from the node', () => {
		const table = extractOperationsTable(readme);
		expect(table, 'README.md has no operations markers').not.toBeNull();
		expect(table).toBe(renderOperationsTable(rowsFromNode()));
	});

	it('lists all 74 operations', () => {
		expect(rowsFromNode()).toHaveLength(74);
		expect(extractOperationsTable(readme)?.split('\n').filter((line) => line.startsWith("| ")).length).toBe(75);
	});

	it('is what the generator builds from docs/operations.md, the spec, and the resource order', () => {
		const rows = rowsFromDocs({
			operations: readDoc('operations.md'),
			spec: JSON.parse(readRepoFile('spec/v1-public.json')),
			indexSource: readRepoFile('nodes/Picaflick/resources/index.ts'),
		});
		expect(renderOperationsTable(rows)).toBe(renderOperationsTable(rowsFromNode()));
	});

	it('writes each scope cell from the routes and the reads', () => {
		const read = (scope: string) => ({ method: 'GET', path: '/x', scope });
		expect(scopeCell([read('catalog:read')])).toBe('`catalog:read`');
		expect(scopeCell([read('profile:read'), read('friends:read')])).toBe('`profile:read` or `friends:read`');
		expect(scopeCell([read('lists:read'), read('lists:read')])).toBe('`lists:read`');
		expect(scopeCell([read('profile:write')], [read('profile:read')])).toBe('`profile:write`');
		expect(scopeCell([read('lists:write')], [read('profile:read')])).toBe('`lists:write` and `profile:read`');
	});

	it('replaces only the text between the markers', () => {
		const start = readme.indexOf('<!-- operations:start');
		const end = readme.indexOf('<!-- operations:end -->');
		const next = replaceOperationsTable(readme, 'TABLE');
		expect(next.slice(0, start)).toBe(readme.slice(0, start));
		expect(next.endsWith(readme.slice(end))).toBe(true);
		expect(extractOperationsTable(next)).toBe('TABLE');
		expect(() => replaceOperationsTable('no markers', 'TABLE')).toThrow('README.md needs');
	});
});

/** The README without fenced code blocks and inline code, where a bracket is not a link. */
function prose(markdown: string): string {
	return markdown.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '``');
}

/** GitHub's heading anchors: lowercase, punctuation dropped, spaces to hyphens, repeats numbered. */
function anchors(markdown: string): Set<string> {
	const seen = new Map<string, number>();
	const slugs = new Set<string>();
	for (const [, text] of markdown.replace(/```[\s\S]*?```/g, '').matchAll(/^#{1,6} (.+)$/gm)) {
		const base = text
			.trim()
			.toLowerCase()
			.replace(/[^\p{L}\p{N} _-]/gu, '')
			.replace(/ /g, '-');
		const count = seen.get(base) ?? 0;
		seen.set(base, count + 1);
		slugs.add(count ? `${base}-${count}` : base);
	}
	return slugs;
}

const LINK = /(!?)\[([^\]]*)\]\(([^)\s]+)\)/g;
const links = [...prose(readme).matchAll(LINK)].map(([, bang, text, target]) => ({
	image: bang === '!',
	text,
	target,
}));
const htmlTargets = [...prose(readme).matchAll(/<(?:a|img)\s[^>]*(?:href|src)="([^"]+)"/g)].map(([, target]) => target);
const headingAnchors = anchors(readme);
/** A test server's address: a .test domain, a .ts.net name, or a 100.64.0.0/10 address. */
const TEST_ADDRESSES = /\.test\b|\.ts\.net|\b100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+/i;

describe('README links', () => {
	it('finds links and images to check', () => {
		expect(links.filter((link) => link.image).length).toBeGreaterThan(10);
		expect(links.filter((link) => !link.image).length).toBeGreaterThan(30);
	});

	it.each(links.filter((link) => link.target.startsWith('#')).map((link) => [link.target]))(
		'%s names a heading',
		(target) => {
			expect(headingAnchors.has(target.slice(1))).toBe(true);
		},
	);

	it('has the Reordering a list heading the Reorder notice links to', () => {
		expect(readme).toMatch(/^## Reordering a list$/m);
		expect(headingAnchors.has('reordering-a-list')).toBe(true);
		expect(README_REORDERING_A_LIST).toBe(`${README_URL}#reordering-a-list`);
	});

	it.each([[README_ACCESS_TOKEN], [README_OAUTH2]])(
		'the credential link %s names a heading',
		(url) => {
			expect(headingAnchors.has(url.split('#')[1])).toBe(true);
		},
	);

	it.each(
		[...links.map((link) => link.target), ...htmlTargets]
			.filter((target) => !target.startsWith('#') && !/^[a-z]+:/i.test(target))
			.map((target) => [target]),
	)('relative path %s resolves', (target) => {
		const path = decodeURIComponent(target.split('#')[0]);
		expect(path.startsWith('/'), 'a relative link starts without a slash').toBe(false);
		expect(repoPathExists(path)).toBe(true);
	});

	it.each([...links.map((link) => link.target), ...htmlTargets].filter((t) => /^[a-z]+:/i.test(t)).map((t) => [t]))(
		'external link %s is a well-formed https address',
		(target) => {
			const url = new URL(target);
			expect(url.protocol).toBe('https:');
			expect(url.hostname).toMatch(/\.[a-z]{2,}$/);
			expect(target).not.toMatch(TEST_ADDRESSES);
		},
	);

	it('gives every image alt text and a file under docs/images', () => {
		for (const image of links.filter((link) => link.image)) {
			expect(image.text.trim().length, image.target).toBeGreaterThan(10);
			expect(image.target).toMatch(/^docs\/images\/[a-z0-9-]+\.png$/);
		}
	});

	it('uses every image in docs/images', () => {
		const used = new Set(links.filter((link) => link.image).map((link) => link.target.replace('docs/images/', '')));
		expect(listRepoDir('docs/images')).toEqual([...used].sort());
	});

	it('holds no test address, em dash, or token', () => {
		expect(readme).not.toMatch(TEST_ADDRESSES);
		expect(readme).not.toContain('—');
		expect(readme).not.toMatch(/pf_(pat|svc)_[A-Za-z0-9]{8,}/);
	});
});

const PICAFLICK = '@picaflick/n8n-nodes-picaflick.picaflick';
const exampleFiles = listRepoDir('examples');

interface ExampleNode {
	name: string;
	type: string;
	parameters: Record<string, unknown>;
	credentials?: Record<string, { id?: string }>;
}

/** The node's fields shown for one resource and operation, by name. */
function fieldsFor(resource: string, operation: string): INodeProperties[] {
	return description.properties.filter((p) => {
		const show = p.displayOptions?.show;
		if (!show) return true;
		return (show.resource ?? [resource]).includes(resource) && (show.operation ?? [operation]).includes(operation);
	});
}

describe('the example workflows', () => {
	it('are the six the README links, all JSON', () => {
		expect(exampleFiles).toEqual([
			'copy-new-list-movies.json',
			'form-log-watch.json',
			'reorder-list.json',
			'season-create-many.json',
			'sheet-to-watchlist.json',
			'weekly-friends-email.json',
		]);
		for (const file of exampleFiles) expect(readme).toContain(`](examples/${file})`);
	});

	describe.each(exampleFiles.map((file) => [file]))('%s', (file) => {
		const text = readRepoFile(`examples/${file}`);
		const workflow = JSON.parse(text) as {
			nodes: ExampleNode[];
			connections: Record<string, { main: Array<Array<{ node: string }>> }>;
		};
		const picaflick = workflow.nodes.filter((node) => node.type === PICAFLICK);

		it('holds no test address, test ID, or credential', () => {
			expect(text).not.toMatch(TEST_ADDRESSES);
			expect(text).not.toMatch(/\b(us|li|lt|wa|mo|sh|se|ep|pe|ls)_[0-9a-z]{4,}/);
			expect(text).not.toMatch(/pf_(pat|svc)_/);
			for (const node of workflow.nodes) expect(node.credentials, node.name).toBeUndefined();
		});

		it('uses the OAuth2 credential on every Picaflick step', () => {
			expect(picaflick.length).toBeGreaterThan(0);
			for (const node of picaflick) expect(node.parameters.authentication, node.name).toBe('oAuth2');
		});

		it('uses only operations and fields the node has', () => {
			for (const node of picaflick) {
				const { resource, operation } = node.parameters as { resource: string; operation: string };
				expect(
					operations.some((row) => row.resource === resource && row.value === operation),
					`${node.name}: ${resource} ${operation}`,
				).toBe(true);
				const names = new Set(fieldsFor(resource, operation).map((field) => field.name));
				for (const key of Object.keys(node.parameters)) expect(names.has(key), `${node.name}: ${key}`).toBe(true);
			}
		});

		it('connects only nodes it has', () => {
			const names = new Set(workflow.nodes.map((node) => node.name));
			for (const [from, outputs] of Object.entries(workflow.connections)) {
				expect(names.has(from), from).toBe(true);
				for (const output of outputs.main) for (const link of output) expect(names.has(link.node), link.node).toBe(true);
			}
		});
	});
});
