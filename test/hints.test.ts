/**
 * Every hint in the node: links only to the pages in shared/docs.ts
 * (`LINKED_PAGES`, so the link check covers them all), and at most 120
 * characters once HTML tags are stripped (n8n's hint-max-length rule). A
 * notice's text (its displayName) follows the same link rules.
 */
import { describe, expect, it } from 'vitest';
import type { INodeProperties } from 'n8n-workflow';
import { DOCS_PAGES, LINKED_PAGES, README_REORDERING_A_LIST } from '../nodes/Picaflick/shared/docs';
import { nodeProperties, walk } from './support/description';

const HINT_MAX = 120;

function linkProblems(where: string, html: string, what: string): string[] {
	const problems: string[] = [];
	for (const match of html.matchAll(/href="([^"]*)"/g)) {
		if (!LINKED_PAGES.includes(match[1])) {
			problems.push(`${where}: the ${what} links to ${match[1]}, not a page in shared/docs.ts`);
		}
	}
	if (/href=/.test(html) && !/target="_blank"/.test(html)) {
		problems.push(`${where}: the ${what}'s link does not open a new tab (use docsLink)`);
	}
	return problems;
}

function hintProblems(properties: INodeProperties[]): string[] {
	const problems: string[] = [];
	for (const entry of walk(properties)) {
		const where = 'displayName' in entry ? entry.displayName : entry.name;
		if ('type' in entry && entry.type === 'notice') {
			problems.push(...linkProblems(entry.name, entry.displayName, 'notice'));
		}
		const hint = 'hint' in entry ? entry.hint : undefined;
		if (typeof hint !== 'string') continue;
		const text = hint.replace(/<[^>]*>/g, '');
		if (text.length > HINT_MAX) {
			problems.push(`${where}: the hint is ${text.length} characters, over ${HINT_MAX}`);
		}
		problems.push(...linkProblems(where, hint, 'hint'));
		// n8n draws a hint's link almost like plain text, so a hint with a link
		// is that link and nothing else, and says it is one.
		if (/<a\b/.test(hint) && !/^<a [^>]*>Click here to [^<]+<\/a>$/.test(hint)) {
			problems.push(`${where}: a hint with a link is one link whose text starts "Click here to"`);
		}
	}
	return problems;
}

describe('hints', () => {
	it('in the node link only to the docs pages and stay within 120 characters', () => {
		expect(hintProblems(nodeProperties)).toEqual([]);
	});

	it('the check catches a long hint and a stray link', () => {
		const field = (hint: string): INodeProperties => ({
			displayName: 'Field',
			name: 'field',
			type: 'string',
			default: '',
			hint,
		});
		expect(hintProblems([field('x'.repeat(121))])).toEqual([
			'Field: the hint is 121 characters, over 120',
		]);
		expect(hintProblems([field(`<a href="${DOCS_PAGES[0]}" target="_blank">Click here to ${'x'.repeat(106)}</a>`)])).toEqual(
			[],
		);
		expect(hintProblems([field('<a href="https://example.com" target="_blank">Click here to read it</a>')])).toEqual([
			'Field: the hint links to https://example.com, not a page in shared/docs.ts',
		]);
	});

	it('the check wants a hint with a link to be one "Click here to" link and nothing else', () => {
		const field = (hint: string): INodeProperties => ({ displayName: 'Field', name: 'field', type: 'string', default: '', hint });
		const page = DOCS_PAGES[0];
		expect(hintProblems([field(`<a href="${page}" target="_blank">Click here to see it</a>`)])).toEqual([]);
		expect(hintProblems([field('Plain text with no link')])).toEqual([]);
		for (const hint of [
			`<a href="${page}" target="_blank">Which IDs work</a>`,
			`See <a href="${page}" target="_blank">Click here to see it</a>`,
			`<a href="${page}" target="_blank">Click here to see it</a>.`,
			`<a href="${page}" target="_blank">Click here to a</a> <a href="${page}" target="_blank">Click here to b</a>`,
		]) {
			expect(hintProblems([field(hint)])).toEqual(['Field: a hint with a link is one link whose text starts "Click here to"']);
		}
	});

	it('the check covers notices too, and allows the README sections', () => {
		const notice = (displayName: string): INodeProperties => ({ displayName, name: 'notice', type: 'notice', default: '' });
		expect(hintProblems([notice(`Read <a href="${README_REORDERING_A_LIST}" target="_blank">this</a>.`)])).toEqual([]);
		expect(hintProblems([notice('Read <a href="https://example.com/x" target="_blank">this</a>.')])).toEqual([
			'notice: the notice links to https://example.com/x, not a page in shared/docs.ts',
		]);
		expect(hintProblems([notice(`Read <a href="${README_REORDERING_A_LIST}">this</a>.`)])).toEqual([
			"notice: the notice's link does not open a new tab (use docsLink)",
		]);
	});
});
