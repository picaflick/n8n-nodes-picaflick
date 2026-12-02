import { describe, expect, it } from 'vitest';
import {
	displayName,
	generateEnums,
	readCommittedEnums,
	readSpec,
	sentenceEnd,
	valueDescriptions,
	whether,
	withoutBackticks,
} from '../scripts/gen-enums.mjs';
import {
	type EnumOption,
	INCLUDES,
	MEDIA_TYPES,
	QUERY_ENUMS,
	SCHEMA_ENUMS,
	SETTINGS_FIELDS,
	WATCHLIST_LEVELS,
} from '../nodes/Picaflick/generated/enums';

/** Every generated option list, labeled, but the watchlist levels, whose order means something. */
function sortedLists(): Array<[string, EnumOption[]]> {
	return [
		...Object.entries(INCLUDES).map(([route, list]) => [`include of ${route}`, list] as [string, EnumOption[]]),
		...Object.entries(MEDIA_TYPES).map(([route, list]) => [`media_type of ${route}`, list] as [string, EnumOption[]]),
		...Object.entries(QUERY_ENUMS).flatMap(([route, parameters]) =>
			Object.entries(parameters).map(([name, list]) => [`${name} of ${route}`, list] as [string, EnumOption[]]),
		),
		...Object.entries(SCHEMA_ENUMS)
			.filter(([name]) => name !== 'WireWatchlistLevel')
			.map(([name, list]) => [name, list] as [string, EnumOption[]]),
		...SETTINGS_FIELDS.filter((setting) => setting.options).map(
			(setting) => [`setting ${setting.field}`, setting.options ?? []] as [string, EnumOption[]],
		),
	];
}

describe('generated/enums.ts', () => {
	it('is what the generator makes from the pinned spec, byte for byte (run npm run gen)', () => {
		expect(generateEnums(readSpec())).toBe(readCommittedEnums());
	});

	it("holds each route's include values", () => {
		expect(INCLUDES['GET /people/{person_id}'].map((o) => o.value)).toEqual([
			'biography',
			'details',
			'external_ids',
		]);
		expect(INCLUDES['GET /people/{person_id}'][2].name).toBe('External IDs');
	});

	it("holds each route's media types, with the spec's descriptions", () => {
		expect(MEDIA_TYPES['GET /search']).toEqual([
			{ name: 'Movie', value: 'movie', description: 'Movies' },
			{ name: 'Person', value: 'person', description: 'People' },
			{ name: 'TV', value: 'tv', description: 'Shows' },
		]);
	});

	it('names sort values by direction', () => {
		const sort = QUERY_ENUMS['GET /people/{person_id}/credits'].sort.map((o) => o.name);
		expect(sort).toContain('Popularity (Descending)');
		expect(sort).toContain('Title (Ascending)');
	});

	it('sorts every option list by name, as n8n wants, but the watchlist levels', () => {
		for (const [label, list] of sortedLists()) {
			const names = list.map((option) => option.name);
			expect(names, label).toEqual([...names].sort((a, b) => a.localeCompare(b)));
		}
	});

	it('writes no backticks into a description', () => {
		for (const [label, list] of sortedLists()) {
			for (const option of list) expect(option.description ?? '', label).not.toContain('`');
		}
		for (const setting of SETTINGS_FIELDS) expect(setting.description, setting.field).not.toContain('`');
	});

	it('starts every boolean setting description with Whether', () => {
		const booleans = SETTINGS_FIELDS.filter((setting) => setting.kind === 'boolean');
		expect(booleans.length).toBeGreaterThan(0);
		for (const setting of booleans) expect(setting.description, setting.field).toMatch(/^Whether /);
	});

	it('lists watchlist levels lowest first', () => {
		expect(WATCHLIST_LEVELS.map((o) => o.value)).toEqual(['maybe', 'watchlist', 'must_watch']);
	});

	it('offers only the settings a token may change', () => {
		const names = SETTINGS_FIELDS.map((setting) => setting.field);
		expect(names).toContain('streaming_locale');
		expect(names).toContain('default_home_tab');
		for (const appOnly of [
			'allow_followers',
			'watch_history_privacy',
			'watch_list_privacy',
			'friend_list_privacy',
			'list_default_privacy',
			'review_interaction_privacy',
			'has_completed_onboarding',
			'allow_review_comment_notifications',
			'allow_review_reaction_notifications',
		]) {
			expect(names).not.toContain(appOnly);
		}
		const homeTab = SETTINGS_FIELDS.find((setting) => setting.field === 'default_home_tab');
		expect(homeTab?.kind).toBe('options');
		expect(homeTab?.options?.map((o) => o.value)).toContain('swipe');
	});
});

describe('the enum generator', () => {
	it('spells option names the way n8n shows them', () => {
		expect(displayName('must_watch')).toBe('Must Watch');
		expect(displayName('external_ids')).toBe('External IDs');
		expect(displayName('-release_date')).toBe('Release Date');
		expect(displayName('where_to_watch')).toBe('Where to Watch');
	});

	it("reads the spec's value bullets as option descriptions", () => {
		const found = valueDescriptions('Who.\n- `public`: anyone.\n- `private`: The owner');
		expect(found.get('public')).toBe('Anyone');
		expect(found.get('private')).toBe('The owner');
	});

	it('takes backticks out of a description', () => {
		expect(withoutBackticks('By `title`, ascending')).toBe('By title, ascending');
	});

	it('turns a True when description into a Whether one', () => {
		expect(whether('True when the app shows content warnings')).toBe(
			'Whether the app shows content warnings',
		);
		expect(whether('Shows the tab')).toBe('Whether shows the tab');
		expect(whether('Whether it does')).toBe('Whether it does');
	});

	it('ends a description the way the n8n lint wants', () => {
		expect(sentenceEnd('Logs the episode.')).toBe('Logs the episode');
		expect(sentenceEnd('Picks the show up. Then logs it')).toBe('Picks the show up. Then logs it.');
	});
});
