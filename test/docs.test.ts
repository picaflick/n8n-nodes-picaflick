import { describe, expect, it } from 'vitest';
import {
	DOCS_N8N,
	DOCS_PAGES,
	DOCS_RUNS,
	docsHint,
	docsLink,
	README_URL,
} from '../nodes/Picaflick/shared/docs';
import pkg from '../package.json';
import { PICAFLICK_ORIGIN } from '../nodes/Picaflick/shared/origin';

describe('docs links', () => {
	it('are all built from the origin', () => {
		for (const url of DOCS_PAGES) {
			expect(url.startsWith(`${PICAFLICK_ORIGIN}/docs/api/`), url).toBe(true);
		}
	});

	it('cover the eleven pages the node links to', () => {
		expect(new Set(DOCS_PAGES).size).toBe(11);
		expect(DOCS_RUNS).toBe('https://picaflick.app/docs/api/concepts/runs');
		expect(DOCS_N8N).toBe('https://picaflick.app/docs/api/n8n');
	});

	it('point the README links at the package\'s own repo', () => {
		expect(pkg.homepage.replace(/#.*$/, '')).toBe(README_URL);
	});

	it('docsHint makes the whole hint one link, in the "Click here to" voice', () => {
		expect(docsHint(DOCS_RUNS)).toBe(
			'<a href="https://picaflick.app/docs/api/concepts/runs" target="_blank">Click here to learn how runs work</a>',
		);
		for (const page of DOCS_PAGES) expect(docsHint(page)).toMatch(/>Click here to [^<]+<\/a>$/);
		expect(() => docsHint('https://example.com')).toThrow('no hint text');
	});

	it('docsLink opens the page in a new tab', () => {
		expect(docsLink(DOCS_RUNS, 'How runs work')).toBe(
			'<a href="https://picaflick.app/docs/api/concepts/runs" target="_blank">How runs work</a>',
		);
	});
});
