import { describe, expect, it } from 'vitest';
import pkg from '../package.json';
import { readRepoFile } from '../scripts/read-doc.mjs';

describe('package.json', () => {
	it('is the scoped Picaflick package, published publicly', () => {
		expect(pkg.name).toBe('@picaflick/n8n-nodes-picaflick');
		expect(pkg.publishConfig).toEqual({ access: 'public' });
		expect(pkg.keywords).toContain('n8n-community-node-package');
		expect(pkg.license).toBe('MIT');
	});

	it('points at the public GitHub repo', () => {
		expect(pkg.homepage).toMatch(/^https:\/\/github\.com\/picaflick\/n8n-nodes-picaflick/);
		expect(pkg.repository.url).toBe('https://github.com/picaflick/n8n-nodes-picaflick.git');
	});

	it('has no runtime dependencies', () => {
		expect(pkg.dependencies).toEqual({});
	});

	it('pins every dev tool to an exact version', () => {
		for (const [name, version] of Object.entries(pkg.devDependencies)) {
			expect(version, name).toMatch(/^\d+\.\d+\.\d+$/);
		}
		expect(pkg.devDependencies).toHaveProperty('@n8n/node-cli');
		expect(pkg.devDependencies).toHaveProperty('vitest');
	});

	it('runs the tests with vitest', () => {
		expect(pkg.scripts.test).toBe('vitest run');
	});
});

describe('the publish workflow', () => {
	const workflow = readRepoFile('.github/workflows/publish.yml');

	it('runs the tests before it releases, on Node 24', () => {
		const test = workflow.indexOf("run: 'npm test'");
		const release = workflow.lastIndexOf('npm run release');
		expect(test).toBeGreaterThan(-1);
		expect(release).toBeGreaterThan(test);
		expect(workflow).toContain("node-version: '24'");
	});
});
