/**
 * The node is `usableAsTool`, so an AI agent picks an operation by its action
 * and fills fields from their descriptions, with no hints or docs pages. These
 * checks hold the parts of that text a model needs and a person might trim
 * away: what each operation outputs, the values Include takes, where an id
 * comes from, and the date format.
 */
import { describe, expect, it } from 'vitest';
import type { INodeProperties } from 'n8n-workflow';
import { operations } from '../nodes/Picaflick/shared/operations';
import { nodeProperties, walk } from './support/description';

const fields = walk(nodeProperties).filter(
	(entry): entry is INodeProperties => 'type' in entry && 'name' in entry && 'default' in entry,
);

describe('operation descriptions', () => {
	// Create or Update keeps n8n's standard upsert wording (test/naming.test.ts).
	it.each(operations.filter((row) => row.value !== 'upsert').map((row) => [`${row.resource} ${row.value}`, row] as const))(
		'%s says what it outputs',
		(_label, row) => {
			expect(row.description).toMatch(/Outputs one item/);
		},
	);
});

describe('field descriptions', () => {
	it('name every value Include takes, since an expression cannot see the options', () => {
		const includes = fields.filter((field) => field.name === 'include');
		expect(includes.length).toBeGreaterThan(30);
		for (const field of includes) {
			for (const option of field.options as Array<{ value: string }>) {
				expect(field.description, option.value).toContain(option.value);
			}
		}
	});

	it('say which picaflick.app links work on every catalog locator, each of which has By URL', () => {
		const locators = fields.filter(
			// List and Run name your own records, which no picaflick.app link names.
			(field) => field.type === 'resourceLocator' && field.name !== 'listId' && field.name !== 'runId',
		);
		expect(locators.length).toBeGreaterThan(5);
		for (const field of locators) {
			expect(field.modes?.some((mode) => mode.name === 'url'), field.displayName).toBe(true);
			expect(field.description, field.displayName).toMatch(/picaflick\.app (short )?link.*, copied in full, works too/);
		}
	});

	it('say where every user ID comes from', () => {
		const userIds = fields.filter((field) => field.placeholder === 'e.g. us_0f3k1hdc');
		expect(userIds.length).toBeGreaterThan(5);
		for (const field of userIds) {
			expect(field.description, field.displayName).toContain("User Get Friends outputs your friends' IDs");
		}
	});

	it('give the format of every date-time field', () => {
		const dates = fields.filter((field) => field.type === 'dateTime');
		expect(dates.length).toBeGreaterThan(5);
		for (const field of dates) {
			expect(field.description, field.displayName).toContain('Give it as an ISO date and time like 2026-11-30T20:00:00Z.');
		}
	});
});
