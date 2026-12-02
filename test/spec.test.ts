import { describe, expect, it } from 'vitest';
import pinned from '../spec/v1-public.json?raw';
import { formatSpec } from '../scripts/spec-format.mjs';

describe('the pinned spec', () => {
	it('is written the way spec:pull writes it, so a pull with no change leaves no diff', () => {
		expect(formatSpec(JSON.parse(pinned))).toBe(pinned);
	});

	it('is the v1 public spec', () => {
		const spec = JSON.parse(pinned);
		expect(spec.openapi).toMatch(/^3\./);
		expect(spec.servers).toEqual([{ description: 'This server.', url: '/api/v1' }]);
	});
});
