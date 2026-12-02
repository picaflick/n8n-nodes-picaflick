import { describe, expect, it } from 'vitest';
import { API_BASE, PICAFLICK_ORIGIN } from '../nodes/Picaflick/shared/origin';
import { readOriginSource, rewriteOrigin } from '../scripts/set-origin.mjs';

const originSource = readOriginSource();

describe('the Picaflick origin', () => {
	// A build against another Picaflick server rewrites the origin with
	// `npm run dev:origin`. This test is what stops that build from being
	// released: run
	// `npm run origin:reset` before committing.
	it('is exactly https://picaflick.app', () => {
		expect(PICAFLICK_ORIGIN).toBe('https://picaflick.app');
	});

	it('has no trailing slash', () => {
		expect(PICAFLICK_ORIGIN.endsWith('/')).toBe(false);
	});

	it('is the base of the v1 API', () => {
		expect(API_BASE).toBe('https://picaflick.app/api/v1');
	});
});

describe('set-origin', () => {
	it('rewrites only the origin constant', () => {
		const rewritten = rewriteOrigin(originSource, 'https://picaflick.test');
		expect(rewritten).toContain(
			"export const PICAFLICK_ORIGIN = 'https://picaflick.test';",
		);
		expect(rewritten.replace('https://picaflick.test', 'https://picaflick.app')).toBe(
			originSource,
		);
	});

	it('drops a trailing slash from the address it is given', () => {
		expect(rewriteOrigin(originSource, 'https://example.test/')).toContain(
			"export const PICAFLICK_ORIGIN = 'https://example.test';",
		);
	});

	it('refuses something that is not an http or https address', () => {
		expect(() => rewriteOrigin(originSource, 'picaflick.app')).toThrow();
		expect(() => rewriteOrigin(originSource, 'https://example.test/api')).toThrow();
	});
});
