/**
 * n8n's operation naming rules, ported from `@n8n/eslint-plugin-community-nodes`
 * 0.41.0 (`dist/utils/operation-parameters.js`). The plugin exports only its
 * rules, so the functions are copied here, with the same two libraries pinned
 * as devDependencies (`change-case` 5.4.4 and `pluralize` 8.0.0). The lint
 * reads only literal Operation options, and ours are built by
 * `operationOption`, so `test/naming.test.ts` runs these over every row.
 */
import { split } from 'change-case';
import pluralize from 'pluralize';

const ARTICLES = new Set(['a', 'an', 'the']);

/** The names the UX guidelines give the operations with these values, the first one being the default. */
export const STANDARD_OPERATION_NAMES = new Map<string, string[]>([
	['getAll', ['Get Many']],
	['upsert', ['Create or Update', 'Insert or Update', 'Append or Update']],
]);

/** Standard operation names from the UX guidelines that have more than one word. */
const MULTI_WORD_ACTIONS = [
	'Get Many',
	'Create or Update',
	'Insert or Update',
	'Append or Update',
	'Insert or Append',
];

/** A note in brackets, like "(Account View)", is not part of the name. */
const BRACKETED_TEXT = /\([^)]*\)/g;

/** Lowercase singular words without articles: "Streaming Services" gives ["streaming", "service"]. */
export function normalizedWords(text: string): string[] {
	return split(text.replace(BRACKETED_TEXT, ' '))
		.map((word) => pluralize.singular(word.toLowerCase()))
		.filter((word) => !ARTICLES.has(word));
}

/** The action at the start of an operation name: "Get Many" in "Get Many Contacts", "Delete" in "Delete Contact". */
export function operationAction(operationName: string): string {
	const words = operationName.trim().split(/\s+/);
	const standard = MULTI_WORD_ACTIONS.find((action) => {
		const actionWords = action.split(' ');
		return words.slice(0, actionWords.length).join(' ').toLowerCase() === action.toLowerCase();
	});
	return standard ? words.slice(0, standard.split(' ').length).join(' ') : (words[0] ?? operationName);
}

/**
 * Whether an operation name is only a verb plus the resource ("Get Contact"
 * for the contact resource) or the resource itself. A name for an object that
 * is not the resource ("Mark Season Watched" under Watch) is fine.
 */
export function repeatsResource(operationName: string, resource: string): boolean {
	const name = normalizedWords(operationName);
	const resourceWords = normalizedWords(resource).join(' ');
	const actionLength = normalizedWords(operationAction(operationName)).length;
	return (
		resourceWords !== '' &&
		(name.join(' ') === resourceWords || name.slice(actionLength).join(' ') === resourceWords)
	);
}

/** Words that keep their capitals inside a sentence: names, and the ID forms. */
const PROPER_WORDS = new Set(['Picaflick', 'IMDb', 'TMDB', 'TVDB', 'ID', 'IDs']);

/**
 * Whether text is sentence case: the first letter is a capital, and every
 * later word is lowercase unless it is all capitals (an acronym) or a name
 * from `PROPER_WORDS`.
 */
export function isSentenceCase(text: string): boolean {
	const words = text.split(/\s+/);
	if (!/^[A-Z]/.test(words[0] ?? '')) return false;
	return words.slice(1).every((word) => {
		const bare = word.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '').replace(/'s$/, '');
		if (bare === '' || !/^[A-Z]/.test(bare)) return true;
		return bare === bare.toUpperCase() || PROPER_WORDS.has(bare);
	});
}

/**
 * n8n's period rule for a description: one sentence takes no final period,
 * and more than one end with one (`node-param-description-excess-final-period`
 * and `node-param-description-missing-final-period`). An "e.g." does not
 * start a sentence.
 */
export function periodProblem(text: string): string | undefined {
	const plain = text.replace(/<[^>]+>/g, '').replace(/e\.g\./g, 'eg');
	const sentences = plain.trim().split('. ').length;
	if (sentences === 1 && plain.trim().endsWith('.')) return 'one sentence ends with a period';
	if (sentences > 1 && !/[.!?]$/.test(plain.trim())) return 'several sentences need a final period';
	return undefined;
}
